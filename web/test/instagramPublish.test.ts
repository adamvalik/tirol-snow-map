import { describe, expect, it } from 'vitest';
import { musicFilter } from '../../scripts/social/music.mjs';
import { localTime, mediaUrl, parsePost, recordPosted } from '../../scripts/social/publish.mjs';

const post = (publish: string, extra = '') => `# Storm forecast, 10 Dec

- **Format**: reel

## Caption

\`\`\`
Up to 40 cm of new snow by Friday.

Not for avalanche decisions: check avalanche.report.
\`\`\`

## Alt text

\`\`\`
A 3D map of South Tyrol.
\`\`\`
\`\`\`
The forecast as a chart.
\`\`\`

## Publish

\`\`\`json
${publish}
\`\`\`
${extra}`;

describe('reading a post for the Instagram API', () => {
  it('reads a reel with its caption, cover and time', () => {
    const p = parsePost(post('{ "type": "reel", "files": ["reel-9x16.mp4"], "cover": "cover-4x5.jpg", "at": "2026-12-10T18:30+01:00" }'));
    expect(p.plan.type).toBe('reel');
    expect(parsePost(post('{ "type": "reel", "files": ["reel-9x16.mp4"], "audio": "Cima Map – first snow" }')).plan.audio).toBe('Cima Map – first snow');
    expect(p.caption).toBe('Up to 40 cm of new snow by Friday.\n\nNot for avalanche decisions: check avalanche.report.');
    expect(p.altText).toEqual({});
    expect(p.posted).toBe(false);
  });

  it('gives each carousel picture its alt text, in order', () => {
    const p = parsePost(post('{ "type": "carousel", "files": ["1-cover.jpg", "2-chart.jpg"] }'));
    expect(p.altText).toEqual({ '1-cover.jpg': 'A 3D map of South Tyrol.', '2-chart.jpg': 'The forecast as a chart.' });
  });

  it('only publishes what has a Publish section', () => {
    expect(() => parsePost('# A post\n\n## Caption\n\n```\nHi\n```\n')).toThrow(/no "## Publish"/);
  });

  it('refuses plans Instagram would refuse', () => {
    expect(() => parsePost(post('{ "type": "reel", "files": ["a.jpg"] }'))).toThrow(/one .mp4/);
    expect(() => parsePost(post('{ "type": "carousel", "files": ["a.jpg"] }'))).toThrow(/2 to 10/);
    expect(() => parsePost(post('{ "type": "picture", "files": ["a.png"] }'))).toThrow(/.jpg or .mp4/);
    expect(() => parsePost(post('{ "type": "picture", "files": ["../a.jpg"] }'))).toThrow(/.jpg or .mp4/);
    expect(() => parsePost(post('{ "type": "picture", "files": ["a.jpg"], "at": "2026-12-10 18:30" }'))).toThrow(/offset/);
    expect(() => parsePost(post('{ "type": "story", "files": ["a.jpg"] }'))).toThrow(/no caption/);
    expect(() => parsePost(post('{ "type": "picture", "files": ["a.jpg"], "cover": "c.jpg" }'))).toThrow(/only for a reel/);
    expect(() => parsePost(post('{ "type": "picture", "files": ["a.jpg"], "audio": "Cima Map" }'))).toThrow(/only for a reel/);
  });

  it('knows a post that went out through the API', () => {
    const plan = '{ "type": "picture", "files": ["a.jpg"] }';
    expect(parsePost(post(plan, '\n## Posted\n\n- Thu 10 Dec 2026, by hand.\n')).posted).toBe(false);
    expect(parsePost(post(plan, '\n## Posted\n\n- Thu 10 Dec 2026, 18:31, through the API: https://www.instagram.com/p/x/ (media 1).\n')).posted).toBe(true);
  });

  it('serves the files from the site', () => {
    expect(mediaUrl('https://cimamap.com/', '2026-12-10-storm', 'reel-9x16.mp4')).toBe('https://cimamap.com/social/2026-12-10-storm/reel-9x16.mp4');
  });

  it('records the post in South Tyrol time', () => {
    const date = new Date('2026-12-10T17:31:00Z');
    expect(localTime(date)).toBe('Thu 10 Dec 2026, 18:31');
    const line = '- Thu 10 Dec 2026, 18:31, through the API: https://www.instagram.com/reel/x/ (media 9).';
    const md = '# P\n\n## Caption\n\n```\nHi\n```\n';
    expect(recordPosted(md, { date, permalink: 'https://www.instagram.com/reel/x/', id: '9' })).toBe(`${md}\n## Posted\n\n${line}\n`);
    const withPosted = '# P\n\n## Posted\n\n- Earlier.\n\n## Story\n\nText\n';
    expect(recordPosted(withPosted, { date, permalink: 'https://www.instagram.com/reel/x/', id: '9' })).toBe(
      `# P\n\n## Posted\n\n- Earlier.\n${line}\n\n## Story\n\nText\n`,
    );
  });

  it('fades the music out over the last two seconds of the reel', () => {
    expect(musicFilter(11.4)).toBe('afade=t=in:d=0.5,afade=t=out:st=9.40:d=2,loudnorm=I=-16:TP=-1.5:LRA=11');
  });
});
