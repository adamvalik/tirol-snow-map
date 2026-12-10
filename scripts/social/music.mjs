// A music track mixed into a rendered reel, for reels that go out through the API: the API cannot
// add a sound from Instagram's library, but it keeps the sound that is in the video file
// (docs/social.md, "Music").
//
//   node scripts/social.mjs <post> --music social/music/<track>.mp3 [--music-start 12]
//
// The reel keeps its length; the track starts at --music-start seconds, fades in for half a second
// and out over the last two, and is levelled to about -16 LUFS, as loud as most reels. The silent
// reel is kept as reel-9x16-silent.mp4, for posting by hand with a sound from the library.

import { execFileSync } from 'node:child_process';
import { existsSync, renameSync } from 'node:fs';
import path from 'node:path';

/** The ffmpeg filter for a track under a reel of `seconds`: fade in, fade out, level. */
export function musicFilter(seconds) {
  const out = Math.max(0, seconds - 2).toFixed(2);
  return `afade=t=in:d=0.5,afade=t=out:st=${out}:d=2,loudnorm=I=-16:TP=-1.5:LRA=11`;
}

const duration = (file) =>
  Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' }).trim());

/** Mixes the track into outDir/reel-9x16.mp4. Does nothing when the post made no reel. */
export function addMusic(outDir, track, start = 0) {
  const reel = path.join(outDir, 'reel-9x16.mp4');
  if (!existsSync(reel)) {
    console.warn('--music: this post made no reel-9x16.mp4; no music added.');
    return;
  }
  if (!existsSync(track)) throw new Error(`--music: ${track} not found`);
  const silent = path.join(outDir, 'reel-9x16-silent.mp4');
  renameSync(reel, silent);
  const seconds = duration(silent);
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-i', silent,
    '-ss', String(start), '-i', track,
    '-map', '0:v', '-map', '1:a',
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
    '-af', musicFilter(seconds),
    '-t', seconds.toFixed(3),
    '-movflags', '+faststart',
    reel,
  ]);
  console.log(`Music: ${path.basename(track)} from ${start} s under the ${seconds.toFixed(1)} s reel; the silent one is reel-9x16-silent.mp4.`);
}
