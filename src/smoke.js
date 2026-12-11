'use strict';

// Testes de ponta a ponta dentro do Electron (npm run smoke) e captura de telas (npm run capture).
// Usa uma pasta de teste criada em artifacts/ e apaga essa pasta no fim.

const fs = require('fs');
const path = require('path');

const KB = 1024;
const MB = 1024 * KB;
const ROUTES = ['overview', 'apps', 'games', 'files', 'folders', 'types', 'duplicates'];

function makeFixture(baseDir) {
  fs.mkdirSync(baseDir, { recursive: true });
  const root = fs.mkdtempSync(path.join(baseDir, 'smoke-'));
  const files = [
    ['Videos\\ferias.mp4', 3 * MB, 1],
    ['Videos\\copia\\ferias (1).mp4', 3 * MB, 1],
    ['Fotos\\praia.jpg', 200 * KB, 2],
    ['Docs\\relatorio.pdf', 50 * KB, 3],
    ['projeto\\node_modules\\pkg\\index.js', 10 * KB, 4],
    ['Cache\\blob.bin', MB, 5],
    ['Baixados\\setup.msi', 2 * MB, 6],
    ['lupa-teste-lixeira.txt', 1234, 7],
  ];
  let total = 0;
  for (const [rel, size, fill] of files) {
    const p = path.join(root, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, Buffer.alloc(size, fill));
    total += size;
  }
  return { root, count: files.length, total };
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(win, expr, timeout = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      if (await win.webContents.executeJavaScript(expr)) return true;
    } catch {
      /* página ainda carregando */
    }
    await wait(150);
  }
  return false;
}

function watchConsole(win, errors) {
  win.webContents.on('console-message', (e, level, message) => {
    const lvl = e && e.level !== undefined ? e.level : level;
    const msg = e && e.message !== undefined ? e.message : message;
    if (lvl === 'error' || lvl === 3) errors.push(String(msg));
  });
  win.webContents.on('preload-error', (_e, p, err) => errors.push(`preload: ${err && err.message}`));
  win.webContents.on('render-process-gone', (_e, d) => errors.push(`renderer encerrado: ${d.reason}`));
}

async function run(ctx) {
  const results = [];
  const check = (name, ok, info = '') => results.push({ name, ok: Boolean(ok), info: String(info) });
  let fixture = null;
  try {
    // empacotado, a pasta do app fica dentro do .asar (somente leitura)
    const base = ctx.app.isPackaged ? path.join(ctx.app.getPath('userData'), 'smoke') : path.join(ctx.app.getAppPath(), 'artifacts');
    fixture = makeFixture(base);

    const inv = await ctx.loadInventory();
    check('inventário de programas carregou', inv.items.length > 0, `${inv.items.length} itens, erros: ${inv.errors.join('; ') || 'nenhum'}`);

    const summary = await ctx.startScan([fixture.root]);
    check('escaneamento contou os arquivos', summary.totalFiles === fixture.count, `${summary.totalFiles}/${fixture.count}`);
    check('leitura nativa de pastas (koffi) ativa', summary.native === true, summary.native ? 'FindFirstFileExW' : 'modo de reserva');
    check('escaneamento somou os tamanhos', summary.totalSize === fixture.total, `${summary.totalSize}/${fixture.total}`);
    const cats = Object.fromEntries(summary.categories.map((c) => [c.id, c]));
    check('categoria Vídeos', cats.videos.count === 2, cats.videos.count);
    check('categoria Imagens', cats.images.count === 1, cats.images.count);
    check('categoria Documentos', cats.documents.count === 2, cats.documents.count);
    check('node_modules em Desenvolvimento', cats.dev.count === 1, cats.dev.count);
    check('Cache em Temporários', cats.temp.count === 1, cats.temp.count);
    check('.msi em Instaladores', cats.installers.count === 1, cats.installers.count);

    const big = await ctx.indexCall('query', { minSize: MB, sort: 'size', order: 'desc' });
    check('filtro por tamanho', big.total === 4 && big.rows[0].size === 3 * MB, `${big.total} arquivos`);
    const byExt = await ctx.indexCall('query', { ext: 'mp4' });
    check('filtro por extensão', byExt.total === 2, byExt.total);
    const bySearch = await ctx.indexCall('query', { search: 'copia' });
    check('busca por pasta', bySearch.total === 1, bySearch.total);

    const kids = await ctx.indexCall('children', { dirId: summary.roots[0].id });
    check('conteúdo da pasta', kids.items.length === 7 && kids.items[0].kind === 'dir', kids.items.map((i) => i.name).join(', '));

    const exts = await ctx.indexCall('extensions', { dirId: null });
    check('soma por extensão', exts[0].ext === 'mp4' && exts[0].size === 6 * MB, `${exts[0].ext} ${exts[0].size}`);

    const dups = await ctx.indexCall('duplicates', { minSize: KB });
    check('duplicados encontrados', dups.groups.length === 1 && dups.groups[0].count === 2 && dups.groups[0].verified, JSON.stringify(dups.groups.map((g) => g.count)));

    const blocked = await ctx.trashItems([{ kind: 'dir', id: -1, path: 'C:\\Windows' }, { kind: 'dir', id: -1, path: 'C:\\' }]);
    check('pastas do sistema protegidas', blocked.done === 0 && blocked.failed.length === 2, blocked.failed.map((f) => f.reason).join(' | '));

    const victim = (await ctx.indexCall('query', { search: 'lupa-teste-lixeira' })).rows[0];
    const trashed = await ctx.trashItems([{ kind: 'file', id: victim.id, path: victim.path }]);
    check('arquivo movido para a Lixeira', trashed.done === 1 && !fs.existsSync(victim.path), JSON.stringify(trashed.failed));
    check('índice atualizado após remoção', trashed.summary && trashed.summary.totalFiles === fixture.count - 1, trashed.summary && trashed.summary.totalFiles);

    // interface
    ctx.createWindow();
    const win = ctx.getWin();
    const errors = [];
    watchConsole(win, errors);
    const booted = await waitFor(win, "document.querySelectorAll('.nav-item').length === 7 && !!window.__lupa");
    check('interface carregou', booted);
    await waitFor(win, 'window.__lupa.store.inventory.loaded', 30000);
    await waitFor(win, '!!window.__lupa.store.scan.summary', 5000);
    for (const r of ROUTES) {
      await win.webContents.executeJavaScript(`window.__lupa.navigate('${r}')`);
      await wait(700);
      const ok = await win.webContents.executeJavaScript(
        "(() => { const v = document.querySelector('.view'); return !!v && v.children.length > 0 && !document.querySelector('.empty h3')?.textContent.includes('Não foi possível'); })()",
      );
      check(`tela ${r}`, ok);
    }
    const counts = await win.webContents.executeJavaScript(
      "(() => { window.__lupa.navigate('files'); return new Promise(r => setTimeout(() => r(document.querySelectorAll('.file-row').length), 800)); })()",
    );
    check('lista de arquivos na tela', counts === fixture.count - 1, counts);
    check('sem erros no console', errors.length === 0, errors.join(' | '));
  } catch (err) {
    check('exceção inesperada', false, err && err.stack ? err.stack : err);
  } finally {
    if (fixture) {
      try {
        fs.rmSync(fixture.root, { recursive: true, force: true });
      } catch {
        /* ignora */
      }
    }
  }

  const failed = results.filter((r) => !r.ok);
  for (const r of results) console.log(`${r.ok ? 'OK  ' : 'FALHA'} ${r.name}${r.info ? `  (${r.info})` : ''}`);
  console.log(`\n${results.length - failed.length}/${results.length} verificações passaram.`);
  ctx.app.exit(failed.length ? 1 : 0);
}

