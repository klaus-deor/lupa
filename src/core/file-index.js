'use strict';

// Índice em memória de tudo que foi escaneado, em formato de colunas (typed arrays),
// para aguentar milhões de arquivos.
//
// Propriedade central: as pastas recebem ids em pré-ordem (busca em profundidade) e os
// arquivos são gravados na ordem em que as pastas são listadas. Assim, a subárvore de uma
// pasta ocupa um intervalo contínuo de ids de pastas E de arquivos, e "arquivos dentro de X"
// vira uma simples faixa [início, fim).

const { CATEGORIES, CAT_INDEX, PERSONAL_CATEGORIES, HINT, dirHint, extOf, fileCategory, EXT_CATEGORY } = require('./categories');
const { ATTR, CLOUD_MASK, listDir } = require('./fastdir');

const FILE_DELETED = 1;
const FILE_CLOUD = 2;
const FILE_HIDDEN = 4;

const DIR_DENIED = 1;
const DIR_DELETED = 2;
const DIR_KNOWN = 4; // pasta de um programa ou jogo detectado no inventário

const DAY_MS = 86400000;

class GrowF64 {
  constructor(cap = 1024) { this.a = new Float64Array(cap); }
  ensure(n) { if (n > this.a.length) { const b = new Float64Array(Math.max(n, this.a.length * 2)); b.set(this.a); this.a = b; } }
}
class GrowI32 {
  constructor(cap = 1024) { this.a = new Int32Array(cap); }
  ensure(n) { if (n > this.a.length) { const b = new Int32Array(Math.max(n, this.a.length * 2)); b.set(this.a); this.a = b; } }
}
class GrowU16 {
  constructor(cap = 1024) { this.a = new Uint16Array(cap); }
  ensure(n) { if (n > this.a.length) { const b = new Uint16Array(Math.max(n, this.a.length * 2)); b.set(this.a); this.a = b; } }
}
class GrowU8 {
  constructor(cap = 1024) { this.a = new Uint8Array(cap); }
  ensure(n) { if (n > this.a.length) { const b = new Uint8Array(Math.max(n, this.a.length * 2)); b.set(this.a); this.a = b; } }
}

