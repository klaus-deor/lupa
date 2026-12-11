'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const { FileIndex, dedupeRoots, normalizeRoot, pathDepth } = require('../src/core/file-index');
const { findDuplicates } = require('../src/core/duplicates');
const { HINT } = require('../src/core/categories');

const KB = 1024;
const MB = 1024 * KB;

// Fora da pasta temporária do Windows (que já conta tudo como "Temporários").
const BASE = path.join(__dirname, '..', 'artifacts');

function fixture(files) {
  fs.mkdirSync(BASE, { recursive: true });
  const root = fs.mkdtempSync(path.join(BASE, 'test-'));
  for (const [rel, size, fill = 1, mtime] of files) {
    const p = path.join(root, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, Buffer.alloc(size, fill));
    if (mtime) fs.utimesSync(p, mtime / 1000, mtime / 1000);
  }
  return root;
}

const OLD = Date.now() - 800 * 86400000;

test('escaneia, classifica e soma por pasta', (t) => {
  const root = fixture([
    ['a\\video.mp4', 2 * MB, 1],
    ['a\\b\\foto.JPG', 100 * KB, 2],
    ['a\\b\\c\\doc.pdf', 10 * KB, 3, OLD],
    ['node_modules\\x\\i.js', 5 * KB, 4],
    ['Jogo\\data.pak', MB, 5],
    ['solto.bin', 7, 6],
    ['sem-extensao', 3, 7],
  ]);
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const idx = new FileIndex();
  const rules = new Map([[path.join(root, 'Jogo').toLowerCase(), HINT.games]]);
  const s = idx.scan([root], { extraRules: rules });

  assert.equal(s.totalFiles, 7);
  assert.equal(s.totalSize, 2 * MB + 100 * KB + 10 * KB + 5 * KB + MB + 7 + 3);
  const cat = Object.fromEntries(s.categories.map((c) => [c.id, c.count]));
  assert.equal(cat.videos, 1);
  assert.equal(cat.images, 1);
  assert.equal(cat.documents, 1);
  assert.equal(cat.dev, 1);
  assert.equal(cat.games, 1, 'pasta conhecida de jogo vira categoria Jogos');
  assert.equal(cat.other, 2);

  // pastas ordenadas por tamanho, subárvore contígua
  const rootId = s.roots[0].id;
  const kids = idx.children(rootId);
  assert.deepEqual(kids.items.map((i) => i.name), ['a', 'Jogo', 'node_modules', 'solto.bin', 'sem-extensao']);
  const a = kids.items[0];
  assert.equal(a.size, 2 * MB + 110 * KB);
  assert.equal(a.files, 3);
  assert.equal(idx.findDir(path.join(root, 'a', 'b')), idx.findDir(path.join(root, 'A', 'B')), 'busca de pasta ignora maiúsculas');
  assert.equal(idx.findDir(path.join(root, 'nao-existe')), -1);

  // filtros
  assert.equal(idx.queryFiles({ minSize: MB }).total, 2);
  assert.equal(idx.queryFiles({ ext: 'jpg' }).total, 1, 'extensão em minúsculas');
  assert.equal(idx.queryFiles({ olderThanDays: 365 }).total, 1);
  assert.equal(idx.queryFiles({ newerThanDays: 30 }).total, 6);
  assert.equal(idx.queryFiles({ search: 'a\\b' }).total, 2, 'busca também casa o caminho da pasta');
  assert.equal(idx.queryFiles({ search: 'FOTO' }).total, 1, 'busca ignora maiúsculas');
  assert.equal(idx.queryFiles({ category: 'videos' }).rows[0].name, 'video.mp4');
  assert.equal(idx.queryFiles({ category: 'personal' }).total, 5, 'pessoais: sem jogos e sem código');
  assert.equal(idx.queryFiles({ category: 'personal', minSize: MB }).total, 1);
  assert.equal(idx.queryFiles({ dirId: a.id }).total, 3);
  assert.equal(idx.queryFiles({ ext: 'naoexiste' }).total, 0);
  const byName = idx.queryFiles({ sort: 'name', order: 'asc' }).rows.map((r) => r.name);
  assert.equal(byName[0], 'data.pak');
  const asc = idx.queryFiles({ sort: 'size', order: 'asc' }).rows;
  assert.equal(asc[0].size, 3);

  // paginação
  const p1 = idx.queryFiles({ limit: 3 });
  const p2 = idx.queryFiles({ limit: 3, offset: 3 });
  assert.equal(p1.rows.length, 3);
  assert.equal(p2.rows.length, 3);
  assert.notEqual(p1.rows[0].id, p2.rows[0].id);

  // extensões
  const exts = idx.extensionStats();
  assert.equal(exts[0].ext, 'mp4');
  assert.ok(exts.some((e) => e.ext === ''), 'arquivos sem extensão aparecem');
  const gameExts = idx.extensionStats(50, 0, idx.fileCount, 'games');
  assert.deepEqual(gameExts.map((e) => e.ext), ['pak']);

  // remoção
  const vid = idx.queryFiles({ ext: 'mp4' }).rows[0];
  idx.markFileDeleted(vid.id);
  assert.equal(idx.summary().totalFiles, 6);
  assert.equal(idx.children(rootId).items.find((i) => i.name === 'a').size, 110 * KB);
  const bId = idx.findDir(path.join(root, 'a', 'b'));
  idx.markDirDeleted(bId);
  assert.equal(idx.findDir(path.join(root, 'a', 'b')), -1, 'pasta removida some da busca');
  assert.equal(idx.children(rootId).items.find((i) => i.name === 'a').size, 0);
  assert.equal(idx.summary().totalFiles, 4);
  assert.equal(idx.queryFiles({ category: 'documents' }).total, 0);
});

