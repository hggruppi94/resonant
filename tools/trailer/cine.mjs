// Cuts the cinematic trailer from cine.json: titles (titles.mjs) and shots (capture.mjs) laid
// end to end with hard cuts on the bar, each shot's own song (already at the trailer's tempo and
// key) placed on the same bar grid so the worlds' bands join up, the score on top, then a film
// grade: a little contrast and colour, a vignette, fine grain and 2.39:1 bars.
//
//   node tools/trailer/cine.mjs <capture-dir> <out.mp4>
import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const [cap, outFile] = process.argv.slice(2);
const cine = JSON.parse(await readFile(join(here, process.env.CINE || 'cine.json'), 'utf8')) // CINE=action.json picks another cut;
const BAR = 2, LEAD = 0.08; // the game's song starts 0.08 s after a take begins, then a bar every 2 s
const pieces = [...cine.titles.map(t => ({ ...t, seg: t.name, title: true })), ...cine.clips].sort((a, b) => a.at - b.at);

// cine.json's clipAudio softens the takes' own band (draft 5 rounds off the top and adds a long
// echo so the game's drums sit back like a memory); without it the takes play as recorded.
// 'off' leaves the takes silent so only the score and voice play (draft 6: the cuts between bands were jarring).
const clipFx = cine.clipAudio || 'volume=0.9', clipsOff = clipFx === 'off';
const args = ['-y', '-v', 'error'], fv = [], aud = [], vl = [];
let n = 0;
for (const p of pieces) {
  const m = JSON.parse(await readFile(join(cap, p.seg, 'meta.json'), 'utf8')), fps = m.fps;
  let frame = 0, a0 = null;
  if (!p.title && !p.mute) {
    // The audio starts on a bar of the take's own song; the picture starts at the same moment.
    if (p.end) {
      if (m.bossDead == null) throw new Error(`${p.seg}: the guardian was not beaten in the take`);
      const endT = m.bossDead + +p.end.split('+')[1];
      a0 = LEAD + BAR * Math.floor((endT - p.len - LEAD) / BAR);
    } else a0 = LEAD + BAR * Math.ceil((m.pre - LEAD) / BAR) + (p.skip || 0);
    frame = Math.max(0, Math.round((a0 - m.pre) * fps));
  } else if (p.skip) frame = Math.round(p.skip * fps);
  args.push('-framerate', String(fps), '-start_number', String(frame), '-i', join(cap, p.seg, 'f%05d.jpg'));
  fv.push(`[${n}:v]trim=duration=${p.len},setpts=PTS-STARTPTS,fps=30,scale=1920:1080,setsar=1[v${n}]`); vl.push(`[v${n}]`); n++;
  if (a0 != null && !clipsOff) {
    args.push('-ss', String(a0), '-t', String(p.len), '-i', join(cap, p.seg, 'song.wav'));
    aud.push(`[${n}:a]aresample=48000,afade=t=in:d=0.02,afade=t=out:st=${p.len - 0.06}:d=0.06,adelay=${Math.round(p.at * 1000)}:all=1,${clipFx}[a${n}]`); n++;
  }
}
// The voiceover lines sit on top, a little louder than the music.
for (const [name, at] of cine.vo || []) {
  args.push('-i', join(cap, 'vo', name + '.wav'));
  aud.push(`[${n}:a]aresample=48000,highpass=f=90,equalizer=f=160:t=q:w=1.2:g=5,acompressor=threshold=0.1:ratio=4,aecho=0.8:0.55:70|140:0.22|0.12,aformat=channel_layouts=stereo,adelay=${Math.round(at * 1000)}:all=1,volume=1.6[a${n}]`); n++;
}
args.push('-i', join(cap, 'score.wav'));
aud.push(`[${n}:a]aresample=48000,volume=1.1[a${n}]`); const labels = aud.map(s => s.match(/\[(a\d+)\]$/)[1]); n++;
const L = cine.length;
fv.push(`${vl.join('')}concat=n=${pieces.length}:v=1:a=0,` +
  // The grade: gentle S-curve and colour, a vignette, fine moving grain, then letterbox bars (a cut with
  // "letterbox": false keeps the full frame, so gameplay takes keep their score and combo).
  `eq=contrast=1.07:saturation=1.12,vignette=PI/5,noise=alls=3:allf=t,${cine.letterbox === false ? '' : 'crop=1920:804,pad=1920:1080:0:138:black,'}format=yuv420p[vout]`);
aud.push(`${labels.map(l => `[${l}]`).join('')}amix=inputs=${labels.length}:normalize=0:dropout_transition=0,atrim=duration=${L},alimiter=limit=0.89,afade=t=out:st=${L - 1.5}:d=1.5[aout]`);
args.push('-filter_complex', [...fv, ...aud].join(';'), '-map', '[vout]', '-map', '[aout]', '-t', String(L),
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '21', '-maxrate', '14M', '-bufsize', '28M', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', outFile);
execFileSync('ffmpeg', args, { stdio: 'inherit' });
console.log(`${outFile}: ${L} s`);
