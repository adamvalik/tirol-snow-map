// Publishes the Instagram posts in social/posts/ through the Instagram API with Instagram Login
// (docs/social.md, "From by hand to automatic"). Run by the workflows in .github/workflows/social-*.yml,
// not by people. Not part of the app: the browser never calls Instagram.
//
//   node scripts/instagram.mjs fresh [--max-age-hours 2]   the live data is at most this old, or a deploy is started and awaited
//   node scripts/instagram.mjs check <folder>              reads the post's caption.md and says what would go out
//   node scripts/instagram.mjs publish <folder>            publishes it and records it in its caption.md
//   node scripts/instagram.mjs refresh-token               a new 60-day token, written to $TOKEN_FILE
//
// <folder> is the post's folder in social/posts/, like 2026-12-10-storm. Its pictures and videos are
// served by the site at social/<folder>/ (deploy.yml copies them from the social-media branch).
//
// Env: SITE (default https://cimamap.com/), GH_TOKEN and GH_REPO (to start a deploy), IG_ACCESS_TOKEN
// and IG_USER_ID (secrets, for publish and refresh-token), RUN_URL (named in the log line),
// GITHUB_STEP_SUMMARY (where the check writes what would go out), DRY_RUN=1 (publish stops before
// it calls Instagram).

import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { localTime, mediaUrl, parsePost, recordPosted } from './social/publish.mjs';

const API = 'https://graph.instagram.com/v25.0';
const SITE = process.env.SITE || 'https://cimamap.com/';
const DEPLOY_WAIT_MIN = 45;
/** A job runs 6 hours at most; the wait for the planned time must leave room for the rest. */
const MAX_WAIT_H = 5;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const summary = (text) => {
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
};

// ---- The site and the deploy ----

async function liveGeneratedAt() {
  const res = await fetch(`${SITE}data/status.json?t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${SITE}data/status.json answered ${res.status}`);
  return Date.parse((await res.json()).generatedAt);
}

/** Starts "Update data and deploy" on main: new data, and the files of the social-media branch on the site. */
async function startDeploy() {
  const { GH_TOKEN, GH_REPO } = process.env;
  if (!GH_TOKEN || !GH_REPO) throw new Error('GH_TOKEN and GH_REPO are needed to start a deploy');
  const res = await fetch(`https://api.github.com/repos/${GH_REPO}/actions/workflows/deploy.yml/dispatches`, {
    method: 'POST',
    headers: { authorization: `Bearer ${GH_TOKEN}`, accept: 'application/vnd.github+json' },
    body: JSON.stringify({ ref: 'main' }),
  });
  if (!res.ok) throw new Error(`starting deploy.yml failed: ${res.status} ${await res.text()}`);
  console.log('Started "Update data and deploy" on main.');
}

/** Waits until `done()` is true, checking every 30 s; throws after DEPLOY_WAIT_MIN minutes. */
async function waitFor(what, done) {
  const until = Date.now() + DEPLOY_WAIT_MIN * 60_000;
  while (Date.now() < until) {
    if (await done().catch(() => false)) return;
    console.log(`Waiting for ${what}`);
    await sleep(30_000);
  }
  throw new Error(`${what} did not happen within ${DEPLOY_WAIT_MIN} minutes; see the runs of "Update data and deploy"`);
}

async function fresh() {
  const maxAgeH = Number(arg('max-age-hours', '2'));
  const before = await liveGeneratedAt();
  const ageH = (Date.now() - before) / 3_600_000;
  if (ageH <= maxAgeH) {
    summary(`Live data from ${localTime(new Date(before))} (${ageH.toFixed(1)} h old), fresh enough.`);
    return;
  }
  console.log(`Live data is ${ageH.toFixed(1)} h old, more than ${maxAgeH} h; refreshing it.`);
  await startDeploy();
  await waitFor('new data on the live site', async () => (await liveGeneratedAt()) > before);
  summary(`Refreshed the data first: the live site now has data from ${localTime(new Date(await liveGeneratedAt()))}.`);
}

const served = async (url) => (await fetch(url, { method: 'HEAD', cache: 'no-store' })).ok;

