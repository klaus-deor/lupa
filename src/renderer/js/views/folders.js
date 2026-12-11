// Pastas: navegação pela árvore, do maior para o menor, com proporção de cada item.

import { h, fill, add, icon, button, formatBytes, formatCount, plural, pct, formatPct, formatDate, pageHead, checkbox, fileGlyph, stackBar, badge, loadingState, emptyState } from '../util.js';
import { fileMenu, dirMenu, fileItem, dirItem, moreButton, scanSubtitle } from '../ui.js';

export default function folders(el, app, params) {
  let dirId = params.dirId ?? -1;
  let data = null;
  let seq = 0;
  let disposed = false;

  const crumbsEl = h('nav', { class: 'crumbs', 'aria-label': 'Caminho' });
  const infoEl = h('div');
  const listEl = h('div', { class: 'tree-list' });

  add(el, pageHead('Pastas', scanSubtitle(app.store.scan.summary)), crumbsEl, infoEl, listEl);

  async function open(id, { autoEnter = false } = {}) {
    const my = ++seq;
    dirId = id;
    fill(listEl, loadingState('Abrindo pasta…'));
    try {
      const res = await app.api.children(id);
      if (disposed || my !== seq) return;
      // com um único disco escaneado, a lista de discos é só um passo a mais
      if (autoEnter && !res.dir && res.items.length === 1) return open(res.items[0].id);
      data = res;
      render();
      document.getElementById('main').scrollTop = 0;
    } catch (err) {
      if (disposed || my !== seq) return;
      fill(listEl, emptyState('warning', 'Não foi possível abrir a pasta', err.message));
    }
  }

  function render() {
    const { dir, crumbs, items, more, categories } = data;
    fill(crumbsEl, 
      h('button', { type: 'button', class: `crumb ${dir ? '' : 'current'}`, onclick: () => open(-1) }, icon('drive', 15), 'Discos'),
      ...crumbs.map((c, i) => [
        h('span', { class: 'crumb-sep' }, icon('chevron', 14)),
        h('button', { type: 'button', class: `crumb ${i === crumbs.length - 1 ? 'current' : ''}`, onclick: () => open(c.id) }, c.name),
      ]),
    );

    if (dir) {
      const cats = (categories || []).filter((c) => c.size > 0).sort((a, b) => b.size - a.size);
      fill(infoEl, 
        h(
          'section',
          { class: 'panel folder-info' },
          h(
            'div',
            { class: 'folder-info-head' },
            h('div', { class: 'grow' }, h('div', { class: 'folder-title' }, dir.name), h('div', { class: 'mono muted small ellipsis', title: dir.path }, dir.path)),
            h('div', { class: 'folder-total' }, h('b', null, formatBytes(dir.size)), h('span', { class: 'muted small' }, plural(dir.files, 'arquivo', 'arquivos'))),
          ),
          cats.length ? stackBar(cats.map((c) => ({ size: c.size, color: c.color, label: c.label })), dir.size, 'stack-bar-lg') : null,
          cats.length
            ? h('div', { class: 'legend' }, cats.slice(0, 6).map((c) => h('span', { class: 'legend-item' }, h('span', { class: 'cat-dot', style: { background: c.color } }), c.label, h('b', null, formatBytes(c.size)))))
            : null,
          h(
            'div',
            { class: 'row gap-sm wrap' },
            button('Abrir no Explorador', () => app.openPath(dir.path), { kind: 'ghost', size: 'sm', iconName: 'open' }),
            button('Listar arquivos', () => app.navigate('files', { dirId: dir.id, dirPath: dir.path }), { kind: 'ghost', size: 'sm', iconName: 'files' }),
            button('Tipos de arquivo', () => app.navigate('types', { dirId: dir.id, dirPath: dir.path }), { kind: 'ghost', size: 'sm', iconName: 'types' }),
            button('Duplicados aqui', () => app.navigate('duplicates', { dirId: dir.id, dirPath: dir.path }), { kind: 'ghost', size: 'sm', iconName: 'duplicates' }),
            crumbs.length > 1 ? button('Subir um nível', () => open(crumbs[crumbs.length - 2].id), { kind: 'ghost', size: 'sm', iconName: 'up' }) : null,
          ),
        ),
      );
    } else {
      fill(infoEl, h('p', { class: 'muted' }, 'Escolha um disco ou pasta escaneada para começar.'));
    }

    const parentSize = dir ? dir.size : items.reduce((s, i) => s + i.size, 0);
    if (!items.length) {
      fill(listEl, emptyState('folder', 'Pasta vazia', dir && dir.denied ? 'O Windows não permitiu ler esta pasta.' : 'Não há arquivos aqui.'));
      return;
    }
    fill(listEl, 
      h('div', { class: 'tree-row tree-header' }, h('span'), h('span'), h('span', null, 'Nome'), h('span', null, 'Proporção'), h('span', null, 'Tamanho'), h('span', null, 'Conteúdo'), h('span')),
      ...items.map((it) => row(it, parentSize)),
      more > 0 ? h('div', { class: 'tree-more muted small' }, `+ ${formatCount(more)} itens menores não exibidos. Use “Listar arquivos” para ver todos.`) : null,
    );
  }

  function row(it, parentSize) {
    const isDir = it.kind === 'dir';
    const item = isDir ? dirItem(it) : fileItem(it);
    const selected = app.selection.has(it.path);
    return h(
      'div',
      {
        class: `tree-row ${isDir ? 'is-dir' : 'is-file'} ${selected ? 'selected' : ''}`,
        dataset: { path: it.path },
        onclick: (e) => {
          if (e.target.closest('button, input')) return;
          if (isDir) open(it.id);
          else app.selection.set(item, !app.selection.has(it.path));
        },
        ondblclick: () => { if (!isDir) app.openPath(it.path); },
        oncontextmenu: (e) => {
          e.preventDefault();
          if (isDir) dirMenu(app, it, e);
          else fileMenu(app, it, e);
        },
        title: isDir ? 'Clique para abrir' : 'Clique para selecionar · duplo clique para abrir',
      },
      data.dir ? checkbox(selected, (on) => app.selection.set(item, on)) : h('span'),
      fileGlyph(it.cat, it.ext, isDir),
      h(
        'div',
        { class: 'tree-name' },
        h('span', { class: 'ellipsis' }, it.name),
        isDir && it.denied ? badge('sem acesso', 'warn') : null,
        it.cloud ? badge('nuvem', 'info') : null,
      ),
      h('div', { class: 'tree-bar' }, h('div', { class: 'meter' }, h('span', { style: { width: `${pct(it.size, parentSize)}%` } })), h('span', { class: 'muted small' }, formatPct(it.size, parentSize))),
      h('div', { class: 'tree-size' }, formatBytes(it.size)),
      h('div', { class: 'tree-extra muted small' }, isDir ? plural(it.files, 'arquivo', 'arquivos') : formatDate(it.mtime)),
      moreButton((anchor) => (isDir ? dirMenu(app, it, anchor) : fileMenu(app, it, anchor))),
    );
  }

  function syncSelection() {
    for (const r of listEl.children) {
      const p = r.dataset.path;
      if (!p) continue;
      const on = app.selection.has(p);
      r.classList.toggle('selected', on);
      const cb = r.querySelector('input.check');
      if (cb) cb.checked = on;
    }
  }

  const onKey = (e) => {
    if (document.querySelector('.modal-backdrop') || ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement && document.activeElement.tagName)) return;
    if (e.key === 'Backspace' && data && data.crumbs.length) {
      e.preventDefault();
      const c = data.crumbs;
      open(c.length > 1 ? c[c.length - 2].id : -1);
    }
  };
  document.addEventListener('keydown', onKey);

  const offs = [
    app.selection.subscribe(syncSelection),
    app.on('trashed', () => reloadAfterTrash()),
  ];

  // a pasta aberta pode ter sido removida: nesse caso volta para a pasta-mãe
  async function reloadAfterTrash() {
    if (!data || !data.dir) return open(dirId);
    try {
      const id = await app.api.findDir(data.dir.path);
      if (id >= 0) return open(id);
    } catch { /* cai no pai */ }
    const c = data.crumbs;
    return open(c.length > 1 ? c[c.length - 2].id : -1);
  }

  open(dirId, { autoEnter: dirId < 0 });
  return () => {
    disposed = true;
    document.removeEventListener('keydown', onKey);
    offs.forEach((off) => off());
  };
}
