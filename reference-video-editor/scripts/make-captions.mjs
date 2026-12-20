// node make-captions.mjs project.json [--fixes fixes.json] [--transcripts transcripts]
// Fills project.json "captions" from the transcripts of each segment's source, with spelling fixed.
// fixes.json (all optional):
//   { "fix":   { "heard word": "right word" },          one word -> one word (from the script / brand)
//     "split": { "heard word": ["word one", "word two"] }, one heard word -> several caption words
//     "join":  [["হোল্ড", "সেল", "হোলসেল"]],             two heard words in a row -> one word
//     "drop":  ["word"],                                  words never shown
//     "hl":    ["word"],                                  keywords that get the accent box
//     "maxWords": 6 }                                     words per caption (2 lines)
// Captions are grouped by voiced stretch, so a caption never runs across a pause. Read the printout and
// fix any line that still differs from what was actually said, directly in project.json.
import fs from 'node:fs';
import path from 'node:path';
import { args } from './lib.mjs';

const o = args(), pf = path.resolve(o._[0] || 'project.json'), root = path.dirname(pf);
const P = JSON.parse(fs.readFileSync(pf, 'utf8'));
// Bangla letters like য় can be stored two ways; compare everything in one form (NFC) or fixes silently miss.
const nfc = v => typeof v === 'string' ? v.normalize('NFC') : Array.isArray(v) ? v.map(nfc) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k.normalize('NFC'), nfc(x)])) : v;
const F = nfc(o.fixes ? JSON.parse(fs.readFileSync(path.resolve(o.fixes), 'utf8')) : {});
const fix = F.fix || {}, split = F.split || {}, join = F.join || [], drop = new Set(F.drop || []), hl = new Set(F.hl || []);
const max = F.maxWords || 6, tdir = path.resolve(root, o.transcripts || 'transcripts');
const abs = p => path.isAbsolute(p) ? p : path.resolve(root, p);
const cache = {};
const tr = src => {
  const base = path.basename(abs(src)).replace(/\.([^.]+)$/, '_$1');
  const f = [base, base.replace(/_([^_]+)$/, (m, e) => '_' + e.toUpperCase()), base.replace(/_([^_]+)$/, (m, e) => '_' + e.toLowerCase())]
    .map(n => path.join(tdir, n + '.json')).find(fs.existsSync);
  if (!f) throw new Error(`no transcript for ${src} in ${tdir} (run transcribe.mjs first)`);
  const j = cache[f] ||= JSON.parse(fs.readFileSync(f, 'utf8'));
  return j.segments || j;
};

const caps = [];
for (const s of P.segments) {
  const segs = tr(s.src);
  const words = segs.flatMap(x => x.words || []).map(w => ({ ...w, w: w.w.normalize('NFC') })).filter(w => w.t >= s.in - .05 && w.t < s.out - .05);
  const out = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i], j = join.find(([a, b]) => a === w.w && words[i + 1]?.w === b);
    if (j) { out.push({ w: j[2], t: w.t }); i++; continue; }
    if (drop.has(w.w)) continue;
    if (split[w.w]) { split[w.w].forEach((x, k) => out.push({ w: x, t: w.t + k * .3 })); continue; }
    out.push({ w: fix[w.w] ?? w.w, t: w.t });
  }
  out.forEach(w => { if (hl.has(w.w)) w.hl = true; });
  const vo = segs.flatMap(x => x.voiced || [[x.start, x.end]]), part = t => vo.findIndex(([a, b]) => t >= a - .02 && t < b);
  const groups = []; let g = [];
  for (const w of out) { if (g.length >= max || (g.length >= 3 && part(w.t) !== part(g.at(-1).t))) { groups.push(g); g = []; } g.push(w); }
  if (g.length) groups.push(g);
  for (let k = groups.length - 1; k > 0; k--) if (groups[k].length < 2 && groups[k - 1].length + groups[k].length <= max + 1) { groups[k - 1].push(...groups[k]); groups.splice(k, 1); }
  groups.forEach((g, k) => {
    const next = groups[k + 1], half = Math.ceil(g.length / 2);
    const lines = g.length > 3 ? [g.slice(0, half), g.slice(half)] : [g];
    caps.push({ seg: s.id, start: +(g[0].t - .05).toFixed(2), end: +(next ? next[0].t - .06 : s.out - .02).toFixed(2),
      lines: lines.map(l => l.map(({ w, t, hl }) => hl ? { w, t: +t.toFixed(2), hl } : { w, t: +t.toFixed(2) })) });
  });
}
P.captions = caps;
fs.writeFileSync(pf, JSON.stringify(P, null, 1));
console.log(caps.length, 'captions written to', pf);
for (const c of caps) console.log(c.seg, c.start, c.lines.map(l => l.map(w => w.hl ? `[${w.w}]` : w.w).join(' ')).join(' / '));
