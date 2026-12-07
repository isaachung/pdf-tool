/* Parch workspaces: reader, editor (annotate / sign / redact), page organizer, OCR. */
'use strict';
(() => {
const { $, h, icon, toast, stem, tick, isPdf, pick, saveFile, loadDoc, renderPage, canvasBlob, blobBytes, geom, go, UserError, PDF, IMG } = F;
const { PDFDocument, StandardFonts, rgb, degrees } = PDFLib;
F.views = {};
const hexRgb = F.hexRgb;
const btn = (ic, label, onclick, extra = {}) => h('button', { class: 'btn icon ghost ' + (extra.cls || ''), type: 'button', title: label, 'aria-label': label, onclick, ...extra.attrs }, icon(ic), extra.text || null);

function modal(title, body, actions) {
  const m = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('div', { class: 'box' }, h('h3', {}, title), body, h('div', { class: 'rowbtns', style: 'justify-content:flex-end' }, actions)));
  m.addEventListener('pointerdown', e => { if (e.target === m) m.remove(); });
  m.addEventListener('keydown', e => { if (e.key === 'Escape') m.remove(); });
  document.body.append(m); const f = m.querySelector('input,button'); f && f.focus(); return m;
}
async function openWithPrompt(file) {
  let pw;
  for (;;) {
    try { return await pdfjsLib.getDocument({ data: file.bytes.slice(), password: pw, isEvalSupported: false }).promise; }
    catch (e) {
      if (!e || e.name !== 'PasswordException') throw new UserError(`"${file.name}" could not be opened.`);
      pw = await new Promise(res => {
        const inp = h('input', { type: 'password', id: 'pw-open', placeholder: 'Password', autocomplete: 'off', style: 'border:1px solid var(--line);background:var(--bg);border-radius:8px;padding:9px 10px;width:100%' });
        const m = modal(pw === undefined ? 'This PDF is locked' : 'That password did not work', h('div', { class: 'field' }, h('label', { for: 'pw-open' }, `Enter the password for ${file.name}`), inp), [
          h('button', { class: 'btn', type: 'button', onclick: () => { m.remove(); res(null); } }, 'Cancel'),
          h('button', { class: 'btn primary', type: 'button', onclick: () => { m.remove(); res(inp.value); } }, 'Open')]);
        inp.addEventListener('keydown', e => { if (e.key === 'Enter') { m.remove(); res(inp.value); } });
      });
      if (pw === null) throw new UserError('cancelled');
    }
  }
}
/* Shows a picker when the view was opened without a file; returns a disposer. */
function withFile(v, t, files, start) {
  const st = { dispose: null, dead: false };
  const begin = async fs => {
    v.textContent = ''; F.onDrop = null;
    v.append(h('div', { class: 'wrap', style: 'padding:80px 24px;display:flex;gap:10px;align-items:center;color:var(--muted)' }, h('span', { class: 'spin' }), 'Opening'));
    try { const d = await start(fs); if (st.dead) d && d(); else st.dispose = d; }
    catch (e) { if (e.message !== 'cancelled') toast(e instanceof UserError ? e.message : 'Could not open that file.'); if (!(e instanceof UserError)) console.error(e); if (!st.dead) ask(); }
  };
  const ask = () => {
    v.textContent = '';
    const use = fs => { fs = fs.filter(isPdf); if (!fs.length) return toast('Choose a PDF file.'); begin(t.multiple ? fs : fs.slice(0, 1)); };
    F.onDrop = use;
    v.append(h('div', { class: 'wrap tool' }, h('button', { class: 'back', type: 'button', onclick: () => go('') }, icon('back'), 'All tools'), h('h1', {}, t.name), h('p', { class: 'lede' }, t.desc),
      h('div', { class: 'drop', style: 'padding:64px 24px;max-width:720px' }, icon(t.icon), h('b', {}, 'Drop a PDF here'), h('div', { class: 'row' },
        h('button', { class: 'btn primary', type: 'button', onclick: async () => use(await pick({ accept: PDF, multiple: t.multiple })) }, 'Choose file')))));
  };
  files.length ? begin(files) : ask();
  return () => { st.dead = true; F.onDrop = null; st.dispose && st.dispose(); };
}
/* Lazy stack of rendered pages. */
async function buildStack(stage, pdf, { scale, rot = 0, text, decorate, onText }) {
  const dpr0 = Math.min(window.devicePixelRatio || 1, 2), items = [];
  const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) paint(items[e.target._i]); }, { root: stage, rootMargin: '900px 0px' });
  async function paint(it) {
    if (it.done) return; it.done = true;
    /* Cap the bitmap so large sheets (ARCH D and up) stay within memory at high zoom. */
    const dpr = Math.min(dpr0, Math.sqrt(32e6 / (it.vp.width * it.vp.height))), R = (it.page.rotate + rot) % 360, v2 = it.page.getViewport({ scale: scale * dpr, rotation: R });
    const c = h('canvas', { class: 'pdf' }); c.width = Math.round(v2.width); c.height = Math.round(v2.height);
    it.div.prepend(c);
    try {
      await it.page.render({ canvasContext: c.getContext('2d'), viewport: v2 }).promise;
      if (text) {
        const tl = h('div', { class: 'textLayer' }); tl.style.setProperty('--scale-factor', scale); it.div.append(tl);
        await pdfjsLib.renderTextLayer({ textContentSource: await it.page.getTextContent(), container: tl, viewport: it.vp }).promise;
        it.tl = tl; onText && onText(it);
      }
    } catch (e) {}
  }
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n), vp = page.getViewport({ scale, rotation: (page.rotate + rot) % 360 });
    const div = h('div', { class: 'pg-wrap', style: `width:${vp.width}px;height:${vp.height}px` }); div._i = n - 1;
    const it = { n, page, vp, div, done: false }; items.push(it); stage.append(div); decorate && decorate(it); io.observe(div);
  }
  return { items, destroy: () => io.disconnect() };
}
function currentPage(stage, items) {
  const y = stage.scrollTop + stage.clientHeight / 3; let best = 0;
  for (let i = 0; i < items.length; i++) if (items[i].div.offsetTop <= y) best = i; else break;
  return best;
}

