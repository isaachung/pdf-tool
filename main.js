/* Parch desktop shell: window, file open/save, printing. All PDF work happens in the renderer. */
const { app, BrowserWindow, ipcMain, dialog, Menu, protocol, net, shell, session } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os'), { pathToFileURL } = require('url');

const guards = require('./guards');
const APP_DIR = path.join(__dirname, 'app');
const TESTING = !app.isPackaged && typeof global.__parchTest === 'function';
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
  win = new BrowserWindow({ width: 1320, height: 880, minWidth: 720, minHeight: 520, title: 'Parch', icon: path.join(__dirname, 'build', 'icon.png'), backgroundColor: '#fafaf9', show: !TESTING,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
  win.loadURL('parch://app/index.html');
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!guards.isAppUrl(url)) e.preventDefault(); });
  win.webContents.on('will-attach-webview', e => e.preventDefault());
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
  /* The window gets no device, notification or other browser permissions. */
  session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
  protocol.handle('parch', async req => {
    const file = req.method === 'GET' ? guards.resolveAppFile(APP_DIR, req.url) : null;
    if (!file) return new Response('Not found', { status: 404 });
    let res; try { res = await net.fetch(pathToFileURL(file).toString()); } catch (e) { return new Response('Not found', { status: 404 }); }
    const headers = new Headers(res.headers);
    headers.set('Content-Security-Policy', guards.CSP); headers.set('X-Content-Type-Options', 'nosniff');
    return new Response(res.body, { status: res.status, headers });
  });
  buildMenu(); createWindow(); setupUpdates();
  app.on('activate', () => { if (!win) createWindow(); });
  if (TESTING) global.__parchTest(win, app);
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
    if (!m || !guards.isVersion(m[1])) throw new Error('no release information');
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

/* Every request must come from the app's own page in the main window. */
function handle(channel, fn) {
  ipcMain.handle(channel, (e, arg) => {
    if (!win || e.sender !== win.webContents || !e.senderFrame || !guards.isAppUrl(e.senderFrame.url)) throw new Error('Not allowed');
    return fn(arg);
  });
}
handle('ready', () => { rendererReady = true; const files = pending.filter(isPdf).map(readFile); pending = []; return files; });
handle('save', async file => {
  const { base, ext } = guards.safeSaveName(file && file.name), data = guards.toBuffer(file && file.bytes);
  const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('downloads'), base), filters: [{ name: ext.toUpperCase(), extensions: [ext] }] });
  if (r.canceled || !r.filePath) return null;
  // The dialog may return a name the person retyped; keep the type to the harmless list.
  if (!guards.SAVE_EXTENSIONS.includes(path.extname(r.filePath).slice(1).toLowerCase())) throw new Error('This file type cannot be saved');
  fs.writeFileSync(r.filePath, data); return r.filePath;
});
handle('printers', async () => (await win.webContents.getPrintersAsync()).map(p => ({ name: p.name, displayName: p.displayName, isDefault: p.isDefault })));
/* Prints a prepared PDF (pages already laid out at the sheet size), either straight to the chosen printer or through the system print dialog.
   The PDF is loaded in a hidden window so Chromium sends the original vector pages to the driver.
   The temporary copy lives in a private folder and is removed as soon as the job is handed over. */
const printDirs = new Set();
const dropDir = dir => { printDirs.delete(dir); fs.rm(dir, { recursive: true, force: true }, () => {}); };
app.on('will-quit', () => { for (const d of printDirs) { try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) {} } });
handle('print', async raw => {
  const job = guards.printJob(raw);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'parch-print-')), tmp = path.join(dir, 'document.pdf');
  printDirs.add(dir);
  fs.writeFileSync(tmp, job.bytes, { mode: 0o600 });
  const pw = new BrowserWindow({ show: false, parent: win, webPreferences: { plugins: true, sandbox: true, contextIsolation: true, nodeIntegration: false } });
  pw.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  pw.webContents.on('will-navigate', e => e.preventDefault());
  const done = () => { try { pw.destroy(); } catch (e) {} dropDir(dir); };
  try {
    await pw.loadURL(pathToFileURL(tmp).toString());
    await new Promise(r => setTimeout(r, 1500));
    const landscape = job.widthIn > job.heightIn, w = Math.min(job.widthIn, job.heightIn), h = Math.max(job.widthIn, job.heightIn);
    return await new Promise(resolve => pw.webContents.print({
      silent: !job.dialog, deviceName: job.deviceName, copies: job.copies, collate: job.collate, color: job.color, duplexMode: job.duplex, landscape, printBackground: true, scaleFactor: 100,
      margins: { marginType: 'none' }, pageSize: { width: Math.round(w * 25400), height: Math.round(h * 25400) },
    }, (ok, reason) => { done(); resolve({ ok, reason }); }));
  } catch (e) { done(); return { ok: false, reason: 'The print window could not open this file.' }; }
});
