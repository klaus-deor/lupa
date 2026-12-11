'use strict';

// Worker que guarda o índice de arquivos e atende consultas sem travar a janela.
// role = 'index'   → escaneamento, consultas, duplicados
// role = 'measure' → mede o tamanho de pastas de programas instalados

const { parentPort, workerData } = require('worker_threads');
const { FileIndex } = require('./file-index');
const { findDuplicates } = require('./duplicates');
const { measureTree, usingNative } = require('./fastdir');

const role = (workerData && workerData.role) || 'index';
const stopFlag = new Int32Array(workerData.stopBuffer);
const shouldStop = () => Atomics.load(stopFlag, 0) === 1;

let index = null;

function emit(event, data) {
  parentPort.postMessage({ event, data });
}

function requireIndex() {
  if (!index || !index.finished) throw new Error('Nenhum escaneamento concluído ainda.');
  return index;
}

const handlers = {
  scan({ roots, rules }) {
    Atomics.store(stopFlag, 0, 0);
    index = null;
    const next = new FileIndex();
    const summary = next.scan(roots, {
      extraRules: new Map(rules || []),
      shouldStop,
      onProgress: (p) => emit('scan-progress', p),
    });
    index = next;
    return { ...summary, native: usingNative() };
  },
  summary() {
    return index && index.finished ? { ...index.summary(), native: usingNative() } : null;
  },
  query(q) {
    return requireIndex().queryFiles(q);
  },
  children({ dirId }) {
    return requireIndex().children(dirId);
  },
  extensions({ dirId, limit, category }) {
    const idx = requireIndex();
    if (dirId !== undefined && dirId !== null && dirId >= 0) {
      const [a, b] = idx.dirFileRange(dirId);
      return idx.extensionStats(limit || 400, a, b, category);
    }
    return idx.extensionStats(limit || 400, 0, idx.fileCount, category);
  },
  largest({ limit }) {
    return requireIndex().largestFiles(limit || 10);
  },
  topDirs({ limit }) {
    return requireIndex().topDirs(limit || 8);
  },
  findDir({ path }) {
    return requireIndex().findDir(path);
  },
  markDeleted({ items }) {
    const idx = requireIndex();
    let marked = 0;
    for (const it of items) {
      if (it.kind === 'file' && idx.isFileAlive(it.id) && idx.filePath(it.id) === it.path) {
        idx.markFileDeleted(it.id);
        marked++;
      } else if (it.kind === 'dir' && it.id >= 0 && it.id < idx.dirCount && idx.dirPath[it.id] === it.path) {
        idx.markDirDeleted(it.id);
        marked++;
      } else {
        const d = idx.findDir(it.path);
        if (d >= 0) { idx.markDirDeleted(d); marked++; }
      }
    }
    return { marked, summary: idx.summary() };
  },
  duplicates(opts) {
    Atomics.store(stopFlag, 0, 0);
    return findDuplicates(requireIndex(), opts, {
      shouldStop,
      onProgress: (p) => emit('dups-progress', p),
    });
  },
  measure({ jobs }) {
    Atomics.store(stopFlag, 0, 0);
    for (const job of jobs) {
      if (shouldStop()) break;
      const exclude = job.exclude && job.exclude.length ? new Set(job.exclude.map((p) => p.toLowerCase())) : null;
      const r = measureTree(job.path, shouldStop, exclude);
      emit('measure-result', { id: job.id, path: job.path, ...r });
    }
    return { done: true };
  },
};

parentPort.on('message', (msg) => {
  const { id, type, payload } = msg;
  const handler = handlers[type];
  try {
    if (!handler) throw new Error(`Comando desconhecido: ${type}`);
    if (role === 'measure' && type !== 'measure') throw new Error('Worker de medição só mede pastas.');
    const result = handler(payload || {});
    parentPort.postMessage({ id, result });
  } catch (err) {
    parentPort.postMessage({ id, error: err && err.message ? err.message : String(err) });
  }
});
