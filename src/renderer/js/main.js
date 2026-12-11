// Casca da aplicação: estado, navegação, barra lateral, seleção e eventos do processo principal.

import { h, fill, add, icon, button, formatBytes, formatCount, plural, timeAgo, formatDuration } from './util.js';
import { Selection, toast, trashFlow, openScanDialog, updateScanLive, needsIndexState, closeMenu, clearArtCache } from './ui.js';
import overview from './views/overview.js';
import apps from './views/apps.js';
import games from './views/games.js';
import files from './views/files.js';
import folders from './views/folders.js';
import types from './views/types.js';
import duplicates from './views/duplicates.js';

const api = window.lupa;

const ROUTES = {
  overview: { label: 'Visão geral', icon: 'overview', mount: overview },
  apps: { label: 'Programas', icon: 'apps', mount: apps },
  games: { label: 'Jogos', icon: 'games', mount: games },
  files: { label: 'Arquivos', icon: 'files', mount: files, needsIndex: true, what: 'A lista de arquivos' },
  folders: { label: 'Pastas', icon: 'folders', mount: folders, needsIndex: true, what: 'O mapa de pastas' },
  types: { label: 'Tipos de arquivo', icon: 'types', mount: types, needsIndex: true, what: 'O resumo por tipo' },
  duplicates: { label: 'Duplicados', icon: 'duplicates', mount: duplicates, needsIndex: true, what: 'A busca de duplicados' },
};

const NAV = ['overview', 'apps', 'games', '|Armazenamento', 'files', 'folders', 'types', 'duplicates'];

const store = {
  info: null,
  drives: [],
  inventory: { items: [], loaded: false, loading: false, errors: [], measuring: false },
  scan: { running: false, startedAt: 0, roots: [], progress: null, summary: null, error: null },
};

const listeners = new Map();
const selection = new Selection();
let current = { route: null, params: {}, cleanup: null };

const app = {
  api,
  store,
  selection,
  on(event, cb) {
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event).add(cb);
    return () => listeners.get(event).delete(cb);
  },
  emit(event, data) {
    for (const cb of listeners.get(event) || []) {
      try {
        cb(data);
      } catch (err) {
        console.error(err);
      }
    }
  },
  navigate,
  currentRoute: () => current.route,
  indexReady: () => Boolean(store.scan.summary) && !store.scan.running,
  startScan,
  quickScan,
  expectedScanBytes,
  removeItem,
  setKind,
  showFolder,
  openPath,
  afterTrash,
  reloadInventory: () => loadInventory(true),
};

window.__lupa = app; // usado pelos testes automáticos

// ------------------------------------------------------------------ navegação

function navigate(route, params = {}) {
  if (!ROUTES[route]) route = 'overview';
  closeMenu();
  if (current.cleanup) {
    try {
      current.cleanup();
    } catch (err) {
      console.error(err);
    }
  }
  current = { route, params, cleanup: null };
  selection.clear();
  const main = document.getElementById('main');
  main.scrollTop = 0;
  const def = ROUTES[route];
  const container = h('div', { class: `view view-${route}` });
  fill(main, container);
  if (def.needsIndex && !app.indexReady()) {
    add(container, 
      h('header', { class: 'page-head' }, h('div', { class: 'page-titles' }, h('h1', null, def.label))),
      needsIndexState(app, def.label, def.what),
    );
  } else {
    current.cleanup = def.mount(container, app, params) || null;
  }
  renderNav();
}

function renderNav() {
  const nav = document.getElementById('nav');
  const inv = store.inventory;
  const appCount = inv.items.filter((i) => i.kind === 'app' && !i.system).length;
  const gameCount = inv.items.filter((i) => i.kind === 'game').length;
  const counts = { apps: inv.loaded ? appCount : null, games: inv.loaded ? gameCount : null };
  fill(nav, 
    ...NAV.map((id) => {
      if (id.startsWith('|')) return h('div', { class: 'nav-section' }, id.slice(1));
      const r = ROUTES[id];
      const count = counts[id];
      return h(
        'button',
        {
          type: 'button',
          class: `nav-item ${current.route === id ? 'active' : ''}`,
          onclick: () => navigate(id),
          dataset: { route: id },
        },
        icon(r.icon, 19),
        h('span', { class: 'nav-label' }, r.label),
        count !== null && count !== undefined ? h('span', { class: 'nav-count' }, formatCount(count)) : null,
        r.needsIndex && !app.indexReady() ? h('span', { class: 'nav-dot', title: 'Precisa escanear' }) : null,
      );
    }),
  );
}

