'use strict';

// Busca de arquivos duplicados sobre o índice já escaneado.
// 1) agrupa por tamanho idêntico; 2) descarta hard links (mesmo arquivo físico);
// 3) compara amostras (início, meio, fim); 4) confirma com hash do conteúdo inteiro.
// Se a busca for cancelada na etapa 4, os grupos restantes voltam marcados como "não verificados".

const fs = require('fs');
const crypto = require('crypto');
const { CAT_INDEX, PERSONAL_CATEGORIES } = require('./categories');
const { FILE_DELETED, FILE_CLOUD } = require('./file-index');

const SAMPLE = 64 * 1024;
const CHUNK = 4 * 1024 * 1024;

const ALL_CATS = Object.keys(CAT_INDEX);

function sampleHash(path, size, buf) {
  const fd = fs.openSync(path, 'r');
  try {
    const h = crypto.createHash('sha1');
    if (size <= SAMPLE * 3) {
      let pos = 0;
      while (pos < size) {
        const n = fs.readSync(fd, buf, 0, Math.min(buf.length, size - pos), pos);
        if (n <= 0) break;
        h.update(buf.subarray(0, n));
        pos += n;
      }
      return { hash: h.digest('hex'), complete: true };
    }
    for (const offset of [0, Math.floor(size / 2) - SAMPLE / 2, size - SAMPLE]) {
      const n = fs.readSync(fd, buf, 0, SAMPLE, offset);
      h.update(buf.subarray(0, n));
    }
    return { hash: h.digest('hex'), complete: false };
  } finally {
    fs.closeSync(fd);
  }
}

function fullHash(path, size, buf, shouldStop, onBytes) {
  const fd = fs.openSync(path, 'r');
  try {
    const h = crypto.createHash('sha1');
    let pos = 0;
    while (pos < size) {
      if (shouldStop()) return null;
      const n = fs.readSync(fd, buf, 0, Math.min(buf.length, size - pos), pos);
      if (n <= 0) break;
      h.update(buf.subarray(0, n));
      pos += n;
      onBytes(n);
    }
    return h.digest('hex');
  } finally {
    fs.closeSync(fd);
  }
}

function groupBy(items, keyFn) {
  const m = new Map();
  for (const it of items) {
    const k = keyFn(it);
    if (k === null || k === undefined) continue;
    let arr = m.get(k);
    if (!arr) m.set(k, (arr = []));
    arr.push(it);
  }
  return [...m.values()].filter((g) => g.length > 1);
}

/**
 * opts: { minSize, includeAll, dirId, maxGroups }
 * ctl:  { shouldStop, onProgress({ stage, done, total }) }
 */
function findDuplicates(index, opts = {}, ctl = {}) {
  const shouldStop = ctl.shouldStop || (() => false);
  const onProgress = ctl.onProgress || (() => {});
  const minSize = Math.max(1, opts.minSize || 1024 * 1024);
  const allowed = new Uint8Array(ALL_CATS.length);
  for (const c of opts.includeAll ? ALL_CATS : PERSONAL_CATEGORIES) allowed[CAT_INDEX[c]] = 1;

  let start = 0;
  let stop = index.fileCount;
  if (opts.dirId !== undefined && opts.dirId !== null && opts.dirId >= 0) [start, stop] = index.dirFileRange(opts.dirId);

  // 1) mesmo tamanho
  const fsz = index.fileSize.a, ff = index.fileFlags.a, fc = index.fileCat.a;
  const bySize = new Map();
  for (let i = start; i < stop; i++) {
    if (ff[i] & (FILE_DELETED | FILE_CLOUD)) continue;
    const s = fsz[i];
    if (s < minSize || !allowed[fc[i]]) continue;
    const g = bySize.get(s);
    if (g === undefined) bySize.set(s, i);
    else if (typeof g === 'number') bySize.set(s, [g, i]);
    else g.push(i);
  }
  const sizeGroups = [];
  for (const g of bySize.values()) if (typeof g !== 'number') sizeGroups.push(g);
  bySize.clear();

  const buf = Buffer.allocUnsafe(Math.max(CHUNK, SAMPLE * 3));
  const candidates = sizeGroups.reduce((n, g) => n + g.length, 0);
  let done = 0;
  let cancelled = false;
  const sampled = [];

  // 2 + 3) hard links e amostras
  for (const group of sizeGroups) {
    if (shouldStop()) { cancelled = true; break; }
    const seenIno = new Set();
    const entries = [];
    for (const i of group) {
      done++;
      const path = index.filePath(i);
      try {
        const st = fs.statSync(path, { bigint: true });
        const inoKey = `${st.dev}:${st.ino}`;
        if (st.ino !== 0n && seenIno.has(inoKey)) continue; // hard link: mesmo arquivo físico
        seenIno.add(inoKey);
        const { hash, complete } = sampleHash(path, fsz[i], buf);
        entries.push({ i, path, hash, complete });
      } catch {
        // arquivo bloqueado ou removido: ignora
      }
      if ((done & 31) === 0) onProgress({ stage: 'sample', done, total: candidates });
    }
    for (const g of groupBy(entries, (e) => e.hash)) sampled.push(g);
  }
  onProgress({ stage: 'sample', done, total: candidates });

  // 4) hash completo (só onde a amostra não cobriu o arquivo inteiro)
  const needFull = sampled.filter((g) => !g[0].complete);
  let bytesTotal = 0;
  for (const g of needFull) bytesTotal += fsz[g[0].i] * g.length;
  let bytesDone = 0;
  let lastReport = 0;
  const onBytes = (n) => {
    bytesDone += n;
    const now = Date.now();
    if (now - lastReport > 150) { lastReport = now; onProgress({ stage: 'full', done: bytesDone, total: bytesTotal }); }
  };

  const groups = [];
  for (const g of sampled) {
    if (g[0].complete) { groups.push({ entries: g, verified: true }); continue; }
    if (cancelled || shouldStop()) { cancelled = true; groups.push({ entries: g, verified: false }); continue; }
    const hashed = [];
    let aborted = false;
    for (const e of g) {
      try {
        const h = fullHash(e.path, fsz[e.i], buf, shouldStop, onBytes);
        if (h === null) { aborted = true; break; }
        hashed.push({ ...e, hash: h });
      } catch {
        // ignora arquivo ilegível
      }
    }
    if (aborted) { cancelled = true; groups.push({ entries: g, verified: false }); continue; }
    for (const sub of groupBy(hashed, (e) => e.hash)) groups.push({ entries: sub, verified: true });
  }
  onProgress({ stage: 'full', done: bytesDone, total: bytesTotal });

  const out = groups.map(({ entries, verified }) => {
    const size = fsz[entries[0].i];
    const files = entries.map((e) => index.fileRow(e.i)).sort((a, b) => a.mtime - b.mtime);
    return { size, count: files.length, wasted: size * (files.length - 1), verified, files };
  });
  out.sort((a, b) => b.wasted - a.wasted);
  const maxGroups = opts.maxGroups || 500;
  const wastedTotal = out.reduce((s, g) => s + g.wasted, 0);
  return { groups: out.slice(0, maxGroups), groupCount: out.length, wastedTotal, cancelled, candidates };
}

module.exports = { findDuplicates };
