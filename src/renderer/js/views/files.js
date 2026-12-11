// Arquivos: lista filtrável por categoria, tamanho, idade, extensão, pasta e nome.

import { h, fill, add, icon, button, formatBytes, formatCount, plural, formatDate, pageHead, searchBox, select, segmented, checkbox, fileGlyph, CAT, MB, GB, loadingState } from '../util.js';
import { fileMenu, fileItem, moreButton, noResults, scanSubtitle } from '../ui.js';

const SIZE_PRESETS = [
  [0, 'Qualquer'],
  [10 * MB, '> 10 MB'],
  [100 * MB, '> 100 MB'],
  [500 * MB, '> 500 MB'],
  [GB, '> 1 GB'],
  [5 * GB, '> 5 GB'],
];

const AGE_PRESETS = [
  ['any', 'Qualquer data'],
  ['new30', 'Alterados nos últimos 30 dias'],
  ['old182', 'Sem alteração há 6+ meses'],
  ['old365', 'Sem alteração há 1+ ano'],
  ['old730', 'Sem alteração há 2+ anos'],
];

const SORTS = [
  ['size:desc', 'Maior primeiro'],
  ['size:asc', 'Menor primeiro'],
  ['mtime:desc', 'Mais recentes'],
  ['mtime:asc', 'Mais antigos'],
  ['name:asc', 'Nome (A–Z)'],
];

const PAGE = 200;

function ageKey(q) {
  if (q.newerThanDays) return `new${q.newerThanDays}`;
  if (q.olderThanDays) return `old${q.olderThanDays}`;
  return 'any';
}

