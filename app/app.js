/* Parch core: helpers, tools, home and generic tool page. */
'use strict';
const F = window.F = {};
const { PDFDocument, StandardFonts, rgb, degrees, PDFName, PDFNumber, PDFRawStream } = PDFLib;
pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js';

/* ---------- dom helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const k in attrs || {}) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(c));
  return el;
}
const ICONS = {
  merge: 'M8 4H5v16h3M16 4h3v16h-3M9 12h6M12 9l3 3-3 3',
  split: 'M12 3v18M5 7l-2 5 2 5M19 7l2 5-2 5M8 12H3M21 12h-5',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  rotate: 'M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
  extract: 'M6 3h9l4 4v6M6 3v18h6M15 3v4h4M14 18h7M18 15l3 3-3 3',
  compress: 'M4 9h16M4 15h16M12 3v4M10 5l2 2 2-2M12 21v-4M10 19l2-2 2 2',
  image: 'M4 5h16v14H4zM4 15l4-4 4 4 3-3 5 5M15 9.5h.01',
  toimg: 'M6 3h9l4 4v14H6zM15 3v4h4M8 17l3-3 2 2 2-2 2 3',
  text: 'M5 6h14M5 10h14M5 14h9M5 18h11',
  drop: 'M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11z',
  hash: 'M9 4 7 20M17 4l-2 16M4 9h17M3 15h17',
  crop: 'M7 3v14h14M3 7h14v14',
  lock: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3',
  unlock: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 5.7-1.3',
  tag: 'M4 4h8l8 8-8 8-8-8zM8.5 8.5h.01',
  form: 'M5 4h14v16H5zM8 9h8M8 13h8M8 17h4',
  pen: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
  sign: 'M3 17c3-6 5-9 7-9s0 8 2 8 2-4 4-4 1 3 5 3M3 21h18',
  redact: 'M4 6h16M4 18h10M4 10h16v4H4z',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  scan: 'M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M7 9h10M7 12h10M7 15h6',
  gray: 'M12 3a9 9 0 1 0 0 18zM12 3a9 9 0 0 1 0 18',
  up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6', x: 'M6 6l12 12M18 6 6 18',
  back: 'M19 12H5M11 6l-6 6 6 6', check: 'M5 12l5 5 9-10', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
  dl: 'M12 4v11M7 11l5 5 5-5M5 20h14', file: 'M6 3h9l4 4v14H6zM15 3v4h4',
  rl: 'M4 11a8 8 0 1 1 2.3 5.7M4 5v6h6', copy: 'M9 9h11v11H9zM5 15V4h11',
  left: 'M15 6l-6 6 6 6', right: 'M9 6l6 6-6 6', side: 'M4 5h16v14H4zM9 5v14', undo: 'M9 7H4v5M4 7c3-3 8-4 12-2s5 7 3 11',
  cursor: 'M5 3l14 8-6 2-2 6z', type: 'M5 6V4h14v2M12 4v16M9 20h6', square: 'M5 5h14v14H5z', hl: 'M4 20h16M7 16l8-10 4 3-8 10H7z', erase: 'M4 16l9-10 7 6-6 8H8zM10 20h10',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-3.5-3.5', fit: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  flip: 'M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7',
};
function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('class', 'i'); s.setAttribute('viewBox', '0 0 24 24');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', ICONS[name] || ICONS.file); s.append(p); return s;
}
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 3200); }
const fmtSize = n => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB' : (n / 1048576).toFixed(n < 10485760 ? 2 : 1) + ' MB';
const stem = n => n.replace(/\.[^.]+$/, '');
const pad = (n, w) => String(n).padStart(w, '0');
const tick = () => new Promise(r => setTimeout(r));
const isPdf = f => /\.pdf$/i.test(f.name) || f.type === 'application/pdf';
/* Raster images only. SVG is excluded because it can carry scripts and external references. */
const isImg = f => /^image\/(png|jpe?g|webp|gif|bmp)$/i.test(f.type) || (!f.type && /\.(png|jpe?g|webp|gif|bmp)$/i.test(f.name));
const hexRgb = hx => { const n = parseInt(hx.slice(1), 16); return rgb((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255); };

/* ---------- files ---------- */
async function readFiles(list) {
  const out = [];
  for (const f of list) out.push({ name: f.name, type: f.type || '', bytes: new Uint8Array(await f.arrayBuffer()) });
  return out;
}
function pick({ accept, multiple }) {
  return new Promise(res => {
    const p = $('#picker'); p.value = ''; p.accept = accept || ''; p.multiple = !!multiple;
    p.onchange = async () => res(await readFiles(p.files)); p.click();
  });
}
const desk = window.parchDesktop || null;
let dl = null;
try { window.claude?.use?.('downloads').then(d => { dl = d; }, () => {}); } catch (e) {}
async function saveFile(name, data) {
  const blob = data instanceof Blob ? data : new Blob([data]);
  if (desk) {
    try { const where = await desk.save({ name, bytes: new Uint8Array(await blob.arrayBuffer()) }); if (where) toast('Saved to ' + where); }
    catch (e) { toast('Could not save the file: ' + e.message); }
    return;
  }
  if (dl) {
    try { await dl.save({ filename: name, data: blob }); toast('Saved ' + name); }
    catch (e) {
      if (e && e.code === 'declined') return;
      toast(e && e.code === 'rate_limited' ? 'One download at a time. Try again in a moment.' : 'This view cannot save files. Open Parch in a browser tab.');
    }
    return;
  }
  const a = h('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
class UserError extends Error {}
/* A loaded PDF still holds its old object streams and cross-reference streams as loose objects. They are no
   longer used, but they would be written back out with stale copies of anything a tool removes or changes
   (metadata, form values, encryption data). Drop them so the saved file holds only the current objects. */
function purgeStale(doc) {
  const N = PDFName.of, latin = new TextDecoder('latin1');
  for (const [ref, ob] of doc.context.enumerateIndirectObjects()) {
    if (ob instanceof PDFRawStream) { const t = ob.dict.get(N('Type')); if (t === N('ObjStm') || t === N('XRef')) doc.context.delete(ref); }
    else if (ob instanceof PDFLib.PDFInvalidObject && ob.data && /\/Type\s*\/(XRef|ObjStm)/.test(latin.decode(ob.data.subarray(0, 2048)))) doc.context.delete(ref);
  }
  return doc;
}
async function loadDoc(file, extra) {
  try { return purgeStale(await PDFDocument.load(file.bytes, { updateMetadata: false, ...extra })); }
  catch (e) {
    if (/encrypt|password/i.test(e.message)) throw new UserError(`"${file.name}" is password-protected. Run it through Unlock first.`);
    throw new UserError(`"${file.name}" could not be read as a PDF.`);
  }
}
async function openJs(file, password) {
  try { return await pdfjsLib.getDocument({ data: file.bytes.slice(), password, isEvalSupported: false }).promise; }
  catch (e) {
    if (e && e.name === 'PasswordException') throw new UserError(`"${file.name}" is password-protected. Run it through Unlock first.`);
    throw new UserError(`"${file.name}" could not be opened.`);
  }
}
const MAX_PIXELS = 50e6, MAX_SIDE = 16000, MAX_TILES = 400;
async function renderPage(pdf, n, scale, rot) {
  const page = await pdf.getPage(n), opt = s => (rot == null ? { scale: s } : { scale: s, rotation: rot });
  /* A hostile or simply huge page must not ask for an unbounded bitmap. The scale actually used is on canvas._scale. */
  let vp = page.getViewport(opt(scale));
  if (!(vp.width > 0 && vp.height > 0)) throw new UserError('This PDF has a page with no usable size.');
  const over = Math.max(vp.width * vp.height / MAX_PIXELS, (Math.max(vp.width, vp.height) / MAX_SIDE) ** 2);
  if (over > 1) { scale /= Math.sqrt(over); vp = page.getViewport(opt(scale)); }
  const c = document.createElement('canvas'); c._scale = scale; c.width = Math.max(1, Math.round(vp.width)); c.height = Math.max(1, Math.round(vp.height));
  const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  return c;
}
const canvasBlob = (c, type, q) => new Promise(r => c.toBlob(r, type, q));
const blobBytes = async b => new Uint8Array(await b.arrayBuffer());
function parseRanges(str, total) {
  const out = [];
  for (const part of String(str).split(/[,;\s]+/).filter(Boolean)) {
    const m = part.match(/^(\d*)\s*-\s*(\d*)$/);
    let a, b;
    if (m) { a = m[1] ? +m[1] : 1; b = m[2] ? +m[2] : total; }
    else if (/^\d+$/.test(part)) a = b = +part;
    else throw new UserError(`"${part}" is not a page or range. Use a format like 1-3, 5, 8-.`);
    if (a < 1 || b > total || a > b) throw new UserError(`"${part}" is outside this document (${total} pages).`);
    out.push([a - 1, b - 1]);
  }
  if (!out.length) throw new UserError('Enter the pages to use, like 1-3, 5.');
  return out;
}
const flat = rs => rs.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i));
async function subset(src, idx) {
  const out = await PDFDocument.create();
  (await out.copyPages(src, idx)).forEach(p => out.addPage(p));
  return out.save();
}
/* Map visual page coordinates (points, origin top-left, as displayed) to PDF user space. */
function geom(page) {
  const b = page.getCropBox(), R = ((page.getRotation().angle % 360) + 360) % 360;
  const W = R % 180 ? b.height : b.width, H = R % 180 ? b.width : b.height;
  const pt = (x, y) => R === 0 ? { x: b.x + x, y: b.y + b.height - y } : R === 90 ? { x: b.x + y, y: b.y + x }
    : R === 180 ? { x: b.x + b.width - x, y: b.y + y } : { x: b.x + b.width - y, y: b.y + b.height - x };
  return { W, H, R, pt };
}
/* Paper sizes in inches. Covers office, ANSI and architectural sheets. */
const PAPERS = [['letter', 'Letter', 8.5, 11], ['legal', 'Legal', 8.5, 14], ['ledger', 'Ledger / Tabloid', 11, 17],
  ['archA', 'ARCH A', 9, 12], ['archB', 'ARCH B', 12, 18], ['archC', 'ARCH C', 18, 24], ['archD', 'ARCH D', 24, 36], ['archE1', 'ARCH E1', 30, 42], ['archE', 'ARCH E', 36, 48],
  ['ansiC', 'ANSI C', 17, 22], ['ansiD', 'ANSI D', 22, 34], ['ansiE', 'ANSI E', 34, 44],
  ['a4', 'A4', 8.268, 11.693], ['a3', 'A3', 11.693, 16.535], ['a2', 'A2', 16.535, 23.386], ['a1', 'A1', 23.386, 33.110], ['a0', 'A0', 33.110, 46.811]];
const paperOpts = () => PAPERS.map(([id, n, w, hh]) => [id, /^a\d$/.test(id) ? `${n} · ${Math.round(w * 25.4)} × ${Math.round(hh * 25.4)} mm` : `${n} · ${w} × ${hh} in`]);
const paperPt = id => { const p = PAPERS.find(x => x[0] === id); return [p[2] * 72, p[3] * 72]; };
function sizeLabel(wPt, hPt) {
  const a = Math.min(wPt, hPt), b = Math.max(wPt, hPt), m = PAPERS.find(p => Math.abs(p[2] * 72 - a) < 3 && Math.abs(p[3] * 72 - b) < 3), r = n => +(n / 72).toFixed(2);
  return `${r(wPt)} × ${r(hPt)} in` + (m ? ` · ${m[1]}` : '');
}
/* Print and resize layout. planSheets works out, for every output sheet, which source pages go where; drawSheets draws them.
   o: { paper: [w, h] in points or null to keep each page's own size, mode: fit | actual | shrink | custom | tile | multi,
        scale: percent for custom, orient: auto | portrait | landscape, nup: pages per sheet for multi, margin: points }.
   A place is { i: source page, x, y: bottom-left of the page as seen on the sheet, s: scale }. */
const NUP = { 2: [1, 2], 4: [2, 2], 6: [2, 3], 9: [3, 3], 16: [4, 4] };
function planSheets(src, idx, o) {
  const mode = o.mode || 'actual', orient = o.orient || 'auto', m = Math.max(0, +o.margin || 0), sheets = [];
  const dims = i => { const g = geom(src.getPage(i)); if (!(g.W > 0 && g.H > 0 && g.W <= 2e5 && g.H <= 2e5)) throw new UserError(`Page ${i + 1} has an unusable size.`); return g; };
  const turn = (W, H, land) => ((W > H) !== land && W !== H ? [H, W] : [W, H]);
  if (mode === 'multi') {
    if (!idx.length) return sheets;
    const n = NUP[o.nup] ? +o.nup : 2, g0 = dims(idx[0]), [pw, ph] = o.paper || [g0.W, g0.H], gap = 9;
    const lay = land => { const [W, H] = turn(pw, ph, land); let [c, r] = NUP[n]; if (W > H) [c, r] = [r, c]; const cw = (W - 2 * m - gap * (c - 1)) / c, ch = (H - 2 * m - gap * (r - 1)) / r; return { W, H, c, r, cw, ch, s: Math.min(cw / g0.W, ch / g0.H) }; };
    const P = lay(false), L = lay(true), G = orient === 'portrait' ? P : orient === 'landscape' ? L : (L.s > P.s ? L : P);
    if (!(G.cw > 4 && G.ch > 4)) throw new UserError('The margins leave no room on this sheet.');
    for (let k = 0; k < idx.length; k += n) {
      const sh = { W: G.W, H: G.H, places: [] };
      idx.slice(k, k + n).forEach((i, j) => { const g = dims(i), s = Math.min(G.cw / g.W, G.ch / g.H), col = j % G.c, row = Math.floor(j / G.c);
        sh.places.push({ i, s, x: m + col * (G.cw + gap) + (G.cw - g.W * s) / 2, y: G.H - m - (row + 1) * G.ch - row * gap + (G.ch - g.H * s) / 2 }); });
      sheets.push(sh);
    }
    return sheets;
  }
  for (const i of idx) {
    const g = dims(i); let [W, H] = o.paper || [g.W, g.H];
    [W, H] = turn(W, H, orient === 'auto' ? g.W > g.H : orient === 'landscape');
    if (mode === 'tile') {
      const cols = Math.ceil(g.W / W - .01), rows = Math.ceil(g.H / H - .01);
      if (cols * rows > MAX_TILES) throw new UserError(`Page ${i + 1} would need ${cols * rows} sheets at this size. Choose a larger sheet, or Fit.`);
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) sheets.push({ W, H, places: [{ i, s: 1, x: -c * W, y: H + r * H - g.H }] });
      continue;
    }
    const aw = W - 2 * m, ah = H - 2 * m; if (!(aw > 4 && ah > 4)) throw new UserError('The margins leave no room on this sheet.');
    const fit = Math.min(aw / g.W, ah / g.H), pct = Math.min(1000, Math.max(1, +o.scale || 100)) / 100;
    const s = mode === 'fit' ? fit : mode === 'shrink' ? Math.min(1, fit) : mode === 'custom' ? pct : 1;
    sheets.push({ W, H, places: [{ i, s, x: (W - g.W * s) / 2, y: (H - g.H * s) / 2 }] });
  }
  return sheets;
}
async function drawSheets(src, sheets) {
  const out = await PDFDocument.create(), cache = new Map();
  for (const sh of sheets) {
    const pg = out.addPage([sh.W, sh.H]);
    for (const pl of sh.places) {
      const p = src.getPage(pl.i), g = geom(p), b = p.getCropBox();
      if (!p.node.Contents()) continue; /* blank page */
      let emb = cache.get(pl.i);
      if (emb === undefined) { try { emb = await out.embedPage(p, { left: b.x, bottom: b.y, right: b.x + b.width, top: b.y + b.height }); } catch (e) { emb = null; } cache.set(pl.i, emb); }
      if (!emb) continue;
      const s = pl.s, w = b.width * s, hh = b.height * s, at = g.R === 0 ? [pl.x, pl.y] : g.R === 90 ? [pl.x, pl.y + w] : g.R === 180 ? [pl.x + w, pl.y + hh] : [pl.x + hh, pl.y];
      pg.drawPage(emb, { x: at[0], y: at[1], xScale: s, yScale: s, rotate: degrees(-g.R) });
    }
  }
  return out;
}
const layoutPages = (src, idx, o) => drawSheets(src, planSheets(src, idx, o));
/* store-only zip */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u) { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function zip(files) {
  const enc = new TextEncoder(), parts = [], central = []; let off = 0;
  for (const f of files) {
    const nm = enc.encode(f.name), crc = crc32(f.bytes), n = f.bytes.length;
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x800, true); lh.setUint32(14, crc, true);
    lh.setUint32(18, n, true); lh.setUint32(22, n, true); lh.setUint16(26, nm.length, true);
    parts.push(lh.buffer, nm, f.bytes);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x800, true); ch.setUint32(16, crc, true);
    ch.setUint32(20, n, true); ch.setUint32(24, n, true); ch.setUint16(28, nm.length, true); ch.setUint32(42, off, true);
    central.push(ch.buffer, nm); off += 30 + nm.length + n;
  }
  const csize = central.reduce((s, p) => s + p.byteLength, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, csize, true); end.setUint32(16, off, true);
  return new Blob([...parts, ...central, end.buffer], { type: 'application/zip' });
}
async function imageToEmbeddable(file) {
  if (/png$/i.test(file.type) || /\.png$/i.test(file.name)) return { kind: 'png', bytes: file.bytes };
  if (/jpe?g$/i.test(file.type) || /\.jpe?g$/i.test(file.name)) return { kind: 'jpg', bytes: file.bytes };
  const bm = await createImageBitmap(new Blob([file.bytes], { type: file.type }));
  const c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; c.getContext('2d').drawImage(bm, 0, 0);
  return { kind: 'png', bytes: await blobBytes(await canvasBlob(c, 'image/png')) };
}
async function embedImage(doc, file) {
  const e = await imageToEmbeddable(file);
  try { return e.kind === 'png' ? await doc.embedPng(e.bytes) : await doc.embedJpg(e.bytes); }
  catch (x) { throw new UserError(`"${file.name}" is not a readable image.`); }
}
async function rasterize(file, { dpi, quality, gray }, progress) {
  const pdf = await openJs(file), out = await PDFDocument.create();
  for (let n = 1; n <= pdf.numPages; n++) {
    progress(n / pdf.numPages, `Rendering page ${n} of ${pdf.numPages}`);
    let c = await renderPage(pdf, n, dpi / 72);
    if (gray) { const g = document.createElement('canvas'); g.width = c.width; g.height = c.height; const x = g.getContext('2d'); x.filter = 'grayscale(1)'; x.drawImage(c, 0, 0); g._scale = c._scale; c = g; }
    const img = await out.embedJpg(await blobBytes(await canvasBlob(c, 'image/jpeg', quality)));
    const w = c.width / c._scale, hh = c.height / c._scale;
    out.addPage([w, hh]).drawImage(img, { x: 0, y: 0, width: w, height: hh });
    c.width = c.height = 0;
  }
  pdf.destroy();
  return out.save();
}
async function recompressImages(doc, maxSide, q, progress) {
  const N = PDFName.of, ctx = doc.context, all = ctx.enumerateIndirectObjects();
  let changed = 0;
  for (let i = 0; i < all.length; i++) {
    const [ref, obj] = all[i];
    if (!(obj instanceof PDFRawStream) || obj.dict.get(N('Subtype')) !== N('Image')) continue;
    const d = obj.dict;
    if (d.has(N('ImageMask')) || d.has(N('Mask')) || d.has(N('Decode')) || obj.contents.length < 20000) continue;
    try {
      let f = d.lookup(N('Filter')); if (f && f.size && f.size() === 1) f = f.lookup(0);
      const bpc = d.lookup(N('BitsPerComponent')), cs = d.lookup(N('ColorSpace'));
      if (!bpc || bpc.asNumber() !== 8) continue;
      const w = d.lookup(N('Width')).asNumber(), hh = d.lookup(N('Height')).asNumber();
      if (!(w > 0 && hh > 0) || w * hh > MAX_PIXELS) continue; /* oversized or malformed image: leave it alone */
      let comps = cs === N('DeviceRGB') ? 3 : cs === N('DeviceGray') ? 1 : 0;
      if (!comps && cs && cs.lookup && cs.lookup(0) === N('ICCBased')) { const n = cs.lookup(1).dict.lookup(N('N')); comps = n ? n.asNumber() : 0; }
      if (comps !== 1 && comps !== 3) continue;
      let src;
      if (f === N('DCTDecode')) src = await createImageBitmap(new Blob([obj.contents], { type: 'image/jpeg' }));
      else if (f === N('FlateDecode') && !d.has(N('DecodeParms')) && (cs === N('DeviceRGB') || cs === N('DeviceGray'))) {
        const raw = PDFLib.decodePDFRawStream(obj).decode();
        if (raw.length < w * hh * comps) continue;
        const id = new ImageData(w, hh), px = id.data;
        for (let p = 0, j = 0; p < w * hh; p++, j += 4) { if (comps === 3) { px[j] = raw[p * 3]; px[j + 1] = raw[p * 3 + 1]; px[j + 2] = raw[p * 3 + 2]; } else px[j] = px[j + 1] = px[j + 2] = raw[p]; px[j + 3] = 255; }
        src = document.createElement('canvas'); src.width = w; src.height = hh; src.getContext('2d').putImageData(id, 0, 0);
      } else continue;
      const s = Math.min(1, maxSide / Math.max(src.width, src.height));
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(src.width * s)); c.height = Math.max(1, Math.round(src.height * s));
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height);
      const nb = await blobBytes(await canvasBlob(c, 'image/jpeg', q));
      if (nb.length < obj.contents.length * 0.85) {
        d.set(N('Filter'), N('DCTDecode')); d.delete(N('DecodeParms')); d.set(N('Width'), PDFNumber.of(c.width)); d.set(N('Height'), PDFNumber.of(c.height));
        d.set(N('ColorSpace'), N('DeviceRGB')); d.set(N('BitsPerComponent'), PDFNumber.of(8)); d.set(N('Length'), PDFNumber.of(nb.length));
        ctx.assign(ref, PDFRawStream.of(d, nb)); changed++;
      }
    } catch (e) { /* leave this image untouched */ }
    if (i % 20 === 0) { progress(i / all.length, 'Recompressing images'); await tick(); }
  }
  return changed;
}
async function pdfText(file, progress) {
  const pdf = await openJs(file), pages = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    progress && progress(n / pdf.numPages, `Reading page ${n} of ${pdf.numPages}`);
    const tc = await (await pdf.getPage(n)).getTextContent();
    pages.push(tc.items.map(it => it.str + (it.hasEOL ? '\n' : '')).join(''));
  }
  pdf.destroy(); return pages;
}
function stampText(page, font, text, vx, vy, size, color, opacity, angle) {
  // (vx, vy) is the visual centre of the text.
  const g = geom(page), tw = font.widthOfTextAtSize(text, size), th = size * 0.7, a = (angle || 0) * Math.PI / 180;
  const ox = vx - (tw / 2 * Math.cos(a) - th / 2 * Math.sin(a)), oy = vy + (tw / 2 * Math.sin(a) + th / 2 * Math.cos(a));
  const p = g.pt(ox, oy);
  page.drawText(text, { x: p.x, y: p.y, size, font, color, opacity, rotate: degrees(g.R + (angle || 0)) });
}
const latin = fn => { try { return fn(); } catch (e) { if (/WinAnsi|encode/i.test(e.message)) throw new UserError('That text has characters the built-in font cannot draw. Use Latin letters, digits and common punctuation.'); throw e; } };