function normalizeRoot(p) {
  let r = String(p).replace(/\//g, '\\');
  if (/^[a-zA-Z]:$/.test(r)) r += '\\';
  if (r.length > 3 && r.endsWith('\\')) r = r.slice(0, -1);
  if (/^[a-z]:/.test(r)) r = r[0].toUpperCase() + r.slice(1);
  return r;
}

function pathDepth(p) {
  // "C:\" → 0, "C:\Windows" → 1, "C:\Users\fulano" → 2
  const trimmed = p.endsWith('\\') ? p.slice(0, -1) : p;
  const m = trimmed.match(/\\/g);
  if (trimmed.startsWith('\\\\')) return Math.max(0, (m ? m.length : 0) - 3);
  return m ? m.length : 0;
}

function joinPath(dir, name) {
  return dir.endsWith('\\') ? dir + name : dir + '\\' + name;
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

class FileIndex {
  constructor() {
    this.dirCount = 0;
    this.dirPath = [];
    this.dirParent = new GrowI32();
    this.dirOwnSize = new GrowF64();
    this.dirTotal = new GrowF64();
    this.dirTotalFiles = new GrowF64();
    this.dirFirstFile = new GrowI32();
    this.dirFileCount = new GrowI32();
    this.dirEnd = new GrowI32();
    this.dirHint = new GrowU8();
    this.dirFlags = new GrowU8();

    this.fileCount = 0;
    this.fileName = [];
    this.fileDir = new GrowI32(4096);
    this.fileSize = new GrowF64(4096);
    this.fileMtime = new GrowF64(4096);
    this.fileExt = new GrowU16(4096);
    this.fileCat = new GrowU8(4096);
    this.fileFlags = new GrowU8(4096);

    this.extNames = [''];
    this.extMap = new Map([['', 0]]);
    this.extCatCache = [];

    this.roots = [];
    this.version = 0;
    this.finished = false;
    this.cancelled = false;
    this.startedAt = 0;
    this.finishedAt = 0;
    this.deniedDirs = 0;
    this.cloudFiles = 0;
    this.cloudBytes = 0;
    this._queryCache = null;
  }

  // ---------- construção ----------

  _addDir(path, parent, hint) {
    const id = this.dirCount++;
    const n = this.dirCount;
    this.dirParent.ensure(n); this.dirOwnSize.ensure(n); this.dirTotal.ensure(n);
    this.dirTotalFiles.ensure(n); this.dirFirstFile.ensure(n); this.dirFileCount.ensure(n);
    this.dirEnd.ensure(n); this.dirHint.ensure(n); this.dirFlags.ensure(n);
    this.dirPath.push(path);
    this.dirParent.a[id] = parent;
    this.dirOwnSize.a[id] = 0;
    this.dirFirstFile.a[id] = this.fileCount;
    this.dirFileCount.a[id] = 0;
    this.dirHint.a[id] = hint;
    this.dirFlags.a[id] = 0;
    return id;
  }

  _extId(ext) {
    let id = this.extMap.get(ext);
    if (id === undefined) {
      id = this.extNames.length;
      if (id >= 65535) return 0;
      this.extNames.push(ext);
      this.extMap.set(ext, id);
    }
    return id;
  }

  /**
   * Escaneia uma lista de raízes. `opts`:
   *   extraRules: Map(caminhoMinúsculo → HINT) com pastas conhecidas de jogos/programas
   *   shouldStop: () => boolean
   *   onProgress: ({ files, dirs, bytes, current }) => void
   *   progressEveryMs: intervalo entre chamadas de onProgress
   */
  scan(rootPaths, opts = {}) {
    const extraRules = opts.extraRules || null;
    const shouldStop = opts.shouldStop || (() => false);
    const onProgress = opts.onProgress || null;
    const every = opts.progressEveryMs || 150;
    this.startedAt = Date.now();

    const roots = dedupeRoots(rootPaths.map(normalizeRoot));
    let bytes = 0;
    let lastReport = 0;
    let checkCounter = 0;

    const stackPath = [];
    const stackParent = [];
    const stackHint = [];
    const stackDepth = [];
    const stackKnown = [];

    let curId = -1;
    let curPath = '';
    let curHint = 0;
    let curDepth = 0;

    const onEntry = (name, attrs, size, mtime) => {
      if (attrs & ATTR.DIRECTORY) {
        if (attrs & ATTR.REPARSE_POINT) return; // junções e links: não seguir (evita contar 2x)
        const childPath = joinPath(curPath, name);
        const childLower = childPath.toLowerCase();
        stackPath.push(childPath);
        stackParent.push(curId);
        stackHint.push(dirHint(curHint, name, childLower, curDepth + 1, extraRules));
        stackDepth.push(curDepth + 1);
        stackKnown.push(extraRules !== null && extraRules.has(childLower) ? 1 : 0);
        return;
      }
      const id = this.fileCount++;
      const n = this.fileCount;
      if (n > this.fileSize.a.length) {
        this.fileDir.ensure(n); this.fileSize.ensure(n); this.fileMtime.ensure(n);
        this.fileExt.ensure(n); this.fileCat.ensure(n); this.fileFlags.ensure(n);
      }
      const ext = extOf(name);
      const extId = this._extId(ext);
      this.fileName.push(name);
      this.fileDir.a[id] = curId;
      this.fileSize.a[id] = size;
      this.fileMtime.a[id] = mtime;
      this.fileExt.a[id] = extId;
      this.fileCat.a[id] = fileCategory(curHint, ext);
      let flags = 0;
      if (attrs & CLOUD_MASK) {
        flags |= FILE_CLOUD;
        this.cloudFiles++;
        this.cloudBytes += size;
      } else {
        this.dirOwnSize.a[curId] += size;
        bytes += size;
      }
      if (attrs & (ATTR.HIDDEN | ATTR.SYSTEM)) flags |= FILE_HIDDEN;
      this.fileFlags.a[id] = flags;
      this.dirFileCount.a[curId]++;
    };

    for (const root of roots) {
      if (shouldStop()) break;
      const rootDepth = pathDepth(root);
      const rootHint = rootHintFor(root, extraRules);
      stackPath.push(root); stackParent.push(-1); stackHint.push(rootHint); stackDepth.push(rootDepth);
      stackKnown.push(extraRules !== null && extraRules.has(root.toLowerCase()) ? 1 : 0);
      const firstDirOfRoot = this.dirCount;

      while (stackPath.length) {
        if ((++checkCounter & 63) === 0 && shouldStop()) { this.cancelled = true; break; }
        curPath = stackPath.pop();
        const parent = stackParent.pop();
        curHint = stackHint.pop();
        curDepth = stackDepth.pop();
        const known = stackKnown.pop();
        curId = this._addDir(curPath, parent, curHint);
        if (known) this.dirFlags.a[curId] |= DIR_KNOWN;
        if (!listDir(curPath, onEntry)) {
          this.dirFlags.a[curId] |= DIR_DENIED;
          this.deniedDirs++;
        }
        if (onProgress) {
          const now = Date.now();
          if (now - lastReport >= every) {
            lastReport = now;
            onProgress({ files: this.fileCount, dirs: this.dirCount, bytes, current: curPath });
          }
        }
      }
      if (this.dirCount > firstDirOfRoot) this.roots.push(firstDirOfRoot);
      if (this.cancelled) break;
      stackPath.length = 0; stackParent.length = 0; stackHint.length = 0; stackDepth.length = 0; stackKnown.length = 0;
    }

    this._finalize();
    if (onProgress) onProgress({ files: this.fileCount, dirs: this.dirCount, bytes, current: '' });
    return this.summary();
  }

  _finalize() {
    const n = this.dirCount;
    const parent = this.dirParent.a;
    const total = this.dirTotal.a;
    const totalFiles = this.dirTotalFiles.a;
    const end = this.dirEnd.a;
    const desc = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      total[i] = this.dirOwnSize.a[i];
      totalFiles[i] = this.dirFileCount.a[i];
    }
    for (let i = n - 1; i >= 0; i--) {
      const p = parent[i];
      if (p >= 0) {
        total[p] += total[i];
        totalFiles[p] += totalFiles[i];
        desc[p] += desc[i] + 1;
      }
    }
    for (let i = 0; i < n; i++) end[i] = i + 1 + desc[i];
    this.finished = true;
    this.finishedAt = Date.now();
    this.version++;
    this._queryCache = null;
  }

  // ---------- leitura ----------

  dirFileRange(d) {
    const start = this.dirFirstFile.a[d];
    const endDir = this.dirEnd.a[d];
    const stop = endDir < this.dirCount ? this.dirFirstFile.a[endDir] : this.fileCount;
    return [start, stop];
  }

  filePath(i) {
    return joinPath(this.dirPath[this.fileDir.a[i]], this.fileName[i]);
  }

  dirName(d) {
    const p = this.dirPath[d];
    if (this.dirParent.a[d] < 0) return p;
    return p.slice(p.lastIndexOf('\\') + 1);
  }

  fileRow(i) {
    return {
      kind: 'file',
      id: i,
      name: this.fileName[i],
      dir: this.dirPath[this.fileDir.a[i]],
      path: this.filePath(i),
      size: this.fileSize.a[i],
      mtime: this.fileMtime.a[i],
      ext: this.extNames[this.fileExt.a[i]],
      cat: CATEGORIES[this.fileCat.a[i]].id,
      cloud: (this.fileFlags.a[i] & FILE_CLOUD) !== 0,
    };
  }

  dirRow(d) {
    return {
      kind: 'dir',
      id: d,
      name: this.dirName(d),
      path: this.dirPath[d],
      size: this.dirTotal.a[d],
      files: this.dirTotalFiles.a[d],
      denied: (this.dirFlags.a[d] & DIR_DENIED) !== 0,
      cat: hintCategory(this.dirHint.a[d]),
    };
  }

  categoryTotals(rangeStart = 0, rangeEnd = this.fileCount) {
    const size = new Float64Array(CATEGORIES.length);
    const count = new Float64Array(CATEGORIES.length);
    const fs = this.fileSize.a, fc = this.fileCat.a, ff = this.fileFlags.a;
    for (let i = rangeStart; i < rangeEnd; i++) {
      if (ff[i] & (FILE_DELETED | FILE_CLOUD)) continue;
      size[fc[i]] += fs[i];
      count[fc[i]]++;
    }
    return CATEGORIES.map((c, i) => ({ id: c.id, label: c.label, color: c.color, size: size[i], count: count[i] }));
  }

  /** Tamanho por extensão. `category` (id) restringe aos arquivos daquela categoria. */
  extensionStats(limit = 400, rangeStart = 0, rangeEnd = this.fileCount, category = null) {
    const m = this.extNames.length;
    const size = new Float64Array(m);
    const count = new Float64Array(m);
    const catIdx = category && category !== 'all' && CAT_INDEX[category] !== undefined ? CAT_INDEX[category] : -1;
    const fs = this.fileSize.a, fe = this.fileExt.a, ff = this.fileFlags.a, fc = this.fileCat.a;
    for (let i = rangeStart; i < rangeEnd; i++) {
      if (ff[i] & (FILE_DELETED | FILE_CLOUD)) continue;
      if (catIdx >= 0 && fc[i] !== catIdx) continue;
      size[fe[i]] += fs[i];
      count[fe[i]]++;
    }
    const out = [];
    for (let e = 0; e < m; e++) {
      if (count[e] === 0) continue;
      const base = catIdx >= 0 ? category : EXT_CATEGORY.get(this.extNames[e]) || 'other';
      out.push({ ext: this.extNames[e], size: size[e], count: count[e], cat: base });
    }
    out.sort((a, b) => b.size - a.size);
    return out.slice(0, limit);
  }

  summary() {
    let totalSize = 0;
    let totalFiles = 0;
    for (const r of this.roots) {
      totalSize += this.dirTotal.a[r];
      totalFiles += this.dirTotalFiles.a[r];
    }
    return {
      finished: this.finished,
      cancelled: this.cancelled,
      startedAt: this.startedAt,
      finishedAt: this.finishedAt,
      durationMs: this.finishedAt - this.startedAt,
      roots: this.roots.map((r) => {
        const [a, b] = this.dirFileRange(r);
        return { ...this.dirRow(r), categories: this.categoryTotals(a, b) };
      }),
      totalSize,
      totalFiles,
      dirCount: this.dirCount,
      deniedDirs: this.deniedDirs,
      cloudFiles: this.cloudFiles,
      cloudBytes: this.cloudBytes,
      categories: this.categoryTotals(),
      version: this.version,
    };
  }

  /** Pasta (id) cujo caminho é exatamente `p`, ou -1. */
  findDir(p) {
    const target = normalizeRoot(p).toLowerCase();
    for (const r of this.roots) {
      const rp = this.dirPath[r].toLowerCase();
      const prefix = rp.endsWith('\\') ? rp : rp + '\\';
      if (target !== rp && !target.startsWith(prefix)) continue;
      // desce pela árvore usando os intervalos de pré-ordem
      let d = r;
      while (this.dirPath[d].toLowerCase() !== target) {
        let child = d + 1;
        let found = -1;
        const end = this.dirEnd.a[d];
        while (child < end) {
          const cp = this.dirPath[child].toLowerCase();
          if (target === cp || target.startsWith(cp + '\\')) { found = child; break; }
          child = this.dirEnd.a[child];
        }
        if (found < 0) return -1;
        d = found;
      }
      return this.dirFlags.a[d] & DIR_DELETED ? -1 : d;
    }
    return -1;
  }

  /** Ids das subpastas diretas (não removidas) de `d`. */
  childDirIds(d) {
    const out = [];
    let child = d + 1;
    const end = this.dirEnd.a[d];
    while (child < end) {
      if (!(this.dirFlags.a[child] & DIR_DELETED)) out.push(child);
      child = this.dirEnd.a[child];
    }
    return out;
  }

  /**
   * Pastas que mais ocupam. Começa pelas subpastas de cada raiz e "abre" as pastas que são
   * só um invólucro (uma subpasta com metade ou mais do tamanho) ou que concentram boa parte
   * de tudo, para mostrar algo útil como C:\Users\fulano\Videos em vez de C:\Users.
   * Pastas de programas e jogos conhecidos nunca são abertas: o jogo aparece inteiro.
   */
  topDirs(limit = 8) {
    const size = this.dirTotal.a;
    const flags = this.dirFlags.a;
    let grand = 0;
    for (const r of this.roots) grand += size[r];
    let list = [];
    for (const r of this.roots) list.push(...this.childDirIds(r));
    for (let iter = 0; iter < 80; iter++) {
      list.sort((a, b) => size[b] - size[a]);
      const target = list.slice(0, limit).find((d) => {
        if (flags[d] & DIR_KNOWN) return false;
        const kids = this.childDirIds(d);
        if (!kids.length || size[d] <= 0) return false;
        let biggest = 0;
        for (const k of kids) if (size[k] > biggest) biggest = size[k];
        return biggest >= size[d] * 0.5 || size[d] >= grand * 0.3;
      });
      if (target === undefined) break;
      list = list.filter((x) => x !== target).concat(this.childDirIds(target));
    }
    list.sort((a, b) => size[b] - size[a]);
    return list.slice(0, limit).filter((d) => size[d] > 0).map((d) => this.dirRow(d));
  }

  /** Conteúdo direto de uma pasta (ou das raízes quando d < 0), ordenado por tamanho. */
  children(d, limit = 400) {
    if (d < 0 || d >= this.dirCount) {
      return { dir: null, crumbs: [], items: this.roots.map((r) => this.dirRow(r)), more: 0 };
    }
    const dirs = this.childDirIds(d);
    const files = [];
    const first = this.dirFirstFile.a[d];
    const stop = first + this.dirFileCount.a[d];
    for (let i = first; i < stop; i++) if (!(this.fileFlags.a[i] & FILE_DELETED)) files.push(i);

    const items = dirs.map((x) => this.dirRow(x)).concat(files.map((x) => this.fileRow(x)));
    items.sort((a, b) => b.size - a.size);
    const crumbs = [];
    for (let x = d; x >= 0; x = this.dirParent.a[x]) crumbs.unshift({ id: x, name: this.dirName(x) });
    const [a, b] = this.dirFileRange(d);
    return {
      dir: this.dirRow(d),
      crumbs,
      categories: this.categoryTotals(a, b),
      items: items.slice(0, limit),
      more: Math.max(0, items.length - limit),
    };
  }

  /**
   * Busca de arquivos com filtros. `q`:
   *   category ('personal' = só arquivos pessoais), ext, minSize, maxSize, olderThanDays, newerThanDays, search, dirId,
   *   includeHidden, sort ('size'|'name'|'mtime'), order ('desc'|'asc'), offset, limit
   */
  queryFiles(q = {}) {
    const key = JSON.stringify([q.category, q.ext, q.minSize, q.maxSize, q.olderThanDays, q.newerThanDays, q.search, q.dirId, q.includeHidden, q.sort, q.order, this.version]);
    let cached = this._queryCache && this._queryCache.key === key ? this._queryCache : null;
    if (!cached) {
      cached = { key, ...this._filter(q) };
      this._queryCache = cached;
    }
    const offset = Math.max(0, q.offset | 0);
    const limit = Math.min(1000, Math.max(1, q.limit || 200));
    const rows = [];
    for (let k = offset; k < Math.min(cached.ids.length, offset + limit); k++) rows.push(this.fileRow(cached.ids[k]));
    return { total: cached.ids.length, totalSize: cached.totalSize, offset, rows };
  }

  _filter(q) {
    let catMask = null;
    if (q.category === 'personal') {
      catMask = new Uint8Array(CATEGORIES.length);
      for (const c of PERSONAL_CATEGORIES) catMask[CAT_INDEX[c]] = 1;
    }
    const catIdx = !catMask && q.category && q.category !== 'all' ? CAT_INDEX[q.category] : -1;
    const extId = q.ext ? (this.extMap.has(q.ext) ? this.extMap.get(q.ext) : -2) : -1;
    const minSize = q.minSize > 0 ? q.minSize : 0;
    const maxSize = q.maxSize > 0 ? q.maxSize : Infinity;
    const now = Date.now();
    const olderThan = q.olderThanDays > 0 ? now - q.olderThanDays * DAY_MS : Infinity;
    const newerThan = q.newerThanDays > 0 ? now - q.newerThanDays * DAY_MS : -Infinity;
    const search = q.search && String(q.search).trim() ? new RegExp(escapeRegExp(String(q.search).trim()), 'i') : null;
    const includeHidden = q.includeHidden !== false;

    let start = 0;
    let stop = this.fileCount;
    if (q.dirId !== undefined && q.dirId !== null && q.dirId >= 0 && q.dirId < this.dirCount) {
      [start, stop] = this.dirFileRange(q.dirId);
    }

    const fs = this.fileSize.a, fc = this.fileCat.a, ff = this.fileFlags.a, fe = this.fileExt.a, fm = this.fileMtime.a, fd = this.fileDir.a;
    const dirMatch = search ? new Uint8Array(this.dirCount) : null; // 0 = não testado, 1 = casa, 2 = não casa
    const ids = [];
    let totalSize = 0;
    if (extId === -2) return { ids: new Int32Array(0), totalSize: 0 };

    for (let i = start; i < stop; i++) {
      const flags = ff[i];
      if (flags & FILE_DELETED) continue;
      if (!includeHidden && (flags & FILE_HIDDEN)) continue;
      if (catIdx >= 0 && fc[i] !== catIdx) continue;
      if (catMask && !catMask[fc[i]]) continue;
      if (extId >= 0 && fe[i] !== extId) continue;
      const size = fs[i];
      if (size < minSize || size > maxSize) continue;
      const mt = fm[i];
      if (mt >= olderThan || mt < newerThan) continue;
      if (search && !search.test(this.fileName[i])) {
        const d = fd[i];
        let m = dirMatch[d];
        if (m === 0) { m = search.test(this.dirPath[d]) ? 1 : 2; dirMatch[d] = m; }
        if (m !== 1) continue;
      }
      ids.push(i);
      if (!(flags & FILE_CLOUD)) totalSize += size;
    }

    const arr = Int32Array.from(ids);
    const desc = q.order !== 'asc';
    if (q.sort === 'name') {
      const names = this.fileName;
      const collator = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });
      arr.sort((a, b) => (desc ? -1 : 1) * collator.compare(names[a], names[b]));
    } else if (q.sort === 'mtime') {
      arr.sort(desc ? (a, b) => fm[b] - fm[a] : (a, b) => fm[a] - fm[b]);
    } else {
      arr.sort(desc ? (a, b) => fs[b] - fs[a] : (a, b) => fs[a] - fs[b]);
    }
    return { ids: arr, totalSize };
  }

  /** Maiores arquivos (atalho para o painel). */
  largestFiles(limit = 10) {
    return this.queryFiles({ sort: 'size', order: 'desc', limit }).rows;
  }

  // ---------- remoção (após mover para a Lixeira) ----------

  markFileDeleted(i) {
    if (i < 0 || i >= this.fileCount || (this.fileFlags.a[i] & FILE_DELETED)) return;
    this.fileFlags.a[i] |= FILE_DELETED;
    const cloud = this.fileFlags.a[i] & FILE_CLOUD;
    const size = cloud ? 0 : this.fileSize.a[i];
    let d = this.fileDir.a[i];
    this.dirOwnSize.a[d] -= size;
    for (; d >= 0; d = this.dirParent.a[d]) {
      this.dirTotal.a[d] -= size;
      this.dirTotalFiles.a[d] -= 1;
    }
    this.version++;
  }

  markDirDeleted(d) {
    if (d < 0 || d >= this.dirCount || (this.dirFlags.a[d] & DIR_DELETED)) return;
    const size = this.dirTotal.a[d];
    const files = this.dirTotalFiles.a[d];
    const end = this.dirEnd.a[d];
    for (let x = d; x < end; x++) this.dirFlags.a[x] |= DIR_DELETED;
    const [start, stop] = this.dirFileRange(d);
    for (let i = start; i < stop; i++) this.fileFlags.a[i] |= FILE_DELETED;
    for (let p = this.dirParent.a[d]; p >= 0; p = this.dirParent.a[p]) {
      this.dirTotal.a[p] -= size;
      this.dirTotalFiles.a[p] -= files;
    }
    this.dirTotal.a[d] = 0;
    this.dirTotalFiles.a[d] = 0;
    this.version++;
  }

  isFileAlive(i) {
    return i >= 0 && i < this.fileCount && !(this.fileFlags.a[i] & FILE_DELETED);
  }
}