/* ================= Reader ================= */
F.views.read = (v, t, files) => withFile(v, t, files, async ([file]) => {
  const pdf = await openWithPrompt(file);
  const base = (await pdf.getPage(1)).getViewport({ scale: 1 });
  let scale = 1, rot = 0, stack = null, token = 0, query = '', index = null, hitPages = [], hitAt = -1, showSide = true;
  const stage = h('div', { class: 'stage', tabindex: '0' }), thumbs = h('div', { class: 'thumbs' });
  const pgIn = h('input', { class: 'pg mono', id: 'rd-page', value: '1', inputmode: 'numeric', 'aria-label': 'Page' }), zl = h('span', { class: 'lbl mono', style: 'min-width:44px;text-align:center' });
  const qIn = h('input', { class: 'q', id: 'rd-find', type: 'search', placeholder: 'Find in document', 'aria-label': 'Find in document' }), ql = h('span', { class: 'lbl' });
  const szl = h('span', { class: 'lbl mono', title: 'Page size', style: 'margin-left:10px' }), showSize = i => { if (!stack || !stack.items[i]) return; const b = stack.items[i].page.getViewport({ scale: 1 }); szl.textContent = F.sizeLabel(b.width, b.height); };
  const handoff = id => { F.carry = [file]; go(id); };
  const bar = h('div', { class: 'bar2' },
    btn('back', 'All tools', () => go('')), btn('side', 'Toggle thumbnails', () => { showSide = !showSide; thumbs.style.display = showSide ? '' : 'none'; }),
    h('span', { class: 'title' }, file.name), h('span', { class: 'sep' }),
    pgIn, h('span', { class: 'lbl mono' }, '/ ' + pdf.numPages), szl, h('span', { class: 'sep' }),
    btn('minus', 'Zoom out', () => zoom(scale / 1.2)), zl, btn('plus', 'Zoom in', () => zoom(scale * 1.2)), btn('fit', 'Fit width', () => zoom(fit())), btn('rotate', 'Rotate view', () => { rot = (rot + 90) % 360; build(); }),
    h('span', { class: 'sep' }), qIn, btn('up', 'Previous match', () => step(-1)), btn('down', 'Next match', () => step(1)), ql,
    h('span', { class: 'grow' }),
    h('button', { class: 'btn sm', type: 'button', onclick: () => handoff('edit') }, 'Edit'), h('button', { class: 'btn sm', type: 'button', onclick: () => handoff('organize') }, 'Organize'),
    h('button', { class: 'btn sm', type: 'button', onclick: () => handoff('') }, 'All tools'), F.desk && h('button', { class: 'btn sm', type: 'button', onclick: () => F.printDialog(file) }, 'Print'), h('button', { class: 'btn sm primary', type: 'button', onclick: () => saveFile(file.name, new Blob([file.bytes], { type: 'application/pdf' })) }, icon('dl'), F.desk ? 'Save a copy' : 'Download'));
  v.textContent = ''; v.append(h('div', { class: 'ws' }, bar, h('div', { class: 'ws-body' }, thumbs, stage)));
  const fit = () => Math.max(.1, (stage.clientWidth - 64) / (rot % 180 ? base.height : base.width));
  const mark = it => { if (!it.tl) return; const q = query.toLowerCase(); it.tl.querySelectorAll('span').forEach(s => s.classList.toggle('hit', !!q && s.textContent.toLowerCase().includes(q))); };
  async function build(keep) {
    const my = ++token, at = stack ? currentPage(stage, stack.items) : 0;
    stack && stack.destroy(); stage.textContent = ''; zl.textContent = Math.round(scale * 100) + '%';
    const s = await buildStack(stage, pdf, { scale, rot, text: true, onText: mark });
    if (my !== token) return s.destroy();
    stack = s; if (at) stage.scrollTop = s.items[at].div.offsetTop - 12; showSize(at);
  }
  const zoom = s => { scale = Math.min(4, Math.max(.25, s)); build(); };
  const goto = n => { n = Math.min(pdf.numPages, Math.max(1, n | 0)); stack && (stage.scrollTop = stack.items[n - 1].div.offsetTop - 12); };
  pgIn.addEventListener('change', () => goto(+pgIn.value || 1));
  let tb = [];
  stage.addEventListener('scroll', () => {
    if (!stack || !stack.items.length) return; const i = currentPage(stage, stack.items); pgIn.value = i + 1; showSize(i);
    tb.forEach((b, k) => b.classList.toggle('on', k === i));
  });
  async function step(d) {
    const q = qIn.value.trim();
    if (q !== query) {
      query = q; hitAt = -1; stack && stack.items.forEach(mark);
      if (!q) { ql.textContent = ''; return; }
      if (!index) { ql.textContent = 'Indexing'; index = []; for (let n = 1; n <= pdf.numPages; n++) index.push((await (await pdf.getPage(n)).getTextContent()).items.map(i => i.str).join(' ').toLowerCase()); }
      hitPages = index.map((tx, i) => tx.includes(q.toLowerCase()) ? i : -1).filter(i => i >= 0);
    }
    if (!query) return;
    if (!hitPages.length) { ql.textContent = 'No matches'; return; }
    hitAt = (hitAt + d + hitPages.length) % hitPages.length; goto(hitPages[hitAt] + 1);
    ql.textContent = `Page ${hitPages[hitAt] + 1} · ${hitAt + 1} of ${hitPages.length} pages`;
  }
  qIn.addEventListener('keydown', e => { if (e.key === 'Enter') step(e.shiftKey ? -1 : 1); });
  qIn.addEventListener('search', () => { if (!qIn.value) step(1); });
  const onKey = e => { if ((e.ctrlKey || e.metaKey) && e.key === 'f') { e.preventDefault(); qIn.focus(); } if ((e.ctrlKey || e.metaKey) && e.key === 'p' && F.desk) { e.preventDefault(); F.printDialog(file); } };
  F.current = file;
  document.addEventListener('keydown', onKey);
  scale = Math.min(1.5, fit()); await build();
  // thumbnails
  const tio = new IntersectionObserver(es => es.forEach(async e => {
    if (!e.isIntersecting || e.target._done) return; e.target._done = true;
    try { const c = await renderPage(pdf, e.target._n, 208 / base.width); e.target.querySelector('.ph').replaceWith(c); } catch (x) {}
  }), { root: thumbs, rootMargin: '300px' });
  for (let n = 1; n <= pdf.numPages; n++) {
    const b = h('button', { type: 'button', class: n === 1 ? 'on' : '', 'aria-label': 'Go to page ' + n, onclick: () => goto(n) }, h('div', { class: 'ph', style: `height:${Math.round(104 * base.height / base.width)}px` }), String(n));
    b._n = n; tb.push(b); thumbs.append(b); tio.observe(b);
  }
  return () => { token++; F.current = null; document.removeEventListener('keydown', onKey); tio.disconnect(); stack && stack.destroy(); pdf.destroy(); };
});

