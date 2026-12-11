'use strict';

// Regras de proteção antes de mover algo para a Lixeira.
//   blocked → nunca permitido (raiz do disco, Windows, pastas-base do usuário/sistema)
//   warn    → permitido com aviso (arquivos de programas e jogos instalados, dados de apps)
//   ok      → sem ressalvas
// O Lupa nunca apaga em definitivo: tudo vai para a Lixeira do Windows.

const path = require('path');

function norm(p) {
  if (!p) return '';
  let s = path.resolve(String(p)).replace(/\//g, '\\');
  if (s.length > 3) s = s.replace(/\\+$/, '');
  return s.toLowerCase();
}

function isInside(child, parent) {
  if (!parent) return false;
  return child === parent || child.startsWith(parent.endsWith('\\') ? parent : parent + '\\');
}

function buildContext(env = process.env) {
  const home = env.USERPROFILE || '';
  const appData = env.APPDATA || (home && path.join(home, 'AppData', 'Roaming'));
  const local = env.LOCALAPPDATA || (home && path.join(home, 'AppData', 'Local'));
  const systemDrive = (env.SystemDrive || 'C:') + '\\';
  const win = env.SystemRoot || env.windir || path.join(systemDrive, 'Windows');

  const exact = [
    env.ProgramFiles, env['ProgramFiles(x86)'], env.ProgramW6432, env.ProgramData,
    env.CommonProgramFiles, env['CommonProgramFiles(x86)'],
    path.join(systemDrive, 'Users'), home, env.PUBLIC,
    home && path.join(home, 'AppData'), appData, local, home && path.join(home, 'AppData', 'LocalLow'),
    local && path.join(local, 'Programs'), local && path.join(local, 'Temp'),
    ...['Desktop', 'Documents', 'Downloads', 'Pictures', 'Music', 'Videos', 'OneDrive', 'Favorites', 'Contacts', 'Links', 'Saved Games', 'Searches']
      .map((n) => home && path.join(home, n)),
    env.OneDrive,
  ].filter(Boolean).map(norm);

  const blockedTrees = [win, path.join(systemDrive, 'Recovery'), path.join(systemDrive, 'Boot'), path.join(systemDrive, 'EFI')]
    .map(norm);

  const warnTrees = [
    { p: env.ProgramFiles, msg: 'Faz parte de um programa instalado. Prefira desinstalar o programa.' },
    { p: env['ProgramFiles(x86)'], msg: 'Faz parte de um programa instalado. Prefira desinstalar o programa.' },
    { p: local && path.join(local, 'Programs'), msg: 'Faz parte de um programa instalado. Prefira desinstalar o programa.' },
    { p: env.ProgramData, msg: 'Dados compartilhados de programas. Remover pode quebrar algum aplicativo.' },
    { p: appData, msg: 'Configurações e dados de aplicativos. Remover pode apagar preferências ou contas salvas.' },
    { p: local, msg: 'Dados locais de aplicativos. Remover pode apagar preferências ou contas salvas.' },
  ].filter((w) => w.p).map((w) => ({ p: norm(w.p), msg: w.msg }));

  return { exact: new Set(exact), blockedTrees, warnTrees };
}

let ctx = null;

const ROOT_SPECIAL = new Set([
  'system volume information', '$recycle.bin', 'recovery', 'boot', 'efi', 'pagefile.sys', 'hiberfil.sys',
  'swapfile.sys', 'bootmgr', 'bootnxt', '$winreagent', 'config.msi', 'dumpstack.log', 'dumpstack.log.tmp',
  '$windows.~bt', '$windows.~ws', '$sysreset', 'documents and settings', 'msocache',
]);

const GAME_TREE = /\\(steamapps\\common|epic games|gog games|xboxgames|riot games|ea games|origin games)\\/;

/**
 * Avalia um caminho. extra.knownInstallDirs: lista de pastas de programas/jogos detectados.
 * Retorna { level: 'blocked'|'warn'|'ok', reason }.
 */
function checkPath(p, extra = {}) {
  if (!ctx) ctx = buildContext();
  if (!p || typeof p !== 'string' || !path.isAbsolute(p)) return { level: 'blocked', reason: 'Caminho inválido.' };
  const n = norm(p);
  if (/^[a-z]:\\?$/.test(n) || /^\\\\[^\\]+\\[^\\]+$/.test(n)) return { level: 'blocked', reason: 'É a raiz de um disco.' };
  if (ctx.exact.has(n)) return { level: 'blocked', reason: 'Pasta essencial do Windows ou do seu usuário. Você pode apagar o conteúdo, não a pasta em si.' };
  for (const t of ctx.blockedTrees) if (isInside(n, t)) return { level: 'blocked', reason: 'Arquivo do sistema Windows.' };

  const rel = n.slice(3);
  const first = rel.split('\\')[0];
  if (first === '$recycle.bin') return { level: 'blocked', reason: 'Já está na Lixeira. Para liberar o espaço, esvazie a Lixeira do Windows.' };
  if (ROOT_SPECIAL.has(first)) return { level: 'blocked', reason: 'Item especial do sistema na raiz do disco.' };

  const known = extra.knownInstallDirs || [];
  for (const d of known) {
    const dn = norm(d);
    if (n === dn) return { level: 'warn', reason: 'É a pasta de um programa ou jogo instalado. Prefira desinstalar pela aba Programas ou Jogos.' };
  }
  if (GAME_TREE.test(n + '\\')) return { level: 'warn', reason: 'Arquivos de um jogo instalado. Prefira desinstalar pela plataforma (Steam, Epic...).' };
  for (const w of ctx.warnTrees) if (isInside(n, w.p)) return { level: 'warn', reason: w.msg };
  return { level: 'ok', reason: '' };
}

function _resetForTests(env) {
  ctx = env ? buildContext(env) : null;
}

module.exports = { checkPath, _resetForTests };
