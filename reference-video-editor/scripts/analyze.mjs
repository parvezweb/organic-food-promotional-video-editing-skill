// node analyze.mjs <file-or-folder> --out <dir> [--every seconds]
// For every clip: facts, shot changes, pauses, loudness and contact sheets. Sources are only read.
import fs from 'node:fs';
import path from 'node:path';
import { ff, probe, walk, args, tc, keyOf, VIDEO, IMAGE, AUDIO } from './lib.mjs';

const o = args(), src = o._[0], out = o.out;
if (!src || !out) { console.error('usage: analyze.mjs <file|folder> --out <dir> [--every seconds]'); process.exit(1); }
fs.mkdirSync(out, { recursive: true });
const base = fs.statSync(src).isFile() ? path.dirname(src) : src;
const all = [], md = ['# Footage analysis', ''];

for (const f of walk(src)) {
  const rel = path.relative(base, f);
  if (IMAGE.test(f)) { all.push({ file: path.resolve(f), image: true }); md.push(`- image: ${rel}`); continue; }
  if (!VIDEO.test(f) && !AUDIO.test(f)) { md.push(`- other file, read it yourself: ${rel}`); continue; }
  const p = probe(f), key = keyOf(f, base);
  console.error('analysing', rel);
  if (p.hasAudio) {
    const e = ff(['-i', f, '-vn', '-af', 'silencedetect=n=-35dB:d=0.35,ebur128', '-f', 'null', '-'], { allowFail: true }).stderr;
    p.lufs = +([...e.matchAll(/I:\s+(-?[\d.]+) LUFS/g)].pop()?.[1] ?? NaN);
    const a = [...e.matchAll(/silence_start: (-?[\d.]+)/g)].map(m => Math.max(0, +m[1]));
    const b = [...e.matchAll(/silence_end: ([\d.]+)/g)].map(m => +m[1]);
    p.pauses = a.map((x, i) => [+x.toFixed(2), +(b[i] ?? p.duration).toFixed(2)]);
  }
  p.sheets = [];
  if (p.width) {
    // One low-resolution decode feeds shot detection and the sheets, which keeps 4K sources affordable.
    const small = path.join(out, key + '.small.mp4');
    ff(['-hwaccel', 'auto', '-i', f, '-an', '-vf', "scale=-2:'min(480,ih)',format=yuv420p", '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '24', small]);
    p.cuts = [...ff(['-i', small, '-vf', "select='gt(scene,0.2)',metadata=print:file=-", '-f', 'null', '-']).stdout.matchAll(/pts_time:([\d.]+)/g)].map(m => +(+m[1]).toFixed(2));
    const every = +(o.every || Math.max(0.5, Math.min(4, p.duration / 60)).toFixed(2)), per = 40;
    p.every = every;
    for (let i = 0; i * every < p.duration; i += per) {
      const sh = path.join(out, `${key}.sheet${String(i / per + 1).padStart(2, '0')}.jpg`);
      // Cells read left to right, top to bottom: cell k is at (first + k * every) seconds.
      ff(['-ss', String(i * every), '-t', String(per * every), '-i', small, '-vf',
        `select='isnan(prev_selected_t)+gte(t-prev_selected_t,${every}-0.001)',scale=-2:300,tile=10x4:padding=4:color=red`,
        '-frames:v', '1', '-fps_mode', 'vfr', '-q:v', '3', sh], { allowFail: true });
      if (fs.existsSync(sh)) p.sheets.push({ file: path.resolve(sh), first: +(i * every).toFixed(2) });
    }
    fs.rmSync(small);
  }
  p.file = path.resolve(f);
  all.push(p);
  md.push('', `## ${rel}`, `${tc(p.duration)} | ${p.width ? `${p.width}x${p.height} @ ${p.fps} ${p.codec}${p.hdr ? ' HDR' : ''}` : 'audio only'} | audio: ${p.hasAudio ? p.lufs + ' LUFS' : 'none'}`);
  if (p.cuts) md.push(`- shot changes (${p.cuts.length}): ${p.cuts.map(tc).join(', ') || 'none'}`);
  if (p.pauses) md.push(`- pauses (${p.pauses.length}): ${p.pauses.map(x => `${tc(x[0])}-${tc(x[1])}`).join(', ') || 'none'}`);
  for (const s of p.sheets) md.push(`- sheet: ${s.file} (first cell ${tc(s.first)}, then every ${p.every} s)`);
}
fs.writeFileSync(path.join(out, 'analysis.json'), JSON.stringify(all, null, 1));
fs.writeFileSync(path.join(out, 'analysis.md'), md.join('\n') + '\n');
console.log(path.resolve(out, 'analysis.md'));