/* ================= Editor ================= */
const dataBytes = url => { const b = atob(url.split(',')[1]), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
function trimCanvas(c) {
  const x = c.getContext('2d'), d = x.getImageData(0, 0, c.width, c.height).data; let l = c.width, t = c.height, r = 0, b = 0;
  for (let y = 0; y < c.height; y++) for (let k = 0; k < c.width; k++) if (d[(y * c.width + k) * 4 + 3] > 10) { if (k < l) l = k; if (k > r) r = k; if (y < t) t = y; if (y > b) b = y; }
  if (r < l) return null;
  const o = document.createElement('canvas'); o.width = r - l + 9; o.height = b - t + 9; o.getContext('2d').drawImage(c, l - 4, t - 4, o.width, o.height, 0, 0, o.width, o.height); return o;
}
function signatureModal(done) {
  let mode = 'draw';
  const cv = h('canvas', { class: 'sigpad' }), ty = h('input', { class: 'sigtype', id: 'sig-type', placeholder: 'Type your name', 'aria-label': 'Typed signature', style: 'display:none' });
  const seg = h('div', { class: 'seg' }, ['draw', 'type'].map(k => h('button', { type: 'button', class: k === mode ? 'on' : '', onclick: e => { mode = k; seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === e.target)); cv.style.display = k === 'draw' ? '' : 'none'; ty.style.display = k === 'type' ? '' : 'none'; k === 'type' && ty.focus(); } }, k === 'draw' ? 'Draw' : 'Type')));
  const finish = c => { const tcv = c && trimCanvas(c); if (!tcv) return toast('Add a signature first.'); m.remove(); done({ url: tcv.toDataURL('image/png'), w: tcv.width, h: tcv.height }); };
  const m = modal('Your signature', h('div', { style: 'display:flex;flex-direction:column;gap:12px' }, seg, cv, ty), [
    h('button', { class: 'btn ghost', type: 'button', onclick: async () => { const [f] = await pick({ accept: IMG }); if (!f) return; const bm = await createImageBitmap(new Blob([f.bytes], { type: f.type })); const c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; c.getContext('2d').drawImage(bm, 0, 0); m.remove(); done({ url: c.toDataURL('image/png'), w: c.width, h: c.height }); } }, 'Upload image'),
    h('button', { class: 'btn', type: 'button', onclick: () => { const x = cv.getContext('2d'); x.clearRect(0, 0, cv.width, cv.height); ty.value = ''; } }, 'Clear'),
    h('button', { class: 'btn primary', type: 'button', onclick: () => {
      if (mode === 'draw') return finish(cv);
      const c = document.createElement('canvas'); c.width = 1200; c.height = 260; const x = c.getContext('2d'); x.font = '500 150px Caveat, cursive'; x.fillStyle = '#111'; x.textBaseline = 'middle'; x.fillText(ty.value, 20, 130); finish(ty.value.trim() ? c : null);
    } }, 'Use signature')]);
  const r = cv.getBoundingClientRect(); cv.width = r.width * 2; cv.height = r.height * 2;
  const x = cv.getContext('2d'); x.scale(2, 2); x.lineWidth = 2.4; x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#111';
  let on = false; const pos = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  cv.addEventListener('pointerdown', e => { on = true; cv.setPointerCapture(e.pointerId); x.beginPath(); x.moveTo(...pos(e)); });
  cv.addEventListener('pointermove', e => { if (!on) return; x.lineTo(...pos(e)); x.stroke(); });
  cv.addEventListener('pointerup', () => { on = false; });
}
F.views.edit = (v, t, files) => withFile(v, t, files, async ([file]) => {
  const pdf = await F.openJs(file);
  const base = (await pdf.getPage(1)).getViewport({ scale: 1 });
  let objs = [], sel = null, tl = t.mode === 'redact' ? 'redact' : 'select', color = '#111111', sizeIx = 1, pending = null, undo = [], seq = 1;
  const SZ = { draw: [1.2, 2.2, 4, 7] }, TSIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48, 72];
  /* The three font families every PDF reader has built in, so added text needs no embedded font file. */
  const FONTS = { sans: ['Arial', 'Helvetica,Arial,sans-serif', ['Helvetica', 'HelveticaBold', 'HelveticaOblique', 'HelveticaBoldOblique']],
    serif: ['Times New Roman', '"Times New Roman",Times,serif', ['TimesRoman', 'TimesRomanBold', 'TimesRomanItalic', 'TimesRomanBoldItalic']],
    mono: ['Courier New', '"Courier New",Courier,monospace', ['Courier', 'CourierBold', 'CourierOblique', 'CourierBoldOblique']] };
  const tx = { font: 'sans', size: 14, bold: false, italic: false, underline: false };
  const fam = o => FONTS[o.font] || FONTS.sans, cur = () => objs.find(x => x.id === sel && x.type === 'text');
  const dress = (el, o) => { el.style.fontFamily = fam(o)[1]; el.style.fontSize = o.size * scale + 'px'; el.style.color = o.color; el.style.fontWeight = o.bold ? '700' : '400'; el.style.fontStyle = o.italic ? 'italic' : 'normal'; el.style.textDecoration = o.underline ? 'underline' : 'none'; };
  /* Applies a text setting to the selected text box (also while it is being typed in) and to the next box added. */
  const setTx = (k, v) => { tx[k] = v; const o = cur(); if (o) { const el = stage.querySelector(`.obj[data-id="${o.id}"]`); if (!(el && el.isContentEditable)) snap(); o[k] = v; el && dress(el, o); } showTx(); };
  const fontSel = h('select', { id: 'ed-font', class: 'edsel', 'aria-label': 'Font', onchange: e => setTx('font', e.target.value) }, Object.keys(FONTS).map(k => h('option', { value: k, style: 'font-family:' + FONTS[k][1] }, FONTS[k][0])));
  const tsizeSel = h('select', { id: 'ed-tsize', class: 'edsel', 'aria-label': 'Text size', onchange: e => setTx('size', +e.target.value) }, TSIZES.map(z => h('option', { value: z }, z + ' pt')));
  const fmt = {}, fmtBtn = (k, label, ch, st) => fmt[k] = h('button', { class: 'btn icon ghost fmt', type: 'button', title: label, 'aria-label': label, 'aria-pressed': 'false', style: st, onpointerdown: e => e.preventDefault(), onclick: () => setTx(k, !tx[k]) }, ch);
  const showTx = () => { fontSel.value = tx.font; if (!TSIZES.includes(tx.size)) { let op = [...tsizeSel.options].find(x => +x.value === tx.size); if (!op) tsizeSel.append(h('option', { value: tx.size }, tx.size + ' pt')); } tsizeSel.value = tx.size; for (const k in fmt) { fmt[k].classList.toggle('on', !!tx[k]); fmt[k].setAttribute('aria-pressed', String(!!tx[k])); } };
  const stage = h('div', { class: 'stage' });
  const TL = [['select', 'cursor', 'Select and move'], ['text', 'type', 'Add text'], ['draw', 'pen', 'Draw'], ['highlight', 'hl', 'Highlight'], ['rect', 'square', 'Rectangle'], ['whiteout', 'erase', 'Whiteout (covers content, does not remove it)'], ['redact', 'redact', 'Redact'], ['image', 'image', 'Add image'], ['sign', 'sign', 'Signature']];
  const tbs = {}, sws = [];
  const setTool = k => { tl = k; for (const n in tbs) tbs[n].classList.toggle('on', n === k); stage.querySelectorAll('.overlay').forEach(o => { o.classList.toggle('tool-on', k !== 'select'); o.classList.toggle('tool-text', k === 'text'); }); if (k !== 'select') select(null); };
  const snap = () => { undo.push(JSON.stringify(objs)); if (undo.length > 60) undo.shift(); };
  const doUndo = () => { if (!undo.length) return; objs = JSON.parse(undo.pop()); sel = null; remount(); };
  const placeImage = img => { pending = img; setTool('image'); toast('Click the page where it should go.'); };
  const bar = h('div', { class: 'bar2 edbar' }, btn('back', 'All tools', () => go('')), h('span', { class: 'title' }, file.name), h('span', { class: 'sep' }),
    TL.map(([k, ic, label]) => tbs[k] = btn(ic, label, async () => {
      if (k === 'sign') return signatureModal(placeImage);
      if (k === 'image') { const [f] = await pick({ accept: IMG }); if (!f) return; const bm = await createImageBitmap(new Blob([f.bytes], { type: f.type })); const c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; c.getContext('2d').drawImage(bm, 0, 0); return placeImage({ url: c.toDataURL(/jpe?g/i.test(f.type) ? 'image/jpeg' : 'image/png', .92), w: c.width, h: c.height }); }
      setTool(k);
    })),
    h('span', { class: 'sep' }),
    ['#111111', '#1d4ed8', '#d93a3f', '#1f8a5b'].map(c => { const b = h('button', { class: 'sw' + (c === color ? ' on' : ''), type: 'button', style: 'background:' + c, 'aria-label': 'Color ' + c, onclick: () => setColor(c) }); b._c = c; sws.push(b); return b; }),
    h('span', { class: 'sep' }), fontSel, tsizeSel, fmtBtn('bold', 'Bold', 'B', 'font-weight:700'), fmtBtn('italic', 'Italic', 'I', 'font-style:italic;font-family:Georgia,serif'), fmtBtn('underline', 'Underline', 'U', 'text-decoration:underline'),
    h('span', { class: 'sep' }),
    h('select', { id: 'ed-size', class: 'edsel', 'aria-label': 'Pen thickness', title: 'Pen thickness', onchange: e => { sizeIx = +e.target.value; const o = objs.find(x => x.id === sel); if (o && o.type === 'path') { snap(); o.width = SZ.draw[sizeIx]; remount(); } } }, ['Thin', 'Medium', 'Thick', 'Marker'].map((l, i) => { const op = h('option', { value: i }, l); if (i === 1) op.selected = true; return op; })),
    h('span', { class: 'sep' }), btn('undo', 'Undo', doUndo), btn('trash', 'Delete selected', () => del()),
    h('span', { class: 'grow' }), t.mode === 'redact' && h('span', { class: 'lbl' }, 'Redacted pages are flattened so hidden text is gone for good.'),
    h('button', { class: 'btn sm primary', type: 'button', onclick: save }, icon('dl'), 'Save PDF'));
  v.textContent = ''; v.append(h('div', { class: 'ws' }, bar, h('div', { class: 'ws-body' }, stage)));
  const scale = Math.min(1.5, Math.max(.4, (stage.clientWidth - 48) / base.width));
  function setColor(c) { color = c; sws.forEach(b => b.classList.toggle('on', b._c === c)); const o = objs.find(x => x.id === sel); if (o && ['text', 'path', 'rect'].includes(o.type)) { const el = stage.querySelector(`.obj[data-id="${o.id}"]`); if (el && el.isContentEditable) { o.color = c; dress(el, o); } else { snap(); o.color = c; remount(); } } }
  function del() { if (sel == null) return; snap(); objs = objs.filter(o => o.id !== sel); sel = null; remount(); }
  function select(id) { sel = id; stage.querySelectorAll('.obj').forEach(e => e.classList.toggle('sel', +e.dataset.id === id)); const o = cur(); if (o) { Object.assign(tx, { font: FONTS[o.font] ? o.font : 'sans', size: o.size, bold: !!o.bold, italic: !!o.italic, underline: !!o.underline }); showTx(); } }
  const FILL = { highlight: 'rgba(255,212,0,.42)', whiteout: '#fff', redact: '#000' };
  function mount(o) {
    const it = stack.items[o.page], el = h('div', { class: 'obj' + (o.id === sel ? ' sel' : ''), 'data-id': o.id });
    el.style.left = o.x * scale + 'px'; el.style.top = o.y * scale + 'px';
    if (o.type === 'text') { el.classList.add('text'); el.textContent = o.text; el.title = 'Click to edit, drag to move'; dress(el, o); }
    else {
      el.style.width = o.w * scale + 'px'; el.style.height = o.h * scale + 'px';
      if (o.type === 'image') el.append(h('img', { src: o.url, alt: '', draggable: 'false' }));
      else if (o.type === 'path') { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', `0 0 ${o.w} ${o.h}`); s.setAttribute('preserveAspectRatio', 'none'); s.style.overflow = 'visible'; const p = document.createElementNS(s.namespaceURI, 'polyline'); p.setAttribute('points', o.pts.map(q => q.join(',')).join(' ')); p.setAttribute('fill', 'none'); p.setAttribute('stroke', o.color); p.setAttribute('stroke-width', o.width); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round'); s.append(p); el.append(s); }
      else if (o.kind === 'rect') el.style.border = `${1.5 * scale}px solid ${o.color}`; else { el.style.background = FILL[o.kind]; if (o.kind === 'highlight') el.style.mixBlendMode = 'multiply'; }
      if (o.type !== 'path') el.append(h('span', { class: 'hd' }));
    }
    it.ov.append(el); return el;
  }
  function remount() { stage.querySelectorAll('.obj').forEach(e => e.remove()); objs.forEach(mount); }
  /* Puts a text box into typing mode. at: { x, y } screen point to place the cursor, or nothing to select all the text. */
  function editText(o, el, at) {
    if (el.isContentEditable) return;
    const before = JSON.stringify(objs), was = o.text;
    el.contentEditable = 'true'; el.focus(); const s = getSelection(); let r = at && document.caretRangeFromPoint ? document.caretRangeFromPoint(at.x, at.y) : null;
    if (!r || !el.contains(r.startContainer)) { r = document.createRange(); r.selectNodeContents(el); if (at) r.collapse(false); }
    s.removeAllRanges(); s.addRange(r);
    el.addEventListener('blur', () => {
      el.contentEditable = 'false'; o.text = el.innerText.replace(/\n$/, '');
      if (!o.text.trim()) { objs = objs.filter(x => x !== o); el.remove(); if (sel === o.id) sel = null; }
      else { el.textContent = o.text; if (o.text !== was && !o.fresh) { undo.push(before); if (undo.length > 60) undo.shift(); } }
      delete o.fresh;
    }, { once: true });
  }
  function decorate(it) {
    const ov = it.ov = h('div', { class: 'overlay' + (tl !== 'select' ? ' tool-on' : '') }); it.div.append(ov);
    const P = e => { const b = ov.getBoundingClientRect(); return [(e.clientX - b.left) / scale, (e.clientY - b.top) / scale]; };
    ov.addEventListener('pointerdown', e => {
      if (e.button) return; const oel = e.target.closest('.obj');
      if (oel && oel.isContentEditable) return;
      const [x, y] = P(e); let move = null, up = null;
      if (tl === 'select') {
        if (!oel) return select(null);
        const o = objs.find(q => q.id === +oel.dataset.id); select(o.id); e.preventDefault(); let snapped = false;
        const rs = e.target.classList.contains('hd'), s0 = { ...o }, ar = o.w / o.h, cx = e.clientX, cy = e.clientY;
        /* A click on a text box edits it; only a real drag moves it. */
        if (o.type === 'text') up = () => { if (!snapped) editText(o, oel, { x: cx, y: cy }); };
        move = ev => { const [mx, my] = P(ev); if (!snapped) { if (Math.hypot(ev.clientX - cx, ev.clientY - cy) < 4) return; snap(); snapped = true; }
          if (rs) { o.w = Math.max(8, s0.w + mx - x); o.h = o.type === 'image' ? o.w / ar : Math.max(8, s0.h + my - y); oel.style.width = o.w * scale + 'px'; oel.style.height = o.h * scale + 'px'; }
          else { o.x = s0.x + mx - x; o.y = s0.y + my - y; oel.style.left = o.x * scale + 'px'; oel.style.top = o.y * scale + 'px'; } };
      } else if (tl === 'text') {
        e.preventDefault();
        if (oel && oel.classList.contains('text')) { const o = objs.find(q => q.id === +oel.dataset.id), pt = { x: e.clientX, y: e.clientY }; setTool('select'); select(o.id); setTimeout(() => editText(o, oel, pt)); return; }
        snap(); const o = { id: seq++, page: it.n - 1, type: 'text', x, y: y - tx.size * .6, text: 'Text', size: tx.size, color, font: tx.font, bold: tx.bold, italic: tx.italic, underline: tx.underline, fresh: true };
        objs.push(o); setTool('select'); select(o.id); const el = mount(o); setTimeout(() => editText(o, el)); return;
      } else if (tl === 'image') {
        if (!pending) return; snap(); const w = Math.min(180, it.vp.width / scale * .4), hh = w * pending.h / pending.w;
        const o = { id: seq++, page: it.n - 1, type: 'image', x: x - w / 2, y: y - hh / 2, w, h: hh, url: pending.url }; objs.push(o); pending = null; setTool('select'); mount(o); select(o.id); return;
      } else if (tl === 'draw') {
        const pts = [[x, y]], s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('style', 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none');
        s.setAttribute('viewBox', `0 0 ${it.vp.width / scale} ${it.vp.height / scale}`); const pl = document.createElementNS(s.namespaceURI, 'polyline');
        pl.setAttribute('fill', 'none'); pl.setAttribute('stroke', color); pl.setAttribute('stroke-width', SZ.draw[sizeIx]); pl.setAttribute('stroke-linecap', 'round'); pl.setAttribute('stroke-linejoin', 'round'); s.append(pl); ov.append(s);
        move = ev => { pts.push(P(ev)); pl.setAttribute('points', pts.map(q => q.join(',')).join(' ')); };
        up = () => { s.remove(); if (pts.length < 2) return; const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]), x0 = Math.min(...xs), y0 = Math.min(...ys);
          snap(); const o = { id: seq++, page: it.n - 1, type: 'path', x: x0, y: y0, w: Math.max(1, Math.max(...xs) - x0), h: Math.max(1, Math.max(...ys) - y0), pts: pts.map(q => [+(q[0] - x0).toFixed(2), +(q[1] - y0).toFixed(2)]), color, width: SZ.draw[sizeIx] }; objs.push(o); mount(o); };
      } else {
        const g = h('div', { class: 'obj', style: `background:${FILL[tl] || 'none'};${tl === 'rect' ? `border:${1.5 * scale}px solid ${color}` : ''}` }); ov.append(g); let r = null;
        move = ev => { const [mx, my] = P(ev); r = { x: Math.min(x, mx), y: Math.min(y, my), w: Math.abs(mx - x), h: Math.abs(my - y) }; g.style.cssText += `;left:${r.x * scale}px;top:${r.y * scale}px;width:${r.w * scale}px;height:${r.h * scale}px`; };
        up = () => { g.remove(); if (!r || r.w < 3 || r.h < 3) return; snap(); const o = { id: seq++, page: it.n - 1, type: 'rect', kind: tl, ...r, color }; objs.push(o); mount(o); };
      }
      e.preventDefault(); try { ov.setPointerCapture(e.pointerId); } catch (x) {}
      const end = () => { ov.removeEventListener('pointermove', move); ov.removeEventListener('pointerup', end); ov.removeEventListener('pointercancel', end); up && up(); };
      ov.addEventListener('pointermove', move); ov.addEventListener('pointerup', end); ov.addEventListener('pointercancel', end);
    });
  }
  const stack = await buildStack(stage, pdf, { scale, decorate });
  setTool(tl); showTx();
  if (t.mode === 'sign') signatureModal(placeImage);
  const onKey = e => {
    const ed = document.activeElement && (document.activeElement.isContentEditable || /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName));
    if (ed) { if (e.key === 'Escape') document.activeElement.blur(); const k = (e.ctrlKey || e.metaKey) && document.activeElement.isContentEditable && { b: 'bold', i: 'italic', u: 'underline' }[e.key.toLowerCase()]; if (k) { e.preventDefault(); setTx(k, !tx[k]); } return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && sel != null) { e.preventDefault(); del(); }
    if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); doUndo(); }
    if (e.key === 'Escape') setTool('select');
  };
  document.addEventListener('keydown', onKey);
  /* Builds the edited PDF. If anything is redacted the file is rebuilt from scratch: redacted pages become
     images and only the remaining pages are copied over, so the original text of a redacted page is not
     carried into the output in any form. */
  async function build() {
    const src = await loadDoc(file), red = new Set(objs.filter(o => o.kind === 'redact').map(o => o.page));
    let doc = src;
    if (red.size) {
      doc = await PDFDocument.create();
      const copied = await doc.copyPages(src, src.getPageIndices().filter(i => !red.has(i))); let k = 0;
      for (let pi = 0; pi < src.getPageCount(); pi++) {
        if (!red.has(pi)) { doc.addPage(copied[k++]); continue; }
        const c = await renderPage(pdf, pi + 1, 2.2), S = c._scale, x = c.getContext('2d'); x.fillStyle = '#000';
        objs.filter(o => o.kind === 'redact' && o.page === pi).forEach(o => x.fillRect(o.x * S, o.y * S, o.w * S, o.h * S));
        const img = await doc.embedJpg(await blobBytes(await canvasBlob(c, 'image/jpeg', .9))), w = c.width / S, hh = c.height / S;
        doc.addPage([w, hh]).drawImage(img, { x: 0, y: 0, width: w, height: hh });
      }
    }
    const pages = doc.getPages(), imgs = {}, fonts = {};
    const fontFor = async o => { const name = fam(o)[2][(o.bold ? 1 : 0) + (o.italic ? 2 : 0)]; return fonts[name] || (fonts[name] = await doc.embedFont(StandardFonts[name])); };
    for (const o of objs) {
      const p = pages[o.page], g = geom(p);
      if (o.type === 'text') { const font = await fontFor(o); o.text.split('\n').forEach((line, i) => {
        const by = o.y + o.size * .95 + i * o.size * 1.2, q = g.pt(o.x, by); p.drawText(line, { x: q.x, y: q.y, size: o.size, font, color: hexRgb(o.color), rotate: degrees(g.R) });
        if (o.underline && line.trim()) { const uy = by + o.size * .11; p.drawLine({ start: g.pt(o.x, uy), end: g.pt(o.x + font.widthOfTextAtSize(line, o.size), uy), thickness: Math.max(.5, o.size / 16), color: hexRgb(o.color) }); } }); }
      else if (o.type === 'path') { for (let i = 1; i < o.pts.length; i++) p.drawLine({ start: g.pt(o.x + o.pts[i - 1][0], o.y + o.pts[i - 1][1]), end: g.pt(o.x + o.pts[i][0], o.y + o.pts[i][1]), thickness: o.width, color: hexRgb(o.color), lineCap: PDFLib.LineCapStyle.Round }); }
      else if (o.type === 'image') { const im = imgs[o.url] || (imgs[o.url] = /^data:image\/jpeg/.test(o.url) ? await doc.embedJpg(dataBytes(o.url)) : await doc.embedPng(dataBytes(o.url))); const q = g.pt(o.x, o.y + o.h); p.drawImage(im, { x: q.x, y: q.y, width: o.w, height: o.h, rotate: degrees(g.R) }); }
      else if (o.kind !== 'redact') { const q = g.pt(o.x, o.y + o.h), b = { x: q.x, y: q.y, width: o.w, height: o.h, rotate: degrees(g.R) };
        if (o.kind === 'rect') p.drawRectangle({ ...b, borderColor: hexRgb(o.color), borderWidth: 1.5 });
        else if (o.kind === 'highlight') p.drawRectangle({ ...b, color: rgb(1, .83, 0), opacity: .42, blendMode: PDFLib.BlendMode.Multiply });
        else p.drawRectangle({ ...b, color: rgb(1, 1, 1) }); }
    }
    return doc.save();
  }
  async function save() {
    if (document.activeElement && document.activeElement.isContentEditable) document.activeElement.blur();
    if (!objs.length) return toast('Nothing added yet. Pick a tool and click the page.');
    toast('Building your PDF');
    try { await saveFile(`${stem(file.name)}-${t.mode === 'sign' ? 'signed' : t.mode === 'redact' ? 'redacted' : 'edited'}.pdf`, new Blob([await build()], { type: 'application/pdf' })); }
    catch (e) { console.error(e); toast(e instanceof UserError ? e.message : /WinAnsi|encode/i.test(e.message) ? 'Text boxes support Latin characters only.' : 'Could not save: ' + e.message); }
  }
  F._ed = { get objs() { return objs; }, save, build, remount, setTx, select };
  return () => { document.removeEventListener('keydown', onKey); stack.destroy(); pdf.destroy(); };
});