/* ---------- tool catalogue ---------- */
const PDF = '.pdf,application/pdf', IMG = 'image/png,image/jpeg,image/webp,image/gif,.png,.jpg,.jpeg,.webp,.gif';
const pdfOut = (file, suffix, bytes) => ({ name: `${stem(file.name)}-${suffix}.pdf`, bytes });
const TOOLS = F.TOOLS = [
  { id: 'merge', cat: 'Organize', icon: 'merge', name: 'Merge', desc: 'Join PDFs and images into one file.', accept: PDF + ',' + IMG, multiple: true, min: 2, cta: 'Merge files',
    lede: 'Add files, put them in order, and get one PDF. Images become pages.',
    async run({ files, progress }) {
      const out = await PDFDocument.create();
      for (let i = 0; i < files.length; i++) {
        progress(i / files.length, 'Adding ' + files[i].name);
        if (isPdf(files[i])) { const s = await loadDoc(files[i]); (await out.copyPages(s, s.getPageIndices())).forEach(p => out.addPage(p)); }
        else { const im = await embedImage(out, files[i]); out.addPage([im.width * .75, im.height * .75]).drawImage(im, { x: 0, y: 0, width: im.width * .75, height: im.height * .75 }); }
        await tick();
      }
      return [{ name: 'merged.pdf', bytes: await out.save() }];
    } },
  { id: 'split', cat: 'Organize', icon: 'split', name: 'Split', desc: 'Break one PDF into several.', accept: PDF, cta: 'Split PDF',
    lede: 'Cut a document by page ranges, into equal chunks, or one file per page.',
    fields: [
      { id: 'mode', type: 'seg', label: 'Split by', def: 'ranges', options: [['ranges', 'Ranges'], ['every', 'Every N pages'], ['each', 'Each page']] },
      { id: 'ranges', type: 'text', label: 'Ranges', def: '1-2, 3-', hint: 'Each range becomes its own file. Leave an end open (3-) to run to the last page.', showIf: o => o.mode === 'ranges' },
      { id: 'n', type: 'number', label: 'Pages per file', def: 2, min: 1, showIf: o => o.mode === 'every' },
    ],
    async run({ files: [f], o, progress }) {
      const src = await loadDoc(f), total = src.getPageCount();
      let groups;
      if (o.mode === 'ranges') groups = parseRanges(o.ranges, total);
      else { const n = o.mode === 'each' ? 1 : Math.max(1, Math.floor(+o.n || 1)); groups = []; for (let a = 0; a < total; a += n) groups.push([a, Math.min(total, a + n) - 1]); }
      const outs = [];
      for (let i = 0; i < groups.length; i++) {
        const [a, b] = groups[i]; progress(i / groups.length, `Writing part ${i + 1} of ${groups.length}`);
        outs.push({ name: `${stem(f.name)}-p${a + 1}${b > a ? '-' + (b + 1) : ''}.pdf`, bytes: await subset(src, flat([[a, b]])) }); await tick();
      }
      return outs;
    } },
  { id: 'organize', cat: 'Organize', icon: 'grid', name: 'Organize pages', desc: 'Reorder, rotate, duplicate and delete pages visually.', accept: PDF, multiple: true, view: 'organize' },
  { id: 'extract', cat: 'Organize', icon: 'extract', name: 'Extract pages', desc: 'Keep only the pages you choose.', accept: PDF, cta: 'Extract pages',
    lede: 'Pull chosen pages into a new PDF, in the order you list them.',
    fields: [{ id: 'ranges', type: 'text', label: 'Pages to keep', def: '1', hint: 'For example 1-3, 7, 10-' }],
    async run({ files: [f], o }) { const s = await loadDoc(f); return [pdfOut(f, 'extract', await subset(s, flat(parseRanges(o.ranges, s.getPageCount()))))]; } },
  { id: 'remove-pages', cat: 'Organize', icon: 'trash', name: 'Remove pages', desc: 'Delete pages from a PDF.', accept: PDF, cta: 'Remove pages',
    lede: 'Drop the pages you do not need. Everything else stays untouched.',
    fields: [{ id: 'ranges', type: 'text', label: 'Pages to remove', def: '1', hint: 'For example 2, 5-6' }],
    async run({ files: [f], o }) {
      const s = await loadDoc(f), gone = new Set(flat(parseRanges(o.ranges, s.getPageCount()))), keep = s.getPageIndices().filter(i => !gone.has(i));
      if (!keep.length) throw new UserError('That would remove every page.');
      return [pdfOut(f, 'trimmed', await subset(s, keep))];
    } },
  { id: 'rotate', cat: 'Organize', icon: 'rotate', name: 'Rotate', desc: 'Turn pages 90° or 180°.', accept: PDF, multiple: true, cta: 'Rotate',
    lede: 'Fix sideways scans. Rotate every page or only some.',
    fields: [
      { id: 'deg', type: 'seg', label: 'Direction', def: '90', options: [['270', 'Left 90°'], ['90', 'Right 90°'], ['180', '180°']] },
      { id: 'ranges', type: 'text', label: 'Pages', def: '', hint: 'Leave blank to rotate every page.' },
    ],
    async run({ files, o }) {
      const outs = [];
      for (const f of files) {
        const d = await loadDoc(f), ps = d.getPages(), idx = o.ranges.trim() ? flat(parseRanges(o.ranges, ps.length)) : d.getPageIndices();
        idx.forEach(i => ps[i].setRotation(degrees((ps[i].getRotation().angle + +o.deg) % 360)));
        outs.push(pdfOut(f, 'rotated', await d.save()));
      }
      return outs;
    } },

  { id: 'resize', cat: 'Organize', icon: 'fit', name: 'Resize pages', desc: 'Put pages on Letter, Ledger, ARCH D or any sheet.', accept: PDF, cta: 'Resize pages',
    lede: 'Move a document onto another sheet size. Scale a 24 × 36 drawing down to a ledger half-size set, or tile it across small sheets at full scale.',
    fields: [
      { id: 'paper', type: 'select', label: 'Sheet size', def: 'ledger', options: paperOpts() },
      { id: 'mode', type: 'seg', label: 'Scaling', def: 'fit', options: [['fit', 'Fit to sheet'], ['actual', 'Actual size'], ['tile', 'Tile']] },
      { id: 'n1', type: 'note', text: 'Fit scales each page to fill the sheet, so drawings are no longer to scale.', showIf: o => o.mode === 'fit' },
      { id: 'n2', type: 'note', text: 'Actual size keeps the scale and centres the page. Anything beyond the sheet is cut off.', showIf: o => o.mode === 'actual' },
      { id: 'n3', type: 'note', text: 'Tile keeps the scale and splits each page across as many sheets as it needs.', showIf: o => o.mode === 'tile' },
    ],
    async run({ files: [f], o }) { const s = await loadDoc(f); return [pdfOut(f, 'resized', await (await layoutPages(s, s.getPageIndices(), { paper: paperPt(o.paper), mode: o.mode })).save())]; } },
  { id: 'compress', cat: 'Optimize', icon: 'compress', name: 'Compress', desc: 'Make a PDF smaller.', accept: PDF, multiple: true, cta: 'Compress',
    lede: 'Shrink files for email and upload. The first three levels keep text sharp and selectable.',
    fields: [
      { id: 'level', type: 'seg', label: 'Level', def: 'balanced', options: [['light', 'Light'], ['balanced', 'Balanced'], ['strong', 'Strong'], ['max', 'Maximum']] },
      { id: 'n1', type: 'note', text: 'Recompresses the photos and scans inside the file. Text, vectors and links are untouched.', showIf: o => o.level !== 'max' },
      { id: 'n2', type: 'note', text: 'Maximum turns every page into a picture. Smallest result for image-heavy files, but text can no longer be selected or searched.', showIf: o => o.level === 'max' },
    ],
    async run({ files, o, progress }) {
      const P = { light: [2400, .82], balanced: [1600, .7], strong: [1000, .55] }, outs = [];
      for (const f of files) {
        let bytes;
        if (o.level === 'max') bytes = await rasterize(f, { dpi: 110, quality: .6 }, progress);
        else { const d = await loadDoc(f); await recompressImages(d, ...P[o.level], progress); bytes = await d.save({ useObjectStreams: true }); }
        if (bytes.length >= f.bytes.length) bytes = f.bytes;
        outs.push({ ...pdfOut(f, 'compressed', bytes), was: f.bytes.length });
      }
      return outs;
    } },
  { id: 'grayscale', cat: 'Optimize', icon: 'gray', name: 'Grayscale', desc: 'Convert pages to black and white.', accept: PDF, cta: 'Convert',
    lede: 'Save ink and file size by removing colour.',
    fields: [{ id: 'dpi', type: 'seg', label: 'Quality', def: '150', options: [['110', 'Screen'], ['150', 'Standard'], ['220', 'Print']] }, { id: 'n', type: 'note', text: 'Pages are rebuilt as images, so text will not be selectable afterwards.' }],
    async run({ files: [f], o, progress }) { return [pdfOut(f, 'gray', await rasterize(f, { dpi: +o.dpi, quality: .8, gray: true }, progress))]; } },

  { id: 'pdf-to-images', cat: 'Convert', icon: 'toimg', name: 'PDF to images', desc: 'Save each page as JPG or PNG.', accept: PDF, cta: 'Convert',
    lede: 'Turn pages into pictures for slides, chats and social posts.',
    fields: [
      { id: 'fmt', type: 'seg', label: 'Format', def: 'jpg', options: [['jpg', 'JPG'], ['png', 'PNG']] },
      { id: 'dpi', type: 'seg', label: 'Resolution', def: '150', options: [['96', '96 dpi'], ['150', '150 dpi'], ['300', '300 dpi']] },
      { id: 'ranges', type: 'text', label: 'Pages', def: '', hint: 'Leave blank for all pages.' },
    ],
    async run({ files: [f], o, progress }) {
      const pdf = await openJs(f), idx = o.ranges.trim() ? flat(parseRanges(o.ranges, pdf.numPages)) : Array.from({ length: pdf.numPages }, (_, i) => i), outs = [];
      for (let k = 0; k < idx.length; k++) {
        progress(k / idx.length, `Rendering page ${idx[k] + 1}`);
        const c = await renderPage(pdf, idx[k] + 1, +o.dpi / 72);
        outs.push({ name: `${stem(f.name)}-${pad(idx[k] + 1, 3)}.${o.fmt}`, bytes: await blobBytes(await canvasBlob(c, o.fmt === 'png' ? 'image/png' : 'image/jpeg', .9)) });
      }
      pdf.destroy(); return outs;
    } },
  { id: 'images-to-pdf', cat: 'Convert', icon: 'image', name: 'Images to PDF', desc: 'Turn photos and scans into a PDF.', accept: IMG, multiple: true, cta: 'Create PDF',
    lede: 'Combine JPG, PNG, WebP or GIF images into one document, one image per page.',
    fields: [
      { id: 'size', type: 'select', label: 'Page size', def: 'fit', options: [['fit', 'Match image'], ...paperOpts()] },
      { id: 'margin', type: 'seg', label: 'Margin', def: '0', options: [['0', 'None'], ['24', 'Small'], ['48', 'Large']], showIf: o => o.size !== 'fit' },
    ],
    async run({ files, o, progress }) {
      const out = await PDFDocument.create();
      for (let i = 0; i < files.length; i++) {
        progress(i / files.length, 'Adding ' + files[i].name);
        const im = await embedImage(out, files[i]);
        if (o.size === 'fit') out.addPage([im.width * .75, im.height * .75]).drawImage(im, { x: 0, y: 0, width: im.width * .75, height: im.height * .75 });
        else {
          let [w, hh] = paperPt(o.size); if (im.width > im.height) [w, hh] = [hh, w];
          const m = +o.margin, s = Math.min((w - 2 * m) / im.width, (hh - 2 * m) / im.height), iw = im.width * s, ih = im.height * s;
          out.addPage([w, hh]).drawImage(im, { x: (w - iw) / 2, y: (hh - ih) / 2, width: iw, height: ih });
        }
        await tick();
      }
      return [{ name: files.length === 1 ? stem(files[0].name) + '.pdf' : 'images.pdf', bytes: await out.save() }];
    } },
  { id: 'pdf-to-text', cat: 'Convert', icon: 'text', name: 'PDF to text', desc: 'Pull the text out of a PDF.', accept: PDF, cta: 'Extract text',
    lede: 'Get plain text you can paste anywhere. For scans without a text layer, use OCR.',
    async run({ files: [f], progress }) {
      const pages = await pdfText(f, progress), text = pages.map((t, i) => `--- Page ${i + 1} ---\n${t.trim()}`).join('\n\n');
      if (!pages.join('').trim()) throw new UserError('No text layer found. This looks like a scan, so try OCR instead.');
      return [{ name: stem(f.name) + '.txt', bytes: new TextEncoder().encode(text), text }];
    } },
  { id: 'ocr', cat: 'Convert', icon: 'scan', name: 'OCR', desc: 'Make scans searchable and read their text.', accept: PDF + ',' + IMG, cta: 'Recognize text',
    lede: 'Reads English text in scanned PDFs and photos. You get a searchable PDF and a text file.',
    fields: [{ id: 'n', type: 'note', text: 'Runs on this device. Expect a few seconds per page.' }],
    run: ctx => F.ocr(ctx) },

  { id: 'edit', cat: 'Edit', icon: 'pen', name: 'Edit & annotate', desc: 'Add text, drawings, highlights, shapes and images.', accept: PDF, view: 'edit' },
  { id: 'sign', cat: 'Edit', icon: 'sign', name: 'Sign', desc: 'Draw or type a signature and place it.', accept: PDF, view: 'edit', mode: 'sign' },
  { id: 'forms', cat: 'Edit', icon: 'form', name: 'Fill forms', desc: 'Complete fillable PDF forms.', accept: PDF, cta: 'Save form',
    lede: 'Fill in a form’s fields, then optionally lock the answers in.',
    async dynamic(files) {
      const d = await loadDoc(files[0]), fs = d.getForm().getFields(), out = [];
      for (const f of fs) {
        const id = 'f:' + f.getName(), label = f.getName();
        try {
          if (f instanceof PDFLib.PDFTextField) out.push({ id, type: f.isMultiline() ? 'textarea' : 'text', label, def: f.getText() || '' });
          else if (f instanceof PDFLib.PDFCheckBox) out.push({ id, type: 'check', label, def: f.isChecked() });
          else if (f instanceof PDFLib.PDFDropdown || f instanceof PDFLib.PDFRadioGroup || f instanceof PDFLib.PDFOptionList) {
            const sel = f instanceof PDFLib.PDFRadioGroup ? f.getSelected() : f.getSelected()[0];
            out.push({ id, type: 'select', label, def: sel || '', options: [['', '(none)'], ...f.getOptions().map(x => [x, x])] });
          }
        } catch (e) {}
      }
      if (!out.length) return [{ id: 'n', type: 'note', text: 'This PDF has no fillable fields. Use Edit & annotate to type onto the page instead.' }];
      return [...out, { id: 'flatten', type: 'check', label: 'Lock answers (flatten the form)', def: false }];
    },
    async run({ files: [f], o }) {
      const d = await loadDoc(f), form = d.getForm();
      latin(() => { for (const fl of form.getFields()) {
        const v = o['f:' + fl.getName()]; if (v === undefined) continue;
        if (fl instanceof PDFLib.PDFTextField) fl.setText(v || undefined);
        else if (fl instanceof PDFLib.PDFCheckBox) v ? fl.check() : fl.uncheck();
        else if (v) fl.select(v);
      } if (o.flatten) form.flatten(); });
      return [pdfOut(f, 'filled', await d.save())];
    } },
  { id: 'watermark', cat: 'Edit', icon: 'drop', name: 'Watermark', desc: 'Stamp text across every page.', accept: PDF, multiple: true, cta: 'Add watermark',
    lede: 'Mark documents as draft, confidential, or yours.',
    fields: [
      { id: 'text', type: 'text', label: 'Text', def: 'CONFIDENTIAL' },
      { id: 'layout', type: 'seg', label: 'Layout', def: 'center', options: [['center', 'Centered'], ['tile', 'Tiled']] },
      { id: 'size', type: 'range', label: 'Size', def: 56, min: 12, max: 140, unit: 'pt' },
      { id: 'opacity', type: 'range', label: 'Opacity', def: 18, min: 5, max: 100, unit: '%' },
      { id: 'angle', type: 'range', label: 'Angle', def: 35, min: -90, max: 90, unit: '°' },
      { id: 'color', type: 'color', label: 'Color', def: '#d93a3f' },
    ],
    async run({ files, o }) {
      if (!o.text.trim()) throw new UserError('Enter the watermark text.');
      const outs = [];
      for (const f of files) {
        const d = await loadDoc(f), font = await d.embedFont(StandardFonts.HelveticaBold), col = hexRgb(o.color), size = +o.size;
        latin(() => { for (const p of d.getPages()) {
          const g = geom(p);
          if (o.layout === 'center') stampText(p, font, o.text, g.W / 2, g.H / 2, size, col, o.opacity / 100, +o.angle);
          else { const sx = font.widthOfTextAtSize(o.text, size) + size * 2, sy = size * 4; let r = 0, count = 0;
            for (let y = sy / 2; y < g.H + sy && count < 4000; y += sy, r++) for (let x = (r % 2 ? 0 : sx / 2) - sx; x < g.W + sx && count < 4000; x += sx, count++) stampText(p, font, o.text, x, y, size, col, o.opacity / 100, +o.angle); }
        } });
        outs.push(pdfOut(f, 'watermarked', await d.save()));
      }
      return outs;
    } },
  { id: 'page-numbers', cat: 'Edit', icon: 'hash', name: 'Page numbers', desc: 'Number the pages of a PDF.', accept: PDF, cta: 'Add numbers',
    lede: 'Add numbering to headers or footers.',
    fields: [
      { id: 'pos', type: 'select', label: 'Position', def: 'bc', options: [['bc', 'Bottom center'], ['br', 'Bottom right'], ['bl', 'Bottom left'], ['tc', 'Top center'], ['tr', 'Top right'], ['tl', 'Top left']] },
      { id: 'fmt', type: 'select', label: 'Format', def: 'n', options: [['n', '1'], ['nt', '1 / 12'], ['pn', 'Page 1'], ['pnt', 'Page 1 of 12']] },
      { id: 'start', type: 'number', label: 'First number', def: 1, min: 0 },
      { id: 'skip', type: 'check', label: 'Skip the first page (cover)', def: false },
      { id: 'size', type: 'range', label: 'Size', def: 10, min: 7, max: 20, unit: 'pt' },
    ],
    async run({ files: [f], o }) {
      const d = await loadDoc(f), font = await d.embedFont(StandardFonts.Helvetica), ps = d.getPages(), size = +o.size, m = 30;
      const pages = o.skip ? ps.slice(1) : ps, total = pages.length + (+o.start) - 1;
      pages.forEach((p, i) => {
        const n = i + (+o.start), t = { n: `${n}`, nt: `${n} / ${total}`, pn: `Page ${n}`, pnt: `Page ${n} of ${total}` }[o.fmt], g = geom(p), tw = font.widthOfTextAtSize(t, size);
        const x = o.pos[1] === 'l' ? m + tw / 2 : o.pos[1] === 'r' ? g.W - m - tw / 2 : g.W / 2, y = o.pos[0] === 't' ? m : g.H - m;
        stampText(p, font, t, x, y, size, rgb(.2, .2, .22), 1, 0);
      });
      return [pdfOut(f, 'numbered', await d.save())];
    } },
  { id: 'crop', cat: 'Edit', icon: 'crop', name: 'Crop', desc: 'Trim the margins of every page.', accept: PDF, cta: 'Crop pages',
    lede: 'Cut white space or scanner borders from all four sides.',
    fields: [...['Top', 'Right', 'Bottom', 'Left'].map(s => ({ id: s.toLowerCase(), type: 'number', label: s + ' (mm)', def: 10, min: 0 })), { id: 'n', type: 'note', text: 'Cropping hides the trimmed area. The content is still inside the file, so use Redact for anything confidential.' }],
    async run({ files: [f], o }) {
      const d = await loadDoc(f), k = 72 / 25.4;
      for (const p of d.getPages()) {
        const g = geom(p), a = g.pt(+o.left * k, +o.top * k), b = g.pt(g.W - o.right * k, g.H - o.bottom * k);
        const w = Math.abs(a.x - b.x), hh = Math.abs(a.y - b.y);
        if (g.W - (+o.left + +o.right) * k < 20 || g.H - (+o.top + +o.bottom) * k < 20) throw new UserError('Those margins are larger than the page.');
        p.setCropBox(Math.min(a.x, b.x), Math.min(a.y, b.y), w, hh);
      }
      return [pdfOut(f, 'cropped', await d.save())];
    } },
  { id: 'redact', cat: 'Edit', icon: 'redact', name: 'Redact', desc: 'Black out sensitive content for good.', accept: PDF, view: 'edit', mode: 'redact' },
  { id: 'metadata', cat: 'Edit', icon: 'tag', name: 'Metadata', desc: 'View, edit or strip document properties.', accept: PDF, cta: 'Save properties',
    lede: 'Change the title and author a PDF reports, or remove them before sharing.',
    async dynamic(files) {
      const d = await loadDoc(files[0]), g = k => { try { return d['get' + k]() || ''; } catch (e) { return ''; } };
      return [
        { id: 'strip', type: 'check', label: 'Remove all metadata', def: false },
        ...['Title', 'Author', 'Subject', 'Keywords', 'Creator', 'Producer'].map(k => ({ id: k, type: 'text', label: k, def: String(g(k)), showIf: o => !o.strip })),
      ];
    },
    async run({ files: [f], o }) {
      const d = await loadDoc(f);
      for (const k of ['Title', 'Author', 'Subject', 'Creator', 'Producer']) d['set' + k](o.strip ? '' : (o[k] || ''));
      d.setKeywords(o.strip || !o.Keywords ? [] : [o.Keywords]);
      if (o.strip) { /* Delete the metadata objects themselves: an unlinked object is still written to the file. */
        for (const [ref, ob] of d.context.enumerateIndirectObjects()) if (ob instanceof PDFRawStream && ob.dict.get(PDFName.of('Type')) === PDFName.of('Metadata')) d.context.delete(ref);
        try { d.catalog.delete(PDFName.of('Metadata')); const info = d.context.lookup(d.context.trailerInfo.Info); if (info && info.delete) ['CreationDate', 'ModDate'].forEach(k => info.delete(PDFName.of(k))); } catch (e) {} }
      return [pdfOut(f, o.strip ? 'clean' : 'properties', await d.save())];
    } },

  { id: 'protect', cat: 'Secure', icon: 'lock', name: 'Protect', desc: 'Lock a PDF with a password.', accept: PDF, cta: 'Protect PDF',
    lede: 'Encrypt a document with AES-256 so it cannot be opened without the password.',
    fields: [
      { id: 'pw', type: 'password', label: 'Password' }, { id: 'pw2', type: 'password', label: 'Repeat password' },
      { id: 'print', type: 'check', label: 'Allow printing', def: true }, { id: 'copy', type: 'check', label: 'Allow copying text', def: true }, { id: 'mod', type: 'check', label: 'Allow editing', def: false },
      { id: 'n', type: 'note', text: 'There is no recovery. If the password is lost, the file stays locked.' },
    ],
    async run({ files: [f], o }) {
      if (!o.pw) throw new UserError('Enter a password.');
      if (o.pw !== o.pw2) throw new UserError('The two passwords do not match.');
      const d = await loadDoc(f);
      d.encrypt({ userPassword: o.pw, ownerPassword: o.pw, permissions: { printing: o.print ? 'highResolution' : false, copying: o.copy, modifying: o.mod, annotating: o.mod, fillingForms: true, contentAccessibility: true, documentAssembly: o.mod } });
      return [pdfOut(f, 'protected', await d.save())];
    } },
  { id: 'unlock', cat: 'Secure', icon: 'unlock', name: 'Unlock', desc: 'Remove a password you know.', accept: PDF, cta: 'Unlock PDF',
    lede: 'Save an unprotected copy of a PDF. You need the current password.',
    fields: [{ id: 'pw', type: 'password', label: 'Current password', hint: 'Leave blank if the file opens without one but blocks printing or copying.' }],
    async run({ files: [f], o }) {
      let d;
      try { d = await PDFDocument.load(f.bytes, { password: o.pw || '', updateMetadata: false }); }
      catch (e) { throw new UserError(/password|decrypt|encrypt/i.test(e.message) ? 'That password did not open the file.' : `"${f.name}" could not be read as a PDF.`); }
      /* Drop the old encryption dictionary along with the stale streams. */
      purgeStale(d);
      for (const [ref, ob] of d.context.enumerateIndirectObjects()) if (ob instanceof PDFLib.PDFDict && ob.get(PDFName.of('Filter')) === PDFName.of('Standard')) d.context.delete(ref);
      const bytes = await d.save();
      try { await PDFDocument.load(bytes); } catch (e) { throw new UserError('That password did not open the file.'); }
      return [pdfOut(f, 'unlocked', bytes)];
    } },

  { id: 'read', cat: 'View', icon: 'eye', name: 'Reader', desc: 'Read, search and navigate a PDF.', accept: PDF, view: 'read' },
];
const CATS = ['Organize', 'Edit', 'Convert', 'Optimize', 'Secure', 'View'];
const tool = id => TOOLS.find(t => t.id === id);

