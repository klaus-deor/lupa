'use strict';

const { app, BrowserWindow, ipcMain, shell, dialog, clipboard } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFile } = require('child_process');

const { WorkerClient } = require('./core/worker-client');
const inventory = require('./core/inventory');
const { checkPath } = require('./core/safety');
const { Settings } = require('./core/settings');
const { runPowerShell, psQuote } = require('./core/powershell');
const { HINT } = require('./core/categories');

const SMOKE = process.argv.includes('--smoke-test');
const CAPTURE_DIR = process.env.LUPA_CAPTURE_DIR || '';
const DEMO = process.env.LUPA_DEMO ? require('./demo').loadDemo(process.env.LUPA_DEMO) : null;

app.setAppUserModelId('com.lupa.desktop');
if (DEMO) app.setPath('userData', DEMO.userData);
if (CAPTURE_DIR) {
  // sem isso, uma janela coberta por outras para de ser redesenhada e a captura sai atrasada
  app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
  app.commandLine.appendSwitch('disable-renderer-backgrounding');
  app.commandLine.appendSwitch('disable-background-timer-throttling');
}
if (!SMOKE && !CAPTURE_DIR && !app.requestSingleInstanceLock()) app.quit();

let win = null;
let settings = null;
let indexWorker = null;
let measureWorker = null;

const state = {
  items: [],
  byId: new Map(),
  loadedAt: 0,
  errors: [],
  loading: null,
  scanning: false,
  scanRoots: [],
  dupsRunning: false,
  indexReady: false,
  measuring: false,
};

const iconCache = new Map();
const watchers = new Map();
const EXEC_EXT = /\.(exe|com|bat|cmd|msi|msix|appx|ps1|vbs|vbe|js|jse|wsf|wsh|scr|pif|lnk|reg|cpl|hta|jar)$/i;

function send(channel, data) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, data);
}

// ------------------------------------------------------------------ inventário

function publicItem(it) {
  return {
    id: it.id,
    name: it.name,
    publisher: it.publisher || '',
    version: it.version || '',
    installDate: it.installDate || '',
    location: it.location || '',
    locationGuessed: Boolean(it.locationGuessed),
    size: it.size || 0,
    sizeSource: it.sizeSource || '',
    system: Boolean(it.system),
    kind: it.kind,
    kindOverride: Boolean(it.kindOverride),
    platform: it.platform,
    source: it.source,
    canUninstall: Boolean(it.uninstall),
    uninstallType: it.uninstall ? it.uninstall.type : '',
    uninstallHint: it.uninstall && it.uninstall.hint ? it.uninstall.hint : '',
    hasArt: Boolean(it.image || it.logo || it.iconPath),
    hasImage: Boolean(it.image),
  };
}

async function loadInventory(force = false) {
  if (state.loading) return state.loading;
  if (!force && state.loadedAt) return { items: state.items.map(publicItem), errors: state.errors, loadedAt: state.loadedAt };
  state.loading = (async () => {
    const res = DEMO ? DEMO.inventory() : await inventory.loadInventory(settings.get('overrides'));
    state.items = res.items;
    state.byId = new Map(res.items.map((it) => [it.id, it]));
    state.errors = res.errors;
    state.loadedAt = res.loadedAt;
    iconCache.clear();
    if (!DEMO) startMeasuring();
    return { items: state.items.map(publicItem), errors: state.errors, loadedAt: state.loadedAt };
  })();
  try {
    return await state.loading;
  } finally {
    state.loading = null;
  }
}

function knownInstallDirs() {
  return state.items.map((it) => it.location).filter(Boolean);
}

