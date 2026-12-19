// node transcribe.mjs <file-or-folder> --out <dir> [--lang bn] [--prompt-file script.txt] [--engine bangla|ffmpeg] [--force]
//
// bangla (default when installed): Silero finds every stretch of speech, each stretch is
//   written out separately by the Bengali.AI Whisper model through whisper-cli. Phrase start
//   and end are measured; word times inside a phrase are estimated from word length.
// ffmpeg: the general model through ffmpeg's whisper filter. Weak on Bangla; for other languages.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { ff, run, walk, args, tc, keyOf, CACHE, VIDEO, AUDIO, fpath, probe } from './lib.mjs';

const o = args(), src = o._[0], out = o.out, lang = o.lang || 'bn';
if (!src || !out) { console.error('usage: transcribe.mjs <file|folder> --out <dir> [--lang bn] [--prompt-file script.txt]'); process.exit(1); }
const bin = path.join(CACHE, 'whisper-cpp', 'Release');
const cli = path.join(bin, 'whisper-cli.exe'), vadExe = path.join(bin, 'whisper-vad-speech-segments.exe');
const vad = path.join(CACHE, 'ggml-silero-v5.1.2.bin');
const bnModel = path.join(CACHE, 'ggml-bengaliai-whisper-medium-q5_0.bin'), generalModel = path.join(CACHE, 'ggml-large-v3-turbo-q5_0.bin');
const engine = o.engine || (lang === 'bn' && [cli, vadExe, vad, bnModel].every(f => fs.existsSync(f)) ? 'bangla' : 'ffmpeg');
const model = o.model || (engine === 'bangla' ? bnModel : generalModel);
if (!fs.existsSync(model)) { console.error(`speech model missing: ${model}\nShow the user what doctor.mjs lists; run doctor.mjs --install once they agree.`); process.exit(2); }
const threads = String(o.threads || Math.max(2, os.cpus().length));
// A prompt of words from the script nudges spelling of names and products; whisper keeps only its last ~220 tokens.
const prompt = o['prompt-file'] ? fs.readFileSync(o['prompt-file'], 'utf8').replace(/\s+/g, ' ').trim().slice(-400) : '';
fs.mkdirSync(out, { recursive: true });
const base = fs.statSync(src).isFile() ? path.dirname(src) : src;

const words = (start, end, text) => {
  const w = text.split(/\s+/).filter(Boolean), total = w.reduce((a, x) => a + x.length + 1, 0);
  let c = 0;
  return w.map(x => { const t = start + (end - start) * c / total; c += x.length + 1; return { w: x, t: +t.toFixed(2) }; });
};

