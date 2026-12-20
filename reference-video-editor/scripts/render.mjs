// node render.mjs project.json --out file.mp4 [--draft] [--from s --to s] [--check]
// Builds the edit described by project.json (see references/project-format.md). Sources are only read.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { once } from 'node:events';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { ff, run, probe, args, spawn, findChrome, CACHE, IMAGE } from './lib.mjs';

const o = args(), pf = path.resolve(o._[0] || 'project.json'), root = path.dirname(pf);
const here = path.dirname(fileURLToPath(import.meta.url));
const P = JSON.parse(fs.readFileSync(pf, 'utf8'));
const problems = [], warn = [];
const abs = p => p && (path.isAbsolute(p) ? p : path.resolve(root, p));
const isObj = x => x && typeof x === 'object' && !Array.isArray(x);
const merge = (a, b) => { const r = { ...a }; for (const k in b) r[k] = isObj(b[k]) ? merge(isObj(a?.[k]) ? a[k] : {}, b[k]) : b[k]; return r; };

// ---------- style: defaults < preset < project ----------
let S = {
  caption: { size: 66, line: 108, bottom: 1700, color: '#fff', dim: 'rgba(255,255,255,.55)', accent: '#f7941d', accentText: '#fff' },
  label: { size: 78, bottom: 1690, color: '#fff', accent: '#f7941d', look: 'box' },
  card: { size: 62, bottom: 1660, bg: '#f7941d', color: '#fff', cps: 45 },
  hook: { top: 330, size: 92, bg: '#f7941d', color: '#fff', bg2: '#fff', color2: '#111' },
};
const addStyle = (s, dir) => {
  s = structuredClone(s);
  for (const k of ['logo', 'bar', 'outro']) if (s[k]?.src) s[k].src = path.resolve(dir, s[k].src);
  if (s.font) s.font = path.resolve(dir, s.font);
  S = merge(S, s);
};
if (P.preset) { const d = path.join(here, '..', 'presets', P.preset); addStyle(JSON.parse(fs.readFileSync(path.join(d, 'style.json'), 'utf8')), d); }
addStyle(P.style || {}, root);
S.font ||= path.join(CACHE, 'HindSiliguri-Bold.ttf');
if (!fs.existsSync(S.font)) { warn.push(`caption font not found: ${S.font} (a system font is used instead)`); S.font = null; }

const fps = P.fps || 25, [W, H] = P.size || [1080, 1920], [w, h] = o.draft ? [540, 960] : [W, H];
if (Math.abs(W / H - 9 / 16) > .01) problems.push('size must be 9:16');
const info = {}, inf = f => info[f] ||= IMAGE.test(f) ? { image: true, duration: 1e9 } : probe(f);

// ---------- timeline, counted in whole frames so picture, sound and captions cannot drift ----------
let cur = 0;
const segs = [...(P.segments || [])];
if (S.outro?.src && P.outro !== false) segs.push({ id: '__outro', src: S.outro.src, gain: S.outro.gain, raw: true });
if (!segs.length) problems.push('no segments');
for (const s of segs) {
  s.src = abs(s.src); s.speed ||= 1; s.in ??= 0;
  if (!s.src || !fs.existsSync(s.src)) { problems.push(`segment ${s.id}: file not found ${s.src}`); s.f0 = s.f1 = cur; continue; }
  s.out ??= inf(s.src).duration;
  if (s.out > inf(s.src).duration + .05) problems.push(`segment ${s.id}: out ${s.out} is past the end of the file (${inf(s.src).duration.toFixed(2)})`);
  const n = Math.round((s.out - s.in) / s.speed * fps);
  if (!(n >= 1)) problems.push(`segment ${s.id}: out must be after in`);
  s.f0 = cur; s.f1 = cur += Math.max(1, n || 1);
}
const byId = Object.fromEntries(segs.map(s => [s.id, s]));
if (Object.keys(byId).length !== segs.length || segs.some(s => !s.id)) problems.push('every segment needs its own id');
const total = cur, bodyEnd = (byId.__outro ? byId.__outro.f0 : total) / fps;

