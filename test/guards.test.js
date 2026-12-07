/* Unit tests for the main-process input checks. Run with: node test/guards.test.js */
const assert = require('assert'), path = require('path'), g = require('../guards');
const appDir = path.resolve(__dirname, '..', 'app');
const throws = fn => { try { fn(); } catch (e) { return true; } return false; };
const cases = {
  'save: keeps a normal PDF name': () => assert.deepStrictEqual(g.safeSaveName('report-edited.pdf'), { base: 'report-edited.pdf', ext: 'pdf' }),
  'save: strips folders from the suggested name': () => { assert.strictEqual(g.safeSaveName('../../etc/cron.d/x.pdf').base, 'x.pdf'); assert.strictEqual(g.safeSaveName('C:\\Users\\a\\Startup\\x.pdf').base, 'x.pdf'); },
  'save: refuses executable and script types': () => { for (const n of ['invoice.pdf.exe', 'a.bat', 'a.js', 'a.html', 'a.lnk', 'a.scr', 'a.app', 'a.command', 'noextension', '.pdf.', '']) assert.ok(throws(() => g.safeSaveName(n)), n); },
  'save: refuses non-string names': () => { for (const n of [null, undefined, 5, {}, ['a.pdf']]) assert.ok(throws(() => g.safeSaveName(n))); },
  'save: drops control characters': () => assert.strictEqual(g.safeSaveName('a\u0000b\nc.pdf').base, 'abc.pdf'),
  'bytes: refuses empty or wrong types': () => { for (const b of [null, 'text', [], new Uint8Array(0), {}]) assert.ok(throws(() => g.toBuffer(b))); assert.strictEqual(g.toBuffer(new Uint8Array([1, 2])).length, 2); },
  'print: refuses data that is not a PDF': () => assert.ok(throws(() => g.printJob({ bytes: new TextEncoder().encode('<html><script>1</script>') }))),
  'print: options fall back to safe values and the system dialog is the default': () => { const b = new TextEncoder().encode('%PDF-1.7 x'), j = g.printJob({ bytes: b, duplex: '<x>', color: 'no', collate: 0 }); assert.strictEqual(j.duplex, 'simplex'); assert.strictEqual(j.dialog, true); assert.strictEqual(j.color, true);
    const k = g.printJob({ bytes: b, duplex: 'short', color: false, collate: false, dialog: false }); assert.deepStrictEqual([k.duplex, k.color, k.collate, k.dialog], ['shortEdge', false, false, false]); },
  'print: clamps copies and sheet size': () => { const j = g.printJob({ bytes: new TextEncoder().encode('%PDF-1.7 x'), copies: 1e9, widthIn: -4, heightIn: 'NaN', deviceName: 7 }); assert.strictEqual(j.copies, 1); assert.strictEqual(j.widthIn, 8.5); assert.strictEqual(j.heightIn, 11); assert.strictEqual(j.deviceName, undefined); },
  'files: serves files inside the app folder': () => assert.strictEqual(g.resolveAppFile(appDir, 'parch://app/lib/pdf.min.js'), path.join(appDir, 'lib', 'pdf.min.js')),
  'files: refuses anything outside the app folder': () => { for (const u of ['parch://app/../main.js', 'parch://app/%2e%2e/main.js', 'parch://app/%2e%2e%2fmain.js', 'parch://app/..%5cmain.js', 'parch://app/lib/../../package.json', 'parch://app//etc/passwd', 'parch://evil/index.html', 'file:///etc/passwd', 'parch://app/%00', 'not a url', 'parch://app/']) { const r = g.resolveAppFile(appDir, u); assert.ok(r === null || r.startsWith(appDir + path.sep), u + ' -> ' + r); assert.ok(!r || !require('fs').existsSync(r), u + ' resolves to a real file: ' + r); } },
  'navigation: only the app origin counts as the app': () => { assert.ok(g.isAppUrl('parch://app/index.html')); for (const u of ['https://example.com', 'parch://app.evil.com/', 'file:///x', 'parch://ap', null]) assert.ok(!g.isAppUrl(u), String(u)); },
  'updates: accepts only plain version numbers': () => { assert.ok(g.isVersion('1.2.3')); for (const v of ['1.2.3/../../x', '1.2', 'v1.2.3', '1.2.3-beta', '', null, '1.2.3\n']) assert.ok(!g.isVersion(v), String(v)); },
  'policy: scripts are limited to the app, with no eval': () => { assert.ok(/script-src 'self' 'wasm-unsafe-eval'(;|$)/.test(g.CSP)); assert.ok(!/unsafe-eval'|\*|https?:/.test(g.CSP.replace("'wasm-unsafe-eval'", ''))); assert.ok(g.CSP.includes("connect-src 'self'")); assert.ok(g.CSP.includes("default-src 'none'")); },
};
let failed = 0;
for (const [name, fn] of Object.entries(cases)) { try { fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.message); } }
console.log(`${Object.keys(cases).length - failed}/${Object.keys(cases).length} guard tests passed`);
process.exit(failed ? 1 : 0);
