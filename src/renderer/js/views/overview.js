// Visão geral: discos, categorias, maiores itens, instalados e sugestões de limpeza.

import { h, fill, add, icon, button, formatBytes, plural, pct, formatPct, pageHead, stackBar, CAT, MB, fileGlyph, loadingState, debounce } from '../util.js';
import { scanCta, scanLivePanel, scanSubtitle, artBox, fileMenu } from '../ui.js';

export default function overview(el, app) {
  let extras = null;
  let extrasVersion = -1;
  let disposed = false;

  function render() {
    if (disposed) return;
    const s = app.store.scan;
    const summary = s.summary;
    const ready = app.indexReady();
    fill(el, 
      pageHead(
        'Visão geral',
        ready ? scanSubtitle(summary) : 'Programas, jogos e o que ocupa espaço no seu computador.',
        ready ? button('Escanear de novo', () => app.startScan(s.roots), { kind: 'ghost', iconName: 'refresh' }) : null,
      ),
      drivesSection(summary, ready),
      s.running ? scanLivePanel(app) : ready ? categoriesSection(summary) : scanCta(app),
      ready ? h('div', { class: 'grid-2' }, largestSection(), topDirsSection()) : null,
      installedSection(),
      ready ? cleanupSection(summary) : null,
    );
    if (ready && extrasVersion !== summary.version) loadExtras(summary.version);
  }

  async function loadExtras(version) {
    extrasVersion = version;
    extras = null;
    try {
      const home = app.store.info && app.store.info.home;
      const [largest, topDirs, oldBig, dlId] = await Promise.all([
        app.api.largest(8),
        app.api.topDirs(8),
        app.api.query({ category: 'personal', minSize: 500 * MB, olderThanDays: 365, limit: 1 }),
        home ? app.api.findDir(`${home}\\Downloads`) : Promise.resolve(-1),
      ]);
      let downloads = null;
      if (dlId >= 0) downloads = (await app.api.children(dlId)).dir;
      if (disposed || extrasVersion !== version) return;
      extras = { largest, topDirs, oldBig, downloads };
    } catch (err) {
      if (disposed) return;
      extras = { error: err.message, largest: [], topDirs: [], oldBig: null, downloads: null };
    }
    render();
  }

  // ---------------------------------------------------------------- discos

  function drivesSection(summary, ready) {
    const drives = app.store.drives;
    if (!drives.length) return null;
    return h(
      'section',
      { class: 'section' },
      h('div', { class: 'section-head' }, h('h2', null, 'Discos')),
      h(
        'div',
        { class: 'drives' },
        drives.map((d) => {
          const root = ready ? summary.roots.find((r) => r.path.toLowerCase() === d.root.toLowerCase()) : null;
          return driveCard(d, root);
        }),
      ),
    );
  }

  function driveCard(d, root) {
    let bar;
    if (root && root.categories) {
      const segs = root.categories
        .filter((c) => c.size > 0)
        .sort((a, b) => b.size - a.size)
        .map((c) => ({ size: c.size, color: c.color, label: c.label }));
      const unknown = Math.max(0, d.used - root.size);
      if (unknown > 0) segs.push({ size: unknown, label: 'Sistema e não identificado', className: 'seg-unknown' });
      bar = stackBar(segs, d.size, 'stack-bar-lg');
    } else {
      bar = h('div', { class: 'meter meter-lg' }, h('span', { style: { width: `${pct(d.used, d.size)}%` } }));
    }
    return h(
      'div',
      { class: 'panel drive-card' },
      h(
        'div',
        { class: 'drive-head' },
        h('span', { class: 'drive-icon' }, icon('drive', 22)),
        h('div', { class: 'grow' }, h('div', { class: 'drive-name' }, `${d.label} (${d.id})`), h('div', { class: 'muted small' }, [d.fs, d.removable ? 'removível' : ''].filter(Boolean).join(' · '))),
        h('div', { class: 'drive-free' }, h('b', null, formatBytes(d.free)), h('span', { class: 'muted small' }, 'livres')),
      ),
      bar,
      h(
        'div',
        { class: 'drive-foot muted small' },
        `${formatBytes(d.used)} usados de ${formatBytes(d.size)} (${formatPct(d.used, d.size)})`,
        root ? ` · ${formatBytes(root.size)} mapeados pelo escaneamento` : '',
      ),
    );
  }

  // ---------------------------------------------------------------- categorias

  function categoriesSection(summary) {
    const cats = summary.categories.filter((c) => c.count > 0).sort((a, b) => b.size - a.size);
    const total = summary.totalSize;
    const notes = [];
    if (summary.cloudBytes > 0) notes.push(h('span', null, icon('cloud', 15), ` ${formatBytes(summary.cloudBytes)} estão só na nuvem (OneDrive etc.) e não ocupam espaço aqui.`));
    if (summary.deniedDirs > 0) notes.push(h('span', null, icon('lock', 15), ` ${plural(summary.deniedDirs, 'pasta protegida não pôde', 'pastas protegidas não puderam')} ser lida${summary.deniedDirs === 1 ? '' : 's'} (normal em pastas do sistema).`));
    return h(
      'section',
      { class: 'section' },
      h('div', { class: 'section-head' }, h('h2', null, 'O que ocupa espaço'), h('span', { class: 'muted small' }, 'Clique numa categoria para ver os arquivos')),
      h(
        'div',
        { class: 'panel' },
        stackBar(cats.map((c) => ({ size: c.size, color: c.color, label: c.label })), total, 'stack-bar-xl'),
        h(
          'div',
          { class: 'cat-grid' },
          cats.map((c) =>
            h(
              'button',
              { type: 'button', class: 'cat-tile', style: { '--c': c.color }, onclick: () => app.navigate('files', { category: c.id }) },
              h('span', { class: 'cat-swatch' }),
              h('div', { class: 'cat-tile-main' }, h('div', { class: 'cat-tile-label' }, c.label), h('div', { class: 'muted small' }, plural(c.count, 'arquivo', 'arquivos'))),
              h('div', { class: 'cat-tile-size' }, h('b', null, formatBytes(c.size)), h('span', { class: 'muted small' }, formatPct(c.size, total))),
            ),
          ),
        ),
        notes.length ? h('div', { class: 'notes muted small' }, notes) : null,
      ),
    );
  }

  // ---------------------------------------------------------------- maiores

  function largestSection() {
    const body = !extras
      ? loadingState('Calculando…')
      : extras.largest.length
        ? h(
            'div',
            { class: 'mini-list' },
            extras.largest.map((f) =>
              h(
                'button',
                { type: 'button', class: 'mini-row', title: f.path, onclick: (e) => fileMenu(app, f, e) },
                fileGlyph(f.cat, f.ext),
                h('div', { class: 'mini-main' }, h('div', { class: 'mini-name' }, f.name), h('div', { class: 'mini-sub' }, f.dir)),
                h('div', { class: 'mini-size' }, formatBytes(f.size)),
              ),
            ),
          )
        : h('p', { class: 'muted' }, 'Nenhum arquivo.');
    return h(
      'section',
      { class: 'panel' },
      h('div', { class: 'panel-head' }, h('h3', null, 'Maiores arquivos'), button('Ver todos', () => app.navigate('files'), { kind: 'link', size: 'sm' })),
      body,
    );
  }

  function topDirsSection() {
    const max = extras && extras.topDirs.length ? extras.topDirs[0].size : 1;
    const body = !extras
      ? loadingState('Calculando…')
      : extras.topDirs.length
        ? h(
            'div',
            { class: 'mini-list' },
            extras.topDirs.map((d) =>
              h(
                'button',
                { type: 'button', class: 'mini-row', title: d.path, onclick: () => app.navigate('folders', { dirId: d.id }) },
                fileGlyph(d.cat, '', true),
                h('div', { class: 'mini-main' }, h('div', { class: 'mini-name' }, d.name), h('div', { class: 'mini-sub' }, d.path)),
                h('div', { class: 'mini-size' }, formatBytes(d.size), h('div', { class: 'meter meter-xs' }, h('span', { style: { width: `${pct(d.size, max)}%` } }))),
              ),
            ),
          )
        : h('p', { class: 'muted' }, 'Nenhuma pasta.');
    return h(
      'section',
      { class: 'panel' },
      h('div', { class: 'panel-head' }, h('h3', null, 'Pastas que mais ocupam'), button('Explorar', () => app.navigate('folders'), { kind: 'link', size: 'sm' })),
      body,
    );
  }

  // ---------------------------------------------------------------- instalados

  function installedSection() {
    const inv = app.store.inventory;
    const apps = inv.items.filter((i) => i.kind === 'app' && !i.system);
    const games = inv.items.filter((i) => i.kind === 'game');
    const sum = (arr) => arr.reduce((s, i) => s + (i.size || 0), 0);
    const heavy = [...apps, ...games].filter((i) => i.size > 0).sort((a, b) => b.size - a.size).slice(0, 6);
    const tile = (iconName, label, count, size, route) =>
      h(
        'button',
        { type: 'button', class: 'panel stat-tile', onclick: () => app.navigate(route) },
        h('span', { class: 'stat-icon' }, icon(iconName, 24)),
        h('div', { class: 'stat-main' }, h('div', { class: 'stat-label' }, label), h('div', { class: 'stat-value' }, String(count))),
        h('div', { class: 'stat-size' }, formatBytes(size), h('span', { class: 'muted small' }, inv.measuring ? 'medindo…' : 'no total')),
      );
    return h(
      'section',
      { class: 'section' },
      h('div', { class: 'section-head' }, h('h2', null, 'Instalados')),
      !inv.loaded
        ? h('div', { class: 'panel' }, loadingState('Lendo programas e jogos instalados…'))
        : h(
            'div',
            { class: 'grid-installed' },
            h('div', { class: 'stat-col' }, tile('apps', 'Programas', apps.length, sum(apps), 'apps'), tile('games', 'Jogos', games.length, sum(games), 'games')),
            h(
              'div',
              { class: 'panel' },
              h('div', { class: 'panel-head' }, h('h3', null, 'Os que mais ocupam')),
              heavy.length
                ? h(
                    'div',
                    { class: 'mini-list' },
                    heavy.map((i) =>
                      h(
                        'button',
                        { type: 'button', class: 'mini-row', onclick: () => app.navigate(i.kind === 'game' ? 'games' : 'apps', { search: i.name }) },
                        artBox(i, { className: 'avatar avatar-sm' }),
                        h('div', { class: 'mini-main' }, h('div', { class: 'mini-name' }, i.name), h('div', { class: 'mini-sub' }, i.kind === 'game' ? 'Jogo' : i.publisher || 'Programa')),
                        h('div', { class: 'mini-size' }, formatBytes(i.size)),
                      ),
                    ),
                  )
                : h('p', { class: 'muted' }, inv.measuring ? 'Medindo tamanhos…' : 'Sem tamanhos disponíveis.'),
            ),
          ),
    );
  }

  // ---------------------------------------------------------------- limpeza

  function cleanupSection(summary) {
    const cat = (id) => summary.categories.find((c) => c.id === id) || { size: 0, count: 0 };
    const loading = !extras;
    const cards = [
      {
        icon: 'sparkle', color: CAT.temp.color, title: 'Temporários e cache', size: cat('temp').size,
        text: 'Arquivos que o Windows e os programas recriam quando precisam. Em geral dá para apagar.',
        label: 'Ver arquivos', go: () => app.navigate('files', { category: 'temp' }),
      },
      {
        icon: 'recycle', color: CAT.trash.color, title: 'Lixeira', size: cat('trash').size,
        text: 'Itens já apagados que continuam ocupando espaço até você esvaziar a Lixeira.',
        label: 'Abrir Lixeira', go: () => app.api.system('recycle'),
      },
      {
        icon: 'download', color: CAT.installers.color, title: 'Instaladores', size: cat('installers').size,
        text: 'Instaladores (.msi, .exe baixados, .apk…) que você provavelmente já usou.',
        label: 'Ver arquivos', go: () => app.navigate('files', { category: 'installers' }),
      },
      extras && !extras.downloads
        ? null
        : {
            icon: 'folder', color: '#7dd3fc', title: 'Pasta Downloads', size: extras && extras.downloads ? extras.downloads.size : null,
            text: 'Tudo o que você baixou, do maior para o menor.',
            label: 'Explorar', go: () => extras && extras.downloads && app.navigate('folders', { dirId: extras.downloads.id }),
          },
      {
        icon: 'clock', color: '#fda4af', title: 'Grandes e esquecidos', size: extras && extras.oldBig ? extras.oldBig.totalSize : null,
        sub: extras && extras.oldBig ? plural(extras.oldBig.total, 'arquivo', 'arquivos') : '',
        text: 'Vídeos, compactados e outros arquivos pessoais acima de 500 MB sem mudança há mais de um ano.',
        label: 'Ver arquivos', go: () => app.navigate('files', { category: 'personal', minSize: 500 * MB, olderThanDays: 365 }),
      },
      {
        icon: 'duplicates', color: '#a5b4fc', title: 'Duplicados', size: null, noSize: true,
        text: 'Cópias idênticas de vídeos, fotos, documentos e compactados.',
        label: 'Procurar', go: () => app.navigate('duplicates'),
      },
    ].filter(Boolean);
    return h(
      'section',
      { class: 'section' },
      h('div', { class: 'section-head' }, h('h2', null, 'Sugestões de limpeza'), h('span', { class: 'muted small' }, 'Nada é apagado sem você confirmar')),
      h(
        'div',
        { class: 'cleanup-grid' },
        cards.map((c) =>
          h(
            'div',
            { class: 'panel cleanup-card', style: { '--c': c.color } },
            h('div', { class: 'cleanup-head' }, h('span', { class: 'cleanup-icon' }, icon(c.icon, 20)), h('h3', null, c.title)),
            c.noSize
              ? h('div', { class: 'cleanup-size muted' }, 'Busca sob demanda')
              : h('div', { class: 'cleanup-size' }, c.size === null ? (loading ? '…' : '—') : formatBytes(c.size), c.sub ? h('span', { class: 'muted small' }, ` · ${c.sub}`) : null),
            h('p', { class: 'muted small' }, c.text),
            button(c.label, c.go, { kind: 'ghost', size: 'sm' }),
          ),
        ),
      ),
    );
  }

  const rerender = debounce(render, 120);
  const offs = [
    app.on('scan', render),
    app.on('inventory', rerender),
    app.on('inventory-sizes', rerender),
    app.on('drives', render),
    app.on('trashed', render),
  ];
  render();

  return () => {
    disposed = true;
    rerender.cancel();
    offs.forEach((off) => off());
  };
}
