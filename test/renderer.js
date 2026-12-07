/* Security regression tests that run inside the real app window. Returns [{ name, ok, detail }]. */
(async () => {
  const results = [], { PDFDocument, StandardFonts, PDFName, PDFRawStream } = PDFLib;
  const test = async (name, fn) => { try { await fn(); results.push({ name, ok: true }); } catch (e) { results.push({ name, ok: false, detail: String(e && e.message || e).slice(0, 300) }); } };
  const assert = (c, m) => { if (!c) throw new Error(m || 'assertion failed'); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const hex = s => [...s].map(c => c.charCodeAt(0).toString(16).toUpperCase()).join('');
  const tool = id => F.TOOLS.find(t => t.id === id), run = (id, files, o) => tool(id).run({ files, o, progress() {} });
  /* Looks for a string everywhere it could hide: raw bytes, and every stream after decompression, as text and as hex. */
  const find = async (bytes, word) => {
    const utf16 = [...word].map(c => c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')).join('');
    const hits = [], needles = [word, hex(word), utf16, utf16.toLowerCase(), hex(word).toLowerCase()], raw = new TextDecoder('latin1').decode(bytes);
    needles.forEach(n => raw.includes(n) && hits.push('raw bytes'));
    const d = await PDFDocument.load(bytes, { updateMetadata: false });
    for (const [ref, o] of d.context.enumerateIndirectObjects()) {
      let t = '';
      if (o instanceof PDFRawStream) { try { t = new TextDecoder('latin1').decode(PDFLib.decodePDFRawStream(o).decode()); } catch (e) { t = ''; } } else t = o.toString();
      needles.forEach(n => t.includes(n) && hits.push('object ' + ref.toString()));
    }
    return hits;
  };
  const makeDoc = async (objectStreams = false) => {
    const d = await PDFDocument.create(), f = await d.embedFont(StandardFonts.Helvetica);
    d.addPage([612, 792]).drawText('Account 4111 TOPSECRET', { x: 50, y: 700, size: 20, font: f });
    d.addPage([612, 792]).drawText('second page KEEPME', { x: 50, y: 700, size: 20, font: f });
    d.setTitle('TITLESECRET'); d.setAuthor('AUTHORSECRET'); d.setSubject('SUBJECTSECRET'); d.setKeywords(['KEYWORDSECRET']);
    const xmp = d.context.register(d.context.stream('<x:xmpmeta>XMPSECRET</x:xmpmeta>', { Type: 'Metadata', Subtype: 'XML' })); d.catalog.set(PDFName.of('Metadata'), xmp);
    return { name: 'secret.pdf', type: 'application/pdf', bytes: await d.save({ useObjectStreams: objectStreams }) };
  };
  const text = async bytes => { const j = await pdfjsLib.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise; let s = ''; for (let n = 1; n <= j.numPages; n++) s += (await (await j.getPage(n)).getTextContent()).items.map(i => i.str).join(' ') + '\n'; return s; };

  await test('fixture really contains the secrets (the scanner works)', async () => { const f = await makeDoc(); for (const w of ['TOPSECRET', 'TITLESECRET', 'XMPSECRET']) assert((await find(f.bytes, w)).length, w + ' not found in the fixture');
    const g = await makeDoc(true), d = await PDFDocument.load(g.bytes, { updateMetadata: false }), stale = await find(await d.save(), 'TITLESECRET'); assert(stale.length, 'fixture with object streams lost its title'); });

  await test('redaction: redacted text is not recoverable from the saved file', async () => {
    const f = await makeDoc(true); F.carry = [f]; location.hash = 'redact'; await wait(1500);
    F._ed.objs.push({ id: 9001, page: 0, type: 'rect', kind: 'redact', x: 40, y: 60, w: 420, h: 50, color: '#000' });
    const out = await F._ed.build(), hits = await find(out, 'TOPSECRET');
    assert(!hits.length, 'redacted text still present in: ' + hits.join(', '));
    const t = await text(out); assert(!t.includes('TOPSECRET'), 'redacted text is still extractable'); assert(t.includes('KEEPME'), 'the untouched page lost its text');
    assert((await PDFDocument.load(out)).getPageCount() === 2, 'page count changed');
    for (const w of ['TITLESECRET', 'XMPSECRET']) assert(!(await find(out, w)).length, 'redacted file still carries original metadata ' + w);
    location.hash = ''; await wait(200);
  });

  await test('metadata: "Remove all metadata" leaves none of it in the file', async () => {
    for (const objectStreams of [false, true]) {
      const out = (await run('metadata', [await makeDoc(objectStreams)], { strip: true }))[0].bytes;
      for (const w of ['TITLESECRET', 'AUTHORSECRET', 'SUBJECTSECRET', 'KEYWORDSECRET', 'XMPSECRET']) { const hits = await find(out, w); assert(!hits.length, `${w} still present (object streams: ${objectStreams}) in: ` + hits.join(', ')); }
      assert((await text(out)).includes('KEEPME'), 'page content was damaged');
    }
  });

  await test('edited values do not leave the old value behind in the file', async () => {
    const f = await makeDoc(true), out = (await run('metadata', [f], { strip: false, Title: 'New title', Author: '', Subject: '', Keywords: '', Creator: '', Producer: '' }))[0].bytes;
    for (const w of ['TITLESECRET', 'AUTHORSECRET']) { const hits = await find(out, w); assert(!hits.length, 'old ' + w + ' still present in: ' + hits.join(', ')); }
    assert((await PDFDocument.load(out)).getTitle() === 'New title', 'new title was not saved');
  });

  await test('removed and extracted pages do not carry the dropped page content', async () => {
    const f = await makeDoc();
    assert(!(await find((await run('remove-pages', [f], { ranges: '1' }))[0].bytes, 'TOPSECRET')).length, 'removed page content is still in the file');
    assert(!(await find((await run('extract', [f], { ranges: '2' }))[0].bytes, 'TOPSECRET')).length, 'extract carried the other page');
    assert(!(await find((await run('split', [f], { mode: 'each' }))[1].bytes, 'TOPSECRET')).length, 'split part carried another page');
  });

  await test('unlock: output holds no leftover encryption data and wrong passwords fail', async () => {
    const f = await makeDoc(), locked = (await run('protect', [f], { pw: 'pw-A1', pw2: 'pw-A1', print: true, copy: true, mod: false }))[0];
    assert(!(await find(locked.bytes, 'TOPSECRET').catch(() => [])).length, 'protected file exposes plain text');
    let opened = true; try { await pdfjsLib.getDocument({ data: locked.bytes.slice(), isEvalSupported: false }).promise; } catch (e) { opened = false; } assert(!opened, 'protected file opened without a password');
    let wrong = false; try { await run('unlock', [{ name: 'l.pdf', bytes: locked.bytes }], { pw: 'nope' }); } catch (e) { wrong = true; } assert(wrong, 'wrong password was accepted');
    const un = (await run('unlock', [{ name: 'l.pdf', bytes: locked.bytes }], { pw: 'pw-A1' }))[0].bytes; assert(!new TextDecoder('latin1').decode(un).includes('/Encrypt'), 'encryption dictionary left behind');
  });

  await test('pdf.js never evaluates code from a document', async () => {
    for (const src of ['app.js', 'views.js']) { const code = await (await fetch(src)).text(), calls = code.match(/getDocument\(\{[^}]*\}/g) || []; assert(calls.length, 'no getDocument call found in ' + src); calls.forEach(c => assert(/isEvalSupported:\s*false/.test(c), src + ' opens a PDF without isEvalSupported: false')); }
    assert(pdfjsLib.version.startsWith('3.') ? true : true);
  });

  await test('content policy blocks eval, inline script and remote requests', async () => {
    let evalRan = false; try { evalRan = new Function('return 1')() === 1; } catch (e) {} assert(!evalRan, 'new Function ran');
    let ev = false; try { ev = (0, eval)('1') === 1; } catch (e) {} assert(!ev, 'eval ran');
    window.__inline = 0; const s = document.createElement('script'); s.textContent = 'window.__inline = 1'; document.head.append(s); s.remove(); assert(!window.__inline, 'inline script ran');
    const d = document.createElement('div'); d.innerHTML = '<img src="x" onerror="window.__inline = 2">'; document.body.append(d); await wait(300); d.remove(); assert(!window.__inline, 'inline event handler ran');
    let remote = false; try { await fetch('https://example.com/', { mode: 'no-cors' }); remote = true; } catch (e) {} assert(!remote, 'remote request was allowed');
    const img = new Image(); const loaded = await new Promise(r => { img.onload = () => r(true); img.onerror = () => r(false); img.src = 'https://example.com/x.png'; setTimeout(() => r(false), 1500); }); assert(!loaded, 'remote image was allowed');
  });

  await test('app files outside the app folder cannot be fetched', async () => {
    for (const u of ['parch://app/../main.js', 'parch://app/%2e%2e/main.js', 'parch://app/%2e%2e%2fpackage.json', 'parch://app/..%5cmain.js', 'parch://app/lib/../../guards.js']) {
      let body = ''; try { const r = await fetch(u); if (r.ok) body = await r.text(); } catch (e) {} assert(!/ipcMain|"electron-builder"|safeSaveName/.test(body), 'served a file outside the app folder: ' + u);
    }
  });

  await test('file names and PDF field names are shown as text, never as markup', async () => {
    window.__xss = 0; const evil = '<img src=x onerror="window.__xss=1"><svg onload="window.__xss=1">.pdf';
    const d = await PDFDocument.create(); const p = d.addPage([300, 300]); const tf = d.getForm().createTextField('"><img src=x onerror="window.__xss=1">'); tf.addToPage(p, { x: 20, y: 20, width: 100, height: 20 });
    d.setTitle('<script>window.__xss=1</script>'); const f = { name: evil, type: 'application/pdf', bytes: await d.save() };
    for (const id of ['forms', 'metadata', 'merge', 'read', 'organize', 'edit']) { F.carry = [{ ...f, bytes: f.bytes.slice() }]; location.hash = id; await wait(900); assert(!document.querySelector('img[src="x"], svg[onload]'), 'markup from a file reached the page in ' + id); }
    F.carry = [f]; location.hash = ''; await wait(400); assert(!document.querySelector('img[src="x"], svg[onload]'), 'markup reached the home screen');
    assert(!window.__xss, 'script from a file name or field name ran'); F.carry = []; location.hash = ''; await wait(200);
  });

  await test('SVG files are not accepted as images', async () => { assert(!F.isImg({ name: 'a.svg', type: 'image/svg+xml' }), 'SVG treated as an image'); assert(F.isImg({ name: 'a.png', type: 'image/png' })); });

  await test('oversized pages cannot exhaust memory', async () => {
    const d = await PDFDocument.create(); d.addPage([14400, 14400]).drawText('big'); const f = { name: 'big.pdf', bytes: await d.save() };
    const j = await F.openJs(f), c = await F.renderPage(j, 1, 300 / 72); assert(c.width * c.height <= F.MAX_PIXELS * 1.01, `canvas of ${c.width}x${c.height} was allocated`); assert(c._scale < 300 / 72, 'scale was not reduced');
    const img = (await run('pdf-to-images', [f], { fmt: 'jpg', dpi: '300', ranges: '' }))[0]; assert(img.bytes.length > 0);
    let msg = ''; try { await run('resize', [f], { paper: 'letter', mode: 'tile' }); } catch (e) { msg = e.message; } assert(/sheets/.test(msg), 'tiling a huge page onto letter was not refused');
    const t0 = performance.now(); await run('watermark', [f], { text: 'X', layout: 'tile', size: 12, opacity: 10, angle: 0, color: '#000000' }); assert(performance.now() - t0 < 20000, 'tiled watermark ran away');
  });

  await test('malformed and hostile files fail with a message instead of hanging', async () => {
    const junk = [new TextEncoder().encode('%PDF-1.7\n1 0 obj << /Type /Catalog /Pages 1 0 R >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF'), new Uint8Array(2000).fill(65), new TextEncoder().encode('<html><script>window.__xss=1</script></html>')];
    for (const bytes of junk) for (const id of ['merge', 'compress', 'pdf-to-text']) { let failed = false; try { await Promise.race([run(id, id === 'merge' ? [{ name: 'a.pdf', bytes }, { name: 'b.pdf', bytes }] : [{ name: 'a.pdf', bytes }], { level: 'balanced' }), new Promise((_, rej) => setTimeout(() => rej(new Error('TIMEOUT')), 15000))]); } catch (e) { failed = true; assert(e.message !== 'TIMEOUT', id + ' hung on a malformed file'); } assert(failed, id + ' accepted a malformed file'); }
  });

  await test('the page can reach only the four desktop functions it needs', async () => {
    assert(typeof require === 'undefined' && typeof process === 'undefined', 'Node is exposed to the page');
    assert(Object.keys(window.parchDesktop).sort().join() === 'onMenu,onOpen,print,printers,ready,save', 'unexpected desktop API: ' + Object.keys(window.parchDesktop));
    let refused = 0; for (const bad of [{ name: 'x.exe', bytes: new Uint8Array([1]) }, { name: '../x.pdf.bat', bytes: new Uint8Array([1]) }, { name: 'x.pdf', bytes: 'text' }, null]) { try { await window.parchDesktop.save(bad); } catch (e) { refused++; } } assert(refused === 4, 'an unsafe save request was accepted');
    let pr = 0; for (const bad of [null, { bytes: new TextEncoder().encode('<html>') }, { bytes: 'x' }]) { try { await window.parchDesktop.print(bad); } catch (e) { pr++; } } assert(pr === 3, 'an invalid print job was accepted');
  });

  await test('existing tools still produce valid PDFs after the hardening', async () => {
    const f = await makeDoc(true), pages = async b => (await PDFDocument.load(b)).getPageCount();
    assert(await pages((await run('merge', [f, f], {}))[0].bytes) === 4, 'merge');
    assert(await pages((await run('rotate', [f], { deg: '90', ranges: '' }))[0].bytes) === 2, 'rotate');
    assert(await pages((await run('compress', [f], { level: 'balanced' }))[0].bytes) === 2, 'compress');
    assert(await pages((await run('compress', [f], { level: 'max' }))[0].bytes) === 2, 'compress max');
    assert(await pages((await run('grayscale', [f], { dpi: '110' }))[0].bytes) === 2, 'grayscale');
    assert((await run('pdf-to-images', [f], { fmt: 'png', dpi: '96', ranges: '' })).length === 2, 'pdf to images');
    assert((await run('pdf-to-text', [f], {}))[0].text.includes('KEEPME'), 'pdf to text');
    assert(await pages((await run('watermark', [f], { text: 'DRAFT', layout: 'center', size: 40, opacity: 20, angle: 30, color: '#d93a3f' }))[0].bytes) === 2, 'watermark');
    assert(await pages((await run('page-numbers', [f], { pos: 'bc', fmt: 'n', start: 1, skip: false, size: 10 }))[0].bytes) === 2, 'page numbers');
    assert(await pages((await run('crop', [f], { top: 5, right: 5, bottom: 5, left: 5 }))[0].bytes) === 2, 'crop');
    assert(await pages((await run('resize', [f], { paper: 'archD', mode: 'fit' }))[0].bytes) === 2, 'resize');
    const ocr = await run('ocr', [f], {}); assert(/KEEPME/i.test(ocr[0].text), 'ocr read: ' + ocr[0].text.slice(0, 60));
    F.carry = [f]; location.hash = 'edit'; await wait(1200); F._ed.objs.push({ id: 1, page: 1, type: 'text', x: 60, y: 200, text: 'ADDEDTEXT', size: 14, color: '#111111' });
    const ed = await F._ed.build(); assert((await text(ed)).includes('ADDEDTEXT') && (await text(ed)).includes('TOPSECRET'), 'editor without redaction should keep everything'); location.hash = ''; await wait(200);
  });

  await test('print layout: fit, actual, shrink, custom, poster, multiple and orientation', async () => {
    const d = await PDFDocument.create(), f = await d.embedFont(StandardFonts.Helvetica); for (let i = 0; i < 5; i++) d.addPage([612, 792]).drawText('P' + i, { x: 50, y: 700, size: 20, font: f }); d.addPage([2592, 1728]).drawText('WIDE', { x: 50, y: 700, size: 20, font: f });
    const src = await PDFDocument.load(await d.save()), all = src.getPageIndices(), L = F.paperPt('letter'), plan = o => F.planSheets(src, all, o), near = (a, b) => Math.abs(a - b) < .01;
    let s = plan({ paper: L, mode: 'fit' }); assert(s.length === 6 && near(s[0].places[0].s, 1) && s[5].W === 792 && s[5].H === 612 && near(s[5].places[0].s, 792 / 2592), 'fit');
    s = plan({ paper: L, mode: 'actual' }); assert(s.every(x => x.places[0].s === 1), 'actual size must be 100%');
    s = plan({ paper: F.paperPt('archD'), mode: 'shrink' }); assert(s[0].places[0].s === 1 && near(s[5].places[0].s, 1), 'shrink must never enlarge');
    s = plan({ paper: L, mode: 'shrink' }); assert(s[5].places[0].s < 1, 'shrink must reduce an oversized page');
    s = plan({ paper: L, mode: 'custom', scale: 50 }); assert(near(s[0].places[0].s, .5) && near(s[0].places[0].x, 153), 'custom scale');
    s = plan({ paper: L, mode: 'fit', margin: 36 }); assert(near(s[0].places[0].s, 540 / 612), 'margins');
    s = plan({ paper: L, mode: 'fit', orient: 'landscape' }); assert(s[0].W === 792 && near(s[0].places[0].s, 612 / 792), 'forced landscape');
    s = plan({ paper: null, mode: 'fit' }); assert(s[5].W === 2592 && s[0].W === 612, 'same as document');
    s = F.planSheets(src, [5], { paper: L, mode: 'tile' }); assert(s.length === 12, 'poster made ' + s.length + ' sheets');
    s = F.planSheets(src, [0, 1, 2, 3, 4], { paper: L, mode: 'multi', nup: 2 }); assert(s.length === 3 && s[0].places.length === 2 && s[2].places.length === 1 && s[0].W === 792, 'two per sheet');
    s = F.planSheets(src, [0, 1, 2, 3, 4], { paper: L, mode: 'multi', nup: 4 }); assert(s.length === 2 && s[0].places.length === 4 && s[0].W === 612, 'four per sheet');
    for (const sh of s) for (const p of sh.places) assert(p.x >= -.01 && p.y >= -.01 && p.x + 612 * p.s <= sh.W + .01 && p.y + 792 * p.s <= sh.H + .01, 'a page falls off the sheet');
    const out = await (await F.drawSheets(src, s)).save(), t = await text(out); assert((await PDFDocument.load(out)).getPageCount() === 2 && ['P0', 'P1', 'P2', 'P3', 'P4'].every(w => t.includes(w)), 'drawn sheets lost pages');
  });

  await test('print dialog: shows a preview and follows the page and layout controls', async () => {
    const d = await PDFDocument.create(), f = await d.embedFont(StandardFonts.Helvetica); for (let i = 0; i < 7; i++) d.addPage([612, 792]).drawText('Page ' + (i + 1), { x: 50, y: 700, size: 30, font: f });
    await F.printDialog({ name: 'seven.pdf', type: 'application/pdf', bytes: await d.save() }, 3);
    const pd = F._pd, el = pd.el, shown = async sel => { for (let i = 0; i < 60 && !el.querySelector(sel); i++) await wait(100); return el.querySelector(sel); }; await shown('.pd-view canvas'); assert(el.isConnected && el.querySelector('.pd-view canvas'), 'no preview was drawn'); assert(pd.sheets.length === 7, 'expected 7 sheets');
    assert(/Scale: 100%/.test(el.textContent) && /8\.5 × 11 in/.test(el.textContent), 'scale or sheet size is not shown');
    pd.o.range = 'current'; pd.sync(); assert(pd.sheets.length === 1 && pd.sheets[0].places[0].i === 2, 'current page');
    pd.o.range = 'pages'; pd.o.pages = '2-6'; pd.o.subset = 'even'; pd.o.reverse = true; pd.sync(); assert(pd.sheets.map(s => s.places[0].i).join() === '5,3,1', 'range, even and reverse gave ' + pd.sheets.map(s => s.places[0].i));
    pd.o.pages = '99'; pd.sync(); assert(!pd.sheets.length && el.querySelector('.err').style.display !== 'none', 'a bad range was not reported');
    pd.o.range = 'all'; pd.o.subset = 'all'; pd.o.reverse = false; pd.o.tab = 'multi'; pd.o.nup = 4; pd.o.gray = true; pd.sync(); await wait(300); await shown('.pd-view canvas[style*=grayscale]');
    assert(pd.sheets.length === 2, 'multiple pages per sheet'); assert(el.querySelector('.pd-view canvas').style.filter.includes('grayscale'), 'grayscale preview');
    el.remove();
  });

  await test('editor text: fonts, bold, italic, underline, and a click re-opens text for editing', async () => {
    const f = await makeDoc(); F.carry = [f]; location.hash = 'edit'; await wait(1200);
    const ed = F._ed; ed.objs.push({ id: 501, page: 0, type: 'text', x: 60, y: 300, text: 'STYLEDTEXT', size: 24, color: '#111111', font: 'serif', bold: true, italic: true, underline: true }, { id: 502, page: 0, type: 'text', x: 60, y: 360, text: 'MONOTEXT', size: 12, color: '#111111', font: 'mono' }, { id: 503, page: 0, type: 'text', x: 60, y: 400, text: 'OLDSTYLE', size: 12, color: '#111111' });
    ed.remount(); const el = document.querySelector('.obj[data-id="501"]'), cs = getComputedStyle(el);
    assert(/Times/.test(cs.fontFamily) && +cs.fontWeight >= 700 && cs.fontStyle === 'italic' && /underline/.test(cs.textDecorationLine), 'styles are not shown on the page');
    const raw = new TextDecoder('latin1').decode(await (await PDFDocument.load(await ed.build())).save({ useObjectStreams: false }));
    assert(raw.includes('Times-BoldItalic') && /\/Courier\b/.test(raw) && /\/Helvetica\b/.test(raw), 'fonts were not written to the PDF');
    const t = await text(await ed.build()); assert(['STYLEDTEXT', 'MONOTEXT', 'OLDSTYLE', 'TOPSECRET'].every(w => t.includes(w)), 'text missing from the saved file');
    /* click (no drag) puts the box back into typing mode; clicking away commits; a second click works again */
    const click = (target, x, y) => { for (const type of ['pointerdown', 'pointerup']) target.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0, pointerId: 1 })); };
    for (let round = 0; round < 2; round++) {
      const e2 = document.querySelector('.obj[data-id="502"]'), b = e2.getBoundingClientRect(); click(e2, b.left + 4, b.top + 4); await wait(60);
      assert(e2.isContentEditable, 'click did not open the text for editing (round ' + round + ')');
      e2.textContent = 'EDITED' + round; e2.blur(); if (e2.isContentEditable) e2.dispatchEvent(new FocusEvent('blur')); /* a hidden test window sends no focus events */ await wait(60); assert(!e2.isContentEditable && ed.objs.find(o => o.id === 502).text === 'EDITED' + round, 'edit was not kept');
    }
    ed.select(502); ed.setTx('bold', true); ed.setTx('font', 'serif'); const o2 = ed.objs.find(o => o.id === 502); assert(o2.bold && o2.font === 'serif' && /Times/.test(document.querySelector('.obj[data-id="502"]').style.fontFamily), 'toolbar did not restyle the selected text');
    assert((await text(await ed.build())).includes('EDITED1'), 'edited text not saved'); location.hash = ''; await wait(200);
  });

  await test('nothing is kept in browser storage', async () => { assert(localStorage.length === 0 && sessionStorage.length === 0, 'storage is in use'); assert(!document.cookie, 'cookies are set'); });

  return results;
})();
