'use strict';

// Enumeração rápida de diretórios no Windows.
// Usa FindFirstFileExW/FindNextFileW (via koffi), que já devolvem tamanho, datas e
// atributos na própria listagem — sem precisar de um stat por arquivo.
// Se o koffi não carregar, cai para fs.readdirSync + fs.lstatSync (mais lento).

const fs = require('fs');
const path = require('path');

const ATTR = Object.freeze({
  READONLY: 0x1,
  HIDDEN: 0x2,
  SYSTEM: 0x4,
  DIRECTORY: 0x10,
  REPARSE_POINT: 0x400,
  OFFLINE: 0x1000,
  RECALL_ON_OPEN: 0x40000,
  RECALL_ON_DATA_ACCESS: 0x400000,
});

// Arquivos que existem só na nuvem (OneDrive "sob demanda" etc.) não ocupam espaço local.
const CLOUD_MASK = ATTR.OFFLINE | ATTR.RECALL_ON_OPEN | ATTR.RECALL_ON_DATA_ACCESS;

const FIND_DATA_SIZE = 592; // sizeof(WIN32_FIND_DATAW)
const NAME_OFFSET = 44;
const NAME_END = NAME_OFFSET + 520;
const EPOCH_DIFF_MS = 11644473600000; // 1601-01-01 → 1970-01-01

let native;

function loadNative() {
  if (native !== undefined) return native;
  native = null;
  if (process.platform !== 'win32' || process.env.LUPA_NO_NATIVE === '1') return native;
  try {
    const koffi = require('koffi');
    const k32 = koffi.load('kernel32.dll');
    native = {
      first: k32.func('__stdcall', 'FindFirstFileExW', 'intptr_t', ['str16', 'int', 'void *', 'int', 'void *', 'uint32_t']),
      next: k32.func('__stdcall', 'FindNextFileW', 'int', ['intptr_t', 'void *']),
      close: k32.func('__stdcall', 'FindClose', 'int', ['intptr_t']),
      buf: Buffer.alloc(FIND_DATA_SIZE),
    };
  } catch {
    native = null;
  }
  return native;
}

function toLongPath(dir) {
  if (dir.startsWith('\\\\?\\')) return dir;
  if (dir.startsWith('\\\\')) return '\\\\?\\UNC\\' + dir.slice(2);
  return '\\\\?\\' + dir;
}

function searchPattern(dir) {
  const long = toLongPath(dir);
  return long.endsWith('\\') ? long + '*' : long + '\\*';
}

/**
 * Lista o conteúdo de `dir` chamando `onEntry(name, attrs, size, mtimeMs)` para cada item.
 * Diretórios vêm com o bit ATTR.DIRECTORY em `attrs`.
 * Retorna false se a pasta não pôde ser aberta (acesso negado, inexistente...).
 */
function listNative(n, dir, onEntry) {
  const buf = n.buf;
  const handle = n.first(searchPattern(dir), 1 /* FindExInfoBasic */, buf, 0, null, 2 /* LARGE_FETCH */);
  if (handle === -1 || handle === -1n) return false;
  try {
    do {
      let end = NAME_OFFSET;
      while (end < NAME_END && (buf[end] | buf[end + 1]) !== 0) end += 2;
      const name = buf.toString('utf16le', NAME_OFFSET, end);
      if (name === '.' || name === '..') continue;
      const attrs = buf.readUInt32LE(0);
      const size = buf.readUInt32LE(28) * 4294967296 + buf.readUInt32LE(32);
      const ft = buf.readUInt32LE(24) * 4294967296 + buf.readUInt32LE(20);
      const mtime = ft > 0 ? ft / 10000 - EPOCH_DIFF_MS : 0;
      onEntry(name, attrs, size, mtime);
    } while (n.next(handle, buf));
  } finally {
    n.close(handle);
  }
  return true;
}

function listFallback(dir, onEntry) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return false;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) {
      onEntry(entry.name, ATTR.REPARSE_POINT | (safeIsDir(full) ? ATTR.DIRECTORY : 0), 0, 0);
      continue;
    }
    if (entry.isDirectory()) {
      onEntry(entry.name, ATTR.DIRECTORY, 0, 0);
      continue;
    }
    try {
      const st = fs.lstatSync(full);
      onEntry(entry.name, 0, st.size, st.mtimeMs);
    } catch {
      onEntry(entry.name, 0, 0, 0);
    }
  }
  return true;
}

function safeIsDir(p) {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}

function listDir(dir, onEntry) {
  const n = loadNative();
  return n ? listNative(n, dir, onEntry) : listFallback(dir, onEntry);
}

function usingNative() {
  return Boolean(loadNative());
}

/**
 * Soma o tamanho de uma pasta inteira (sem seguir junções/links).
 * `shouldStop()` permite cancelar; `exclude` é um Set de caminhos em minúsculas a pular
 * (ex.: jogos instalados dentro da pasta do launcher). Retorna { size, files, dirs, denied, cloud }.
 */
function measureTree(root, shouldStop = () => false, exclude = null) {
  const result = { size: 0, files: 0, dirs: 0, denied: 0, cloud: 0 };
  const stack = [root];
  let cur;
  const onEntry = (name, attrs, size) => {
    if (attrs & ATTR.DIRECTORY) {
      if (attrs & ATTR.REPARSE_POINT) return;
      const child = cur + (cur.endsWith('\\') ? '' : '\\') + name;
      if (exclude && exclude.has(child.toLowerCase())) return;
      stack.push(child);
      return;
    }
    result.files++;
    if (attrs & CLOUD_MASK) {
      result.cloud += size;
      return;
    }
    result.size += size;
  };
  while (stack.length) {
    if (shouldStop()) break;
    cur = stack.pop();
    result.dirs++;
    if (!listDir(cur, onEntry)) result.denied++;
  }
  return result;
}

module.exports = { ATTR, CLOUD_MASK, listDir, measureTree, usingNative, toLongPath };
