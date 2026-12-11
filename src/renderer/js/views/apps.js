// Programas instalados: lista com tamanho, local, data e desinstalação.

import { h, fill, add, button, formatBytes, plural, pct, formatIsoDate, pageHead, searchBox, select, badge, loadingState, emptyState, debounce } from '../util.js';
import { artBox, uninstallFlow, inventoryMenu, moreButton } from '../ui.js';

const SORTS = [
  ['size', 'Maior tamanho'],
  ['name', 'Nome (A–Z)'],
  ['date', 'Instalados por último'],
  ['publisher', 'Editor'],
];

export function sizeText(it, measuring) {
  if (it.size > 0) return (it.sizeSource === 'estimated' ? '≈ ' : '') + formatBytes(it.size);
  if (measuring && it.location) return 'medindo…';
  return '—';
}

export function sizeTitle(it) {
  switch (it.sizeSource) {
    case 'measured': return 'Tamanho medido na pasta de instalação';
    case 'estimated': return 'Tamanho informado pelo instalador (pode não incluir dados criados depois)';
    case 'steam': return 'Tamanho informado pelo Steam';
    case 'epic': return 'Tamanho informado pela Epic Games';
    default: return 'Tamanho desconhecido: o programa não informa a pasta de instalação';
  }
}

export function matches(it, term) {
  if (!term) return true;
  const t = term.toLowerCase();
  return [it.name, it.publisher, it.location].some((v) => v && v.toLowerCase().includes(t));
}

export function sortItems(items, sort) {
  const coll = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });
  const arr = [...items];
  if (sort === 'name') arr.sort((a, b) => coll.compare(a.name, b.name));
  else if (sort === 'date') arr.sort((a, b) => (b.installDate || '').localeCompare(a.installDate || '') || coll.compare(a.name, b.name));
  else if (sort === 'publisher') arr.sort((a, b) => coll.compare(a.publisher || '~', b.publisher || '~') || coll.compare(a.name, b.name));
  else arr.sort((a, b) => (b.size || 0) - (a.size || 0) || coll.compare(a.name, b.name));
  return arr;
}

export default function apps(el, app, params) {
  let search = params.search || '';
  let sort = 'size';
  let showSystem = Boolean(app.store.info && app.store.info.showSystemApps);

  const summaryEl = h('p', { class: 'page-sub' });
  const listEl = h('div', { class: 'inv-list' });

  const systemToggle = h(
    'label',
    { class: 'toggle', title: 'Drivers, runtimes e componentes que o Windows instala junto com outros programas' },
    h('input', {
      type: 'checkbox',
      checked: showSystem,
      onchange: (e) => {
        showSystem = e.target.checked;
        app.api.setSetting('showSystemApps', showSystem);
        if (app.store.info) app.store.info.showSystemApps = showSystem;
        renderList();
      },
    }),
    h('span', { class: 'toggle-track' }),
    h('span', null, 'Componentes do sistema'),
  );

  add(el, 
    h(
      'header',
      { class: 'page-head' },
      h('div', { class: 'page-titles' }, h('h1', null, 'Programas'), summaryEl),
      h(
        'div',
        { class: 'page-actions' },
        button('Atualizar', () => app.reloadInventory(), { kind: 'ghost', iconName: 'refresh' }),
        button('Configurações do Windows', () => app.api.system('apps'), { kind: 'ghost', iconName: 'open', title: 'Abrir Aplicativos instalados nas Configurações' }),
      ),
    ),
    h(
      'div',
      { class: 'toolbar' },
      searchBox(search, (v) => { search = v; renderList(); }, 'Buscar por nome, editor ou pasta…'),
      select(SORTS, sort, (v) => { sort = v; renderList(); }, 'Ordenar'),
      systemToggle,
    ),
    listEl,
  );

  function renderList() {
    const inv = app.store.inventory;
    if (!inv.loaded) {
      summaryEl.textContent = 'Lendo o que está instalado…';
      fill(listEl, loadingState('Lendo programas instalados…'));
      return;
    }
    const all = inv.items.filter((i) => i.kind === 'app' && (showSystem || !i.system));
    const items = sortItems(all.filter((i) => matches(i, search)), sort);
    const total = items.reduce((s, i) => s + (i.size || 0), 0);
    const hiddenSystem = showSystem ? 0 : inv.items.filter((i) => i.kind === 'app' && i.system).length;
    summaryEl.textContent = `${plural(items.length, 'programa', 'programas')} · ${formatBytes(total)}${hiddenSystem ? ` · ${hiddenSystem} componentes do sistema ocultos` : ''}`;
    if (!items.length) {
      fill(listEl, emptyState('apps', 'Nenhum programa encontrado', search ? 'Tente outro termo de busca.' : ''));
      return;
    }
    const max = Math.max(1, ...items.map((i) => i.size || 0));
    fill(listEl, 
      h('div', { class: 'inv-row inv-header' }, h('span'), h('span', null, 'Nome'), h('span', null, 'Local'), h('span', null, 'Instalado em'), h('span', null, 'Tamanho'), h('span')),
      ...items.map((it) => row(it, max, inv.measuring)),
    );
  }

  function row(it, max, measuring) {
    return h(
      'div',
      {
        class: 'inv-row',
        oncontextmenu: (e) => {
          e.preventDefault();
          inventoryMenu(app, it, e);
        },
      },
      artBox(it),
      h(
        'div',
        { class: 'inv-main' },
        h('div', { class: 'inv-name', title: it.name }, h('span', { class: 'ellipsis' }, it.name), it.system ? badge('sistema') : null, it.source === 'store' ? badge('Store', 'info') : null),
        h('div', { class: 'inv-meta' }, [it.publisher, it.version && `v${it.version}`].filter(Boolean).join(' · ') || '—'),
      ),
      it.location
        ? h('button', { type: 'button', class: 'inv-loc link', title: `Abrir ${it.location}`, onclick: () => app.api.open(it.location) }, it.location)
        : h('span', { class: 'inv-loc muted' }, 'Local não informado'),
      h('div', { class: 'inv-date' }, formatIsoDate(it.installDate)),
      h(
        'div',
        { class: 'size-cell', title: sizeTitle(it) },
        h('div', { class: 'size-val' }, sizeText(it, measuring)),
        h('div', { class: 'meter meter-xs' }, h('span', { style: { width: `${pct(it.size || 0, max)}%` } })),
      ),
      h(
        'div',
        { class: 'inv-actions' },
        button('Desinstalar', () => uninstallFlow(app, it), { kind: 'ghost-danger', size: 'sm', disabled: !it.canUninstall, title: it.canUninstall ? '' : 'Sem desinstalador registrado' }),
        moreButton((anchor) => inventoryMenu(app, it, anchor)),
      ),
    );
  }

  const rerender = debounce(renderList, 150);
  const offs = [app.on('inventory', renderList), app.on('inventory-sizes', rerender)];
  renderList();
  return () => {
    rerender.cancel();
    offs.forEach((off) => off());
  };
}