export default function files(el, app, params) {
  const q = {
    category: params.category || 'all',
    ext: params.ext || '',
    minSize: Number(params.minSize) || 0,
    olderThanDays: Number(params.olderThanDays) || 0,
    newerThanDays: Number(params.newerThanDays) || 0,
    search: params.search || '',
    dirId: params.dirId ?? null,
    dirPath: params.dirPath || '',
    sort: 'size',
    order: 'desc',
  };
  let rows = [];
  let total = 0;
  let totalSize = 0;
  let loading = false;
  let seq = 0;
  let disposed = false;

  const filtersEl = h('div', { class: 'filters' });
  const resultHead = h('div', { class: 'result-head' });
  const listBody = h('div', { class: 'file-list' });
  const sentinel = h('div', { class: 'sentinel' });
  const extInput = h('input', {
    type: 'text',
    class: 'ext-input',
    placeholder: 'ex.: mp4',
    value: q.ext,
    spellcheck: 'false',
    title: 'Filtrar por extensão (Enter para aplicar)',
    onkeydown: (e) => {
      if (e.key === 'Enter') {
        q.ext = e.target.value.trim().replace(/^\*?\./, '').toLowerCase();
        refresh();
      }
    },
  });

  add(el, 
    pageHead('Arquivos', scanSubtitle(app.store.scan.summary)),
    h(
      'div',
      { class: 'toolbar' },
      searchBox(q.search, (v) => { q.search = v; refresh(); }, 'Buscar por nome ou pasta…'),
      select(SORTS, `${q.sort}:${q.order}`, (v) => {
        const [s, o] = v.split(':');
        q.sort = s;
        q.order = o;
        refresh();
      }, 'Ordenar'),
      h('label', { class: 'ext-field' }, h('span', { class: 'muted small' }, 'Extensão'), extInput),
    ),
    filtersEl,
    resultHead,
    listBody,
    sentinel,
  );

  // ---------------------------------------------------------------- filtros

  function renderFilters() {
    const summary = app.store.scan.summary;
    const cats = summary ? summary.categories.filter((c) => c.count > 0).sort((a, b) => b.size - a.size) : [];
    const chips = [];
    if (q.dirId !== null && q.dirId !== undefined) {
      chips.push(
        h('span', { class: 'chip chip-active', title: q.dirPath }, icon('folder', 14), h('span', { class: 'ellipsis' }, `Em ${q.dirPath || 'pasta escolhida'}`),
          h('button', { type: 'button', class: 'chip-x', title: 'Remover filtro de pasta', onclick: () => { q.dirId = null; q.dirPath = ''; refresh(); } }, icon('close', 12))),
      );
    }
    if (q.ext) {
      chips.push(
        h('span', { class: 'chip chip-active' }, `.${q.ext}`,
          h('button', { type: 'button', class: 'chip-x', title: 'Remover filtro de extensão', onclick: () => { q.ext = ''; extInput.value = ''; refresh(); } }, icon('close', 12))),
      );
    }
    fill(filtersEl, 
      chips.length ? h('div', { class: 'chip-row' }, chips) : null,
      h(
        'div',
        { class: 'chip-row' },
        h('button', { type: 'button', class: `chip ${q.category === 'all' ? 'chip-on' : ''}`, onclick: () => { q.category = 'all'; refresh(); } }, 'Todas as categorias'),
        h(
          'button',
          {
            type: 'button',
            class: `chip ${q.category === 'personal' ? 'chip-on' : ''}`,
            onclick: () => { q.category = 'personal'; refresh(); },
            title: 'Vídeos, fotos, músicas, documentos, compactados, modelos de IA… sem jogos, programas, código, cache e Lixeira',
          },
          'Só arquivos pessoais',
        ),
        cats.map((c) =>
          h(
            'button',
            { type: 'button', class: `chip ${q.category === c.id ? 'chip-on' : ''}`, style: { '--c': c.color }, onclick: () => { q.category = c.id; refresh(); }, title: `${formatCount(c.count)} arquivos` },
            h('span', { class: 'cat-dot' }),
            c.label,
            h('span', { class: 'chip-size' }, formatBytes(c.size)),
          ),
        ),
      ),
      h(
        'div',
        { class: 'filter-row' },
        h('span', { class: 'filter-label' }, 'Tamanho'),
        segmented(SIZE_PRESETS.map(([v, l]) => [v, l]), q.minSize, (v) => { q.minSize = Number(v); refresh(); }),
        h('span', { class: 'filter-label' }, 'Data'),
        select(AGE_PRESETS, ageKey(q), (v) => {
          q.olderThanDays = 0;
          q.newerThanDays = 0;
          if (v.startsWith('old')) q.olderThanDays = Number(v.slice(3));
          if (v.startsWith('new')) q.newerThanDays = Number(v.slice(3));
          refresh();
        }, 'Filtrar por data de modificação'),
      ),
    );
  }

  // ---------------------------------------------------------------- resultados

  function renderHead() {
    const loadedIds = rows.map(fileItem);
    const allSelected = loadedIds.length > 0 && loadedIds.every((i) => app.selection.has(i.path));
    fill(resultHead, 
      h(
        'label',
        { class: 'select-all', title: 'Selecionar os arquivos exibidos' },
        h('input', {
          type: 'checkbox',
          class: 'check',
          checked: allSelected,
          disabled: !rows.length,
          onchange: (e) => app.selection.setMany(loadedIds, e.target.checked),
        }),
        rows.length ? `Selecionar os ${formatCount(rows.length)} exibidos` : 'Selecionar',
      ),
      h('div', { class: 'result-count' }, loading && !rows.length ? 'Filtrando…' : h('span', null, h('b', null, plural(total, 'arquivo', 'arquivos')), ` · ${formatBytes(totalSize)}`)),
    );
  }

  function fileRow(f) {
    const selected = app.selection.has(f.path);
    const cat = CAT[f.cat] || CAT.other;
    return h(
      'div',
      {
        class: `file-row ${selected ? 'selected' : ''}`,
        dataset: { path: f.path },
        onclick: (e) => {
          if (e.target.closest('button, a, input')) return;
          app.selection.set(fileItem(f), !app.selection.has(f.path));
        },
        ondblclick: () => app.openPath(f.path),
        oncontextmenu: (e) => {
          e.preventDefault();
          fileMenu(app, f, e);
        },
      },
      checkbox(selected, (on) => app.selection.set(fileItem(f), on)),
      fileGlyph(f.cat, f.ext),
      h('div', { class: 'file-main' }, h('div', { class: 'file-name', title: f.name }, f.name), h('div', { class: 'file-dir', title: f.dir }, f.dir)),
      h('div', { class: 'file-cat' }, h('span', { class: 'cat-dot', style: { background: cat.color } }), cat.label),
      h('div', { class: 'file-date' }, formatDate(f.mtime)),
      h('div', { class: 'file-size' }, f.cloud ? h('span', { class: 'muted', title: 'Só na nuvem: não ocupa espaço local' }, icon('cloud', 14), ' nuvem') : formatBytes(f.size)),
      moreButton((anchor) => fileMenu(app, f, anchor)),
    );
  }

  async function load(reset) {
    const my = ++seq;
    loading = true;
    if (reset) {
      rows = [];
      fill(listBody, loadingState('Filtrando arquivos…'));
      renderHead();
    }
    try {
      const res = await app.api.query({
        category: q.category === 'all' ? undefined : q.category,
        ext: q.ext || undefined,
        minSize: q.minSize,
        olderThanDays: q.olderThanDays,
        newerThanDays: q.newerThanDays,
        search: q.search,
        dirId: q.dirId,
        sort: q.sort,
        order: q.order,
        offset: reset ? 0 : rows.length,
        limit: PAGE,
      });
      if (disposed || my !== seq) return;
      total = res.total;
      totalSize = res.totalSize;
      if (reset) fill(listBody);
      rows.push(...res.rows);
      add(listBody, ...res.rows.map(fileRow));
      if (!rows.length) fill(listBody, noResults('Nenhum arquivo combina com esses filtros. Tente afrouxar algum deles.'));
    } catch (err) {
      if (disposed || my !== seq) return;
      fill(listBody, noResults(err.message));
    } finally {
      if (my === seq) loading = false;
    }
    renderHead();
    sentinel.hidden = rows.length >= total;
  }

  function refresh() {
    renderFilters();
    load(true);
  }

  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting) && !loading && rows.length < total) load(false);
    },
    { rootMargin: '600px' },
  );
  observer.observe(sentinel);

  function syncSelection() {
    for (const row of listBody.children) {
      const p = row.dataset.path;
      if (!p) continue;
      const on = app.selection.has(p);
      row.classList.toggle('selected', on);
      const cb = row.querySelector('input.check');
      if (cb) cb.checked = on;
    }
    renderHead();
  }

  function onTrashed(result) {
    const removed = new Set(result.removed || []);
    if (!removed.size) return;
    const before = rows.length;
    for (const r of rows) {
      if (removed.has(r.path)) {
        total -= 1;
        if (!r.cloud) totalSize -= r.size;
      }
    }
    rows = rows.filter((r) => !removed.has(r.path));
    for (const row of [...listBody.children]) if (removed.has(row.dataset.path)) row.remove();
    if (before && !rows.length) load(true);
    else renderHead();
    renderFilters();
  }

  const offs = [app.selection.subscribe(syncSelection), app.on('trashed', onTrashed)];
  refresh();

  return () => {
    disposed = true;
    observer.disconnect();
    offs.forEach((off) => off());
  };
}