test('pastas que mais ocupam abrem os invólucros', (t) => {
  const root = fixture([
    ['Usuarios\\fulano\\Videos\\a.mp4', 3 * MB],
    ['Usuarios\\fulano\\Fotos\\b.jpg', 2 * MB],
    ['Usuarios\\publico\\c.txt', 1 * KB],
    ['Programas\\x.exe', MB],
  ]);
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const idx = new FileIndex();
  idx.scan([root]);
  const top = idx.topDirs(3).map((d) => path.relative(root, d.path));
  // "Usuarios" e "fulano" são invólucros: aparecem as pastas de dentro
  assert.deepEqual(top, ['Usuarios\\fulano\\Videos', 'Usuarios\\fulano\\Fotos', 'Programas']);
});

test('duplicados exigem conteúdo idêntico', (t) => {
  const root = fixture([
    ['um\\filme.mkv', 2 * MB, 9],
    ['dois\\filme-copia.mkv', 2 * MB, 9],
    ['tres\\parecido.mkv', 2 * MB, 8],
    ['pequeno1.txt', 100, 1],
    ['pequeno2.txt', 100, 1],
  ]);
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const idx = new FileIndex();
  idx.scan([root]);
  const r = findDuplicates(idx, { minSize: 1 });
  assert.equal(r.groups.length, 2);
  const big = r.groups[0];
  assert.equal(big.count, 2);
  assert.equal(big.wasted, 2 * MB);
  assert.ok(big.verified);
  assert.ok(big.files.every((f) => f.name.startsWith('filme')));
  assert.equal(findDuplicates(idx, { minSize: MB }).groups.length, 1, 'tamanho mínimo respeitado');
});

test('raízes aninhadas não são contadas duas vezes', () => {
  assert.deepEqual(dedupeRoots(['C:\\', 'C:\\Users', 'D:\\Jogos', 'd:\\jogos\\steam']), ['C:\\', 'D:\\Jogos']);
  assert.equal(normalizeRoot('c:'), 'C:\\');
  assert.equal(normalizeRoot('C:/Users/'), 'C:\\Users');
  assert.equal(pathDepth('C:\\'), 0);
  assert.equal(pathDepth('C:\\Users\\x'), 2);
});

test('pasta inexistente vira raiz vazia sem quebrar', () => {
  const idx = new FileIndex();
  const s = idx.scan([path.join(BASE, 'nao-existe-' + Date.now())]);
  assert.equal(s.totalFiles, 0);
  assert.equal(s.deniedDirs, 1);
});
