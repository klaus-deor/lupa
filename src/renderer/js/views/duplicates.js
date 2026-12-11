// Duplicados: arquivos com conteúdo idêntico (confirmado por hash).

import { h, fill, add, icon, button, formatBytes, formatCount, plural, pct, formatDate, pageHead, segmented, checkbox, fileGlyph, badge, emptyState, MB, GB } from '../util.js';
import { fileMenu, fileItem, moreButton, toast } from '../ui.js';

const MIN_SIZES = [
  [MB, '1 MB'],
  [10 * MB, '10 MB'],
  [100 * MB, '100 MB'],
  [GB, '1 GB'],
];

// Resultado guardado entre visitas à tela (vale até o próximo escaneamento).
let cache = null;

export default function duplicates(el, app, params) {
  const dirId = params.dirId ?? null;
  const dirPath = params.dirPath || '';
  const scanVersionAtStart = app.store.scan.summary ? app.store.scan.summary.startedAt : 0;
  if (cache && (cache.scanStartedAt !== scanVersionAtStart || cache.dirId !== dirId)) cache = null;

  let minSize = cache ? cache.minSize : 10 * MB;
  let includeAll = cache ? cache.includeAll : false;
  let running = false;
  let result = cache ? cache.result : null;
  let disposed = false;

  const optionsEl = h('section', { class: 'panel dup-options' });
  const progressEl = h('div', { class: 'dup-progress', hidden: true });
  const resultsEl = h('div');

  add(el, 
    pageHead('Duplicados', dirId !== null ? `Dentro de ${dirPath}` : 'Cópias idênticas espalhadas pelo computador.'),
    optionsEl,
    progressEl,
    resultsEl,
  );

  function renderOptions() {
    fill(optionsEl, 
      h(
        'div',
        { class: 'filter-row' },
        h('span', { class: 'filter-label' }, 'Tamanho mínimo'),
        segmented(MIN_SIZES, minSize, (v) => { minSize = Number(v); renderOptions(); }),
        h(
          'label',
          { class: 'toggle', title: 'Por padrão, arquivos de programas, jogos, sistema, cache e desenvolvimento ficam de fora (eles costumam ter cópias de propósito).' },
          h('input', { type: 'checkbox', checked: includeAll, onchange: (e) => { includeAll = e.target.checked; } }),
          h('span', { class: 'toggle-track' }),
          h('span', null, 'Incluir arquivos de programas e jogos'),
        ),
        h('span', { class: 'grow' }),
        running
          ? button('Cancelar', () => app.api.cancelDuplicates(), { kind: 'ghost', iconName: 'stop' })
          : button(result ? 'Procurar de novo' : 'Procurar duplicados', start, { kind: 'primary', iconName: 'search' }),
      ),
      dirId !== null
        ? h('div', { class: 'chip-row' }, h('span', { class: 'chip chip-active', title: dirPath }, icon('folder', 14), h('span', { class: 'ellipsis' }, `Em ${dirPath}`),
            h('button', { type: 'button', class: 'chip-x', title: 'Procurar no computador inteiro', onclick: () => app.navigate('duplicates') }, icon('close', 12))))
        : null,
      h('p', { class: 'muted small' }, 'Primeiro comparamos tamanhos, depois trechos e, por fim, o conteúdo inteiro de cada arquivo. Só aparecem cópias realmente idênticas.'),
    );
  }

  async function start() {
    running = true;
    result = null;
    renderOptions();
    fill(resultsEl);
    progressEl.hidden = false;
    fill(progressEl, 
      h('div', { class: 'row gap' }, h('span', { class: 'spinner' }), h('b', { class: 'js-stage' }, 'Agrupando por tamanho…')),
      h('div', { class: 'meter meter-lg' }, h('span', { class: 'js-bar', style: { width: '0%' } })),
      h('div', { class: 'muted small js-detail' }, ''),
    );
    try {
      const r = await app.api.duplicates({ minSize, includeAll, dirId });
      if (disposed) return;
      result = r;
      cache = { scanStartedAt: scanVersionAtStart, dirId, minSize, includeAll, result };
      if (r.cancelled) toast('Busca cancelada. Os grupos marcados “não confirmado” ainda não tiveram o conteúdo inteiro comparado.', { type: 'info' });
    } catch (err) {
      if (!disposed) toast(err.message, { type: 'error' });
    } finally {
      running = false;
      if (!disposed) {
        progressEl.hidden = true;
        renderOptions();
        renderResults();
      }
    }
  }

  function onProgress(p) {
    if (!running) return;
    const stage = progressEl.querySelector('.js-stage');
    const bar = progressEl.querySelector('.js-bar');
    const detail = progressEl.querySelector('.js-detail');
    if (!stage) return;
    if (p.stage === 'sample') {
      stage.textContent = 'Comparando trechos dos arquivos…';
      detail.textContent = `${formatCount(p.done)} de ${formatCount(p.total)} candidatos`;
      bar.style.width = `${pct(p.done, p.total) * 0.4}%`;
    } else {
      stage.textContent = 'Confirmando o conteúdo completo…';
      detail.textContent = `${formatBytes(p.done)} de ${formatBytes(p.total)} lidos`;
      bar.style.width = `${40 + pct(p.done, p.total) * 0.6}%`;
    }
  }

  // ---------------------------------------------------------------- resultados

  function recompute() {
    for (const g of result.groups) {
      g.count = g.files.length;
      g.wasted = g.size * Math.max(0, g.count - 1);
    }
    result.groups = result.groups.filter((g) => g.count > 1);
    result.wastedTotal = result.groups.reduce((s, g) => s + g.wasted, 0);
  }

  function selectExtras() {
    const items = [];
    for (const g of result.groups) for (const f of g.files.slice(1)) items.push(fileItem(f));
    app.selection.setMany(items, true);
  }

  function renderResults() {
    if (!result) {
      fill(resultsEl, emptyState('duplicates', 'Pronto para procurar', 'Escolha o tamanho mínimo e clique em “Procurar duplicados”. Em discos grandes pode levar alguns minutos.'));
      return;
    }
    if (!result.groups.length) {
      fill(resultsEl, emptyState('check', 'Nenhum duplicado encontrado', 'Não há cópias idênticas com esses critérios.'));
      return;
    }
    fill(resultsEl, 
      h(
        'div',
        { class: 'panel dup-summary' },
        h(
          'div',
          { class: 'grow' },
          h('div', { class: 'dup-big' }, formatBytes(result.wastedTotal)),
          h('div', { class: 'muted' }, `ocupados por cópias extras em ${plural(result.groupCount, 'grupo', 'grupos')}${result.groupCount > result.groups.length ? ` (mostrando os ${result.groups.length} maiores)` : ''}`),
        ),
        button('Selecionar as cópias extras', selectExtras, { kind: 'primary', iconName: 'check', title: 'Seleciona todas as cópias, mantendo a mais antiga de cada grupo' }),
      ),
      h('div', { class: 'dup-groups' }, result.groups.map(groupEl)),
    );
  }

  function groupEl(g) {
    return h(
      'section',
      { class: 'panel dup-group' },
      h(
        'header',
        { class: 'dup-group-head' },
        h('b', null, `${g.count} cópias`),
        h('span', { class: 'muted' }, ` de ${formatBytes(g.size)} cada · `),
        h('span', { class: 'dup-waste' }, `${formatBytes(g.wasted)} a mais`),
        g.verified ? null : badge('não confirmado', 'warn'),
        h('span', { class: 'grow' }),
        button('Manter só a mais antiga', () => app.selection.setMany(g.files.slice(1).map(fileItem), true), { kind: 'link', size: 'sm' }),
      ),
      g.files.map((f, i) => {
        const selected = app.selection.has(f.path);
        return h(
          'div',
          {
            class: `file-row dup-row ${selected ? 'selected' : ''}`,
            dataset: { path: f.path },
            onclick: (e) => {
              if (e.target.closest('button, input')) return;
              toggle(g, f, !app.selection.has(f.path));
            },
            ondblclick: () => app.openPath(f.path),
            oncontextmenu: (e) => {
              e.preventDefault();
              fileMenu(app, f, e);
            },
          },
          checkbox(selected, (on) => toggle(g, f, on)),
          fileGlyph(f.cat, f.ext),
          h('div', { class: 'file-main' }, h('div', { class: 'file-name', title: f.name }, f.name, i === 0 ? badge('mais antiga', 'ok') : null), h('div', { class: 'file-dir', title: f.dir }, f.dir)),
          h('div', { class: 'file-date' }, formatDate(f.mtime)),
          moreButton((anchor) => fileMenu(app, f, anchor)),
        );
      }),
    );
  }

  function toggle(g, f, on) {
    if (on) {
      const othersSelected = g.files.filter((x) => x.path !== f.path).every((x) => app.selection.has(x.path));
      if (othersSelected) {
        toast('Mantenha pelo menos uma cópia de cada arquivo.', { type: 'info' });
        syncSelection();
        return;
      }
    }
    app.selection.set(fileItem(f), on);
  }

  function syncSelection() {
    for (const r of resultsEl.querySelectorAll('.dup-row')) {
      const on = app.selection.has(r.dataset.path);
      r.classList.toggle('selected', on);
      const cb = r.querySelector('input.check');
      if (cb) cb.checked = on;
    }
  }

  function onTrashed(res) {
    if (!result) return;
    const removed = new Set(res.removed || []);
    for (const g of result.groups) g.files = g.files.filter((f) => !removed.has(f.path));
    recompute();
    renderResults();
  }

  const offs = [app.on('dups-progress', onProgress), app.selection.subscribe(syncSelection), app.on('trashed', onTrashed)];
  renderOptions();
  renderResults();

  return () => {
    disposed = true;
    if (running) app.api.cancelDuplicates();
    offs.forEach((off) => off());
  };
}
