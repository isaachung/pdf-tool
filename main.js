/* Parch desktop shell: window, file open/save, printing. All PDF work happens in the renderer. */
const { app, BrowserWindow, ipcMain, dialog, Menu, protocol, net, shell } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os'), { pathToFileURL } = require('url');

const APP_DIR = path.join(__dirname, 'app');
const RELEASES = 'https://github.com/isaachung/pdf-tool/releases';
let win = null, rendererReady = false, pending = [];

protocol.registerSchemesAsPrivileged([{ scheme: 'parch', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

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
  win = new BrowserWindow({ width: 1320, height: 880, minWidth: 720, minHeight: 520, title: 'Parch', icon: path.join(__dirname, 'build', 'icon.png'), backgroundColor: '#fafaf9', show: !process.env.PARCH_SMOKE,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
  win.loadURL('parch://app/index.html');
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('parch://app/')) e.preventDefault(); });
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
      { type: 'separator' }, { label: 'Check for Updates…', click: () => checkForUpdates(true) },
      { type: 'separator' }, mac ? { role: 'close' } : { role: 'quit' }] },
    { role: 'editMenu' },
    { label: 'View', submenu: [{ role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }, { role: 'toggleDevTools' }] },
    { role: 'windowMenu' },
  ]));
}

app.whenReady().then(() => {
  protocol.handle('parch', req => {
    const rel = decodeURIComponent(new URL(req.url).pathname), file = path.normalize(path.join(APP_DIR, rel));
    if (!file.startsWith(APP_DIR + path.sep)) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
  buildMenu(); createWindow(); setupUpdates();
  app.on('activate', () => { if (!win) createWindow(); });
  if (process.env.PARCH_SMOKE) require(process.env.PARCH_SMOKE)(win, app);
});
/* Updates. Windows downloads in the background and installs on quit. Mac builds are not code-signed,
   which macOS requires for silent updates, so there Parch offers the new download instead. */
const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
async function checkForUpdates(manual) {
  const say = (message, detail) => manual && dialog.showMessageBox(win, { type: 'info', message, detail });
  if (!app.isPackaged) return say('Updates are checked in the installed app.');
  try {
    if (process.platform === 'win32') {
      const { autoUpdater } = require('electron-updater');
      const r = await autoUpdater.checkForUpdates();
      if (!r || !r.updateInfo || !newer(r.updateInfo.version, app.getVersion())) say('Parch is up to date', `Version ${app.getVersion()}`);
      else say(`Parch ${r.updateInfo.version} is downloading`, 'You will be asked to restart when it is ready.');
      return;
    }
    const res = await net.fetch(`${RELEASES}/latest/download/latest.yml`, { cache: 'no-store' });
    const m = res.ok && /^version:\s*(\S+)/m.exec(await res.text());
    if (!m) throw new Error('no release information');
    if (!newer(m[1], app.getVersion())) return say('Parch is up to date', `Version ${app.getVersion()}`);
    const r = await dialog.showMessageBox(win, { type: 'info', buttons: ['Download', 'Later'], defaultId: 0, message: `Parch ${m[1]} is available`, detail: 'Download it, open the disk image and drag Parch to Applications to replace this version.' });
    if (r.response === 0) shell.openExternal(`${RELEASES}/download/v${m[1]}/Parch-${m[1]}-mac-${process.arch === 'arm64' ? 'arm64' : 'x64'}.dmg`);
  } catch (e) { say('Could not check for updates', 'Check your internet connection and try again.'); }
}
function setupUpdates() {
  if (!app.isPackaged) return;
  if (process.platform === 'win32') {
    const { autoUpdater } = require('electron-updater');
    autoUpdater.autoDownload = true; autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.on('error', () => {});
    autoUpdater.on('update-downloaded', async info => {
      const r = await dialog.showMessageBox(win, { type: 'info', buttons: ['Restart now', 'Later'], defaultId: 0, message: `Parch ${info.version} is ready`, detail: 'Restart to finish updating. If you choose Later, it installs the next time you quit.' });
      if (r.response === 0) autoUpdater.quitAndInstall();
    });
  }
  setTimeout(() => checkForUpdates(false), 5000);
  setInterval(() => checkForUpdates(false), 6 * 3600 * 1000);
}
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
  const tmp = path.join(os.tmpdir(), `parch-print-${Date.now()}.pdf`);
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
