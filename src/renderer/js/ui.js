// Componentes compartilhados: avisos, janelas, menus, seleção e fluxos de ação.

import { h, fill, add, icon, button, iconButton, formatBytes, formatCount, plural, hueOf, pct, formatDuration, timeAgo, emptyState } from './util.js';

// ------------------------------------------------------------------ avisos (toasts)

export function toast(message, opts = {}) {
  const root = document.getElementById('toasts');
  let timer = null;
  const close = () => {
    clearTimeout(timer);
    el.classList.remove('show');
    setTimeout(() => el.remove(), 220);
  };
  const el = h(
    'div',
    { class: `toast toast-${opts.type || 'info'}`, role: 'status' },
    icon(opts.type === 'error' ? 'warning' : opts.type === 'success' ? 'check' : 'info', 18),
    h('div', { class: 'toast-msg' }, message),
    opts.action
      ? h('button', { class: 'btn btn-sm btn-ghost', type: 'button', onclick: () => { opts.action.onClick(); close(); } }, opts.action.label)
      : null,
    iconButton('close', 'Fechar', close, 'icon-btn-sm'),
  );
  add(root, el);
  while (root.children.length > 4) root.firstElementChild.remove();
  requestAnimationFrame(() => el.classList.add('show'));
  timer = setTimeout(close, opts.timeout ?? (opts.type === 'error' ? 9000 : 6000));
  return close;
}

// ------------------------------------------------------------------ janelas (modais)

