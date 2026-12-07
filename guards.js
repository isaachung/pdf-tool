/* Input checks for everything the window asks the main process to do. Pure functions, covered by test/guards.test.js. */
const path = require('path');

const SAVE_EXTENSIONS = ['pdf', 'zip', 'txt', 'png', 'jpg', 'jpeg'];
const MAX_BYTES = 2 * 1024 * 1024 * 1024;

/* A file name the window may suggest for saving: no folders, no control characters, known harmless extension. */
function safeSaveName(name) {
  if (typeof name !== 'string') throw new Error('Invalid file name');
  // Treat both separators as folders whatever the platform, then drop control and reserved characters.
  let base = name.split(/[\\/]/).pop().replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '').replace(/[. ]+$/, '').trim();
  const ext = path.extname(base).slice(1).toLowerCase();
  if (!base || !SAVE_EXTENSIONS.includes(ext)) throw new Error('This file type cannot be saved');
  if (base.length > 200) base = base.slice(0, 190) + '.' + ext;
  return { base, ext };
}
function toBuffer(bytes) {
  if (!(bytes instanceof Uint8Array) && !(bytes instanceof ArrayBuffer)) throw new Error('Invalid file data');
  const b = Buffer.from(bytes);
  if (!b.length || b.length > MAX_BYTES) throw new Error('Invalid file size');
  return b;
}
const isPdfBytes = b => b.length > 4 && b.subarray(0, 1024).includes('%PDF-');
function printJob(job) {
  if (!job || typeof job !== 'object') throw new Error('Invalid print job');
  const bytes = toBuffer(job.bytes);
  if (!isPdfBytes(bytes)) throw new Error('Only PDF files can be printed');
  const num = (v, lo, hi, d) => (Number.isFinite(+v) && +v >= lo && +v <= hi ? +v : d);
  return {
    bytes,
    deviceName: typeof job.deviceName === 'string' ? job.deviceName.slice(0, 260) : undefined,
    copies: Math.round(num(job.copies, 1, 999, 1)),
    widthIn: num(job.widthIn, 1, 200, 8.5),
    heightIn: num(job.heightIn, 1, 200, 11),
    collate: job.collate !== false,
    color: job.color !== false,
    duplex: job.duplex === 'long' ? 'longEdge' : job.duplex === 'short' ? 'shortEdge' : 'simplex',
    dialog: job.dialog !== false, /* straight to the printer only when the window explicitly asks */
  };
}
/* Maps a parch://app/... URL to a file inside appDir, or null when it points anywhere else. */
function resolveAppFile(appDir, url) {
  let rel;
  try { const u = new URL(url); if (u.protocol !== 'parch:' || u.host !== 'app') return null; rel = decodeURIComponent(u.pathname); } catch (e) { return null; }
  if (rel.includes('\0') || rel.includes('\\') || rel.endsWith('/')) return null;
  const file = path.normalize(path.join(appDir, rel));
  return file.startsWith(appDir + path.sep) ? file : null;
}
const isAppUrl = url => typeof url === 'string' && url.startsWith('parch://app/');
const isVersion = v => typeof v === 'string' && /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(v);

/* The window may run only its own scripts. No eval, no remote scripts, no network beyond its own files. */
const CSP = [
  "default-src 'none'", "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline'", "img-src 'self' blob: data:",
  "font-src 'self'", "worker-src 'self' blob:", "connect-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
].join('; ');

module.exports = { SAVE_EXTENSIONS, safeSaveName, toBuffer, isPdfBytes, printJob, resolveAppFile, isAppUrl, isVersion, CSP };