// ------------------------------------------------------------------ widget de escaneamento (barra lateral)

function renderScanWidget() {
  const el = document.getElementById('scan-widget');
  const s = store.scan;
  if (s.running) {
    fill(el, 
      h(
        'div',
        { class: 'scan-widget running' },
        h('div', { class: 'scan-widget-title' }, h('span', { class: 'spinner spinner-sm' }), 'Escaneando…'),
        h('div', { class: 'meter' }, h('span', { class: 'scan-live-bar' })),
        h(
          'div',
          { class: 'scan-widget-stats' },
          h('span', { class: 'scan-live-files' }, '0'),
          ' arquivos · ',
          h('span', { class: 'scan-live-bytes' }, '0 B'),
        ),
        button('Cancelar', () => api.cancelScan(), { kind: 'ghost', size: 'sm', iconName: 'stop' }),
      ),
    );
    updateScanLive(app, el);
    return;
  }
  if (s.summary) {
    const sm = s.summary;
    fill(el, 
      h(
        'div',
        { class: 'scan-widget' },
        h('div', { class: 'scan-widget-title' }, icon('check', 16), sm.cancelled ? 'Escaneamento parcial' : 'Arquivos escaneados'),
        h('div', { class: 'scan-widget-stats' }, `${formatCount(sm.totalFiles)} arquivos · ${formatBytes(sm.totalSize)}`),
        h('div', { class: 'scan-widget-stats muted js-scan-age' }, `${timeAgo(sm.finishedAt)} · levou ${formatDuration(sm.durationMs)}`),
        h(
          'div',
          { class: 'row gap-sm' },
          button('Escanear de novo', () => startScan(s.roots.length ? s.roots : (store.info && store.info.lastRoots) || []), { kind: 'ghost', size: 'sm', iconName: 'refresh' }),
          button('', () => openScanDialog(app), { kind: 'ghost', size: 'sm', iconName: 'plus', title: 'Escolher discos e pastas' }),
        ),
      ),
    );
    return;
  }
  fill(el, 
    h(
      'div',
      { class: 'scan-widget' },
      h('div', { class: 'scan-widget-title' }, icon('info', 16), 'Arquivos não escaneados'),
      h('div', { class: 'scan-widget-stats muted' }, 'Programas e jogos já aparecem. Escaneie para ver arquivos e pastas.'),
      button('Escanear agora', () => quickScan(), { kind: 'primary', size: 'sm', iconName: 'search' }),
      button('Escolher discos…', () => openScanDialog(app), { kind: 'ghost', size: 'sm' }),
    ),
  );
}

function renderTitleStatus() {
  const el = document.getElementById('titlebar-status');
  const parts = [];
  if (store.inventory.loading) parts.push(h('span', { class: 'chip-status' }, h('span', { class: 'spinner spinner-xs' }), 'Lendo programas instalados…'));
  else if (store.inventory.measuring) parts.push(h('span', { class: 'chip-status' }, h('span', { class: 'spinner spinner-xs' }), 'Medindo o tamanho dos programas…'));
  if (store.scan.running) parts.push(h('span', { class: 'chip-status' }, h('span', { class: 'spinner spinner-xs' }), 'Escaneando arquivos…'));
  fill(el, ...parts);
}

// ------------------------------------------------------------------ barra de seleção

function renderSelectionBar() {
  const bar = document.getElementById('selection-bar');
  if (!selection.size) {
    bar.hidden = true;
    fill(bar);
    return;
  }
  const items = selection.items();
  bar.hidden = false;
  fill(bar, 
    h(
      'div',
      { class: 'selection-info' },
      h('b', null, plural(selection.size, 'selecionado', 'selecionados')),
      h('span', null, formatBytes(selection.totalBytes())),
    ),
    items.length === 1 ? button('Mostrar na pasta', () => api.show(items[0].path), { kind: 'ghost', size: 'sm', iconName: 'folder' }) : null,
    button('Limpar seleção', () => selection.clear(), { kind: 'ghost', size: 'sm' }),
    button('Mover para a Lixeira', () => trashFlow(app, selection.items()), { kind: 'danger', size: 'sm', iconName: 'trash' }),
  );
}

