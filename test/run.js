/* Launches the real app hidden and runs test/renderer.js inside its window. Run with: npm test */
const fs = require('fs'), path = require('path');
const { app } = require('electron');
if (process.platform === 'linux') app.commandLine.appendSwitch('no-sandbox');
global.__parchTest = async (win, application) => {
  let code = 1;
  try {
    await new Promise(r => win.webContents.once('did-finish-load', r)); await new Promise(r => setTimeout(r, 1200));
    const navigated = []; win.webContents.on('did-navigate', (_e, url) => navigated.push(url));
    const results = await win.webContents.executeJavaScript(fs.readFileSync(path.join(__dirname, 'renderer.js'), 'utf8'));
    // Main-process checks that need the real window.
    await win.webContents.executeJavaScript('location.href = "https://example.com/"; new Promise(r => setTimeout(r, 800))').catch(() => {});
    const url = win.webContents.getURL();
    results.push({ name: 'the window cannot be navigated away from the app', ok: url.startsWith('parch://app/') && !navigated.some(u => !u.startsWith('parch://app/')), detail: url });
    const opened = await win.webContents.executeJavaScript('(() => { const w = window.open("https://example.com/"); return !!w; })()').catch(() => false);
    results.push({ name: 'the window cannot open other windows', ok: !opened });
    const prefs = win.webContents.getLastWebPreferences();
    results.push({ name: 'the window is sandboxed and isolated from Node', ok: prefs.sandbox === true && prefs.contextIsolation === true && prefs.nodeIntegration === false && prefs.webSecurity !== false, detail: JSON.stringify({ sandbox: prefs.sandbox, contextIsolation: prefs.contextIsolation, nodeIntegration: prefs.nodeIntegration }) });
    const tmpLeft = fs.readdirSync(require('os').tmpdir()).filter(n => n.startsWith('parch-print-'));
    results.push({ name: 'no print copies are left in the temp folder', ok: tmpLeft.length === 0, detail: tmpLeft.join() });
    let failed = 0;
    for (const r of results) { if (!r.ok) failed++; console.log((r.ok ? 'ok   ' : 'FAIL ') + r.name + (r.ok || !r.detail ? '' : '\n     ' + r.detail)); }
    console.log(`${results.length - failed}/${results.length} app security tests passed`);
    code = failed ? 1 : 0;
  } catch (e) { console.log('FAIL test run crashed: ' + e.message); }
  application.exit(code);
};
require('../main.js');
