// Jogos instalados (Steam, Epic, Xbox, EA, GOG, Ubisoft, Riot, Battle.net…).

import { h, fill, add, button, formatBytes, plural, PLATFORMS, searchBox, select, segmented, loadingState, emptyState, debounce } from '../util.js';
import { artBox, uninstallFlow, inventoryMenu, moreButton } from '../ui.js';
import { sizeText, sizeTitle, matches, sortItems } from './apps.js';

const SORTS = [
  ['size', 'Maior tamanho'],
  ['name', 'Nome (A–Z)'],
  ['date', 'Instalados por último'],
];

export default function games(el, app, params) {
  let search = params.search || '';
  let sort = 'size';
  let platform = 'all';

  const summaryEl = h('p', { class: 'page-sub' });
  const platformsEl = h('div', { class: 'toolbar-group' });
  const gridEl = h('div', { class: 'game-grid' });

  add(el, 
    h(
      'header',
      { class: 'page-head' },
      h('div', { class: 'page-titles' }, h('h1', null, 'Jogos'), summaryEl),
      h('div', { class: 'page-actions' }, button('Atualizar', () => app.reloadInventory(), { kind: 'ghost', iconName: 'refresh' })),
    ),
    h(
      'div',
      { class: 'toolbar' },
      searchBox(search, (v) => { search = v; render(); }, 'Buscar jogo…'),
      select(SORTS, sort, (v) => { sort = v; render(); }, 'Ordenar'),
      platformsEl,
    ),
    gridEl,
  );

  function render() {
    const inv = app.store.inventory;
    if (!inv.loaded) {
      summaryEl.textContent = 'Procurando jogos…';
      fill(gridEl, loadingState('Procurando jogos no Steam, Epic, Xbox e outras plataformas…'));
      return;
    }
    const all = inv.items.filter((i) => i.kind === 'game');
    const platforms = [...new Set(all.map((g) => g.platform))].sort();
    if (platform !== 'all' && !platforms.includes(platform)) platform = 'all';
    fill(platformsEl, 
      platforms.length > 1
        ? segmented([['all', 'Todas'], ...platforms.map((p) => [p, PLATFORMS[p] || p])], platform, (v) => { platform = v; render(); })
        : null,
    );
    const items = sortItems(all.filter((g) => (platform === 'all' || g.platform === platform) && matches(g, search)), sort);
    const total = items.reduce((s, i) => s + (i.size || 0), 0);
    summaryEl.textContent = `${plural(items.length, 'jogo', 'jogos')} · ${formatBytes(total)}`;
    if (!all.length) {
      fill(gridEl, 
        emptyState(
          'games',
          'Nenhum jogo encontrado',
          'O Lupa procura jogos do Steam, Epic, Xbox, EA, GOG, Ubisoft, Riot e Battle.net. Se algum jogo apareceu como programa, use o menu ⋯ na aba Programas e escolha “Marcar como jogo”.',
          button('Ver programas', () => app.navigate('apps'), { kind: 'ghost' }),
        ),
      );
      return;
    }
    if (!items.length) {
      fill(gridEl, emptyState('search', 'Nenhum jogo com esse filtro', ''));
      return;
    }
    fill(gridEl, ...items.map((g) => card(g, inv.measuring)));
  }

  function card(g, measuring) {
    return h(
      'article',
      {
        class: 'game-card',
        oncontextmenu: (e) => {
          e.preventDefault();
          inventoryMenu(app, g, e);
        },
      },
      h(
        'div',
        { class: 'game-art' },
        artBox(g, { prefer: 'image', className: 'game-cover' }),
        h('span', { class: `platform platform-${g.platform}` }, PLATFORMS[g.platform] || 'Outro'),
      ),
      h(
        'div',
        { class: 'game-body' },
        h('div', { class: 'game-name', title: g.name }, g.name),
        h('div', { class: 'game-size', title: sizeTitle(g) }, sizeText(g, measuring)),
        g.location
          ? h('button', { type: 'button', class: 'game-loc link', title: `Abrir ${g.location}`, onclick: () => app.api.open(g.location) }, g.location)
          : h('div', { class: 'game-loc muted' }, 'Local não informado'),
      ),
      h(
        'div',
        { class: 'game-actions' },
        button('Desinstalar', () => uninstallFlow(app, g), { kind: 'ghost-danger', size: 'sm', iconName: 'trash', disabled: !g.canUninstall }),
        moreButton((anchor) => inventoryMenu(app, g, anchor)),
      ),
    );
  }

  const rerender = debounce(render, 150);
  const offs = [app.on('inventory', render), app.on('inventory-sizes', rerender)];
  render();
  return () => {
    rerender.cancel();
    offs.forEach((off) => off());
  };
}