// ------------------------------------------------------------------ ações

function expectedScanBytes() {
  const roots = store.scan.roots || [];
  let total = 0;
  for (const r of roots) {
    const d = store.drives.find((x) => x.root.toLowerCase() === String(r).toLowerCase());
    if (!d) return 0; // pasta avulsa: sem estimativa
    total += d.used;
  }
  return total;
}

async function quickScan() {
  if (!store.drives.length) {
    try {
      store.drives = await api.drives();
    } catch {
      store.drives = [];
    }
  }
  const last = (store.info && store.info.lastRoots) || [];
  const roots = last.length ? last : store.drives.filter((d) => !d.removable).map((d) => d.root);
  if (!roots.length) {
    openScanDialog(app);
    return;
  }
  startScan(roots);
}

async function startScan(roots) {
  if (!roots || !roots.length) {
    openScanDialog(app);
    return;
  }
  store.scan.roots = roots;
  try {
    await api.scan(roots);
    if (store.info) store.info.lastRoots = roots;
  } catch (err) {
    if (!/em andamento/.test(err.message)) toast(err.message, { type: 'error' });
  }
}

async function loadInventory(force = false) {
  const inv = store.inventory;
  inv.loading = true;
  renderTitleStatus();
  app.emit('inventory');
  try {
    const r = await api.inventory(force);
    inv.items = r.items;
    inv.errors = r.errors || [];
    inv.loaded = true;
    if (force) clearArtCache();
    if (inv.errors.length) toast(`Algumas fontes não puderam ser lidas: ${inv.errors.join('; ')}`, { type: 'error' });
  } catch (err) {
    toast(`Não foi possível ler os programas instalados: ${err.message}`, { type: 'error' });
  } finally {
    inv.loading = false;
    renderTitleStatus();
    renderNav();
    app.emit('inventory');
  }
}

function removeItem(id, announce = true) {
  const inv = store.inventory;
  const it = inv.items.find((x) => x.id === id);
  if (!it) return;
  inv.items = inv.items.filter((x) => x.id !== id);
  if (announce) toast(`${it.name} foi desinstalado.`, { type: 'success' });
  renderNav();
  app.emit('inventory');
}

async function setKind(item, kind) {
  try {
    const updated = await api.setKind(item.id, kind);
    const idx = store.inventory.items.findIndex((x) => x.id === item.id);
    if (idx >= 0) store.inventory.items[idx] = { ...store.inventory.items[idx], ...updated };
    toast(kind === 'game' ? `${item.name} agora aparece em Jogos.` : `${item.name} agora aparece em Programas.`, {
      type: 'success',
      action: { label: 'Ver', onClick: () => navigate(kind === 'game' ? 'games' : 'apps') },
    });
    renderNav();
    app.emit('inventory');
  } catch (err) {
    toast(err.message, { type: 'error' });
  }
}

async function showFolder(path) {
  if (!app.indexReady()) {
    toast('Escaneie os arquivos primeiro para ver o detalhamento da pasta.', { type: 'info' });
    return;
  }
  try {
    const id = await api.findDir(path);
    if (id >= 0) navigate('folders', { dirId: id });
    else toast('Esta pasta não está no último escaneamento. Inclua o disco dela e escaneie de novo.', { type: 'info' });
  } catch (err) {
    toast(err.message, { type: 'error' });
  }
}

async function openPath(p) {
  const err = await api.open(p);
  if (err) toast(`Não foi possível abrir: ${err}`, { type: 'error' });
}

function afterTrash(result) {
  if (result.summary) store.scan.summary = result.summary;
  if (result.removed && result.removed.length) selection.remove(result.removed);
  renderScanWidget();
  app.emit('trashed', result);
}

// ------------------------------------------------------------------ eventos do processo principal