// With "seg", a time is in seconds of that segment's source file, so it survives changes to other cuts.
// Without it, a time is in seconds of the finished video.
const T = (x, seg) => {
  if (!seg) return x;
  const s = byId[seg];
  if (!s) { problems.push(`unknown seg "${seg}"`); return 0; }
  return s.f0 / fps + (x - s.in) / s.speed;
};
const timed = k => (P[k] || []).map(e => {
  const r = { ...e, start: T(e.start, e.seg), end: T(e.end, e.seg) }, s = byId[e.seg];
  if (s) { r.start = Math.max(r.start, s.f0 / fps); r.end = Math.min(r.end, s.f1 / fps); }
  if (k === 'captions') r.lines = e.lines.map(l => l.map(x => ({ ...x, t: x.t === undefined ? r.start : T(x.t, e.seg) })));
  if (!(r.end > r.start)) problems.push(`${k}: "${e.text || JSON.stringify(e.lines).slice(0, 60)}" is never visible (${r.start.toFixed(2)} to ${r.end.toFixed(2)})`);
  return r;
});
const O = { bodyEnd, style: { ...S, font: S.font && pathToFileURL(S.font).href } };
for (const k of ['captions', 'labels', 'cards', 'hooks', 'behind', 'flashes']) O[k] = timed(k);
for (const k of ['logo', 'bar']) if (S[k]?.src) {
  if (!fs.existsSync(S[k].src)) problems.push(`${k} not found: ${S[k].src}`);
  O.style[k] = { ...S[k], src: pathToFileURL(S[k].src).href };
}
for (const k of ['captions', 'cards']) O[k].sort((a, b) => a.start - b.start).forEach((c, i, a) => {
  if (i && a[i - 1].end > c.start + .001) {
    if (a[i - 1].end - c.start > .3) warn.push(`${k} overlap at ${c.start.toFixed(2)}s`);
    a[i - 1].end = c.start;
  }
});
for (const c of O.cards) if (O.captions.some(x => x.start < c.end - .05 && x.end > c.start + .05)) warn.push(`caption and card share the screen at ${c.start.toFixed(2)}s`);

const broll = (P.broll || []).map((b, i) => {
  const src = abs(b.src), a = Math.round(T(b.at, b.seg) * fps), r = { ...b, src, in: b.in || 0, speed: b.speed || 1 };
  if (!src || !fs.existsSync(src)) problems.push(`broll ${i}: file not found ${src}`);
  else if (r.in + b.dur * r.speed > inf(src).duration + .05) problems.push(`broll ${i}: runs past the end of ${path.basename(src)}`);
  r.f0 = Math.max(0, a); r.f1 = Math.min(Math.round(bodyEnd * fps), a + Math.round(b.dur * fps));
  if (r.f1 <= r.f0) problems.push(`broll ${i}: has no length on the timeline`);
  return r;
}).sort((a, b) => a.f0 - b.f0);
// Frame rounding leaves 1-3 frame slivers of the main shot (a flash of the wrong picture) or tiny overlaps
// where b-roll is meant to run back to back or to the end of its segment: snap those ends together.
const edges = [...new Set(segs.flatMap(s => [s.f0, s.f1]))];
broll.forEach((b, i) => {
  const near = [broll[i + 1]?.f0, ...edges].filter(e => e !== undefined && e > b.f0 + 2 && Math.abs(e - b.f1) <= 3);
  if (near.length) b.f1 = near.reduce((x, e) => Math.abs(e - b.f1) < Math.abs(x - b.f1) ? e : x);
});
broll.forEach((b, i) => { if (i && broll[i - 1].f1 > b.f0) problems.push(`broll overlaps at ${(b.f0 / fps).toFixed(2)}s`); });

const music = P.music?.src && { ...P.music, src: abs(P.music.src) };
const voice = P.voice?.src && { ...P.voice, src: abs(P.voice.src) };
// An effect timed a little before its segment (a whoosh lead-in on the first shot) starts at 0 instead of failing.
const sfx = (P.sfx || []).map(x => ({ ...x, src: abs(x.src), at: Math.max(0, T(x.at, x.seg)) }));
for (const x of [music, voice, ...sfx]) if (x && !fs.existsSync(x.src)) problems.push(`audio not found: ${x.src}`);

