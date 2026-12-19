import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export { spawn };
export const CACHE = path.join(os.homedir(), '.cache', 'reference-video-editor');
export const VIDEO = /\.(mp4|mov|mkv|mts|m2ts|avi|webm|m4v)$/i;
export const IMAGE = /\.(png|jpe?g|webp)$/i;
export const AUDIO = /\.(wav|mp3|m4a|aac|flac|ogg)$/i;

export function run(cmd, args, opt = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 28, ...opt });
  if (r.error) throw r.error;
  if (r.status !== 0 && !opt.allowFail) throw new Error(`${cmd} failed\n${args.join(' ')}\n${(r.stderr || '').slice(-2500)}`);
  return r;
}
export const ff = (args, opt) => run('ffmpeg', ['-hide_banner', '-nostats', '-y', ...args], opt);

export function probe(file) {
  const j = JSON.parse(run('ffprobe', ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', file]).stdout);
  const v = j.streams.find(s => s.codec_type === 'video' && !s.disposition?.attached_pic);
  const a = j.streams.find(s => s.codec_type === 'audio');
  const rot = Math.abs(v?.side_data_list?.find(s => s.rotation !== undefined)?.rotation ?? 0) % 180 === 90;
  const [n, d] = (v?.avg_frame_rate || '0/1').split('/').map(Number);
  return {
    file, duration: +(j.format.duration || 0), size: +j.format.size,
    width: v && (rot ? v.height : v.width), height: v && (rot ? v.width : v.height),
    fps: d ? +(n / d).toFixed(3) : 0, codec: v?.codec_name,
    hdr: ['arib-std-b67', 'smpte2084'].includes(v?.color_transfer), hasAudio: !!a,
  };
}

export function walk(p) {
  if (fs.statSync(p).isFile()) return [p];
  return fs.readdirSync(p, { withFileTypes: true }).filter(e => !/^[._]/.test(e.name))
    .flatMap(e => walk(path.join(p, e.name)))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

// Base name for the files made about a clip; unique even when two folders hold the same file name.
export const keyOf = (f, base) => (path.relative(base, f) || path.basename(f)).replace(/[^\p{L}\p{M}\p{N}]+/gu, '_');
export const tc = t => `${String(Math.floor(t / 60)).padStart(2, '0')}:${(t % 60).toFixed(2).padStart(5, '0')}`;

export function args(argv = process.argv.slice(2)) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const k = argv[i].slice(2);
      o[k] = argv[i + 1] !== undefined && !argv[i + 1].startsWith('--') ? argv[++i] : true;
    } else o._.push(argv[i]);
  }
  return o;
}

export function findChrome() {
  return [process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => p && fs.existsSync(p));
}

// A path inside an ffmpeg filter option: the Windows drive colon must be escaped.
export const fpath = p => `'${path.resolve(p).replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "'\\\\\\''")}'`;
