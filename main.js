/* Folio desktop shell: window, file open/save, printing. All PDF work happens in the renderer. */
const { app, BrowserWindow, ipcMain, dialog, Menu, protocol, net, shell } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os'), { pathToFileURL } = require('url');

const APP_DIR = path.join(__dirname, 'app');
let win = null, rendererReady = false, pending = [];

protocol.registerSchemesAsPrivileged([{ scheme: 'folio', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

const isPdf = p => /\.pdf$/i.test(p) && fs.existsSync(p);
const readFile = p => ({ name: path.basename(p), bytes: fs.readFileSync(p) });
function openPaths(paths) {
  paths = paths.filter(isPdf); if (!paths.length) return;
  if (win && rendererReady) { win.webContents.send('open-files', paths.map(readFile)); if (win.isMinimized()) win.restore(); win.focus(); }
  else pending.push(...paths);
}

if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', (_e, argv) => { openPaths(argv.slice(1)); if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('open-file', (e, p) => { e.preventDefault(); openPaths([p]); if (app.isReady() && !win) createWindow(); });
pending.push(...process.argv.slice(1).filter(isPdf));

function createWindow() {
  rendererReady = false;
  win = new BrowserWindow({ width: 1320, height: 880, minWidth: 720, minHeight: 520, title: 'Folio', backgroundColor: '#fafaf9', show: !process.env.FOLIO_SMOKE,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
  win.loadURL('folio://app/index.html');
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('folio://app/')) e.preventDefault(); });
  win.on('closed', () => { win = null; });
}
const send = k => win && win.webContents.send('menu', k);
function buildMenu() {
  const mac = process.platform === 'darwin';
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{ role: 'appMenu' }] : []),
    { label: 'File', submenu: [
      { label: 'Open PDF…', accelerator: 'CmdOrCtrl+O', click: () => send('open') },
      { label: 'Print…', accelerator: 'CmdOrCtrl+P', click: () => send('print') },
      { type: 'separator' }, { label: 'All Tools', accelerator: 'CmdOrCtrl+Shift+H', click: () => send('home') },
      { type: 'separator' }, mac ? { role: 'close' } : { role: 'quit' }] },
    { role: 'editMenu' },
    { label: 'View', submenu: [{ role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }, { role: 'toggleDevTools' }] },
    { role: 'windowMenu' },
  ]));
}

app.whenReady().then(() => {
  protocol.handle('folio', req => {
    const rel = decodeURIComponent(new URL(req.url).pathname), file = path.normalize(path.join(APP_DIR, rel));
    if (!file.startsWith(APP_DIR + path.sep)) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
  buildMenu(); createWindow();
  app.on('activate', () => { if (!win) createWindow(); });
  if (process.env.FOLIO_SMOKE) require(process.env.FOLIO_SMOKE)(win, app);
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

ipcMain.handle('ready', () => { rendererReady = true; const files = pending.filter(isPdf).map(readFile); pending = []; return files; });
ipcMain.handle('save', async (_e, { name, bytes }) => {
  const ext = path.extname(name).slice(1) || 'pdf';
  const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('downloads'), path.basename(name)), filters: [{ name: ext.toUpperCase(), extensions: [ext] }] });
  if (r.canceled || !r.filePath) return null;
  fs.writeFileSync(r.filePath, Buffer.from(bytes)); return r.filePath;
});
ipcMain.handle('printers', async () => (await win.webContents.getPrintersAsync()).map(p => ({ name: p.name, displayName: p.displayName, isDefault: p.isDefault })));
/* Prints a prepared PDF (pages already laid out at the sheet size) through the system print dialog.
   The PDF is loaded in a hidden window so Chromium sends the original vector pages to the driver. */
ipcMain.handle('print', async (_e, { bytes, deviceName, copies, widthIn, heightIn }) => {
  const tmp = path.join(os.tmpdir(), `folio-print-${Date.now()}.pdf`);
  fs.writeFileSync(tmp, Buffer.from(bytes));
  const pw = new BrowserWindow({ show: false, parent: win, webPreferences: { plugins: true, sandbox: true } });
  const done = () => { try { pw.destroy(); } catch (e) {} fs.unlink(tmp, () => {}); };
  try {
    await pw.loadURL(pathToFileURL(tmp).toString());
    await new Promise(r => setTimeout(r, 1500));
    const landscape = widthIn > heightIn, w = Math.min(widthIn, heightIn), h = Math.max(widthIn, heightIn);
    return await new Promise(resolve => pw.webContents.print({
      silent: false, deviceName, copies: copies || 1, landscape, printBackground: true, scaleFactor: 100,
      margins: { marginType: 'none' }, pageSize: { width: Math.round(w * 25400), height: Math.round(h * 25400) },
    }, (ok, reason) => { done(); resolve({ ok, reason }); }));
  } catch (e) { done(); return { ok: false, reason: e.message }; }
});