function bangla(f, work) {
  const wav = path.join(work, 'all.wav');
  ff(['-i', f, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', wav]);
  // Short silences split phrases; 10 s cap keeps each piece inside what the model was trained on.
  const v = run(vadExe, ['-vm', vad, '-f', wav, '-t', threads, '--vad-min-silence-duration-ms', '220', '--vad-speech-pad-ms', '60', '--vad-max-speech-duration-s', '10']).stdout + '';
  let spans = [...v.matchAll(/start = ([\d.]+), end = ([\d.]+)/g)].map(m => [+m[1] / 100, +m[2] / 100]).filter(([a, b]) => b - a >= 0.3);
  // The model drops words at the end of pieces much over 8 s, and the VAD cap does not always hold,
  // so long pieces are split again at their quietest 20 ms between 3 and 7.5 s in.
  if (spans.some(([a, b]) => b - a > 8.5)) {
    const rms = [...ff(['-i', wav, '-af', 'asetnsamples=320,astats=metadata=1:reset=1,ametadata=print:key=lavfi.astats.Overall.RMS_level:file=-', '-f', 'null', '-']).stdout
      .matchAll(/RMS_level=(-?[\d.]+|-inf)/g)].map(m => m[1] === '-inf' ? -200 : +m[1]);
    spans = spans.flatMap(([a, b]) => {
      const r = [];
      while (b - a > 8.5) {
        let best = Math.round((a + 6) / .02);
        for (let k = Math.round((a + 3) / .02); k <= Math.round((a + 7.5) / .02); k++) if ((rms[k] ?? 0) < (rms[best] ?? 0)) best = k;
        r.push([a, best * .02 + .01]); a = best * .02 + .01;
      }
      return [...r, [a, b]];
    });
  }
  // Whisper spends the same time on any piece up to 30 s, so neighbouring stretches are joined into
  // pieces of up to 8 s. (Shrinking whisper's audio context instead made it repeat itself.)
  const pieces = [];
  for (const s of spans) { const p = pieces.at(-1); if (p && s[1] - p.start <= 8) { p.end = s[1]; p.voiced.push(s); } else pieces.push({ start: s[0], end: s[1], voiced: [s] }); }
  const files = pieces.map((x, i) => {
    const p = path.join(work, `p${String(i).padStart(4, '0')}.wav`);
    ff(['-ss', x.start.toFixed(3), '-t', (x.end - x.start).toFixed(3), '-i', wav, '-c:a', 'pcm_s16le', p]);
    return p;
  });
  for (let i = 0; i < files.length; i += 40) { // one model load per batch
    console.error(`  pieces ${i + 1}-${Math.min(files.length, i + 40)} of ${files.length}`);
    const a = ['-m', model, '-l', lang, '-t', threads, '-bs', '1', '-bo', '1', '-np', '-nt', '-oj'];
    if (prompt) a.push('--prompt', prompt);
    run(cli, [...a, ...files.slice(i, i + 40).flatMap(x => ['-f', x])]);
  }
  return pieces.map((x, i) => {
    const j = files[i] + '.json';
    const text = fs.existsSync(j) ? JSON.parse(fs.readFileSync(j, 'utf8')).transcription.map(s => s.text).join(' ').replace(/\s+/g, ' ').trim() : '';
    // Word times are spread over the voiced stretches only, so pauses inside a piece are skipped.
    const voicedLen = x.voiced.reduce((a, [p, q]) => a + q - p, 0);
    const at = frac => { let left = frac * voicedLen; for (const [p, q] of x.voiced) { if (left <= q - p) return p + left; left -= q - p; } return x.end; };
    const w = words(0, 1, text).map(y => ({ w: y.w, t: +at(y.t).toFixed(2) }));
    return { start: +x.start.toFixed(2), end: +x.end.toFixed(2), text, words: w, voiced: x.voiced.map(([p, q]) => [+p.toFixed(2), +q.toFixed(2)]) };
  }).filter(s => s.text);
}

function general(f, work) {
  const raw = path.join(work, 'raw.jsonl');
  ff(['-i', f, '-vn', '-af', `aresample=16000,aformat=channel_layouts=mono,whisper=model=${fpath(model)}:language=${lang}:use_gpu=false:format=json:destination=${fpath(raw)}:queue=29`, '-f', 'null', '-']);
  return fs.readFileSync(raw, 'utf8').split('\n').map(l => l.match(/"start":(\d+),"end":(\d+),"text":"(.*)"\}/)).filter(Boolean) // ffmpeg does not escape quotes in the text
    .map(m => { const start = +m[1] / 1000, end = +m[2] / 1000, text = m[3].trim(); return { start, end, text, words: words(start, end, text) }; });
}

for (const f of walk(src).filter(f => VIDEO.test(f) || AUDIO.test(f))) {
  const p = probe(f);
  if (!p.hasAudio) continue;
  const key = keyOf(f, base), js = path.join(out, key + '.json');
  if (fs.existsSync(js) && !o.force) { console.log('already done:', js); continue; }
  console.error(`transcribing ${path.basename(f)} (${p.duration.toFixed(0)} s) with the ${engine} engine`);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'rve-tr-')), t0 = Date.now();
  try {
    const segments = engine === 'bangla' ? bangla(f, work) : general(f, work);
    fs.writeFileSync(js, JSON.stringify({ file: path.resolve(f), language: lang, engine, segments }, null, 1));
    fs.writeFileSync(path.join(out, key + '.txt'), segments.map(s => `[${tc(s.start)} - ${tc(s.end)}] ${s.text}`).join('\n') + '\n');
    console.log(`${js} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  } finally { fs.rmSync(work, { recursive: true, force: true }); }
}