/** Abre o app, opcionalmente escaneia uma pasta e salva um PNG de cada tela. */
async function capture({ app, getWin, dir, startScan, scanPath }) {
  const win = getWin();
  fs.mkdirSync(dir, { recursive: true });
  const errors = [];
  watchConsole(win, errors);
  await waitFor(win, "document.querySelectorAll('.nav-item').length === 7");
  win.setSize(1440, 940);
  win.center();
  await waitFor(win, 'window.__lupa.store.inventory.loaded', 40000);
  await wait(1500);
  if (scanPath) {
    const started = Date.now();
    await startScan(scanPath.split(';'));
    console.log(`escaneamento: ${Math.round((Date.now() - started) / 1000)} s`);
    await waitFor(win, 'window.__lupa.indexReady()', 10000);
  }
  // LUPA_CAPTURE_STEPS: arquivo JSON com [{ name, route?, params?, js?, until?, wait? }]
  const steps = process.env.LUPA_CAPTURE_STEPS
    ? JSON.parse(fs.readFileSync(process.env.LUPA_CAPTURE_STEPS, 'utf8'))
    : ROUTES.map((r) => ({ name: r, route: r }));
  for (const step of steps) {
    if (step.route) await win.webContents.executeJavaScript(`window.__lupa.navigate(${JSON.stringify(step.route)}, ${JSON.stringify(step.params || {})})`);
    if (step.route) await wait(600);
    if (step.js) await win.webContents.executeJavaScript(step.js);
    if (step.until) await waitFor(win, step.until, step.timeout || 300000);
    await wait(step.wait ?? 2000);
    if (!step.name) continue;
    if (process.env.LUPA_CAPTURE_HIDE_TOASTS === '1') await win.webContents.executeJavaScript("document.getElementById('toasts')?.replaceChildren()");
    // força um quadro novo antes de fotografar
    win.webContents.invalidate();
    await win.webContents.executeJavaScript('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))');
    await wait(150);
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(dir, `${step.name}.png`), img.toPNG());
    console.log(`capturado: ${step.name}.png`);
  }
  if (errors.length) console.log(`erros no console:\n${errors.join('\n')}`);
  app.quit();
}

module.exports = { run, capture };