async function ensureServed(urls) {
  const missing = [];
  for (const u of urls) if (!(await served(u))) missing.push(u);
  if (missing.length === 0) return;
  console.log(`Not on the site yet: ${missing.join(', ')}`);
  await startDeploy();
  await waitFor('the post\'s files on the site', async () => {
    for (const u of missing) if (!(await served(u))) return false;
    return true;
  });
}

// ---- Instagram ----

async function graph(path, params = {}, method = 'GET') {
  const token = process.env.IG_ACCESS_TOKEN;
  if (!token) throw new Error('IG_ACCESS_TOKEN is not set');
  const body = new URLSearchParams({ ...params, access_token: token });
  const url = method === 'GET' ? `${API}/${path}?${body}` : `${API}/${path}`;
  const res = await fetch(url, method === 'GET' ? {} : { method, body });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.error) {
    throw new Error(`Instagram ${method} ${path}: ${json.error?.message ?? res.status}${json.error?.error_user_msg ? ` (${json.error.error_user_msg})` : ''}`);
  }
  return json;
}

const userId = () => {
  const id = process.env.IG_USER_ID;
  if (!id) throw new Error('IG_USER_ID is not set');
  return id;
};

/** Waits for a container to be ready: videos take a while to process. */
async function ready(containerId) {
  for (let i = 0; i < 20; i++) {
    const { status_code: code, status } = await graph(containerId, { fields: 'status_code,status' });
    if (code === 'FINISHED') return;
    if (code === 'ERROR' || code === 'EXPIRED') throw new Error(`Instagram could not take ${containerId}: ${code}, ${status ?? 'no reason given'}`);
    await sleep(30_000);
  }
  throw new Error(`${containerId} was still processing after 10 minutes`);
}

/** The containers for the post, created and ready. Returns the id to publish. */
async function createContainer({ plan, caption, altText }, urlOf) {
  const me = userId();
  const isVideo = (f) => /\.(mp4|mov)$/i.test(f);
  const one = async (file, extra) => {
    const params = isVideo(file) ? { video_url: urlOf(file), ...extra } : { image_url: urlOf(file), ...extra };
    const { id } = await graph(`${me}/media`, params, 'POST');
    await ready(id);
    return id;
  };
  if (plan.type === 'picture') return one(plan.files[0], { caption, ...(altText[plan.files[0]] ? { alt_text: altText[plan.files[0]] } : {}) });
  if (plan.type === 'reel') {
    return one(plan.files[0], { media_type: 'REELS', caption, share_to_feed: 'true', ...(plan.cover ? { cover_url: urlOf(plan.cover) } : {}), ...(plan.audio ? { audio_name: plan.audio } : {}) });
  }
  if (plan.type === 'story') return one(plan.files[0], { media_type: 'STORIES' });
  const children = [];
  for (const f of plan.files) {
    children.push(await one(f, { is_carousel_item: 'true', ...(isVideo(f) ? { media_type: 'VIDEO' } : {}), ...(altText[f] ? { alt_text: altText[f] } : {}) }));
  }
  const { id } = await graph(`${me}/media`, { media_type: 'CAROUSEL', children: children.join(','), caption }, 'POST');
  await ready(id);
  return id;
}

/** A post with the same caption in the last three days: a run that published but could not record it. */
async function alreadyOut(caption) {
  if (!caption.trim()) return null;
  const { data = [] } = await graph(`${userId()}/media`, { fields: 'id,caption,permalink,timestamp', limit: '15' });
  const since = Date.now() - 3 * 86_400_000;
  return data.find((m) => (m.caption ?? '').trim() === caption.trim() && Date.parse(m.timestamp) > since) ?? null;
}

// ---- Commands ----

const captionPath = (folder) => {
  if (!/^\d{4}-\d\d-\d\d-[a-z0-9-]+$/.test(folder ?? '')) throw new Error(`the post's folder should look like 2026-12-10-storm, not ${folder}`);
  return `social/posts/${folder}/caption.md`;
};

