'use strict';

// Leitor mínimo do formato KeyValues/VDF do Steam (libraryfolders.vdf, appmanifest_*.acf).

function parseVdf(text) {
  let i = 0;
  const n = text.length;

  function skip() {
    while (i < n) {
      const c = text[i];
      if (c === ' ' || c === '\t' || c === '\r' || c === '\n' || c === '﻿') { i++; continue; }
      if (c === '/' && text[i + 1] === '/') { while (i < n && text[i] !== '\n') i++; continue; }
      break;
    }
  }

  function readString() {
    if (text[i] === '"') {
      i++;
      let out = '';
      while (i < n && text[i] !== '"') {
        if (text[i] === '\\' && i + 1 < n) {
          const next = text[i + 1];
          out += next === 'n' ? '\n' : next === 't' ? '\t' : next;
          i += 2;
          continue;
        }
        out += text[i++];
      }
      i++;
      return out;
    }
    const start = i;
    while (i < n && !/[\s{}"]/.test(text[i])) i++;
    return text.slice(start, i);
  }

  function readObject() {
    const obj = {};
    while (i < n) {
      skip();
      if (i >= n) break;
      if (text[i] === '}') { i++; break; }
      const key = readString();
      skip();
      if (text[i] === '{') {
        i++;
        obj[key] = readObject();
      } else {
        obj[key] = readString();
      }
    }
    return obj;
  }

  return readObject();
}

/** Acesso case-insensitive a uma chave (o Steam varia a capitalização). */
function vget(obj, key) {
  if (!obj || typeof obj !== 'object') return undefined;
  if (key in obj) return obj[key];
  const lower = key.toLowerCase();
  for (const k of Object.keys(obj)) if (k.toLowerCase() === lower) return obj[k];
  return undefined;
}

module.exports = { parseVdf, vget };