/* ================= Organizer ================= */
F.views.organize = (v, t, files) => withFile(v, t, files, async first => {
  const srcs = [], items = []; let selSet = new Set();
  const grid = h('div', { class: 'org-grid' }), count = h('span', { class: 'lbl' });
  const io = new IntersectionObserver(es => es.forEach(async e => {
    const it = e.target._it; if (!e.isIntersecting || it.cv) return; it.cv = document.createElement('canvas');
    try { const pg = await srcs[it.s].pdf.getPage(it.p + 1), b = pg.getViewport({ scale: 1 }); it.size = F.sizeLabel(b.width, b.height); const sz = e.target.querySelector('.sz'); if (sz) sz.textContent = it.size; const c = await renderPage(srcs[it.s].pdf, it.p + 1, 240 / Math.max(b.width, b.height)); it.cv = c; c.style.transform = `rotate(${it.r}deg)`; const pv = e.target.querySelector('.pv'); pv.textContent = ''; pv.append(c); } catch (x) {}
  }), { rootMargin: '400px' });
  async function addFiles(fs) {
    for (const f of fs.filter(isPdf)) { const pdf = await F.openJs(f); await loadDoc(f); srcs.push({ file: f, pdf }); for (let p = 0; p < pdf.numPages; p++) items.push({ s: srcs.length - 1, p, r: 0 }); }
    draw();
  }
  const targets = () => selSet.size ? items.filter(i => selSet.has(i)) : items;
  const rotate = d => { targets().forEach(i => { i.r = (i.r + d + 360) % 360; if (i.cv) i.cv.style.transform = `rotate(${i.r}deg)`; }); };
  function draw() {
    io.disconnect(); grid.textContent = ''; count.textContent = `${items.length} page${items.length === 1 ? '' : 's'}` + (selSet.size ? ` · ${selSet.size} selected` : '');
    items.forEach((it, i) => {
      const card = h('div', { class: 'card' + (selSet.has(it) ? ' sel' : ''), draggable: 'true', tabindex: '0', role: 'button', 'aria-pressed': selSet.has(it), 'aria-label': `Page ${i + 1}` },
        h('div', { class: 'pv' }, it.cv && it.cv.width ? it.cv : h('span', { class: 'spin' })), h('span', { class: 'n mono' }, `${i + 1}` + (srcs.length > 1 ? ` · ${srcs[it.s].file.name.slice(0, 14)}` : '')), h('span', { class: 'n mono sz' }, it.size || ''),
        h('div', { class: 'ca' },
          btn('left', 'Move earlier', e => { e.stopPropagation(); if (i) { items.splice(i - 1, 0, items.splice(i, 1)[0]); draw(); } }),
          btn('rotate', 'Rotate right', e => { e.stopPropagation(); it.r = (it.r + 90) % 360; if (it.cv) it.cv.style.transform = `rotate(${it.r}deg)`; }),
          btn('trash', 'Delete page', e => { e.stopPropagation(); items.splice(i, 1); selSet.delete(it); draw(); }),
          btn('right', 'Move later', e => { e.stopPropagation(); if (i < items.length - 1) { items.splice(i + 1, 0, items.splice(i, 1)[0]); draw(); } })));
      card._it = it; const tog = () => { selSet.has(it) ? selSet.delete(it) : selSet.add(it); card.classList.toggle('sel'); count.textContent = `${items.length} pages` + (selSet.size ? ` · ${selSet.size} selected` : ''); };
      card.addEventListener('click', tog); card.addEventListener('keydown', e => { if (e.target === card && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); tog(); } });
      grid.append(card); io.observe(card);
    });
  }
  F.sortable(grid, '.card', (a, b) => { items.splice(b, 0, items.splice(a, 1)[0]); draw(); });
  async function save(only) {
    const list = only ? items.filter(i => selSet.has(i)) : items;
    if (!list.length) return toast('There are no pages to save.');
    toast('Building your PDF');
    try {
      const out = await PDFDocument.create(), docs = [];
      for (let s = 0; s < srcs.length; s++) {
        const mine = list.filter(i => i.s === s); if (!mine.length) continue;
        const d = docs[s] = await loadDoc(srcs[s].file), uniq = [...new Set(mine.map(i => i.p))], cp = await out.copyPages(d, uniq), seen = new Set();
        for (const i of mine) { if (seen.has(i.p)) i._pg = (await out.copyPages(d, [i.p]))[0]; else { seen.add(i.p); i._pg = cp[uniq.indexOf(i.p)]; } }
      }
      for (const i of list) { const p = out.addPage(i._pg); if (i.r) p.setRotation(degrees((p.getRotation().angle + i.r) % 360)); delete i._pg; }
      await saveFile(`${stem(srcs[0].file.name)}-${only ? 'selection' : 'organized'}.pdf`, new Blob([await out.save()], { type: 'application/pdf' }));
    } catch (e) { console.error(e); toast(e instanceof UserError ? e.message : 'Could not save: ' + e.message); }
  }
  const bar = h('div', { class: 'bar2' }, btn('back', 'All tools', () => go('')), count, h('span', { class: 'sep' }),
    btn('rl', 'Rotate left (selection, or all)', () => rotate(-90)), btn('rotate', 'Rotate right (selection, or all)', () => rotate(90)),
    btn('copy', 'Duplicate selected', () => { if (!selSet.size) return toast('Select pages first.'); [...items].forEach(it => { if (selSet.has(it)) items.splice(items.indexOf(it) + 1, 0, { s: it.s, p: it.p, r: it.r }); }); draw(); }),
    btn('trash', 'Delete selected', () => { if (!selSet.size) return toast('Select pages first.'); for (let i = items.length - 1; i >= 0; i--) if (selSet.has(items[i])) items.splice(i, 1); selSet = new Set(); draw(); }),
    btn('flip', 'Reverse order', () => { items.reverse(); draw(); }), h('span', { class: 'sep' }),
    h('button', { class: 'btn sm ghost', type: 'button', onclick: () => { selSet = selSet.size === items.length ? new Set() : new Set(items); draw(); } }, 'Select all'),
    h('button', { class: 'btn sm ghost', type: 'button', onclick: async () => { try { await addFiles(await pick({ accept: PDF, multiple: true })); } catch (e) { toast(e.message); } } }, icon('plus'), 'Add PDF'),
    h('span', { class: 'grow' }), h('span', { class: 'lbl' }, 'Drag pages to reorder. Click to select.'),
    h('button', { class: 'btn sm', type: 'button', onclick: () => save(true) }, 'Save selection'), h('button', { class: 'btn sm primary', type: 'button', onclick: () => save(false) }, icon('dl'), 'Save PDF'));
  await addFiles(first);
  v.textContent = ''; v.append(h('div', { class: 'ws' }, bar, h('div', { class: 'org' }, grid)));
  F.onDrop = fs => addFiles(fs).catch(e => toast(e.message));
  F._org = { items, save, draw };
  return () => { io.disconnect(); srcs.forEach(s => s.pdf.destroy()); };
});