export function openModal({ title, body, actions = [], wide = false, onClose }) {
  const root = document.getElementById('modal-root');
  let busy = false;
  let closed = false;
  const footer = h('div', { class: 'modal-actions' });
  const dialog = h(
    'div',
    { class: `modal ${wide ? 'modal-wide' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div', { class: 'modal-head' }, h('h2', null, title), iconButton('close', 'Fechar', () => { if (!busy) close(); })),
    h('div', { class: 'modal-body' }, body),
    footer,
  );
  const backdrop = h('div', { class: 'modal-backdrop' }, dialog);
  backdrop.addEventListener('mousedown', (e) => {
    if (e.target === backdrop && !busy) close();
  });
  const onKey = (e) => {
    if (e.key === 'Escape' && !busy) close();
  };
  document.addEventListener('keydown', onKey);

  const buttons = actions.map((a) =>
    h(
      'button',
      {
        type: 'button',
        class: `btn ${a.kind ? 'btn-' + a.kind : ''}`,
        disabled: a.disabled,
        onclick: () => a.onClick && a.onClick(api),
      },
      a.icon ? icon(a.icon, 17) : null,
      h('span', null, a.label),
    ),
  );
  add(footer, ...buttons);

  function close(result) {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey);
    backdrop.classList.remove('show');
    setTimeout(() => backdrop.remove(), 160);
    if (onClose) onClose(result);
  }

  const api = {
    close,
    buttons,
    dialog,
    setBusy(v) {
      busy = v;
      buttons.forEach((b) => { b.disabled = v || b.dataset.locked === '1'; });
    },
    lock(index, locked) {
      const b = buttons[index];
      if (!b) return;
      b.dataset.locked = locked ? '1' : '0';
      b.disabled = locked || busy;
    },
  };
  add(root, backdrop);
  requestAnimationFrame(() => {
    backdrop.classList.add('show');
    // em ações destrutivas o foco fica em "Cancelar": um Enter acidental não apaga nada
    const primary = buttons[buttons.length - 1];
    if (primary && !primary.disabled && !primary.classList.contains('btn-danger')) primary.focus();
    else if (buttons[0]) buttons[0].focus();
  });
  return api;
}

export function confirmDialog({ title, message, confirmLabel = 'Confirmar', danger = false, details = null }) {
  return new Promise((resolve) => {
    const m = openModal({
      title,
      body: h('div', { class: 'stack' }, message ? h('p', null, message) : null, details),
      actions: [
        { label: 'Cancelar', onClick: () => m.close(false) },
        { label: confirmLabel, kind: danger ? 'danger' : 'primary', onClick: () => m.close(true) },
      ],
      onClose: (r) => resolve(r === true),
    });
  });
}

// ------------------------------------------------------------------ menu de contexto

let openMenuEl = null;
let menuCleanup = null;

export function closeMenu() {
  if (menuCleanup) menuCleanup();
  menuCleanup = null;
  if (openMenuEl) openMenuEl.remove();
  openMenuEl = null;
}

/** anchor: MouseEvent (abre no ponteiro) ou elemento (abre abaixo dele). */
export function openMenu(anchor, items) {
  closeMenu();
  const root = document.getElementById('menu-root');
  const menu = h(
    'div',
    { class: 'menu', role: 'menu' },
    items.filter(Boolean).map((it) =>
      it === 'sep'
        ? h('div', { class: 'menu-sep' })
        : h(
            'button',
            {
              type: 'button',
              role: 'menuitem',
              class: `menu-item ${it.danger ? 'danger' : ''}`,
              disabled: it.disabled,
              title: it.title || null,
              onclick: () => {
                closeMenu();
                it.onClick();
              },
            },
            it.icon ? icon(it.icon, 16) : h('span', { class: 'icon' }),
            h('span', null, it.label),
          ),
    ),
  );
  add(root, menu);
  let x;
  let y;
  if (anchor && typeof anchor.clientX === 'number' && anchor.clientX > 0) {
    x = anchor.clientX;
    y = anchor.clientY;
  } else {
    const el = anchor && anchor.currentTarget ? anchor.currentTarget : anchor;
    const r = el.getBoundingClientRect();
    x = r.right - menu.offsetWidth;
    y = r.bottom + 4;
  }
  const mw = menu.offsetWidth;
  const mh = menu.offsetHeight;
  x = Math.max(8, Math.min(x, window.innerWidth - mw - 8));
  if (y + mh > window.innerHeight - 8) y = Math.max(8, y - mh - 8);
  menu.style.left = `${x}px`;
  menu.style.top = `${y}px`;
  openMenuEl = menu;

  const onDown = (e) => { if (!menu.contains(e.target)) closeMenu(); };
  const onKey = (e) => { if (e.key === 'Escape') closeMenu(); };
  const onScroll = () => closeMenu();
  setTimeout(() => {
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    document.addEventListener('scroll', onScroll, true);
    window.addEventListener('blur', onScroll);
  }, 0);
  menuCleanup = () => {
    document.removeEventListener('mousedown', onDown);
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('scroll', onScroll, true);
    window.removeEventListener('blur', onScroll);
  };
}

export function moreButton(onOpen) {
  return iconButton('more', 'Mais ações', (e) => {
    e.stopPropagation();
    onOpen(e.currentTarget);
  }, 'more-btn');
}

// ------------------------------------------------------------------ seleção

export class Selection {
  constructor() {
    this.map = new Map();
    this.subs = new Set();
  }

  has(path) {
    return this.map.has(path);
  }

  set(item, on) {
    if (on) this.map.set(item.path, item);
    else this.map.delete(item.path);
    this._emit();
  }

  setMany(items, on) {
    for (const it of items) {
      if (on) this.map.set(it.path, it);
      else this.map.delete(it.path);
    }
    this._emit();
  }

  remove(paths) {
    let changed = false;
    for (const p of paths) changed = this.map.delete(p) || changed;
    if (changed) this._emit();
  }

  clear() {
    if (!this.map.size) return;
    this.map.clear();
    this._emit();
  }

  get size() {
    return this.map.size;
  }

  items() {
    return [...this.map.values()];
  }

  /** Soma sem contar duas vezes arquivos que estão dentro de uma pasta também selecionada. */
  totalBytes() {
    const dirs = this.items().filter((i) => i.kind === 'dir').map((i) => i.path.toLowerCase() + '\\');
    let total = 0;
    for (const it of this.map.values()) {
      const lower = it.path.toLowerCase();
      if (dirs.some((d) => lower.startsWith(d))) continue;
      total += it.size || 0;
    }
    return total;
  }

  subscribe(cb) {
    this.subs.add(cb);
    return () => this.subs.delete(cb);
  }

  _emit() {
    for (const cb of this.subs) cb(this);
  }
}

export function fileItem(f) {
  return { kind: 'file', id: f.id, path: f.path, name: f.name, size: f.cloud ? 0 : f.size };
}

export function dirItem(d) {
  return { kind: 'dir', id: d.id, path: d.path, name: d.name, size: d.size };
}

// ------------------------------------------------------------------ imagens e ícones de programas

const artCache = new Map();
const artPending = new Map();
let artObserver = null;

function applyArt(el, art) {
  if (!art || !el.isConnected) return;
  const prefer = el.dataset.artPrefer;
  const src = prefer === 'image' ? art.image || art.icon : art.icon || art.image;
  if (!src) return;
  const isCover = prefer === 'image' && Boolean(art.image);
  fill(el, h('img', { src, alt: '', draggable: 'false' }));
  el.classList.add('has-art');
  if (isCover) el.classList.add('is-cover');
}

function loadArt(el) {
  const id = el.dataset.artId;
  if (artCache.has(id)) return applyArt(el, artCache.get(id));
  let p = artPending.get(id);
  if (!p) {
    p = window.lupa.art(id).catch(() => null).then((art) => {
      artCache.set(id, art);
      artPending.delete(id);
      return art;
    });
    artPending.set(id, p);
  }
  p.then((art) => applyArt(el, art));
}

/** Avatar com a inicial do nome; troca pelo ícone/imagem real quando aparece na tela. */
export function artBox(item, { prefer = 'icon', className = 'avatar' } = {}) {
  const letter = (item.name || '?').trim().charAt(0).toUpperCase();
  const el = h(
    'div',
    { class: className, style: { '--h': hueOf(item.name || item.id) }, dataset: { artId: item.id, artPrefer: prefer } },
    h('span', { class: 'avatar-letter' }, letter),
  );
  if (!item.hasArt) return el;
  if (artCache.has(item.id)) {
    applyArt(el, artCache.get(item.id));
    // o elemento ainda não está no documento: aplica no próximo quadro
    requestAnimationFrame(() => applyArt(el, artCache.get(item.id)));
    return el;
  }
  if (!artObserver) {
    artObserver = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          artObserver.unobserve(e.target);
          loadArt(e.target);
        }
      },
      { rootMargin: '300px' },
    );
  }
  artObserver.observe(el);
  return el;
}

export function clearArtCache() {
  artCache.clear();
}

// ------------------------------------------------------------------ fluxos de ação

export async function copyText(text, what = 'Caminho') {
  await window.lupa.copy(text);
  toast(`${what} copiado.`, { type: 'success', timeout: 2500 });
}

/** Agrupa avisos com o mesmo motivo: "motivo — a, b, c e mais 12". */
function reasonGroups(list) {
  const groups = new Map();
  for (const { it, reason } of list) {
    if (!groups.has(reason)) groups.set(reason, []);
    groups.get(reason).push(it.name || it.path);
  }
  return h(
    'ul',
    { class: 'reason-list' },
    [...groups].map(([reason, names]) =>
      h(
        'li',
        null,
        h('span', null, reason),
        h('div', { class: 'reason-names' }, names.slice(0, 4).join(', '), names.length > 4 ? ` e mais ${formatCount(names.length - 4)}` : ''),
      ),
    ),
  );
}

function listPreview(items, max = 6) {
  const shown = items.slice(0, max);
  return h(
    'ul',
    { class: 'path-list' },
    shown.map((it) =>
      h('li', null, h('span', { class: 'path-name' }, it.name || it.path), h('span', { class: 'path-dir', title: it.path }, it.path)),
    ),
    items.length > max ? h('li', { class: 'muted' }, `e mais ${formatCount(items.length - max)}…`) : null,
  );
}

/** Confirma e move itens para a Lixeira do Windows. Retorna o resultado ou null se cancelado. */
export async function trashFlow(app, items) {
  if (!items.length) return null;
  const checks = await app.api.check(items.map((i) => i.path));
  const ok = [];
  const warned = [];
  const blocked = [];
  checks.forEach((c, i) => {
    const it = items[i];
    if (c.level === 'blocked') blocked.push({ it, reason: c.reason });
    else if (c.level === 'warn') warned.push({ it, reason: c.reason });
    else ok.push(it);
  });
  const allowed = [...ok, ...warned.map((w) => w.it)];
  const sel = new Selection();
  sel.setMany(allowed, true);
  const size = sel.totalBytes();

  return new Promise((resolve) => {
    let ack = warned.length === 0;
    let result = null;
    const progress = h('div', { class: 'modal-progress', hidden: true }, h('span', { class: 'spinner' }), h('span', { class: 'js-text' }, 'Movendo…'));
    const body = h(
      'div',
      { class: 'stack' },
      allowed.length
        ? h('p', null, `${plural(allowed.length, 'item', 'itens')} (${formatBytes(size)}) ${allowed.length === 1 ? 'será movido' : 'serão movidos'} para a Lixeira do Windows. Se mudar de ideia, dá para restaurar por lá.`)
        : h('p', null, 'Nenhum dos itens escolhidos pode ser removido.'),
      allowed.length ? listPreview(allowed) : null,
      allowed.length
        ? h('p', { class: 'note' }, icon('info', 16), h('span', null, 'O espaço só é liberado de verdade quando você esvaziar a Lixeira.'))
        : null,
      warned.length
        ? h(
            'div',
            { class: 'callout callout-warn' },
            h('strong', null, icon('warning', 16), ` Atenção em ${plural(warned.length, 'item', 'itens')}`),
            reasonGroups(warned),
            h(
              'label',
              { class: 'check-label' },
              h('input', {
                type: 'checkbox',
                class: 'check',
                onchange: (e) => {
                  ack = e.target.checked;
                  m.lock(1, !ack || !allowed.length);
                },
              }),
              'Entendo os avisos e quero continuar',
            ),
          )
        : null,
      blocked.length
        ? h(
            'div',
            { class: 'callout callout-danger' },
            h('strong', null, icon('lock', 16), ` ${plural(blocked.length, 'item protegido', 'itens protegidos')} (não ${blocked.length === 1 ? 'será movido' : 'serão movidos'})`),
            reasonGroups(blocked),
          )
        : null,
      progress,
    );

    const m = openModal({
      title: allowed.length === 1 ? 'Mover para a Lixeira?' : 'Mover itens para a Lixeira?',
      body,
      actions: [
        { label: 'Cancelar', onClick: () => m.close() },
        {
          label: 'Mover para a Lixeira',
          kind: 'danger',
          icon: 'trash',
          disabled: !allowed.length || !ack,
          onClick: async () => {
            m.setBusy(true);
            progress.hidden = false;
            const off = app.api.on('trash:progress', (p) => {
              progress.querySelector('.js-text').textContent = `Movendo ${formatCount(p.done)} de ${formatCount(p.total)}…`;
            });
            try {
              result = await app.api.trash(allowed);
            } catch (err) {
              result = { done: 0, removed: [], failed: [{ path: '', reason: err.message }] };
            } finally {
              off();
            }
            m.setBusy(false);
            m.close('done');
          },
        },
      ],
      onClose: () => {
        if (result) finishTrash(app, result);
        resolve(result);
      },
    });
    m.lock(1, !allowed.length || !ack);
  });
}

function finishTrash(app, result) {
  if (result.done > 0) {
    toast(`${plural(result.done, 'item movido', 'itens movidos')} para a Lixeira.`, {
      type: 'success',
      action: { label: 'Abrir Lixeira', onClick: () => app.api.system('recycle') },
    });
  }
  if (result.failed && result.failed.length) {
    openModal({
      title: `${plural(result.failed.length, 'item não foi movido', 'itens não foram movidos')}`,
      body: h(
        'ul',
        { class: 'reason-list' },
        result.failed.slice(0, 30).map((f) => h('li', null, h('b', null, f.path || 'Erro'), ' · ', f.reason)),
      ),
      actions: [{ label: 'Fechar', kind: 'primary', onClick: (m) => m.close() }],
    });
  }
  app.afterTrash(result);
}

export async function uninstallFlow(app, item) {
  if (!item.canUninstall) {
    toast('Este item não tem um desinstalador registrado. Use as Configurações do Windows ou a plataforma de origem.', { type: 'error' });
    return;
  }
  const how =
    item.uninstallType === 'appx'
      ? 'O Windows vai remover o aplicativo imediatamente, junto com os dados dele.'
      : item.uninstallType === 'url'
        ? item.platform === 'steam'
          ? 'O Steam vai abrir e pedir sua confirmação.'
          : 'A plataforma do jogo vai abrir para concluir a desinstalação.'
        : item.uninstallType === 'launcher'
          ? item.uninstallHint || 'A plataforma do jogo vai abrir para concluir a desinstalação.'
          : 'O desinstalador oficial do programa será aberto. Siga as instruções dele.';
  const details = h(
    'dl',
    { class: 'facts' },
    h('dt', null, 'Tamanho'),
    h('dd', null, item.size > 0 ? formatBytes(item.size) : 'desconhecido'),
    item.location ? [h('dt', null, 'Local'), h('dd', { class: 'mono' }, item.location)] : null,
    item.publisher ? [h('dt', null, 'Editor'), h('dd', null, item.publisher)] : null,
  );
  const ok = await confirmDialog({ title: `Desinstalar ${item.name}?`, message: how, confirmLabel: 'Desinstalar', danger: true, details });
  if (!ok) return;
  try {
    const r = await app.api.uninstall(item.id);
    if (r.removed) app.removeItem(item.id, false);
    toast(r.message, { type: r.ok ? (r.removed ? 'success' : 'info') : 'error', timeout: 9000 });
  } catch (err) {
    toast(err.message, { type: 'error' });
  }
}

export function inventoryMenu(app, item, anchor) {
  openMenu(anchor, [
    {
      label: 'Desinstalar',
      icon: 'trash',
      danger: true,
      disabled: !item.canUninstall,
      onClick: () => uninstallFlow(app, item),
    },
    'sep',
    { label: 'Abrir local da instalação', icon: 'open', disabled: !item.location, onClick: () => app.api.open(item.location) },
    {
      label: 'Ver o que ocupa espaço nela',
      icon: 'folders',
      disabled: !item.location || !app.indexReady(),
      title: app.indexReady() ? '' : 'Escaneie os arquivos primeiro',
      onClick: () => app.showFolder(item.location),
    },
    { label: 'Copiar caminho', icon: 'copy', disabled: !item.location, onClick: () => copyText(item.location) },
    'sep',
    item.kind === 'game'
      ? { label: 'Não é um jogo (mover para Programas)', icon: 'apps', onClick: () => app.setKind(item, 'app') }
      : { label: 'Marcar como jogo', icon: 'games', onClick: () => app.setKind(item, 'game') },
  ]);
}

export function fileMenu(app, f, anchor) {
  openMenu(anchor, [
    { label: 'Abrir', icon: 'open', onClick: () => app.openPath(f.path) },
    { label: 'Mostrar na pasta', icon: 'folder', onClick: () => app.api.show(f.path) },
    { label: 'Copiar caminho', icon: 'copy', onClick: () => copyText(f.path) },
    'sep',
    { label: 'Mover para a Lixeira', icon: 'trash', danger: true, onClick: () => trashFlow(app, [fileItem(f)]) },
  ]);
}

export function dirMenu(app, d, anchor) {
  openMenu(anchor, [
    { label: 'Abrir no Explorador', icon: 'open', onClick: () => app.openPath(d.path) },
    { label: 'Listar arquivos desta pasta', icon: 'files', onClick: () => app.navigate('files', { dirId: d.id, dirPath: d.path }) },
    { label: 'Tipos de arquivo desta pasta', icon: 'types', onClick: () => app.navigate('types', { dirId: d.id, dirPath: d.path }) },
    { label: 'Procurar duplicados aqui', icon: 'duplicates', onClick: () => app.navigate('duplicates', { dirId: d.id, dirPath: d.path }) },
    { label: 'Copiar caminho', icon: 'copy', onClick: () => copyText(d.path) },
    'sep',
    { label: 'Mover pasta para a Lixeira', icon: 'trash', danger: true, onClick: () => trashFlow(app, [dirItem(d)]) },
  ]);
}

// ------------------------------------------------------------------ escaneamento

export async function openScanDialog(app) {
  let drives = app.store.drives;
  if (!drives.length) {
    try {
      drives = await app.api.drives();
      app.store.drives = drives;
    } catch {
      drives = [];
    }
  }
  const last = (app.store.info && app.store.info.lastRoots) || [];
  const selected = new Set(last.length ? last : drives.filter((d) => !d.removable).map((d) => d.root));
  const listEl = h('div', { class: 'scan-targets' });

  function render() {
    const custom = [...selected].filter((p) => !drives.some((d) => d.root.toLowerCase() === p.toLowerCase()));
    fill(listEl, 
      ...drives.map((d) =>
        h(
          'label',
          { class: 'scan-target' },
          h('input', {
            type: 'checkbox',
            class: 'check',
            checked: selected.has(d.root),
            onchange: (e) => {
              if (e.target.checked) selected.add(d.root);
              else selected.delete(d.root);
              update();
            },
          }),
          icon('drive', 22),
          h(
            'div',
            { class: 'scan-target-main' },
            h('div', { class: 'scan-target-name' }, `${d.label} (${d.id})`, d.removable ? h('span', { class: 'badge' }, 'removível') : null),
            h('div', { class: 'meter' }, h('span', { style: { width: `${pct(d.used, d.size)}%` } })),
            h('div', { class: 'muted small' }, `${formatBytes(d.used)} usados de ${formatBytes(d.size)} · ${formatBytes(d.free)} livres`),
          ),
        ),
      ),
      ...custom.map((p) =>
        h(
          'div',
          { class: 'scan-target' },
          icon('folder', 22),
          h('div', { class: 'scan-target-main' }, h('div', { class: 'scan-target-name mono' }, p)),
          iconButton('close', 'Remover', () => {
            selected.delete(p);
            render();
            update();
          }),
        ),
      ),
    );
  }

  const m = openModal({
    title: 'O que escanear?',
    body: h(
      'div',
      { class: 'stack' },
      h('p', { class: 'muted' }, 'O Lupa lê só os nomes, tamanhos e datas dos arquivos. Nada sai do seu computador e nada é alterado.'),
      listEl,
      button('Adicionar uma pasta…', async () => {
        const p = await app.api.pickFolder();
        if (p) {
          selected.add(p);
          render();
          update();
        }
      }, { iconName: 'plus', kind: 'ghost' }),
    ),
    actions: [
      { label: 'Cancelar', onClick: () => m.close() },
      {
        label: 'Escanear',
        kind: 'primary',
        icon: 'search',
        onClick: () => {
          m.close();
          app.startScan([...selected]);
        },
      },
    ],
  });
  function update() {
    m.lock(1, selected.size === 0);
  }
  render();
  update();
}

/** Bloco que convida a escanear (quando ainda não há índice). */
export function scanCta(app) {
  return h(
    'section',
    { class: 'panel cta' },
    h('div', { class: 'cta-art' }, icon('search', 34)),
    h(
      'div',
      { class: 'cta-text' },
      h('h2', null, 'Descubra o que está ocupando espaço'),
      h(
        'p',
        null,
        'Escaneie seus discos para ver tudo separado por tipo (vídeos, fotos, jogos, instaladores…), encontrar os maiores arquivos e pastas e achar duplicados. Leva alguns minutos num disco cheio.',
      ),
      h(
        'div',
        { class: 'row gap' },
        button('Escanear agora', () => app.quickScan(), { kind: 'primary', iconName: 'search' }),
        button('Escolher discos e pastas…', () => openScanDialog(app), { kind: 'ghost' }),
      ),
    ),
  );
}

/** Painel com o progresso ao vivo (atualizado pelo main.js via classes scan-live-*). */
export function scanLivePanel(app) {
  const p = app.store.scan.progress || { files: 0, bytes: 0, current: '' };
  const panel = h(
    'section',
    { class: 'panel scan-live' },
    h(
      'div',
      { class: 'scan-live-head' },
      h('span', { class: 'spinner' }),
      h('h2', null, 'Escaneando seus arquivos…'),
      button('Cancelar', () => app.api.cancelScan(), { kind: 'ghost', size: 'sm', iconName: 'stop' }),
    ),
    h('div', { class: 'meter meter-lg' }, h('span', { class: 'scan-live-bar' })),
    h(
      'div',
      { class: 'scan-live-stats' },
      h('div', null, h('b', { class: 'scan-live-files' }, formatCount(p.files)), h('span', null, ' arquivos')),
      h('div', null, h('b', { class: 'scan-live-bytes' }, formatBytes(p.bytes)), h('span', null, ' lidos')),
      h('div', null, h('b', { class: 'scan-live-time' }, '0 s'), h('span', null, ' decorridos')),
    ),
    h('div', { class: 'scan-live-path mono muted' }, p.current || ''),
  );
  updateScanLive(app, panel);
  return panel;
}

export function updateScanLive(app, root = document) {
  const s = app.store.scan;
  const p = s.progress || { files: 0, bytes: 0, current: '' };
  const expected = app.expectedScanBytes();
  for (const el of root.querySelectorAll('.scan-live-files')) el.textContent = formatCount(p.files);
  for (const el of root.querySelectorAll('.scan-live-bytes')) el.textContent = formatBytes(p.bytes);
  for (const el of root.querySelectorAll('.scan-live-time')) el.textContent = s.startedAt ? formatDuration(Date.now() - s.startedAt) : '0 s';
  for (const el of root.querySelectorAll('.scan-live-path')) {
    el.textContent = p.current || '';
    el.title = p.current || '';
  }
  for (const el of root.querySelectorAll('.scan-live-bar')) {
    if (expected > 0) {
      el.parentElement.classList.remove('indeterminate');
      el.style.width = `${Math.min(99, pct(p.bytes, expected))}%`;
    } else {
      el.parentElement.classList.add('indeterminate');
    }
  }
}

/** Conteúdo para telas que dependem do escaneamento. */
export function needsIndexState(app, title, what) {
  if (app.store.scan.running) {
    return h('div', { class: 'stack-lg' }, scanLivePanel(app), h('p', { class: 'muted center' }, `${what} aparece assim que o escaneamento terminar.`));
  }
  return h('div', { class: 'stack-lg' }, scanCta(app));
}

export function scanSubtitle(summary) {
  if (!summary) return '';
  return `Escaneado ${timeAgo(summary.finishedAt)} · ${plural(summary.totalFiles, 'arquivo', 'arquivos')} · ${formatBytes(summary.totalSize)}`;
}

export function noResults(text = 'Nada encontrado com esses filtros.') {
  return emptyState('search', 'Nenhum resultado', text);
}