function dedupeRoots(roots) {
  const sorted = [...new Set(roots)].sort((a, b) => a.length - b.length);
  const out = [];
  for (const r of sorted) {
    const lower = r.toLowerCase();
    const inside = out.some((o) => {
      const ol = o.toLowerCase();
      const prefix = ol.endsWith('\\') ? ol : ol + '\\';
      return lower === ol || lower.startsWith(prefix);
    });
    if (!inside) out.push(r);
  }
  return out;
}

// Dica de uma raiz escolhida no meio da árvore (ex.: "C:\Program Files\Steam\steamapps").
function rootHintFor(root, extraRules) {
  if (root.startsWith('\\\\')) return HINT.none;
  const parts = root.replace(/\\$/, '').split('\\');
  let hint = HINT.none;
  let acc = parts[0];
  for (let i = 1; i < parts.length; i++) {
    acc = acc + '\\' + parts[i];
    hint = dirHint(hint, parts[i], acc.toLowerCase(), i, extraRules);
  }
  return hint;
}

function hintCategory(h) {
  switch (h) {
    case HINT.trash: return 'trash';
    case HINT.temp: return 'temp';
    case HINT.games: return 'games';
    case HINT.apps: return 'apps';
    case HINT.dev: return 'dev';
    case HINT.ai: return 'ai';
    default: return '';
  }
}

module.exports = { FileIndex, normalizeRoot, dedupeRoots, pathDepth, joinPath, FILE_DELETED, FILE_CLOUD };