/* ================= OCR ================= */
let tessLoad = null;
F.ocr = async ({ files: [f], progress }) => {
  progress(0, 'Loading the text recognizer');
  if (!window.Tesseract) await (tessLoad || (tessLoad = new Promise((res, rej) => { const s = h('script', { src: 'lib/tesseract.min.js' }); s.onload = res; s.onerror = () => rej(new UserError('The text recognizer could not load in this view.')); document.head.append(s); })));
  const base = new URL('lib/', document.baseURI).href; let worker;
  try { worker = await Promise.race([Tesseract.createWorker('eng', 1, { workerPath: base + 'ocr-worker.js', corePath: base, langPath: base, gzip: false, workerBlobURL: false, cacheMethod: 'none' }), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 90000))]); }
  catch (e) { console.error(e); throw new UserError('The text recognizer could not start in this view.'); }
  try {
    const S = 200 / 72, texts = []; let doc, pdf, n = 1;
    if (isPdf(f)) { doc = await loadDoc(f); pdf = await F.openJs(f); n = pdf.numPages; } else doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    for (let i = 0; i < n; i++) {
      progress(i / n, `Reading page ${i + 1} of ${n}`);
      let c, k = S, page;
      if (pdf) { c = await renderPage(pdf, i + 1, S); k = c._scale; page = doc.getPage(i); }
      else { const im = await F.embedImage(doc, f); const bm = await createImageBitmap(new Blob([f.bytes], { type: f.type })); c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; c.getContext('2d').drawImage(bm, 0, 0); k = 1 / .75; page = doc.addPage([im.width * .75, im.height * .75]); page.drawImage(im, { x: 0, y: 0, width: im.width * .75, height: im.height * .75 }); }
      const { data } = await worker.recognize(c); texts.push(data.text.trim());
      const g = geom(page);
      for (const w of data.words || []) {
        const size = Math.max(4, (w.bbox.y1 - w.bbox.y0) / k * .8), q = g.pt(w.bbox.x0 / k, w.bbox.y1 / k);
        try { page.drawText(w.text, { x: q.x, y: q.y, size, font, opacity: 0, rotate: degrees(g.R) }); } catch (e) {}
      }
    }
    pdf && pdf.destroy();
    const text = texts.length > 1 ? texts.map((x, i) => `--- Page ${i + 1} ---\n${x}`).join('\n\n') : texts[0];
    if (!text.trim()) throw new UserError('No readable text was found.');
    return [{ name: stem(f.name) + '-searchable.pdf', bytes: await doc.save(), text }, { name: stem(f.name) + '.txt', bytes: new TextEncoder().encode(text) }];
  } finally { worker.terminate(); }
};

