'use strict';

const { execFile } = require('child_process');

const PRELUDE = "$ProgressPreference = 'SilentlyContinue'\n[Console]::OutputEncoding = [System.Text.Encoding]::UTF8\n";

/** Executa um script do PowerShell 5.1 sem janela e devolve o stdout. */
function runPowerShell(script, { timeout = 90000 } = {}) {
  const encoded = Buffer.from(PRELUDE + script, 'utf16le').toString('base64');
  return new Promise((resolve, reject) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
      { windowsHide: true, timeout, maxBuffer: 128 * 1024 * 1024, encoding: 'utf8' },
      (err, stdout, stderr) => {
        if (err && !stdout) {
          reject(new Error((stderr || err.message || '').trim() || 'Falha no PowerShell'));
          return;
        }
        resolve(stdout);
      },
    );
  });
}

/** Executa e interpreta a saída como JSON (o script deve imprimir só o JSON). */
async function runPowerShellJson(script, opts) {
  const out = (await runPowerShell(script, opts)).trim();
  if (!out) return null;
  const start = out.search(/[[{]/);
  return JSON.parse(start > 0 ? out.slice(start) : out);
}

/** Literal de string seguro para PowerShell (aspas simples). */
function psQuote(value) {
  return "'" + String(value).replace(/'/g, "''") + "'";
}

module.exports = { runPowerShell, runPowerShellJson, psQuote };