/* ---------- routing ---------- */
F.carry = [];
let cleanup = null;
function go(id) { if (location.hash.slice(1) === (id || '')) route(); else location.hash = id || ''; }
function route() {
  if (cleanup) { try { cleanup(); } catch (e) {} cleanup = null; }
  const v = $('#view'); v.textContent = ''; v.scrollTop = 0;
  const t = tool(location.hash.slice(1));
  $('.search').style.display = t ? 'none' : '';
  if (!t) return home(v);
  document.title = t.name + ' · Parch';
  const files = F.carry.filter(f => accepts(t, f)); F.carry = [];
  if (t.view) cleanup = F.views[t.view](v, t, t.multiple ? files : files.slice(0, 1));
  else toolPage(v, t, t.multiple ? files : files.slice(0, 1));
}
const accepts = (t, f) => (isPdf(f) && t.accept.includes('.pdf')) || (isImg(f) && t.accept.includes('image/'));
window.addEventListener('hashchange', route);
$('#brand').onclick = () => { F.carry = []; go(''); };
document.addEventListener('keydown', e => {
  if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !document.activeElement.isContentEditable) { if (location.hash.length > 1) return; e.preventDefault(); $('#q').focus(); }
});
/* global drag state */
let dragN = 0;
window.addEventListener('dragenter', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { dragN++; document.body.classList.add('dragging'); } });
window.addEventListener('dragleave', () => { if (--dragN <= 0) { dragN = 0; document.body.classList.remove('dragging'); } });
window.addEventListener('dragover', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
window.addEventListener('drop', async e => {
  dragN = 0; document.body.classList.remove('dragging');
  if (!e.dataTransfer || !e.dataTransfer.files.length) return; e.preventDefault();
  const files = await readFiles(e.dataTransfer.files); (F.onDrop || defaultDrop)(files);
});
function defaultDrop(files) { F.carry = files.filter(f => isPdf(f) || isImg(f)); if (!F.carry.length) return toast('Parch works with PDF and image files.'); go(''); }

/* ---------- home ---------- */
function home(v) {
  document.title = 'Parch PDF Tools';
  F.onDrop = null;
  const q = $('#q'), w = h('div', { class: 'wrap' });
  const drop = h('div', { class: 'drop' },
    icon('file'), h('b', {}, 'Drop a PDF or image here'), h('span', { class: 'hint' }, 'Then choose what to do with it.'),
    h('div', { class: 'row' },
      h('button', { class: 'btn primary', type: 'button', onclick: async () => { const f = await pick({ accept: PDF + ',' + IMG, multiple: true }); if (f.length) defaultDrop(f); } }, 'Choose files')));
  const carry = F.carry.length ? h('div', { class: 'carry' }, icon('file'),
    h('div', { style: 'flex:1;min-width:0' }, h('b', {}, F.carry.length === 1 ? F.carry[0].name : `${F.carry.length} files`), h('div', { class: 'sub' }, 'Ready. Pick a tool below, or open it in the reader.')),
    F.carry.some(isPdf) && h('button', { class: 'btn sm', type: 'button', onclick: () => go('read') }, 'Open in reader'),
    h('button', { class: 'btn icon ghost', type: 'button', 'aria-label': 'Clear files', onclick: () => { F.carry = []; route(); } }, icon('x'))) : null;
  w.append(h('section', { class: 'hero' },
    h('div', {}, h('h1', {}, 'Every PDF job. ', h('span', {}, 'Nothing uploaded.')), h('p', {}, `${TOOLS.length} tools that run on this ${desk ? 'computer' : 'device, inside this tab'}. Your files never leave it, there is no queue, and there is no account.`)),
    h('div', {}, carry, drop)));
  const list = h('div', {});
  const draw = () => {
    list.textContent = ''; const s = q.value.trim().toLowerCase();
    const usable = t => !F.carry.length || F.carry.some(f => accepts(t, f));
    let any = false;
    for (const c of CATS) {
      const ts = TOOLS.filter(t => t.cat === c && usable(t) && (!s || (t.name + ' ' + t.desc + ' ' + t.id).toLowerCase().includes(s)));
      if (!ts.length) continue; any = true;
      list.append(h('section', { class: 'cat' }, h('h2', {}, c), h('div', { class: 'grid' }, ts.map(t =>
        h('a', { class: 'tile', href: '#' + t.id, onclick: e => { e.preventDefault(); const keep = F.carry; go(t.id); if (location.hash.slice(1) !== t.id) F.carry = keep; } },
          h('span', { class: 'ic' }, icon(t.icon)), h('span', {}, h('b', {}, t.name), h('small', {}, t.desc)))))));
    }
    if (!any) list.append(h('p', { class: 'empty' }, `No tool matches "${q.value}".`));
  };
  q.oninput = draw; draw();
  w.append(list, h('footer', { class: 'foot' }, h('span', {}, 'Processing happens in your browser.'), h('span', {}, 'Converting to and from Word, Excel and PowerPoint needs a server, so it is not offered here.')));
  v.append(w);
}

/* ---------- generic tool page ---------- */
function fieldsEl(fields, o, rerender) {
  const box = h('div', { style: 'display:flex;flex-direction:column;gap:14px' });
  for (const f of fields) {
    if (f.showIf && !f.showIf(o)) continue;
    const id = 'f-' + f.id.replace(/\W+/g, '_');
    if (f.type === 'note') { box.append(h('div', { class: 'note' }, f.text)); continue; }
    if (f.type === 'check') { box.append(h('div', { class: 'field check' }, h('input', { type: 'checkbox', id, checked: !!o[f.id], onchange: e => { o[f.id] = e.target.checked; rerender(); } }), h('label', { for: id }, f.label))); continue; }
    let ctl;
    if (f.type === 'seg') ctl = h('div', { class: 'seg', role: 'group', id }, f.options.map(([v, l]) => h('button', { type: 'button', class: o[f.id] === v ? 'on' : '', 'aria-pressed': o[f.id] === v, onclick: () => { o[f.id] = v; rerender(); } }, l)));
    else if (f.type === 'select') ctl = h('select', { id, onchange: e => { o[f.id] = e.target.value; rerender(); } }, f.options.map(([v, l]) => { const op = h('option', { value: v }, l); if (v === o[f.id]) op.selected = true; return op; }));
    else if (f.type === 'range') { const out = h('span', { class: 'mono hint' }, o[f.id] + (f.unit || '')); ctl = h('div', { style: 'display:flex;gap:10px;align-items:center' }, h('input', { type: 'range', id, min: f.min, max: f.max, value: o[f.id], oninput: e => { o[f.id] = +e.target.value; out.textContent = o[f.id] + (f.unit || ''); } }), out); }
    else if (f.type === 'textarea') ctl = h('textarea', { id, oninput: e => { o[f.id] = e.target.value; } }, o[f.id] || '');
    else ctl = h('input', { type: f.type, id, value: o[f.id] ?? '', min: f.min, autocomplete: f.type === 'password' ? 'new-password' : 'off', oninput: e => { o[f.id] = e.target.value; } });
    box.append(h('div', { class: 'field' }, h(f.type === 'seg' ? 'span' : 'label', { class: 'lab', for: f.type === 'seg' ? null : id }, f.label), ctl, f.hint && h('span', { class: 'hint' }, f.hint)));
  }
  return box;
}
async function thumbInto(el, file) {
  try {
    if (isPdf(file)) { const pdf = await openJs(file); const c = await renderPage(pdf, 1, .2); el.textContent = ''; el.append(c); file.pages = pdf.numPages; pdf.destroy(); }
    else { const img = h('img', { alt: '' }); img.src = URL.createObjectURL(new Blob([file.bytes], { type: file.type })); el.textContent = ''; el.append(img); }
  } catch (e) { file.locked = true; }
}
function sortable(container, sel, onMove) {
  let from = null;
  container.addEventListener('dragstart', e => { const it = e.target.closest(sel); if (!it) return; from = [...container.querySelectorAll(sel)].indexOf(it); it.classList.add('drag'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); });
  container.addEventListener('dragend', e => { from = null; container.querySelectorAll('.drag,.tgt').forEach(x => x.classList.remove('drag', 'tgt')); });
  container.addEventListener('dragover', e => { if (from == null) return; e.preventDefault(); container.querySelectorAll('.tgt').forEach(x => x.classList.remove('tgt')); const it = e.target.closest(sel); if (it) it.classList.add('tgt'); });
  container.addEventListener('drop', e => { if (from == null) return; e.preventDefault(); e.stopPropagation(); const it = e.target.closest(sel); if (!it) return; const to = [...container.querySelectorAll(sel)].indexOf(it); const f = from; from = null; if (to !== f) onMove(f, to); });
}
F.sortable = sortable;
function toolPage(v, t, initial) {
  let files = initial, fields = t.fields || [], o = {}, busy = false, result = null, error = null, prog = null;
  const setDefaults = () => { for (const f of fields) if (f.def !== undefined && o[f.id] === undefined) o[f.id] = f.def; else if (o[f.id] === undefined && f.type !== 'note') o[f.id] = ''; };
  setDefaults();
  const main = h('div', {}), side = h('aside', { class: 'panel' });
  const w = h('div', { class: 'wrap tool' },
    h('button', { class: 'back', type: 'button', onclick: () => go('') }, icon('back'), 'All tools'),
    h('h1', {}, t.name), h('p', { class: 'lede' }, t.lede || t.desc), h('div', { class: 'tool-body' }, main, side));
  v.append(w);
  const add = async more => {
    const ok = more.filter(f => accepts(t, f));
    if (ok.length < more.length) toast(t.accept.includes('image/') ? 'Only PDF and image files work here.' : 'Only PDF files work here.');
    files = t.multiple ? files.concat(ok) : ok.slice(0, 1).concat(ok.length ? [] : files); result = null; error = null;
    if (t.dynamic && files.length) { o = {}; try { fields = await t.dynamic(files); } catch (e) { fields = []; error = e.message; } setDefaults(); }
    draw();
  };
  F.onDrop = add;
  const choose = async () => add(await pick({ accept: t.accept, multiple: t.multiple }));
  async function run() {
    busy = true; error = null; prog = { f: 0, l: 'Starting' }; draw();
    try {
      const outs = await t.run({ files, o, progress: (f, l) => { prog = { f, l }; const b = $('.bar i', side), s = $('.prog span', side); if (b) b.style.width = Math.round(f * 100) + '%'; if (s) s.textContent = l; } });
      result = outs.map(x => ({ ...x, blob: new Blob([x.bytes], { type: /\.pdf$/.test(x.name) ? 'application/pdf' : '' }) }));
    } catch (e) { error = e instanceof UserError ? e.message : 'Something went wrong with this file: ' + (e.message || e); if (!(e instanceof UserError)) console.error(e); }
    busy = false; draw();
  }
  function draw() {
    main.textContent = ''; side.textContent = '';
    if (!files.length) {
      main.append(h('div', { class: 'drop', style: 'padding:64px 24px' }, icon(t.icon), h('b', {}, t.multiple ? 'Drop files here' : 'Drop a file here'),
        h('span', { class: 'hint' }, t.accept.includes('image/') ? (t.accept.includes('.pdf') ? 'PDF, JPG, PNG, WebP' : 'JPG, PNG, WebP, GIF') : 'PDF'),
        h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onclick: choose }, t.multiple ? 'Choose files' : 'Choose file'))));
      side.append(h('h3', {}, 'Options'), h('p', { class: 'hint', style: 'margin:0;color:var(--muted)' }, 'Add a file to see the options.'));
      return;
    }
    const listEl = h('div', { class: 'files' });
    files.forEach((f, i) => {
      const th = h('div', { class: 'th' }, icon('file')), meta = h('span', {}, fmtSize(f.bytes.length));
      thumbInto(th, f).then(() => { meta.textContent = (f.pages ? `${f.pages} page${f.pages > 1 ? 's' : ''} · ` : f.locked ? 'Password-protected · ' : '') + fmtSize(f.bytes.length); });
      const mv = (a, b) => { const [x] = files.splice(a, 1); files.splice(b, 0, x); draw(); };
      listEl.append(h('div', { class: 'file', draggable: t.multiple && files.length > 1 ? 'true' : null }, th, h('div', { class: 'meta' }, h('b', {}, f.name), meta),
        h('div', { class: 'acts' },
          t.multiple && files.length > 1 && h('button', { class: 'btn icon ghost', type: 'button', 'aria-label': 'Move up', disabled: i === 0, onclick: () => mv(i, i - 1) }, icon('up')),
          t.multiple && files.length > 1 && h('button', { class: 'btn icon ghost', type: 'button', 'aria-label': 'Move down', disabled: i === files.length - 1, onclick: () => mv(i, i + 1) }, icon('down')),
          h('button', { class: 'btn icon ghost', type: 'button', 'aria-label': 'Remove ' + f.name, onclick: () => { files.splice(i, 1); result = null; draw(); } }, icon('x')))));
    });
    sortable(listEl, '.file', (a, b) => { const [x] = files.splice(a, 1); files.splice(b, 0, x); draw(); });
    main.append(listEl);
    if (t.multiple) main.append(h('button', { class: 'addmore', type: 'button', style: 'margin-top:6px', onclick: choose }, '+ Add more files'));

    if (result) {
      const total = result.reduce((s, r) => s + r.blob.size, 0), was = result.reduce((s, r) => s + (r.was || 0), 0);
      const stat = was ? (total < was ? `${fmtSize(was)} → ${fmtSize(total)}, ${Math.round((1 - total / was) * 100)}% smaller` : 'Already as small as it gets. The original is returned unchanged.') : `${result.length} file${result.length > 1 ? 's' : ''} · ${fmtSize(total)}`;
      side.append(h('div', { class: 'done' },
        h('div', { class: 'head' }, h('span', { class: 'tick' }, icon('check')), 'Done'), h('div', { class: 'stat mono' }, stat),
        result[0].text && h('pre', { class: 'text' }, result[0].text.slice(0, 6000)),
        result.length > 1 && h('button', { class: 'btn primary block', type: 'button', onclick: () => saveFile(`${stem(files[0].name)}-${t.id}.zip`, zip(result)) }, icon('dl'), desk ? 'Save all as ZIP' : 'Download all as ZIP'),
        h('div', { class: 'outs' }, result.map(r => h('div', { class: 'file' }, h('div', { class: 'meta' }, h('b', {}, r.name), h('span', {}, fmtSize(r.blob.size))),
          desk && /\.pdf$/.test(r.name) && h('button', { class: 'btn sm', type: 'button', onclick: () => F.printDialog({ name: r.name, type: 'application/pdf', bytes: r.bytes }) }, 'Print'),
          h('button', { class: 'btn sm' + (result.length === 1 ? ' primary' : ''), type: 'button', onclick: () => saveFile(r.name, r.blob) }, icon('dl'), desk ? 'Save' : 'Download')))),
        result[0].text && h('button', { class: 'btn', type: 'button', onclick: () => navigator.clipboard.writeText(result[0].text).then(() => toast('Text copied'), () => toast('Copy was blocked. Select the text instead.')) }, icon('copy'), 'Copy text'),
        h('div', { class: 'rowbtns' },
          result.some(r => /\.pdf$/.test(r.name)) && h('button', { class: 'btn sm', type: 'button', onclick: () => { F.carry = result.filter(r => /\.pdf$/.test(r.name)).map(r => ({ name: r.name, type: 'application/pdf', bytes: r.bytes })); go(''); } }, 'Continue in another tool'),
          h('button', { class: 'btn sm ghost', type: 'button', onclick: () => { result = null; draw(); } }, 'Change options'),
          h('button', { class: 'btn sm ghost', type: 'button', onclick: () => { files = []; result = null; draw(); } }, 'Start over'))));
      return;
    }
    side.append(h('h3', {}, 'Options'));
    if (fields.length) side.append(fieldsEl(fields, o, draw));
    if (error) side.append(h('div', { class: 'err', role: 'alert' }, error));
    if (busy) side.append(h('div', { class: 'prog' }, h('span', {}, prog.l), h('div', { class: 'bar' }, h('i', { style: `width:${Math.round(prog.f * 100)}%` }))));
    const need = t.min || 1;
    side.append(h('button', { class: 'btn primary block', type: 'button', disabled: busy || files.length < need, onclick: run }, busy ? h('span', { class: 'spin' }) : null, busy ? 'Working' : t.cta || 'Run'));
    if (files.length < need) side.append(h('span', { class: 'hint', style: 'color:var(--muted);font-size:13px' }, `Add at least ${need} files.`));
  }
  if (files.length && t.dynamic) add([]); else draw();
}

Object.assign(F, { MAX_PIXELS, desk, PAPERS, paperOpts, paperPt, sizeLabel, layoutPages, planSheets, drawSheets, NUP, parseRanges, flat, $, h, icon, toast, fmtSize, stem, tick, isPdf, isImg, hexRgb, pick, saveFile, loadDoc, openJs, renderPage, canvasBlob, blobBytes, geom, go, route, zip, UserError, embedImage, PDF, IMG });