// ---------- picture pieces: the main track with b-roll cut in over it ----------
const pieces = [];
for (const s of segs) {
  let f = s.f0;
  for (const b of broll) if (b.f1 > f && b.f0 < s.f1) {
    if (b.f0 > f) pieces.push({ s, a: f, b: b.f0 });
    const e = Math.min(b.f1, s.f1);
    pieces.push({ s: b, a: Math.max(f, b.f0), b: e });
    f = e;
  }
  if (f < s.f1) pieces.push({ s, a: f, b: s.f1 });
}
for (const p of pieces) if (p.b - p.a < 5) warn.push(`very short shot (${p.b - p.a} frames) at ${(p.a / fps).toFixed(2)}s`);

const fmt = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
console.log(`length ${fmt(total / fps)}, ${pieces.length} shots, ${O.captions.length} captions`);
for (const s of segs) console.log(`  ${fmt(s.f0 / fps)} ${s.id}  ${path.basename(s.src || '?')} ${(+s.in).toFixed(2)}-${(+(s.out ?? 0)).toFixed(2)}`);
const report = () => {
  for (const x of warn.splice(0)) console.log('WARN ', x);
  for (const x of problems) console.log('ERROR', x);
  if (problems.length) process.exit(1);
};
report();

// ---------- browser that draws captions and graphics ----------
async function browser() {
  const exe = findChrome();
  if (!exe) throw new Error('Chrome or Edge not found');
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'rve-'));
  const c = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  process.on('exit', () => c.kill());
  const url = await new Promise((ok, no) => {
    let b = '';
    c.stderr.on('data', d => { b += d; const m = b.match(/ws:\/\/\S+/); if (m) ok(m[0]); });
    c.on('exit', () => no(new Error('browser exited early\n' + b)));
    setTimeout(() => no(new Error('browser did not start')), 30000).unref();
  });
  const host = url.match(/ws:\/\/([^/]+)/)[1];
  const tab = (await (await fetch(`http://${host}/json`)).json()).find(x => x.type === 'page');
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await once(ws, 'open');
  let id = 0; const wait = new Map();
  ws.onmessage = m => { const d = JSON.parse(m.data), p = wait.get(d.id); if (p) { wait.delete(d.id); d.error ? p[1](new Error(d.error.message)) : p[0](d.result); } };
  ws.onclose = () => { for (const p of wait.values()) p[1](new Error('browser closed')); };
  const send = (method, params = {}) => new Promise((ok, no) => { wait.set(++id, [ok, no]); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async expression => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error('overlay: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
  };
  await send('Emulation.setDeviceMetricsOverride', { width: 1080, height: 1920, deviceScaleFactor: w / 1080, mobile: false });
  await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  await send('Page.navigate', { url: pathToFileURL(path.join(here, 'overlay.html')).href });
  for (let i = 0; i < 200 && !(await ev('typeof init==="function"').catch(() => false)); i++) await new Promise(r => setTimeout(r, 50));
  await ev(`init(${JSON.stringify(O)})`);
  return { send, ev, async close() {
    const gone = once(c, 'exit');
    send('Browser.close').catch(() => {});
    await gone;
    try { fs.rmSync(prof, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
  } };
}
const B = await browser();
for (const e of [...O.captions, ...O.labels, ...O.cards, ...O.hooks]) {
  await B.ev(`draw(${(e.start + e.end) / 2})`);
  for (const x of await B.ev('overflow()')) if (!problems.some(p => p.endsWith(x))) problems.push(`text too wide at ${e.start.toFixed(2)}s: ${x}`);
}
if (problems.length || o.check) { await B.close(); report(); console.log('project is valid'); process.exit(0); }

const out = path.resolve(o.out || 'out.mp4');
if ([...segs, ...broll].some(s => path.resolve(s.src) === out)) { await B.close(); throw new Error('--out would overwrite a source file'); }
const tmp = path.join(root, '.render-cache', o.draft ? 'draft' : `${w}x${h}`);
fs.mkdirSync(tmp, { recursive: true }); fs.mkdirSync(path.dirname(out), { recursive: true });

// ---------- picture ----------
const enc = o.draft ? ['-preset', 'ultrafast', '-crf', '26'] : ['-preset', 'veryfast', '-crf', '14'];
function piece({ s, a, b }) {
  const n = b - a, off = a - s.f0, len = s.f1 - s.f0, i = inf(s.src), ss = i.image ? 0 : s.in + off / fps * s.speed;
  const id = [s.src, fs.statSync(s.src).mtimeMs, ss, n, s.zoom ? [off, len] : 0, s.speed, s.crop, s.zoom, s.fit, s.bg, s.grade ?? P.grade, s.raw, s.flip, s.rotate, w, h, fps, enc, 'v4'];
  const f = path.join(tmp, crypto.createHash('sha1').update(JSON.stringify(id)).digest('hex').slice(0, 16) + '.mp4');
  if (fs.existsSync(f)) return f; // unchanged shots are not rendered again
  const c = { x: .5, y: .5, scale: 1, ...s.crop }, v = [];
  if (i.hdr) v.push('zscale=t=linear:npl=100,format=gbrpf32le,tonemap=hable:desat=0,zscale=p=bt709:t=bt709:m=bt709:r=tv,format=yuv420p');
  v.push(`setpts=(PTS-STARTPTS)/${s.speed}`, `fps=${fps}`);
  if (s.rotate) v.push({ 90: 'transpose=1', '-90': 'transpose=2', 270: 'transpose=2', 180: 'hflip,vflip' }[s.rotate]);
  if (s.flip) v.push('hflip');
  if (s.fit === 'contain' && s.bg && s.bg !== 'blur') v.push(`scale=${w}:${h}:force_original_aspect_ratio=decrease:force_divisible_by=2`, `pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:${s.bg}`);
  else if (s.fit === 'contain') v.push(`split[p][q];[p]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},boxblur=${Math.round(w / 40)}:2,eq=brightness=-0.08[r];[q]scale=${w}:${h}:force_original_aspect_ratio=decrease:force_divisible_by=2[u];[r][u]overlay=(W-w)/2:(H-h)/2`);
  else v.push(`scale=w=${Math.round(w * c.scale / 2) * 2}:h=${Math.round(h * c.scale / 2) * 2}:force_original_aspect_ratio=increase:flags=lanczos`, `crop=${w}:${h}:(iw-ow)*${c.x}:(ih-oh)*${c.y}`);
  const g = s.raw ? '' : s.grade ?? P.grade ?? '';
  if (g) v.push(g);
  if (s.zoom) { // perspective interpolates between pixels, so slow zooms do not shake
    const [z0, z1] = s.zoom, Z = `(${z0}+(${z1 - z0})*min(1\\,(on+${off})/${Math.max(1, len - 1)}))`;
    const lo = (D, k) => `(${D}-${D}/${Z})*${k}`, hi = (D, k) => `${lo(D, k)}+${D}/${Z}`;
    v.push(`perspective=x0='${lo('W', c.x)}':y0='${lo('H', c.y)}':x1='${hi('W', c.x)}':y1='${lo('H', c.y)}':x2='${lo('W', c.x)}':y2='${hi('H', c.y)}':x3='${hi('W', c.x)}':y3='${hi('H', c.y)}':interpolation=cubic:sense=source:eval=frame`);
  }
  v.push('tpad=stop_mode=clone:stop=5', 'setsar=1', 'format=yuv420p');
  const input = i.image ? ['-loop', '1', '-framerate', String(fps), '-t', String(n / fps + 1)]
    : ['-hwaccel', 'auto', '-ss', ss.toFixed(4), '-t', (n / fps * s.speed + .5).toFixed(4)];
  ff([...input, '-i', s.src, '-filter_complex', `[0:v]${v.join(',')}[v]`, '-map', '[v]', '-an', '-frames:v', String(n),
    '-c:v', 'libx264', ...enc, '-g', String(fps), '-video_track_timescale', '12800',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', f + '.part.mp4']);
  fs.renameSync(f + '.part.mp4', f);
  return f;
}
const list = (f, x) => { fs.writeFileSync(f, x.map(p => `file '${p.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n')); return f; };
const vids = pieces.map((p, i) => { const f = piece(p); if ((i + 1) % 10 === 0 || i === pieces.length - 1) console.log(`picture ${i + 1}/${pieces.length}`); return f; });
const baseV = path.join(tmp, 'base.mp4');
ff(['-f', 'concat', '-safe', '0', '-i', list(path.join(tmp, 'v.txt'), vids), '-c', 'copy', baseV]);

// ---------- cut-outs: the person is lifted off the picture so big words can sit behind them ----------
// The matte is made from the finished main track itself, so it lines up with it frame for frame.
const vkey = crypto.createHash('sha1').update(JSON.stringify(vids.map(f => path.basename(f)))).digest('hex').slice(0, 10);
const fronts = O.behind.filter(b => b.cutout !== false).map(b => {
  const a = Math.round(b.start * fps), n = Math.round(b.end * fps) - a;
  const matte = path.join(tmp, `matte-${vkey}-${a}-${n}.webm`);
  if (!fs.existsSync(matte)) {
    const span = matte.replace('.webm', '.mp4'), mw = Math.min(w, 720), mh = Math.round(mw * h / w / 2) * 2;
    ff(['-ss', String(a / fps), '-i', baseV, '-frames:v', String(n), '-vf', `scale=${mw}:${mh}`, '-an', '-c:v', 'libx264', '-crf', '14', span]);
    console.log(`cutting the person out at ${(a / fps).toFixed(2)}s (${n} frames, about ${Math.ceil(n * 1.5 / 60)} min)`);
    run(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['--yes', 'hyperframes', 'remove-background', path.basename(span), '-o', path.basename(matte) + '.part.webm'], { shell: process.platform === 'win32', cwd: path.dirname(span) }); // names without spaces: the Windows shell splits paths
    fs.renameSync(matte + '.part.webm', matte); fs.rmSync(span);
  }
  return { a, n, matte };
});

// ---------- sound ----------
const speech = P.voiceFilter ?? 'highpass=f=80,afftdn=nr=8:nf=-45,acompressor=threshold=-20dB:ratio=2.5:attack=8:release=120:makeup=2';
const clips = segs.map((s, i) => {
  const f = path.join(tmp, `a${i}.wav`), n = Math.round((s.f1 - s.f0) / fps * 48000), d = n / 48000;
  const on = s.audio !== false && (s.raw || !voice) && inf(s.src).hasAudio, af = [];
  if (on && !s.raw && speech) af.push(speech);
  if (on) af.push(`atempo=${s.speed}`, `volume=${s.gain || 0}dB`);
  // Tiny fades stop clicks where two takes meet.
  af.push('aresample=48000', 'aformat=sample_fmts=s16:channel_layouts=stereo', 'apad', `atrim=end_sample=${n}`, 'afade=t=in:d=0.012', `afade=t=out:st=${Math.max(0, d - .02).toFixed(4)}:d=0.02`);
  ff([...(on ? ['-ss', String(s.in), '-t', String(s.out - s.in + .1), '-i', s.src] : ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo']), '-vn', '-af', af.join(','), f]);
  return f;
});
const voiceW = path.join(tmp, 'voice.wav'), mixW = path.join(tmp, 'mix.wav'), dur = total / fps;
ff(['-f', 'concat', '-safe', '0', '-i', list(path.join(tmp, 'a.txt'), clips), '-c', 'copy', voiceW]);
{
  const stereo = 'aformat=sample_rates=48000:channel_layouts=stereo', inp = ['-i', voiceW], fc = [], mix = [];
  let k = 1, main = '[0:a]';
  if (voice) {
    inp.push('-i', voice.src);
    fc.push(`[${k++}:a]${stereo},${speech ? speech + ',' : ''}adelay=${Math.round((voice.at || 0) * 1000)}:all=1,volume=${voice.gain || 0}dB[vo]`, '[0:a][vo]amix=inputs=2:normalize=0:duration=first[m0]');
    main = '[m0]';
  }
  if (music) { // ducked under the voice
    inp.push('-stream_loop', '-1', '-ss', String(music.in || 0), '-i', music.src);
    fc.push(`${main}asplit=2[m][key]`,
      `[${k++}:a]${stereo},atrim=end=${bodyEnd},volume=${music.gain ?? -20}dB,afade=t=in:d=0.4,afade=t=out:st=${Math.max(0, bodyEnd - 1)}:d=1[mu]`,
      '[mu][key]sidechaincompress=threshold=0.03:ratio=4:attack=20:release=350[md]');
    mix.push('[m]', '[md]');
  } else mix.push(main);
  sfx.forEach((x, i) => {
    inp.push('-i', x.src);
    fc.push(`[${k++}:a]${stereo},${x.dur ? `atrim=end=${x.dur},afade=t=out:st=${Math.max(0, x.dur - .3).toFixed(2)}:d=0.3,` : ""}volume=${x.gain ?? -14}dB,adelay=${Math.max(0, Math.round(x.at * 1000))}:all=1[s${i}]`);
    mix.push(`[s${i}]`);
  });
  fc.push(`${mix.join('')}${mix.length > 1 ? `amix=inputs=${mix.length}:normalize=0:duration=first` : 'anull'},atrim=end=${dur}[o]`);
  ff([...inp, '-filter_complex', fc.join(';'), '-map', '[o]', mixW]);
}
const target = P.loudness ?? -14;
const measured = +[...ff(['-i', mixW, '-af', 'ebur128', '-f', 'null', '-']).stderr.matchAll(/I:\s+(-?[\d.]+) LUFS/g)].pop()[1];
const level = measured < -60 ? 'anull' : `volume=${(target - measured).toFixed(2)}dB,aresample=192000,alimiter=limit=0.82:attack=3:release=60:level=false,aresample=48000`;

// ---------- join picture, graphics and sound ----------
const fa = Math.round((+o.from || 0) * fps), fb = Math.min(total, o.to ? Math.round(+o.to * fps) : total);
const cut = ['-ss', String(fa / fps), '-t', String((fb - fa) / fps)];
function frontGraph() {
  // base -> graphics -> the person again on top, cut out with the matte, only while words sit behind them
  const g = [], k = fronts.length, off = fa / fps;
  g.push(`[0:v]split=${k + 1}[b0]${fronts.map((_, i) => `[p${i}]`).join('')}`, '[1:v]format=rgba[g]', `[b0][g]overlay=0:0:eof_action=repeat[v0]`);
  fronts.forEach((x, i) => {
    const s0 = x.a / fps - off, s1 = s0 + x.n / fps;
    g.push(`[p${i}]trim=start=${s0.toFixed(4)}:end=${s1.toFixed(4)},setpts=PTS-STARTPTS,format=yuva420p[c${i}]`,
      `[${i + 3}:v]alphaextract,scale=${w}:${h}:flags=bicubic,boxblur=1:1[a${i}]`,
      `[c${i}][a${i}]alphamerge,setpts=PTS+${Math.max(0, s0).toFixed(4)}/TB[f${i}]`,
      `[v${i}][f${i}]overlay=0:0:eof_action=pass[v${i + 1}]`);
  });
  g.push(`[v${k}]format=yuv420p[v]`, `[2:a]${level}[a]`);
  return g.join(';');
}
const fin = spawn('ffmpeg', ['-hide_banner', '-v', 'error', '-y', ...cut, '-i', baseV,
  '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', '-', ...cut, '-i', mixW,
  ...fronts.flatMap(x => ['-c:v', 'libvpx-vp9', '-i', x.matte]),
  '-filter_complex', frontGraph(),
  '-map', '[v]', '-map', '[a]', '-frames:v', String(fb - fa), '-c:v', 'libx264',
  ...(o.draft ? ['-preset', 'ultrafast', '-crf', '26'] : ['-preset', P.x264Preset || 'medium', '-crf', String(P.crf ?? 18)]),
  '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', out + '.part.mp4'],
{ stdio: ['pipe', 'inherit', 'inherit'] });
const done = once(fin, 'exit');
let broken = false, last = null, png, drawn = 0;
fin.stdin.on('error', () => broken = true);
for (let f = fa; f < fb && !broken; f++) {
  const k = await B.ev(`draw(${f / fps})`);
  if (k !== last) { // a new picture is taken only when something on it changed
    png = Buffer.from((await B.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true })).data, 'base64');
    last = k; drawn++;
  }
  if (!fin.stdin.write(png)) await Promise.race([once(fin.stdin, 'drain').catch(() => {}), done]);
  if ((f - fa) % 250 === 249) console.log(`graphics ${f - fa + 1}/${fb - fa}`);
}
fin.stdin.end();
const [code] = await done;
await B.close();
if (code !== 0) throw new Error('final encode failed');
fs.renameSync(out + '.part.mp4', out);
console.log(`done: ${out} (${drawn} graphics pictures drawn)`);
process.exit(0);