function startMeasuring() {
  if (!measureWorker) {
    measureWorker = new WorkerClient('measure');
    const pendingUpdates = [];
    let flushTimer = null;
    measureWorker.on('measure-result', (r) => {
      const ids = measureJobs.get(r.id) || [];
      const rootDenied = r.dirs <= 1 && r.denied >= 1;
      if (rootDenied || (r.size <= 0 && r.files === 0)) return;
      for (const id of ids) {
        const it = state.byId.get(id);
        if (!it) continue;
        it.size = r.size;
        it.sizeSource = 'measured';
        pendingUpdates.push({ id, size: r.size, sizeSource: 'measured' });
      }
      if (!flushTimer) {
        flushTimer = setTimeout(() => {
          flushTimer = null;
          send('inventory:sizes', pendingUpdates.splice(0));
        }, 400);
      }
    });
  } else {
    measureWorker.cancel();
  }

  const byLoc = new Map();
  for (const it of state.items) {
    if (!it.location) continue;
    if ((it.sizeSource === 'steam' || it.sizeSource === 'epic') && it.size > 0) continue;
    const key = it.location.toLowerCase();
    if (!byLoc.has(key)) byLoc.set(key, { path: it.location, ids: [] });
    byLoc.get(key).ids.push(it.id);
  }
  const allLocs = state.items.map((it) => it.location).filter(Boolean);
  measureJobs = new Map();
  const jobs = [];
  for (const [key, job] of byLoc) {
    const prefix = key + '\\';
    const exclude = allLocs.filter((l) => l.toLowerCase().startsWith(prefix));
    exclude.push(path.join(job.path, 'steamapps'));
    measureJobs.set(key, job.ids);
    jobs.push({ id: key, path: job.path, exclude });
  }
  state.measuring = true;
  send('inventory:measuring', { running: true, total: jobs.length });
  measureWorker
    .call('measure', { jobs })
    .catch(() => {})
    .finally(() => {
      state.measuring = false;
      send('inventory:measuring', { running: false });
    });
}
let measureJobs = new Map();

function expandEnv(s) {
  return String(s).replace(/%([^%]+)%/g, (m, name) => process.env[name] ?? m);
}

function regExists(regPath) {
  return new Promise((resolve) => {
    execFile('reg', ['query', regPath], { windowsHide: true }, (err) => resolve(!err));
  });
}

function isGone(it) {
  if (it.source === 'registry' && it.regPath) return regExists(it.regPath).then((x) => !x);
  if (it.manifestPath) return Promise.resolve(!fs.existsSync(it.manifestPath));
  if (it.location) return Promise.resolve(!fs.existsSync(it.location));
  return Promise.resolve(false);
}

function markRemoved(id) {
  const it = state.byId.get(id);
  if (!it) return;
  state.byId.delete(id);
  state.items = state.items.filter((x) => x.id !== id);
  send('inventory:removed', { id, name: it.name });
}

function watchRemoval(it) {
  if (watchers.has(it.id)) clearInterval(watchers.get(it.id).timer);
  const started = Date.now();
  const entry = {
    timer: setInterval(async () => {
      if (Date.now() - started > 30 * 60 * 1000) {
        clearInterval(entry.timer);
        watchers.delete(it.id);
        return;
      }
      if (await isGone(it)) {
        clearInterval(entry.timer);
        watchers.delete(it.id);
        markRemoved(it.id);
      }
    }, 4000),
  };
  watchers.set(it.id, entry);
}

async function uninstall(id) {
  const it = state.byId.get(id);
  if (!it) throw new Error('Item não encontrado. Atualize a lista.');
  if (DEMO) return { ok: false, message: 'Modo demonstração: nada foi desinstalado.' };
  const u = it.uninstall;
  if (!u) throw new Error('Este item não pode ser desinstalado por aqui.');

  if (u.type === 'command') {
    const { file, args } = inventory.normalizeUninstall(expandEnv(u.command));
    if (!file) throw new Error('Comando de desinstalação vazio.');
    const script = [
      'try {',
      `  $p = @{ FilePath = ${psQuote(file)} }`,
      args ? `  $p.ArgumentList = ${psQuote(args)}` : '',
      '  Start-Process @p -ErrorAction Stop',
      "  'OK'",
      "} catch { 'ERR:' + $_.Exception.Message }",
    ].filter(Boolean).join('\n');
    const out = (await runPowerShell(script, { timeout: 120000 })).trim();
    if (!out.endsWith('OK')) {
      const msg = out.replace(/^.*ERR:/s, '').trim();
      const cancelled = /cancel/i.test(msg);
      return { ok: false, cancelled, message: cancelled ? 'A desinstalação foi cancelada.' : `Não foi possível abrir o desinstalador: ${msg}` };
    }
    watchRemoval(it);
    return { ok: true, message: 'O desinstalador foi aberto. Siga as instruções dele; o Lupa atualiza a lista quando terminar.' };
  }

  if (u.type === 'appx') {
    const script = `try { Remove-AppxPackage -Package ${psQuote(u.fullName)} -ErrorAction Stop; 'OK' } catch { 'ERR:' + $_.Exception.Message }`;
    const out = (await runPowerShell(script, { timeout: 300000 })).trim();
    if (!out.endsWith('OK')) return { ok: false, message: `O Windows recusou a remoção: ${out.replace(/^.*ERR:/s, '').trim()}` };
    markRemoved(it.id);
    return { ok: true, removed: true, message: `${it.name} foi removido.` };
  }

  if (u.type === 'url' || u.type === 'launcher') {
    await shell.openExternal(u.url);
    watchRemoval(it);
    return {
      ok: true,
      message: u.hint || (it.platform === 'steam' ? 'O Steam vai pedir para você confirmar a desinstalação.' : 'A plataforma do jogo foi aberta para concluir a desinstalação.'),
    };
  }
  throw new Error('Tipo de desinstalação desconhecido.');
}