/* ================= Print (desktop app) ================= */
F.printDialog = async (file, current) => {
  if (!F.desk) return toast('Printing is available in the Parch desktop app.');
  let doc, printers;
  try { doc = await loadDoc(file); printers = await F.desk.printers(); } catch (e) { return toast(e instanceof UserError ? e.message : 'Could not prepare this file for printing.'); }
  const n = doc.getPageCount(), g0 = geom(doc.getPage(0)), rd = $('#rd-page');
  current = Math.min(n, Math.max(1, +current || (rd && +rd.value) || 1));
  const o = { printer: (printers.find(p => p.isDefault) || printers[0] || {}).name || '', copies: 1, collate: true, gray: false, range: 'all', pages: '', subset: 'all', reverse: false,
    paper: 'doc', tab: 'size', mode: 'fit', scale: 100, nup: 2, margin: 0, orient: 'auto', duplex: false, flip: 'long' };
  let sheets = [], at = 0, token = 0, timer = 0, busy = false;
  const uid = 'pd' + Date.now().toString(36);
  const opt = (v, l, cur) => { const e = h('option', { value: v }, l); if (String(v) === String(cur)) e.selected = true; return e; };
  const check = (key, label, extra) => { const i = h('input', { type: 'checkbox', onchange: e => { o[key] = e.target.checked; sync(); } }); i.checked = o[key]; return h('label', extra || {}, i, label); };
  const radio = (key, v, label, kid) => { const i = h('input', { type: 'radio', name: uid + key, value: v, onchange: () => { o[key] = v; sync(); } }); i.checked = o[key] === v; return h('label', {}, i, label, kid || null); };
  const sec = (title, ...kids) => h('div', { class: 'pd-sec' }, title && h('b', {}, title), ...kids);
  const row = (...kids) => h('div', { class: 'pd-row' }, ...kids);
  const pagesIn = h('input', { type: 'text', 'aria-label': 'Pages to print', placeholder: `1-${n}`, style: 'width:120px', oninput: e => { o.pages = e.target.value; o.range = 'pages'; body.querySelector(`input[name=${uid}range][value=pages]`).checked = true; sync(true); } });
  const scaleIn = h('input', { type: 'number', 'aria-label': 'Custom scale percent', min: 1, max: 1000, value: 100, style: 'width:76px', oninput: e => { o.scale = +e.target.value || 100; o.mode = 'custom'; body.querySelector(`input[name=${uid}mode][value=custom]`).checked = true; sync(true); } });
  const tabs = h('div', { class: 'seg' }, [['size', 'Size'], ['poster', 'Poster'], ['multi', 'Multiple']].map(([v, l]) => { const b = h('button', { type: 'button', onclick: () => { o.tab = v; sync(); } }, l); b._v = v; return b; }));
  const sizeBox = h('div', { style: 'display:flex;flex-direction:column;gap:8px' },
    row(radio('mode', 'fit', 'Fit'), radio('mode', 'actual', 'Actual size')),
    row(radio('mode', 'shrink', 'Shrink oversized pages'), radio('mode', 'custom', 'Custom scale', h('span', { style: 'display:inline-flex;align-items:center;gap:5px;margin-left:4px' }, scaleIn, '%'))));
  const posterBox = h('div', { class: 'pd-hint' }), multiBox = row(h('label', {}, 'Pages per sheet', h('select', { onchange: e => { o.nup = +e.target.value; sync(); } }, Object.keys(F.NUP).map(k => opt(k, k, o.nup)))));
  const marginRow = row(h('label', {}, 'Margins', h('select', { onchange: e => { o.margin = +e.target.value; sync(); } }, [[0, 'None'], [9, '⅛ in'], [18, '¼ in'], [36, '½ in']].map(([v, l]) => opt(v, l, o.margin)))));
  const flipSel = h('select', { 'aria-label': 'Flip', onchange: e => { o.flip = e.target.value; } }, opt('long', 'Flip on long edge', o.flip), opt('short', 'Flip on short edge', o.flip));
  const collate = check('collate', 'Collate');
  const scaleLbl = h('div', { class: 'pd-meta' }), sizeLbl = h('div', { class: 'pd-meta mono' }), view = h('div', { class: 'pd-view' }), count = h('div', { class: 'pd-meta' });
  const slider = h('input', { type: 'range', min: 1, max: 1, value: 1, 'aria-label': 'Sheet', style: 'flex:1;accent-color:var(--ink)', oninput: e => { at = +e.target.value - 1; draw(); } });
  const step = d => { at = Math.min(sheets.length - 1, Math.max(0, at + d)); draw(); };
  const err = h('div', { class: 'err', style: 'display:none' });
  const body = h('div', { class: 'pd' },
    h('div', { class: 'pd-l' },
      sec(null,
        row(h('label', { style: 'flex:1;min-width:0' }, 'Printer', h('select', { style: 'flex:1;min-width:0', onchange: e => { o.printer = e.target.value; } }, printers.length ? printers.map(p => opt(p.name, p.displayName || p.name, o.printer)) : opt('', 'No printers found', ''))),
          h('label', {}, 'Copies', h('input', { type: 'number', min: 1, max: 999, value: 1, style: 'width:70px', oninput: e => { o.copies = Math.min(999, Math.max(1, Math.round(+e.target.value) || 1)); sync(true); } }))),
        row(collate, check('gray', 'Print in grayscale (black and white)'))),
      sec('Pages to print',
        row(radio('range', 'all', 'All'), radio('range', 'current', `Current (page ${current})`), radio('range', 'pages', 'Pages', pagesIn)),
        row(h('select', { 'aria-label': 'Odd or even pages', onchange: e => { o.subset = e.target.value; sync(); } }, opt('all', 'All pages in range', o.subset), opt('odd', 'Odd pages only', o.subset), opt('even', 'Even pages only', o.subset)), check('reverse', 'Reverse order'))),
      sec('Page sizing and handling',
        row(h('label', { style: 'flex:1;min-width:0' }, 'Paper', h('select', { style: 'flex:1;min-width:0', onchange: e => { o.paper = e.target.value; sync(); } }, opt('doc', `Same as document · ${F.sizeLabel(g0.W, g0.H)}`, o.paper), F.paperOpts().map(([v, l]) => opt(v, l, o.paper))))),
        tabs, sizeBox, posterBox, multiBox, marginRow),
      sec('Orientation and sides', row(radio('orient', 'auto', 'Auto'), radio('orient', 'portrait', 'Portrait'), radio('orient', 'landscape', 'Landscape')), row(check('duplex', 'Print on both sides of paper'), flipSel))),
    h('div', { class: 'pd-r' }, scaleLbl, sizeLbl, view,
      h('div', { style: 'display:flex;gap:10px;align-items:center;width:100%' }, h('button', { class: 'btn sm', type: 'button', 'aria-label': 'Previous sheet', onclick: () => step(-1) }, '‹'), slider, h('button', { class: 'btn sm', type: 'button', 'aria-label': 'Next sheet', onclick: () => step(1) }, '›')), count));
  const mode = () => (o.tab === 'poster' ? 'tile' : o.tab === 'multi' ? 'multi' : o.mode);
  const layout = () => ({ paper: o.paper === 'doc' ? null : F.paperPt(o.paper), mode: mode(), scale: o.scale, nup: o.nup, margin: o.tab === 'poster' || (o.tab === 'size' && (o.mode === 'actual' || o.mode === 'custom')) ? 0 : o.margin, orient: o.orient });
  const pick2 = () => {
    let idx = o.range === 'current' ? [current - 1] : o.range === 'pages' ? F.flat(F.parseRanges(o.pages, n)) : doc.getPageIndices();
    if (o.subset !== 'all') idx = idx.filter(i => (i % 2 === 0) === (o.subset === 'odd'));
    if (o.reverse) idx = idx.slice().reverse();
    if (!idx.length) throw new UserError('No pages match that selection.');
    return idx;
  };
  /* Renders exactly what will be sent to the printer for one sheet, by laying out that sheet alone. */
  async function draw() {
    const my = ++token; slider.max = Math.max(1, sheets.length); slider.value = at + 1;
    const sh = sheets[at];
    if (!sh) { view.textContent = ''; scaleLbl.textContent = ''; sizeLbl.textContent = ''; count.textContent = ''; return; }
    const pct = sh.places.length ? Math.round(sh.places[0].s * 100) : 100, papers = o.duplex ? Math.ceil(sheets.length / 2) : sheets.length, tot = papers * o.copies;
    scaleLbl.textContent = `Scale: ${pct}%`; sizeLbl.textContent = F.sizeLabel(sh.W, sh.H);
    count.textContent = `${o.duplex ? 'Side' : 'Sheet'} ${at + 1} of ${sheets.length} · ${tot} sheet${tot === 1 ? '' : 's'} of paper`;
    try {
      const one = await (await F.drawSheets(doc, [sh])).save(); if (my !== token) return;
      const js = await F.openJs({ name: 'preview', bytes: one }), k = Math.min(350 / sh.W, 400 / sh.H) * Math.min(2, window.devicePixelRatio || 1);
      const c = await renderPage(js, 1, k); js.destroy(); if (my !== token) return;
      c.style.width = Math.round(c.width / Math.min(2, window.devicePixelRatio || 1)) + 'px'; c.style.filter = o.gray ? 'grayscale(1)' : ''; c.className = 'pd-sheet';
      view.textContent = ''; view.append(c);
    } catch (e) { if (my === token) { view.textContent = ''; view.append(h('span', { class: 'pd-hint' }, 'No preview for this sheet.')); } }
  }
  function sync(typing) {
    for (const b of tabs.children) b.classList.toggle('on', b._v === o.tab);
    sizeBox.style.display = o.tab === 'size' ? '' : 'none'; posterBox.style.display = o.tab === 'poster' ? '' : 'none'; multiBox.style.display = o.tab === 'multi' ? '' : 'none';
    marginRow.style.display = layout().margin || (o.tab !== 'poster' && !(o.tab === 'size' && (o.mode === 'actual' || o.mode === 'custom'))) ? '' : 'none';
    flipSel.style.display = o.duplex ? '' : 'none'; collate.style.display = o.copies > 1 ? '' : 'none';
    err.style.display = 'none';
    try { sheets = F.planSheets(doc, pick2(), layout()); }
    catch (e) { sheets = []; if (!(typing && o.range === 'pages' && !o.pages.trim())) { err.textContent = e instanceof UserError ? e.message : 'Could not lay out these pages.'; err.style.display = ''; } }
    posterBox.textContent = `Prints at 100% across as many sheets as each page needs: ${sheets.length} sheet${sheets.length === 1 ? '' : 's'} at this paper size.`;
    at = Math.min(at, Math.max(0, sheets.length - 1));
    printBtn.disabled = sysBtn.disabled = !sheets.length || busy; if (!printers.length) printBtn.disabled = true;
    clearTimeout(timer); timer = setTimeout(draw, typing ? 250 : 0);
  }
  const send = async dialog => {
    if (busy || !sheets.length) return; busy = true; printBtn.disabled = sysBtn.disabled = true; err.style.display = 'none';
    try {
      const out = await F.drawSheets(doc, sheets), bytes = await out.save(), sh = sheets[0];
      m.remove(); toast(dialog ? 'Opening the system print dialog' : 'Sending to ' + ((printers.find(p => p.name === o.printer) || {}).displayName || 'the printer'));
      const r = await F.desk.print({ bytes, name: file.name, deviceName: o.printer, copies: o.copies, collate: o.collate, color: !o.gray, duplex: o.duplex ? o.flip : 'none', widthIn: sh.W / 72, heightIn: sh.H / 72, dialog });
      if (!r.ok && r.reason && !/cancel/i.test(r.reason)) toast('The printer reported a problem: ' + r.reason);
    } catch (e) { busy = false; err.textContent = e instanceof UserError ? e.message : 'Could not print: ' + e.message; err.style.display = ''; sync(); }
  };
  const printBtn = h('button', { class: 'btn primary', type: 'button', onclick: () => send(false) }, 'Print');
  const sysBtn = h('button', { class: 'btn', type: 'button', title: 'Opens the printer’s own dialog with these settings, for trays, rolls and other driver options', onclick: () => send(true) }, 'Printer properties…');
  const m = modal('Print', h('div', { style: 'display:flex;flex-direction:column;gap:12px;min-height:0' }, body, err), [h('button', { class: 'btn', type: 'button', onclick: () => m.remove() }, 'Cancel'), sysBtn, printBtn]);
  m.querySelector('.box').classList.add('wide'); m.querySelector('h3').textContent = 'Print · ' + file.name;
  F._pd = { o, sync, get sheets() { return sheets; }, el: m };
  sync();
};
if (F.desk) {
  const open = fs => { fs = (fs || []).map(f => ({ name: f.name, type: 'application/pdf', bytes: new Uint8Array(f.bytes) })); if (!fs.length) return; F.carry = fs.slice(0, 1); go('read'); };
  F.desk.onOpen(open); F.desk.ready().then(open, () => {});
  F.desk.onMenu(async k => {
    if (k === 'open') { const fs = await pick({ accept: PDF }); if (fs.length) { F.carry = fs; go('read'); } }
    if (k === 'print') F.current ? F.printDialog(F.current) : toast('Open a PDF in the reader first.');
    if (k === 'home') { F.carry = []; go(''); }
  });
}

F.route();
})();
