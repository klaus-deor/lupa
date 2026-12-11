'use strict';

// Cria arquivos esparsos no NTFS: o tamanho lógico pode ser de dezenas de GB,
// mas só o cabeçalho ocupa espaço de verdade no disco.

const koffi = require('koffi');

const k32 = koffi.load('kernel32.dll');
const CreateFileW = k32.func('__stdcall', 'CreateFileW', 'intptr_t', ['str16', 'uint32_t', 'uint32_t', 'void *', 'uint32_t', 'uint32_t', 'void *']);
const DeviceIoControl = k32.func('__stdcall', 'DeviceIoControl', 'int', ['intptr_t', 'uint32_t', 'void *', 'uint32_t', 'void *', 'uint32_t', 'void *', 'void *']);
const WriteFile = k32.func('__stdcall', 'WriteFile', 'int', ['intptr_t', 'void *', 'uint32_t', 'void *', 'void *']);
const SetFilePointerEx = k32.func('__stdcall', 'SetFilePointerEx', 'int', ['intptr_t', 'int64_t', 'void *', 'uint32_t']);
const SetEndOfFile = k32.func('__stdcall', 'SetEndOfFile', 'int', ['intptr_t']);
const CloseHandle = k32.func('__stdcall', 'CloseHandle', 'int', ['intptr_t']);
const GetLastError = k32.func('__stdcall', 'GetLastError', 'uint32_t', []);

const GENERIC_WRITE = 0x40000000;
const CREATE_ALWAYS = 2;
const FILE_ATTRIBUTE_NORMAL = 0x80;
const FSCTL_SET_SPARSE = 0x000900c4;
const FILE_BEGIN = 0;

/** Grava `header` no início e estende o arquivo até `size` bytes sem alocar o resto. */
function writeSparse(file, size, header) {
  const h = CreateFileW('\\\\?\\' + file, GENERIC_WRITE, 0, null, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, null);
  if (h === -1 || h === -1n) throw new Error(`CreateFileW falhou (${GetLastError()}): ${file}`);
  try {
    const ret = Buffer.alloc(4);
    if (!DeviceIoControl(h, FSCTL_SET_SPARSE, null, 0, null, 0, ret, null)) throw new Error(`FSCTL_SET_SPARSE falhou (${GetLastError()})`);
    const n = Math.min(header.length, size);
    if (n > 0 && !WriteFile(h, header, n, ret, null)) throw new Error(`WriteFile falhou (${GetLastError()})`);
    if (!SetFilePointerEx(h, size, null, FILE_BEGIN)) throw new Error(`SetFilePointerEx falhou (${GetLastError()})`);
    if (!SetEndOfFile(h)) throw new Error(`SetEndOfFile falhou (${GetLastError()})`);
  } finally {
    CloseHandle(h);
  }
}

module.exports = { writeSparse };
