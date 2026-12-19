// node doctor.mjs            -> report what is present and missing. Downloads nothing.
// node doctor.mjs --install  -> download the missing files. Run only after the user has agreed.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { run, CACHE, args, findChrome } from './lib.mjs';

const FILES = [
  { name: 'ggml-bengaliai-whisper-medium-q5_0.bin', bytes: 539257671, sha256: '2c64c7f1e2c8f2417ed1fe5b78c7238933c00a2cdc2ef33e7087a95475256605', why: 'Bangla speech to text (Bengali.AI model, Apache 2.0)', url: 'https://huggingface.co/winshades/bengaliai-whisper-medium-ggml/resolve/main/ggml-bengaliai-whisper-medium-q5_0.bin' },
  { name: 'whisper-cpp/Release/whisper-cli.exe', zip: 'whisper-bin-x64.zip', bytes: 9168428, sha256: 'ecca07b277d943e9b9f4712856a144b857271a6b333104e511e1988e80db582b', why: 'whisper.cpp b5907 for Windows: runs the Bangla model and finds speech', url: 'https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-x64.zip' },
  { name: 'ggml-silero-v5.1.2.bin', bytes: 885098, sha256: '29940d98d42b91fbd05ce489f3ecf7c72f0a42f027e4875919a28fb4c04ea2cf', why: 'finds where speech is', url: 'https://huggingface.co/ggml-org/whisper-vad/resolve/main/ggml-silero-v5.1.2.bin' },
  { name: 'HindSiliguri-Bold.ttf', bytes: 287660, why: 'Bangla caption font (OFL licence)', url: 'https://github.com/google/fonts/raw/main/ofl/hindsiliguri/HindSiliguri-Bold.ttf' },
  { name: 'ggml-large-v3-turbo-q5_0.bin', bytes: 574041195, sha256: '394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2', optional: true, why: 'optional: speech to text for languages other than Bangla', url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo-q5_0.bin' },
];
const sha = f => new Promise(ok => { const h = crypto.createHash('sha256'); fs.createReadStream(f).on('data', d => h.update(d)).on('end', () => ok(h.digest('hex'))); });
const o = args();
const out = (c, a, x) => { try { return run(c, a, x).stdout; } catch { return ''; } };
const row = (ok, n, d) => console.log(`${ok ? 'OK     ' : 'MISSING'} ${n} - ${d}`);

row(+process.versions.node.split('.')[0] >= 22, 'Node 22+', process.version);
const version = out('ffmpeg', ['-version']).split('\n')[0];
row(version, 'ffmpeg', version || 'winget install Gyan.FFmpeg');
row(/ whisper /.test(out('ffmpeg', ['-hide_banner', '-filters'])), 'ffmpeg whisper filter', 'needs a full build of ffmpeg 8 or newer');
row(findChrome(), 'Chrome or Edge', findChrome() || 'needed to draw captions');
const npx = out(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['--version'], { shell: process.platform === 'win32' }).trim();
row(npx, 'npx (HyperFrames cut-out)', npx ? `npx ${npx}; the first cut-out downloads HyperFrames and its model through npm (about 200 MB, once)` : 'comes with Node');
if (process.platform !== 'win32') console.log('NOTE    Bangla transcription is set up for Windows (whisper-cli.exe). On macOS: brew install whisper-cpp, then link whisper-cli into ' + CACHE + '/whisper-cpp/Release/whisper-cli.exe');

for (const f of FILES) {
  const p = path.join(CACHE, f.name);
  const good = () => fs.existsSync(p) && (f.zip || fs.statSync(p).size === f.bytes);
  if (!good() && o.install && (!f.optional || o.all)) {
    fs.mkdirSync(path.dirname(p), { recursive: true });
    const dl = path.join(CACHE, (f.zip || f.name) + '.part');
    console.log(`downloading ${f.zip || f.name} (${(f.bytes / 1e6).toFixed(1)} MB) ...`);
    const r = await fetch(f.url);
    if (!r.ok) throw new Error(`${f.url}: HTTP ${r.status}`);
    await pipeline(Readable.fromWeb(r.body), fs.createWriteStream(dl));
    const got = fs.statSync(dl).size;
    if (got !== f.bytes || (f.sha256 && await sha(dl) !== f.sha256)) { fs.rmSync(dl); throw new Error(`${f.name}: the download does not match the known file (size or checksum). Not installed.`); }
    if (f.zip) { const d = path.join(CACHE, 'whisper-cpp'); fs.mkdirSync(d, { recursive: true }); run('tar', ['-xf', dl, '-C', d]); fs.rmSync(dl); }
    else fs.renameSync(dl, p);
  }
  row(good() || f.optional, f.name, `${(f.bytes / 1e6).toFixed(1)} MB, ${f.why}${good() ? '' : (f.optional ? ' (not installed; --install --all adds it)' : '\n        ' + f.url)}`);
}
console.log(`These files belong in ${CACHE}`);