function wireEvents() {
  let liveTimer = null;
  api.on('scan:progress', (p) => {
    store.scan.progress = p;
    if (liveTimer) return;
    liveTimer = requestAnimationFrame(() => {
      liveTimer = null;
      updateScanLive(app);
    });
  });

  api.on('scan:state', (s) => {
    const sc = store.scan;
    if (s.running) {
      sc.running = true;
      sc.startedAt = Date.now();
      sc.roots = s.roots || sc.roots;
      sc.progress = { files: 0, bytes: 0, current: '' };
      sc.error = null;
      selection.clear();
    } else {
      sc.running = false;
      if (s.summary) {
        sc.summary = s.summary;
        if (s.summary.cancelled) toast('Escaneamento cancelado. Os resultados mostram só o que foi lido até ali.', { type: 'info' });
        else toast(`Pronto! ${plural(s.summary.totalFiles, 'arquivo', 'arquivos')} (${formatBytes(s.summary.totalSize)}) em ${formatDuration(s.summary.durationMs)}.`, { type: 'success' });
      }
      if (s.error) {
        sc.error = s.error;
        toast(`O escaneamento falhou: ${s.error}`, { type: 'error' });
      }
    }
    renderScanWidget();
    renderTitleStatus();
    const def = ROUTES[current.route];
    // os ids de pastas mudam a cada escaneamento: telas de arquivos recomeçam sem filtros de pasta
    if (def && def.needsIndex) navigate(current.route, s.running ? current.params : {});
    else renderNav();
    app.emit('scan', s);
  });

  api.on('dups:progress', (p) => app.emit('dups-progress', p));

  let pendingSizes = [];
  let sizeTimer = null;
  api.on('inventory:sizes', (updates) => {
    pendingSizes.push(...updates);
    if (sizeTimer) return;
    sizeTimer = setTimeout(() => {
      sizeTimer = null;
      const map = new Map(pendingSizes.map((u) => [u.id, u]));
      pendingSizes = [];
      for (const it of store.inventory.items) {
        const u = map.get(it.id);
        if (u) {
          it.size = u.size;
          it.sizeSource = u.sizeSource;
        }
      }
      app.emit('inventory-sizes');
    }, 600);
  });
  api.on('inventory:measuring', (m) => {
    store.inventory.measuring = m.running;
    renderTitleStatus();
    app.emit('inventory-sizes');
  });
  api.on('inventory:removed', ({ id }) => removeItem(id, true));

  selection.subscribe(renderSelectionBar);

  // tempo decorrido e "há X min" se atualizam sozinhos
  setInterval(() => {
    if (store.scan.running) updateScanLive(app);
    else if (store.scan.summary) {
      const age = document.querySelector('.js-scan-age');
      if (age) age.textContent = `${timeAgo(store.scan.summary.finishedAt)} · levou ${formatDuration(store.scan.summary.durationMs)}`;
    }
  }, 1000);

  window.addEventListener('keydown', (e) => {
    if (!selection.size || document.querySelector('.modal-backdrop')) return;
    const tag = document.activeElement && document.activeElement.tagName;
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(tag) && document.activeElement.type !== 'checkbox') return;
    if (e.key === 'Escape') selection.clear();
    if (e.key === 'Delete') {
      e.preventDefault();
      trashFlow(app, selection.items());
    }
  });
  window.addEventListener('unhandledrejection', (e) => {
    const msg = e.reason && e.reason.message ? e.reason.message : String(e.reason);
    if (/Escaneamento em andamento/.test(msg)) return;
    toast(msg, { type: 'error' });
  });
}

// ------------------------------------------------------------------ início

async function boot() {
  wireEvents();
  try {
    store.info = await api.info();
  } catch {
    store.info = { lastRoots: [], showSystemApps: false };
  }
  if (store.info.scanning) {
    store.scan.running = true;
    store.scan.startedAt = Date.now();
    store.scan.roots = store.info.scanRoots || [];
  } else if (store.info.indexReady) {
    try {
      store.scan.summary = await api.summary();
      store.scan.roots = store.info.lastRoots || [];
    } catch {
      /* sem índice */
    }
  }
  renderScanWidget();
  renderSelectionBar();
  navigate('overview');
  loadInventory(false);
  api
    .drives()
    .then((d) => {
      store.drives = d;
      app.emit('drives');
    })
    .catch(() => {});
}

boot();
