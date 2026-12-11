// Tipos de arquivo: quanto cada categoria e cada extensão ocupa.

import { h, fill, add, icon, formatBytes, formatCount, plural, pct, formatPct, pageHead, stackBar, CAT, loadingState, emptyState } from '../util.js';
import { scanSubtitle } from '../ui.js';

export default function types(el, app, params) {
  const dirId = params.dirId ?? null;
  const dirPath = params.dirPath || '';
  let cat = params.category || 'all';
  let cats = null;
  let seq = 0;
  let disposed = false;

  const catsEl = h('div');
  const headEl = h('div', { class: 'section-head' });
  const tableEl = h('div', { class: 'ext-table' });

  add(el, 
    pageHead('Tipos de arquivo', dirId !== null ? `Dentro de ${dirPath}` : scanSubtitle(app.store.scan.summary)),
    dirId !== null
      ? h(
          'div',
          { class: 'chip-row' },
          h('span', { class: 'chip chip-active', title: dirPath }, icon('folder', 14), h('span', { class: 'ellipsis' }, `Em ${dirPath}`),
            h('button', { type: 'button', class: 'chip-x', title: 'Ver o computador inteiro', onclick: () => app.navigate('types') }, icon('close', 12))),
        )
      : null,
    catsEl,
    headEl,
    tableEl,
  );

  async function loadCategories() {
    try {
      cats = dirId !== null ? (await app.api.children(dirId)).categories : app.store.scan.summary.categories;
      if (disposed) return;
      renderCategories();
    } catch (err) {
      if (!disposed) fill(catsEl, emptyState('warning', 'Não foi possível calcular', err.message));
    }
  }

  async function loadExtensions() {
    const my = ++seq;
    fill(tableEl, loadingState('Somando por extensão…'));
    try {
      const list = await app.api.extensions(dirId, cat === 'all' ? null : cat);
      if (disposed || my !== seq) return;
      renderExtensions(list);
    } catch (err) {
      if (!disposed && my === seq) fill(tableEl, emptyState('warning', 'Não foi possível calcular', err.message));
    }
  }

  function choose(id) {
    cat = id;
    renderCategories();
    loadExtensions();
  }

  function renderCategories() {
    const visible = cats.filter((c) => c.count > 0).sort((a, b) => b.size - a.size);
    const total = visible.reduce((s, c) => s + c.size, 0);
    const biggest = visible.length ? visible[0].size : 1;
    fill(catsEl, 
      h(
        'section',
        { class: 'panel' },
        stackBar(visible.map((c) => ({ size: c.size, color: c.color, label: c.label })), total, 'stack-bar-xl'),
        h(
          'div',
          { class: 'cat-bars' },
          h(
            'button',
            { type: 'button', class: `cat-bar-row ${cat === 'all' ? 'active' : ''}`, onclick: () => choose('all') },
            h('span', { class: 'cat-dot', style: { background: 'var(--text)' } }),
            h('span', { class: 'cat-bar-label' }, 'Todas as categorias'),
            h('span', { class: 'cat-bar-track' }),
            h('span', { class: 'cat-bar-size' }, formatBytes(total)),
            h('span', { class: 'cat-bar-pct muted' }, '100%'),
          ),
          visible.map((c) =>
            h(
              'button',
              { type: 'button', class: `cat-bar-row ${cat === c.id ? 'active' : ''}`, onclick: () => choose(c.id) },
              h('span', { class: 'cat-dot', style: { background: c.color } }),
              h('span', { class: 'cat-bar-label' }, c.label),
              h('span', { class: 'cat-bar-track' }, h('span', { style: { width: `${pct(c.size, biggest)}%`, background: c.color } })),
              h('span', { class: 'cat-bar-size' }, formatBytes(c.size)),
              h('span', { class: 'cat-bar-pct muted' }, formatPct(c.size, total)),
            ),
          ),
        ),
      ),
    );
    const chosen = cat === 'all' ? null : visible.find((c) => c.id === cat);
    const label = chosen ? `Extensões em ${chosen.label}` : 'Extensões que mais ocupam';
    const count = chosen ? chosen.count : visible.reduce((s, c) => s + c.count, 0);
    fill(
      headEl,
      h('h2', null, label),
      h('span', { class: 'muted small' }, `${plural(count, 'arquivo', 'arquivos')} · clique numa extensão para ver os arquivos`),
    );
  }

  function renderExtensions(list) {
    if (!list.length) {
      fill(tableEl, emptyState('types', 'Nenhum arquivo nessa categoria', ''));
      return;
    }
    const max = list[0].size || 1;
    const listTotal = list.reduce((s, e) => s + e.size, 0);
    fill(tableEl, 
      h('div', { class: 'ext-row ext-header' }, h('span', null, 'Extensão'), h('span', null, 'Tipo'), h('span', null, 'Arquivos'), h('span'), h('span', null, 'Tamanho')),
      ...list.slice(0, 300).map((e) => {
        const c = CAT[e.cat] || CAT.other;
        const target = { dirId, dirPath, category: cat === 'all' ? undefined : cat };
        if (e.ext) target.ext = e.ext;
        return h(
          'button',
          { type: 'button', class: 'ext-row', title: e.ext ? `Ver arquivos .${e.ext}` : 'Ver arquivos', onclick: () => app.navigate('files', target) },
          h('span', { class: 'ext-name' }, h('span', { class: 'cat-dot', style: { background: c.color } }), e.ext ? `.${e.ext}` : '(sem extensão)'),
          h('span', { class: 'muted small' }, c.label),
          h('span', { class: 'muted small' }, formatCount(e.count)),
          h('span', { class: 'ext-bar' }, h('span', { style: { width: `${pct(e.size, max)}%`, background: c.color } })),
          h('span', { class: 'ext-size' }, formatBytes(e.size), h('span', { class: 'muted small' }, formatPct(e.size, listTotal))),
        );
      }),
      list.length > 300 ? h('div', { class: 'tree-more muted small' }, `+ ${plural(list.length - 300, 'extensão menor', 'extensões menores')}`) : null,
    );
  }

  const off = app.on('trashed', () => {
    loadCategories();
    loadExtensions();
  });
  loadCategories();
  loadExtensions();
  return () => {
    disposed = true;
    off();
  };
}
