// node qa.mjs final.mp4 [--project project.json] [--out dir]
// Measures the finished file and makes sheets of the frames on each side of every cut.
import fs from 'node:fs';
import path from 'node:path';
import { ff, probe, args, tc } from './lib.mjs';

const o = args(), f = o._[0], out = o.out || 'qa';
if (!f) { console.error('usage: qa.mjs final.mp4 [--project project.json] [--out dir]'); process.exit(1); }
fs.mkdirSync(out, { recursive: true });
const p = probe(f), P = o.project ? JSON.parse(fs.readFileSync(o.project, 'utf8')) : {};
const e = ff(['-i', f, '-vf', 'scale=270:-2,blackdetect=d=0.08:pix_th=0.08,freezedetect=n=0.0008:d=2', '-af', 'silencedetect=n=-45dB:d=0.9,ebur128=peak=true', '-f', 'null', '-']).stderr;
const grab = r => [...e.matchAll(r)].map(m => m[1]);
const lufs = +grab(/I:\s+(-?[\d.]+) LUFS/g).pop(), peak = +grab(/Peak:\s+(-?[\d.]+|-inf) dBFS/g).pop(), want = P.loudness ?? -14;
const [W, H] = P.size || [1080, 1920];
const row = (ok, n, v) => console.log(`${ok ? 'PASS' : 'LOOK'} ${n}: ${v}`);

row(p.width === W && p.height === H, 'size', `${p.width}x${p.height} @ ${p.fps}`);
console.log(`     length ${tc(p.duration)}, ${(p.size / 1e6).toFixed(1)} MB`);
row(Math.abs(lufs - want) <= 1.2, 'loudness', `${lufs} LUFS, target ${want}`);
row(peak <= -0.8, 'peak', `${peak} dBFS`);
for (const [n, r] of [['black picture', /black_start:([\d.]+)/g], ['frozen picture over 2 s', /freeze_start: ([\d.]+)/g], ['dead air over 0.9 s', /silence_start: ([\d.]+)/g]]) {
  const x = grab(r).map(t => tc(+t)); row(!x.length, n, x.join(', ') || 'none');
}
// ---- listening by measurement: where two takes meet, sound on both sides means a word may be cut
const fps = P.fps || 25, rms = [...ff(['-i', f, '-vn', '-af', 'aformat=channel_layouts=mono,asetnsamples=960,astats=metadata=1:reset=1,ametadata=print:key=lavfi.astats.Overall.RMS_level:file=-', '-f', 'null', '-']).stdout
  .matchAll(/RMS_level=(-?[\d.]+|-inf)/g)].map(m => m[1] === '-inf' ? -120 : +m[1]); // one value per 20 ms at 48 kHz
const floor = [...rms].sort((a, b) => a - b)[Math.floor(rms.length * .1)] ?? -60, loud = floor + 18;
if (P.segments) {
  let fr = 0; const seams = [];
  for (const s of P.segments) { fr += Math.round((s.out - s.in) / (s.speed || 1) * fps); seams.push({ t: fr / fps, id: s.id }); }
  seams.pop();
  // A clean join has a short pause on both sides, so speech within 30-80 ms of it on either side
  // means a word is cut off; speech already sounding 20-60 ms into the next piece means its first syllable is clipped.
  // (The render fades the last 20 ms and first 12 ms of every piece.)
  const level = ks => Math.max(...ks.map(k => rms[k] ?? -120));
  const bad = seams.map(x => { const k = Math.floor(x.t / .02); return { ...x, end: level([k - 4, k - 3, k - 2]) > loud, start: level([k + 1, k + 2]) > loud }; }).filter(x => x.end || x.start);
  row(!bad.length, 'joins inside speech', bad.map(x => `${tc(x.t)} (${[x.end && `end of ${x.id} cut while speaking`, x.start && 'next piece starts mid-sound'].filter(Boolean).join(', ')})`).join('; ') || `none of ${seams.length}`);
  if (bad.length) console.log('     listen there, and move the in or out point into a pause');
}
const clipped = +(ff(['-i', f, '-vn', '-af', 'volumedetect', '-f', 'null', '-']).stderr.match(/histogram_0db:\s*(\d+)/)?.[1] ?? 0);
row(clipped === 0, 'samples at full scale (distortion)', clipped);
console.log(`     background level about ${floor.toFixed(0)} dB, speech about ${(rms.filter(x => x > loud).reduce((a, b) => a + b, 0) / Math.max(1, rms.filter(x => x > loud).length)).toFixed(0)} dB`);
ff(['-i', f, '-vn', '-lavfi', 'showspectrumpic=s=1600x360:legend=1:stop=12000:color=intensity', path.join(out, 'sound-spectrum.png')]);
console.log('     sound-spectrum.png: speech shows as bands under 4 kHz; hum is a steady line, hiss a haze across the top, music steady stripes');
// The lower quarter holds captions, so it is left out when looking for cuts.
const cuts = [...ff(['-i', f, '-an', '-vf', "scale=270:-2,crop=iw:ih*0.75:0:0,select='gt(scene,0.15)',metadata=print:file=-", '-f', 'null', '-']).stdout.matchAll(/pts_time:([\d.]+)/g)].map(m => +m[1]);
console.log(`     cuts seen: ${cuts.map(tc).join(', ') || 'none'}`);
const frames = [...new Set(cuts.flatMap(c => [Math.round(c * p.fps) - 1, Math.round(c * p.fps) + 2]))];
for (const x of fs.readdirSync(out)) if (/^(cuts|seconds)-\d+\.jpg$/.test(x)) fs.rmSync(path.join(out, x));
const tile = 'scale=200:-2,tile=10x4:padding=3:color=red';
// One sheet per 40 frames: a single select over a long video's many cuts is too long for ffmpeg.
for (let i = 0; i < frames.length; i += 40) ff(['-i', f, '-an', '-vf', `select='${frames.slice(i, i + 40).map(n => `eq(n\\,${n})`).join('+')}',${tile}`, '-fps_mode', 'vfr', '-frames:v', '1', '-q:v', '3', path.join(out, `cuts-${String(i / 40 + 1).padStart(2, '0')}.jpg`)]);
ff(['-i', f, '-an', '-vf', `fps=1,${tile}`, '-fps_mode', 'vfr', '-q:v', '3', path.join(out, 'seconds-%02d.jpg')]);
console.log(`     sheets in ${path.resolve(out)} - look at them, the numbers do not judge the picture`);
