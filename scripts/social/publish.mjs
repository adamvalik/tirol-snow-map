// What scripts/instagram.mjs needs to publish a post, kept apart so the tests can check it without
// the network: reading a post's caption.md, the files it publishes and where they are served from,
// and the line that records the post once it is out.
//
// A post is published only if its caption.md has a "## Publish" section with a JSON block:
//
//   ## Publish
//
//   ```json
//   { "type": "reel", "files": ["reel-9x16.mp4"], "cover": "cover-4x5.jpg", "at": "2026-12-10T18:30+01:00" }
//   ```
//
// - type: "picture", "carousel" (2 to 10 files), "reel" or "story" (one picture or one video).
// - files: in the folder of the post, in the order they are shown. Pictures JPEG, videos MP4.
// - cover (reels only, optional): a JPEG in the folder, shown before the reel plays.
// - audio (reels only, optional): the name the reel's own sound gets on Instagram, like
//   "Cima Map – first snow", instead of "Original audio". Instagram lets it be set once.
// - at (optional): when it goes out, an ISO time with its offset. Without it, as soon as approved.
// The caption is the first code block under "## Caption" (stories have none); the alt text is the
// code blocks under "## Alt text", one per picture in the order of `files`.

export const TYPES = ['picture', 'carousel', 'reel', 'story'];
const IMAGE = /\.jpe?g$/i;
const VIDEO = /\.(mp4|mov)$/i;

/** The text under `## <title>` up to the next `## ` heading, or null when there is none. */
export function section(markdown, title) {
  const lines = markdown.split('\n');
  const start = lines.findIndex((l) => l.trim() === `## ${title}`);
  if (start < 0) return null;
  const end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
  return lines.slice(start + 1, end < 0 ? undefined : end).join('\n');
}

/** The contents of the fenced code blocks in a piece of Markdown, in order. */
export function codeBlocks(markdown) {
  return [...markdown.matchAll(/^```[^\n]*\n([\s\S]*?)\n```/gm)].map((m) => m[1]);
}

/**
 * Reads a post's caption.md. Returns { plan, caption, altText, posted } or throws with what is
 * wrong. `posted` is true when a "## Posted" section already names a post through the API.
 */
export function parsePost(markdown) {
  const publish = section(markdown, 'Publish');
  if (publish === null) throw new Error('caption.md has no "## Publish" section, so it is not meant to go out through the API');
  const [json] = codeBlocks(publish);
  if (!json) throw new Error('"## Publish" has no code block');
  let plan;
  try {
    plan = JSON.parse(json);
  } catch (e) {
    throw new Error(`"## Publish" is not valid JSON: ${e.message}`);
  }
  if (!TYPES.includes(plan.type)) throw new Error(`type should be one of ${TYPES.join(', ')}, not ${plan.type}`);
  if (!Array.isArray(plan.files) || plan.files.length === 0) throw new Error('files should list the files to publish');
  for (const f of plan.files) {
    if (typeof f !== 'string' || f.includes('/') || !(IMAGE.test(f) || VIDEO.test(f))) {
      throw new Error(`${f} should be a .jpg or .mp4 file name in the post's folder`);
    }
  }
  const images = plan.files.filter((f) => IMAGE.test(f));
  if (plan.type === 'picture' && (plan.files.length !== 1 || images.length !== 1)) throw new Error('a picture post has one .jpg');
  if (plan.type === 'reel' && (plan.files.length !== 1 || !VIDEO.test(plan.files[0]))) throw new Error('a reel has one .mp4');
  if (plan.type === 'story' && plan.files.length !== 1) throw new Error('a story has one file');
  if (plan.type === 'carousel' && (plan.files.length < 2 || plan.files.length > 10)) throw new Error('a carousel has 2 to 10 files');
  if (plan.cover !== undefined && (plan.type !== 'reel' || !IMAGE.test(plan.cover) || plan.cover.includes('/'))) {
    throw new Error('cover is a .jpg in the folder, and only for a reel');
  }
  if (plan.audio !== undefined && (plan.type !== 'reel' || typeof plan.audio !== 'string' || !plan.audio.trim())) {
    throw new Error('audio is a name for the sound, and only for a reel');
  }
  if (plan.at !== undefined && (typeof plan.at !== 'string' || !/(Z|[+-]\d\d:?\d\d)$/.test(plan.at) || Number.isNaN(Date.parse(plan.at)))) {
    throw new Error(`at should be an ISO time with its offset, like 2026-12-10T18:30+01:00, not ${plan.at}`);
  }

  const captionSection = section(markdown, 'Caption');
  const caption = captionSection === null ? '' : (codeBlocks(captionSection)[0] ?? '');
  if (plan.type !== 'story' && !caption.trim()) throw new Error('"## Caption" has no code block with the caption');
  if (plan.type === 'story' && caption.trim()) throw new Error('a story has no caption; leave "## Caption" out');
  if (caption.length > 2200) throw new Error(`the caption has ${caption.length} characters; Instagram takes 2,200 at most`);
  if ((caption.match(/#[\p{L}\p{N}_]+/gu) ?? []).length > 30) throw new Error('more than 30 hashtags');

  // Alt text is for pictures in the feed only: Instagram takes none for reels and stories.
  const altSection = section(markdown, 'Alt text');
  const alt = altSection === null ? [] : codeBlocks(altSection);
  const altText = {};
  if (plan.type === 'picture' || plan.type === 'carousel') {
    images.forEach((f, i) => {
      if (alt[i]) altText[f] = alt[i].slice(0, 1000);
    });
  }

  const postedSection = section(markdown, 'Posted');
  const posted = postedSection !== null && /through the API/.test(postedSection);
  return { plan, caption, altText, posted };
}

/** Where the site serves a post's file: the folder of the post under social/ on the site. */
export function mediaUrl(site, folder, file) {
  return new URL(`social/${encodeURIComponent(folder)}/${encodeURIComponent(file)}`, site).href;
}

/** The date in South Tyrol, as the posts write it: "Thu 10 Dec 2026, 18:31". */
export function localTime(date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Rome',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  return `${p.weekday} ${p.day} ${p.month} ${p.year}, ${p.hour}:${p.minute}`;
}

/** caption.md with the post recorded under "## Posted" (added at the end when there is none). */
export function recordPosted(markdown, { date, permalink, id, runUrl }) {
  const line = `- ${localTime(date)}, through the API: ${permalink} (media ${id}${runUrl ? `, [run](${runUrl})` : ''}).`;
  const lines = markdown.replace(/\n+$/, '').split('\n');
  const start = lines.findIndex((l) => l.trim() === '## Posted');
  if (start < 0) return `${lines.join('\n')}\n\n## Posted\n\n${line}\n`;
  let end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
  if (end < 0) end = lines.length;
  while (end > start + 1 && lines[end - 1].trim() === '') end--;
  lines.splice(end, 0, line);
  return `${lines.join('\n')}\n`;
}