function readAsDataUrl(file) {
  try {
    const buf = fs.readFileSync(file);
    const ext = path.extname(file).toLowerCase();
    const mime = ext === '.png' ? 'image/png' : ext === '.ico' ? 'image/x-icon' : 'image/jpeg';
    return `data:${mime};base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }
}

// Logos de apps da Store têm qualificadores no nome (StoreLogo.scale-200.png).
function resolveAppxLogo(logoPath) {
  if (fs.existsSync(logoPath)) return logoPath;
  const dir = path.dirname(logoPath);
  const ext = path.extname(logoPath).toLowerCase();
  const base = path.basename(logoPath, ext).toLowerCase();
  let files;
  try { files = fs.readdirSync(dir); } catch { return ''; }
  const matches = files.filter((f) => f.toLowerCase().startsWith(base + '.') && f.toLowerCase().endsWith(ext));
  if (!matches.length) return '';
  const prefer = ['scale-200', 'scale-150', 'targetsize-48', 'scale-100', 'targetsize-32'];
  for (const p of prefer) {
    const hit = matches.find((m) => m.toLowerCase().includes(p) && !m.toLowerCase().includes('contrast'));
    if (hit) return path.join(dir, hit);
  }
  return path.join(dir, matches.find((m) => !m.toLowerCase().includes('contrast')) || matches[0]);
}

async function getArt(id) {
  if (iconCache.has(id)) return iconCache.get(id);
  const it = state.byId.get(id);
  if (!it) return null;
  const out = { icon: null, image: null };
  if (it.image) out.image = readAsDataUrl(it.image);
  if (it.logo) {
    const p = resolveAppxLogo(it.logo);
    if (p) out.icon = readAsDataUrl(p);
  }
  if (!out.icon && it.iconPath && /\.ico$/i.test(it.iconPath) && fs.existsSync(it.iconPath)) {
    // .ico: o Windows devolveria o ícone genérico de "arquivo .ico"; lemos a imagem em si
    out.icon = readAsDataUrl(it.iconPath);
  }
  if (!out.icon && it.iconPath && fs.existsSync(it.iconPath)) {
    try {
      const img = await app.getFileIcon(it.iconPath, { size: 'large' });
      if (!img.isEmpty()) out.icon = img.toDataURL();
    } catch { /* sem ícone */ }
  }
  iconCache.set(id, out);
  return out;
}

// ------------------------------------------------------------------ arquivos

function scanRules() {
  const rules = [];
  for (const it of state.items) {
    if (!it.location || inventory.isSharedRoot(it.location)) continue;
    rules.push([it.location.toLowerCase(), it.kind === 'game' ? HINT.games : HINT.apps]);
  }
  return rules;
}

async function startScan(roots) {
  if (state.scanning) throw new Error('Já existe um escaneamento em andamento.');
  if (state.dupsRunning) throw new Error('Aguarde a busca de duplicados terminar.');
  const valid = (Array.isArray(roots) ? roots : [])
    .filter((r) => typeof r === 'string' && path.isAbsolute(r))
    .filter((r) => { try { return fs.statSync(r).isDirectory(); } catch { return false; } });
  if (!valid.length) throw new Error('Escolha pelo menos um disco ou pasta válida.');
  // As pastas dos programas/jogos detectados ajudam a classificar os arquivos.
  if (state.loading) await state.loading.catch(() => {});
  else if (!state.loadedAt) await loadInventory().catch(() => {});
  state.scanning = true;
  state.scanRoots = valid;
  state.indexReady = false;
  send('scan:state', { running: true, roots: valid });
  try {
    const summary = await indexWorker.call('scan', { roots: valid, rules: scanRules() });
    state.indexReady = true;
    settings.set('lastRoots', valid);
    send('scan:state', { running: false, summary });
    return summary;
  } catch (err) {
    send('scan:state', { running: false, error: err.message });
    throw err;
  } finally {
    state.scanning = false;
  }
}

function friendlyTrashError(err) {
  const msg = String((err && err.message) || err || '');
  if (/abort|E_ABORT|0x80004004/i.test(msg)) return 'O Windows não pôde enviar para a Lixeira (talvez seja grande demais para ela). Nada foi apagado.';
  if (/denied|acesso negado|0x80070005/i.test(msg)) return 'Acesso negado. O arquivo pode estar em uso ou exigir permissão de administrador.';
  if (/in use|sendo usado|0x80070020/i.test(msg)) return 'O arquivo está em uso por outro programa.';
  return msg || 'Falha desconhecida.';
}

async function trashItems(items) {
  const list = Array.isArray(items) ? items.slice(0, 20000) : [];
  if (DEMO) return { done: 0, removed: [], failed: list.map((it) => ({ path: it && it.path, reason: 'Modo demonstração: nada foi apagado.' })), summary: null };
  const known = knownInstallDirs();
  const done = [];
  const failed = [];
  let i = 0;
  for (const it of list) {
    i++;
    if (!it || typeof it.path !== 'string') continue;
    const chk = checkPath(it.path, { knownInstallDirs: known });
    if (chk.level === 'blocked') {
      failed.push({ path: it.path, reason: chk.reason });
      continue;
    }
    if (!fs.existsSync(it.path)) {
      done.push(it);
      continue;
    }
    try {
      await shell.trashItem(it.path);
      done.push(it);
    } catch (err) {
      failed.push({ path: it.path, reason: friendlyTrashError(err) });
    }
    if (list.length > 3) send('trash:progress', { done: i, total: list.length });
  }
  let summary = null;
  if (done.length && state.indexReady && !state.scanning) {
    try {
      const r = await indexWorker.call('markDeleted', { items: done.map((d) => ({ kind: d.kind, id: d.id, path: d.path })) });
      summary = r.summary;
    } catch { /* índice indisponível */ }
  }
  return { done: done.length, removed: done.map((d) => d.path), failed, summary };
}

function indexCall(type, payload) {
  if (state.scanning) return Promise.reject(new Error('Escaneamento em andamento.'));
  return indexWorker.call(type, payload);
}

// ------------------------------------------------------------------ IPC

function registerIpc() {
  ipcMain.handle('app:info', () => ({
    version: app.getVersion(),
    scanning: state.scanning,
    scanRoots: state.scanRoots,
    indexReady: state.indexReady,
    lastRoots: settings.get('lastRoots') || [],
    showSystemApps: Boolean(settings.get('showSystemApps')),
    home: DEMO ? DEMO.home : os.homedir(),
  }));
  ipcMain.handle('drives:list', () => (DEMO ? DEMO.drives : inventory.listDrives()));

  ipcMain.handle('inventory:load', (_e, force) => loadInventory(Boolean(force)));
  ipcMain.handle('inventory:art', (_e, id) => getArt(String(id)));
  ipcMain.handle('inventory:uninstall', (_e, id) => uninstall(String(id)));
  ipcMain.handle('inventory:setKind', (_e, id, kind) => {
    const it = state.byId.get(String(id));
    if (!it) throw new Error('Item não encontrado.');
    settings.setOverride(it.id, kind);
    it.kind = kind === 'game' || kind === 'app' ? kind : it.kind;
    it.kindOverride = true;
    if (it.kind === 'game' && (it.platform === 'win32' || it.platform === 'store')) it.platform = 'other';
    if (it.kind === 'app' && it.platform === 'other') it.platform = it.source === 'store' ? 'store' : 'win32';
    return publicItem(it);
  });
  ipcMain.handle('settings:set', (_e, key, value) => {
    if (key === 'showSystemApps') settings.set(key, Boolean(value));
    return true;
  });

  ipcMain.handle('scan:start', (_e, roots) => startScan(roots));
  ipcMain.handle('scan:cancel', () => { if (state.scanning) indexWorker.cancel(); return true; });
  ipcMain.handle('files:summary', () => (state.scanning ? null : indexWorker.call('summary')));
  ipcMain.handle('files:query', (_e, q) => indexCall('query', q || {}));
  ipcMain.handle('files:children', (_e, dirId) => indexCall('children', { dirId: Number(dirId) }));
  ipcMain.handle('files:extensions', (_e, dirId, category) =>
    indexCall('extensions', {
      dirId: dirId === null || dirId === undefined ? null : Number(dirId),
      category: typeof category === 'string' ? category : null,
    }));
  ipcMain.handle('files:largest', (_e, limit) => indexCall('largest', { limit: Number(limit) || 10 }));
  ipcMain.handle('files:topDirs', (_e, limit) => indexCall('topDirs', { limit: Number(limit) || 8 }));
  ipcMain.handle('files:findDir', (_e, p) => indexCall('findDir', { path: String(p) }));

  ipcMain.handle('dups:find', async (_e, opts) => {
    if (state.dupsRunning) throw new Error('A busca de duplicados já está rodando.');
    state.dupsRunning = true;
    try {
      return await indexCall('duplicates', opts || {});
    } finally {
      state.dupsRunning = false;
    }
  });
  ipcMain.handle('dups:cancel', () => { if (state.dupsRunning) indexWorker.cancel(); return true; });

  ipcMain.handle('fs:check', (_e, paths) => {
    const known = knownInstallDirs();
    return (Array.isArray(paths) ? paths : []).map((p) => ({ path: p, ...checkPath(p, { knownInstallDirs: known }) }));
  });
  ipcMain.handle('fs:trash', (_e, items) => trashItems(items));

  ipcMain.handle('shell:show', (_e, p) => {
    if (typeof p === 'string' && fs.existsSync(p)) shell.showItemInFolder(p);
    return true;
  });
  ipcMain.handle('shell:open', async (_e, p) => {
    if (typeof p !== 'string' || !fs.existsSync(p)) return 'Caminho não encontrado.';
    let isDir = false;
    try { isDir = fs.statSync(p).isDirectory(); } catch { /* ignora */ }
    if (!isDir && EXEC_EXT.test(p)) {
      shell.showItemInFolder(p);
      return '';
    }
    return shell.openPath(p);
  });
  ipcMain.handle('shell:system', (_e, which) => {
    if (which === 'apps') return shell.openExternal('ms-settings:appsfeatures');
    if (which === 'storage') return shell.openExternal('ms-settings:storagesense');
    if (which === 'recycle') {
      execFile('explorer.exe', ['shell:RecycleBinFolder'], { windowsHide: false }, () => {});
      return true;
    }
    return false;
  });
  ipcMain.handle('clipboard:write', (_e, text) => {
    clipboard.writeText(String(text || ''));
    return true;
  });
  ipcMain.handle('dialog:pickFolder', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Escolha uma pasta para escanear', properties: ['openDirectory'] });
    return r.canceled ? null : r.filePaths[0];
  });
}

// ------------------------------------------------------------------ janela

function createWindow() {
  win = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 1080,
    minHeight: 660,
    show: false,
    backgroundColor: '#0a0d14',
    title: 'Lupa',
    icon: path.join(__dirname, '..', 'assets', 'icon.ico'),
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#0a0d14', symbolColor: '#aab4c8', height: 42 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });
  win.removeMenu();
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.once('ready-to-show', () => { if (!SMOKE) win.show(); });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

app.whenReady().then(async () => {
  settings = new Settings(app.getPath('userData'));
  indexWorker = new WorkerClient('index');
  indexWorker.on('scan-progress', (p) => send('scan:progress', p));
  indexWorker.on('dups-progress', (p) => send('dups:progress', p));
  registerIpc();

  if (SMOKE) {
    await require('./smoke').run({ app, createWindow, getWin: () => win, startScan, loadInventory, indexCall, trashItems });
    return;
  }
  createWindow();
  if (CAPTURE_DIR) require('./smoke').capture({ app, getWin: () => win, dir: CAPTURE_DIR, startScan, scanPath: process.env.LUPA_CAPTURE_SCAN || '' });
});

app.on('second-instance', () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});

app.on('window-all-closed', () => app.quit());

app.on('before-quit', () => {
  for (const w of watchers.values()) clearInterval(w.timer);
  if (indexWorker) indexWorker.terminate();
  if (measureWorker) measureWorker.terminate();
});