function check(folder) {
  const post = parsePost(readFileSync(captionPath(folder), 'utf8'));
  const { plan, caption, altText, posted } = post;
  const when = plan.at ? localTime(new Date(plan.at)) : 'as soon as approved';
  const rows = [
    `### ${folder}: ${plan.type}, ${when}${posted ? ' (posted already)' : ''}`,
    '',
    ...plan.files.map((f) => {
      const url = `https://raw.githubusercontent.com/${process.env.GH_REPO}/social-media/${folder}/${f}`;
      return /\.jpe?g$/i.test(f) ? `<img src="${url}" width="270" alt="${f}"> ` : `- Video: [${f}](${url})`;
    }),
    ...(plan.cover ? [`- Cover: [${plan.cover}](https://raw.githubusercontent.com/${process.env.GH_REPO}/social-media/${folder}/${plan.cover})`] : []),
    '',
    ...(caption ? ['Caption:', '', '```', caption, '```'] : ['No caption (a story).']),
    ...Object.entries(altText).map(([f, t]) => `\nAlt text of ${f}: ${t}`),
  ];
  summary(rows.join('\n'));
  return post;
}

async function publish(folder) {
  const path = captionPath(folder);
  const post = check(folder);
  if (post.posted) {
    summary('This post is recorded as posted already; nothing to do.');
    return;
  }
  if (post.plan.at) {
    const wait = Date.parse(post.plan.at) - Date.now();
    if (wait > MAX_WAIT_H * 3_600_000) throw new Error(`${post.plan.at} is more than ${MAX_WAIT_H} hours away; start the run closer to it`);
    if (wait > 0) {
      console.log(`Waiting until ${localTime(new Date(post.plan.at))} to publish.`);
      await sleep(wait);
    }
  }
  const urlOf = (f) => mediaUrl(SITE, folder, f);
  await ensureServed([...post.plan.files, ...(post.plan.cover ? [post.plan.cover] : [])].map(urlOf));
  if (process.env.DRY_RUN === '1') {
    summary('Dry run: the files are on the site; stopping before Instagram.');
    return;
  }

  const limit = await graph(`${userId()}/content_publishing_limit`, { fields: 'quota_usage,config' });
  const usage = limit.data?.[0];
  if (usage?.config && usage.quota_usage >= usage.config.quota_total) {
    throw new Error(`the account has published ${usage.quota_usage} of ${usage.config.quota_total} posts in 24 hours; try later`);
  }

  let media = await alreadyOut(post.caption);
  if (media) {
    console.log(`A post with this caption is out already (${media.permalink}); recording it instead of posting again.`);
  } else {
    const creationId = await createContainer(post, urlOf);
    const { id } = await graph(`${userId()}/media_publish`, { creation_id: creationId }, 'POST');
    media = await graph(id, { fields: 'id,permalink,timestamp' });
  }
  const date = media.timestamp ? new Date(Date.parse(media.timestamp.replace(/([+-]\d\d)(\d\d)$/, '$1:$2'))) : new Date();
  writeFileSync(path, recordPosted(readFileSync(path, 'utf8'), { date, permalink: media.permalink, id: media.id, runUrl: process.env.RUN_URL }));
  summary(`Posted: ${media.permalink}`);
}

async function refreshToken() {
  const token = process.env.IG_ACCESS_TOKEN;
  if (!token) throw new Error('IG_ACCESS_TOKEN is not set');
  const res = await fetch(`https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(token)}`);
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.access_token) throw new Error(`refreshing the token failed: ${json.error?.message ?? res.status}`);
  console.log(`::add-mask::${json.access_token}`);
  writeFileSync(process.env.TOKEN_FILE || 'token.txt', json.access_token, { mode: 0o600 });
  summary(`New token, valid for ${Math.round(json.expires_in / 86_400)} days.`);
}

const [command, folder] = process.argv.slice(2);
try {
  if (command === 'fresh') await fresh();
  else if (command === 'check') check(folder);
  else if (command === 'publish') await publish(folder);
  else if (command === 'refresh-token') await refreshToken();
  else {
    console.error('usage: node scripts/instagram.mjs fresh [--max-age-hours 2] | check <folder> | publish <folder> | refresh-token');
    process.exit(2);
  }
} catch (e) {
  console.error(`::error::${e.message}`);
  process.exit(1);
}
