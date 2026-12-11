'use strict';

// Inventário de programas e jogos instalados.
// Fontes: registro do Windows (Desinstalar programas), Microsoft Store (Appx),
// Steam, Epic Games, GOG e Ubisoft. Battle.net, EA, Riot, Rockstar e Xbox aparecem
// pelo registro / Appx e são reconhecidos como jogos por heurística.

const fs = require('fs');
const path = require('path');
const { runPowerShellJson } = require('./powershell');
const { parseVdf, vget } = require('./vdf');

// ---------------------------------------------------------------- PowerShell

const REGISTRY_SCRIPT = `
$ErrorActionPreference = 'SilentlyContinue'
function Read-Keys([string]$psPath, [string[]]$names) {
  $list = New-Object System.Collections.Generic.List[object]
  $base = Get-Item -LiteralPath $psPath
  if ($null -eq $base) { return ,$list.ToArray() }
  foreach ($sub in $base.GetSubKeyNames()) {
    $k = $base.OpenSubKey($sub)
    if ($null -eq $k) { continue }
    $o = [ordered]@{ key = $sub; regPath = $k.Name }
    foreach ($n in $names) { $v = $k.GetValue($n); if ($null -ne $v) { $o[$n] = $v } }
    $k.Close()
    $list.Add([pscustomobject]$o)
  }
  return ,$list.ToArray()
}
$names = @('DisplayName','DisplayVersion','Publisher','InstallDate','InstallLocation','EstimatedSize','UninstallString','DisplayIcon','SystemComponent','ParentKeyName','ReleaseType','WindowsInstaller','NoRemove','URLInfoAbout')
$un = New-Object System.Collections.Generic.List[object]
$roots = @(
  @('HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall', 'x64'),
  @('HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall', 'x86'),
  @('HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall', 'user')
)
foreach ($r in $roots) {
  foreach ($o in (Read-Keys $r[0] $names)) {
    $o | Add-Member -NotePropertyName view -NotePropertyValue $r[1]
    $un.Add($o)
  }
}
$steam = (Get-ItemProperty -LiteralPath 'HKCU:\\Software\\Valve\\Steam').SteamPath
if (-not $steam) { $steam = (Get-ItemProperty -LiteralPath 'HKLM:\\SOFTWARE\\WOW6432Node\\Valve\\Steam').InstallPath }
$gog = Read-Keys 'HKLM:\\SOFTWARE\\WOW6432Node\\GOG.com\\Games' @('gameName','path','exe','gameID')
$ubi = Read-Keys 'HKLM:\\SOFTWARE\\WOW6432Node\\Ubisoft\\Launcher\\Installs' @('InstallDir')
$out = [pscustomobject]@{ uninstall = $un.ToArray(); steamPath = $steam; gog = @($gog); ubisoft = @($ubi) }
ConvertTo-Json -InputObject $out -Depth 4 -Compress
`;

const STORE_SCRIPT = `
$ErrorActionPreference = 'SilentlyContinue'
Add-Type -Namespace LupaNative -Name Shl -MemberDefinition '[DllImport("shlwapi.dll", CharSet = CharSet.Unicode)] public static extern int SHLoadIndirectString(string pszSource, System.Text.StringBuilder pszOutBuf, int cchOutBuf, IntPtr ppvReserved);'
function Resolve-Res([string]$full, [string]$name, [string]$value) {
  if (-not $value) { return $null }
  if (-not $value.StartsWith('ms-resource:')) { return $value }
  $key = $value.Substring(12)
  if ($key.StartsWith('//')) { $uri = 'ms-resource:' + $key }
  elseif ($key.StartsWith('/')) { $uri = 'ms-resource://' + $name + $key }
  elseif ($key.Contains('/')) { $uri = 'ms-resource://' + $name + '/' + $key }
  else { $uri = 'ms-resource://' + $name + '/resources/' + $key }
  $sb = New-Object System.Text.StringBuilder 1024
  if ([LupaNative.Shl]::SHLoadIndirectString('@{' + $full + '?' + $uri + '}', $sb, $sb.Capacity, [IntPtr]::Zero) -eq 0) { return $sb.ToString() }
  return $null
}
$out = New-Object System.Collections.Generic.List[object]
foreach ($p in (Get-AppxPackage -PackageTypeFilter Main)) {
  if ($p.IsFramework -or [string]$p.SignatureKind -eq 'System' -or -not $p.InstallLocation) { continue }
  $dn = $null; $pub = $null; $logo = $null
  try {
    $xml = [xml](Get-Content -LiteralPath (Join-Path $p.InstallLocation 'AppxManifest.xml') -Raw -Encoding UTF8)
    $props = $xml.Package.Properties
    $dn = Resolve-Res $p.PackageFullName $p.Name $props.DisplayName
    $pub = Resolve-Res $p.PackageFullName $p.Name $props.PublisherDisplayName
    $logo = $props.Logo
  } catch {}
  $created = $null
  try { $created = (Get-Item -LiteralPath $p.InstallLocation).CreationTime.ToString('yyyyMMdd') } catch {}
  $out.Add([pscustomobject]@{
    name = $p.Name; fullName = $p.PackageFullName; family = $p.PackageFamilyName; version = [string]$p.Version
    location = $p.InstallLocation; displayName = $dn; publisher = $pub; logo = $logo
    signature = [string]$p.SignatureKind; nonRemovable = [bool]$p.NonRemovable
    isGame = [bool](Test-Path -LiteralPath (Join-Path $p.InstallLocation 'MicrosoftGame.config'))
    installDate = $created
  })
}
ConvertTo-Json -InputObject $out.ToArray() -Depth 3 -Compress
`;

const DRIVES_SCRIPT = `
$ErrorActionPreference = 'SilentlyContinue'
$d = Get-CimInstance Win32_LogicalDisk | Where-Object { $_.DriveType -in 2,3 -and $_.Size -gt 0 } |
  ForEach-Object { [pscustomobject]@{ id = $_.DeviceID; label = $_.VolumeName; size = [double]$_.Size; free = [double]$_.FreeSpace; type = [int]$_.DriveType; fs = $_.FileSystem } }
ConvertTo-Json -InputObject @($d) -Compress
`;

async function listDrives() {
  const list = (await runPowerShellJson(DRIVES_SCRIPT, { timeout: 30000 })) || [];
  return list.map((d) => ({
    id: d.id,
    root: d.id + '\\',
    label: d.label || (d.type === 2 ? 'Removível' : 'Disco local'),
    size: Number(d.size) || 0,
    free: Number(d.free) || 0,
    used: Math.max(0, (Number(d.size) || 0) - (Number(d.free) || 0)),
    removable: d.type === 2,
    fs: d.fs || '',
  }));
}

// ---------------------------------------------------------------- utilidades

function cleanPath(p) {
  if (!p || typeof p !== 'string') return '';
  let s = p.trim().replace(/^"+|"+$/g, '').replace(/\//g, '\\');
  if (s.length > 3) s = s.replace(/\\+$/, '');
  return s;
}

function iconFromDisplayIcon(v) {
  if (!v || typeof v !== 'string') return '';
  let s = v.trim();
  if (s.startsWith('"')) s = s.slice(1, s.indexOf('"', 1) > 0 ? s.indexOf('"', 1) : undefined);
  s = s.replace(/,\s*-?\d+$/, '').trim();
  if (!/\.(exe|ico|dll)$/i.test(s)) return '';
  return s;
}

function parseInstallDate(v) {
  if (!v) return '';
  const s = String(v).trim();
  let m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  return '';
}

function exists(p) {
  try { return fs.existsSync(p); } catch { return false; }
}

function isDir(p) {
  try { return fs.statSync(p).isDirectory(); } catch { return false; }
}

/** Corrige maiúsculas/minúsculas do caminho (o Steam grava tudo em minúsculas). */
function realCase(p) {
  try { return fs.realpathSync.native(p); } catch { return p; }
}

function lower(p) {
  return cleanPath(p).toLowerCase();
}

/** Pastas compartilhadas que nunca devem ser medidas/atribuídas a um único programa. */
function isSharedRoot(p) {
  const l = lower(p);
  if (!l || /^[a-z]:\\?$/.test(l)) return true;
  const env = process.env;
  const shared = [
    env.SystemRoot, env.windir, env.ProgramFiles, env['ProgramFiles(x86)'], env.ProgramData, env.ProgramW6432,
    env.CommonProgramFiles, env['CommonProgramFiles(x86)'], env.USERPROFILE, env.APPDATA, env.LOCALAPPDATA,
    env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Programs'), env.SystemDrive && env.SystemDrive + '\\Users',
    env.ProgramFiles && path.join(env.ProgramFiles, 'WindowsApps'), env.SystemRoot && path.join(env.SystemRoot, 'System32'),
    env.SystemRoot && path.join(env.SystemRoot, 'SysWOW64'),
  ].filter(Boolean).map((x) => lower(x));
  if (shared.includes(l)) return true;
  const sys = lower(env.SystemRoot || 'C:\\Windows');
  return l === sys || l.startsWith(sys + '\\');
}

function guessExeIcon(location, name) {
  if (!location || !isDir(location)) return '';
  let entries;
  try { entries = fs.readdirSync(location); } catch { return ''; }
  const exes = entries.filter((e) => /\.exe$/i.test(e) && !/^(unins|uninst|uninstall|setup|update|crash|helper)/i.test(e));
  if (!exes.length) return '';
  const words = String(name || '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2);
  let best = exes[0];
  let bestScore = -1;
  for (const e of exes) {
    const el = e.toLowerCase();
    const score = words.reduce((s, w) => s + (el.includes(w) ? 1 : 0), 0);
    if (score > bestScore) { best = e; bestScore = score; }
  }
  return path.join(location, best);
}

// ---------------------------------------------------------------- heurística de jogos

const LAUNCHER_NAME = /^(steam|origin|uplay|ubisoft connect|ea app|ea|battle\.net|gog galaxy.*|riot client|rockstar games launcher|epic games launcher|xbox|amazon games|itch|playnite|heroic games launcher|ea desktop)$/i;
const HELPER_NAME = /(anti-?cheat|battleye|riot vanguard|redistributable|prerequisite|directx|physx|visual c\+\+|vcredist|epic online services|social club|launcher$|uninstaller|updater)/i;
const GAME_PUBLISHER = /(blizzard|riot games|electronic arts|ubisoft|rockstar games|bethesda|cd projekt|square enix|bandai namco|capcom|\bsega\b|\b2k\b|activision|mojang|paradox interactive|wargaming|mihoyo|hoyoverse|cognosphere|valve|krafton|nexon|gaijin|garena|grinding gear|digital extremes|innersloth|re-logic|pearl abyss|ncsoft|smilegate|hello games|frontier developments|focus entertainment|devolver)/i;
const GAME_PATH = /\\(steamapps\\common|epic games|gog games|gog galaxy\\games|xboxgames|riot games|ubisoft game launcher\\games|ea games|origin games|rockstar games|battle\.net\\games)\\/i;

function looksLikeLauncher(name) {
  return LAUNCHER_NAME.test(name.trim()) || HELPER_NAME.test(name);
}

function platformFromPublisher(pub) {
  if (/blizzard/i.test(pub)) return 'battlenet';
  if (/electronic arts|^ea\b/i.test(pub)) return 'ea';
  if (/riot games/i.test(pub)) return 'riot';
  if (/ubisoft/i.test(pub)) return 'ubisoft';
  if (/rockstar/i.test(pub)) return 'rockstar';
  return '';
}

function platformFromPath(loc) {
  const l = loc.toLowerCase();
  if (l.includes('\\steamapps\\')) return 'steam';
  if (l.includes('\\epic games\\')) return 'epic';
  if (l.includes('\\gog')) return 'gog';
  if (l.includes('\\xboxgames\\')) return 'xbox';
  if (l.includes('\\riot games\\')) return 'riot';
  if (l.includes('\\ubisoft')) return 'ubisoft';
  if (l.includes('\\ea games\\') || l.includes('\\origin games\\')) return 'ea';
  if (l.includes('\\rockstar games\\')) return 'rockstar';
  return '';
}

// ---------------------------------------------------------------- fontes

function registryItems(entries) {
  const out = [];
  for (const e of entries || []) {
    const name = typeof e.DisplayName === 'string' ? e.DisplayName.trim() : '';
    if (!name) continue;
    if (e.ParentKeyName) continue; // atualizações/patches
    if (/^(security update|update rollup|hotfix|update)$/i.test(String(e.ReleaseType || ''))) continue;
    if (/\bKB\d{6,}\b/.test(name)) continue;

    const location = cleanPath(e.InstallLocation);
    const system = Number(e.SystemComponent) === 1;
    let uninstall = null;
    if (Number(e.NoRemove) !== 1) {
      if (Number(e.WindowsInstaller) === 1 && /^\{[0-9A-F-]{36}\}$/i.test(e.key)) {
        uninstall = { type: 'command', command: `MsiExec.exe /X${e.key}` };
      } else if (typeof e.UninstallString === 'string' && e.UninstallString.trim()) {
        uninstall = { type: 'command', command: e.UninstallString.trim() };
      }
    }
    const est = Number(e.EstimatedSize);
    let finalLocation = location && isDir(location) ? location : '';
    let locationGuessed = false;
    if (!finalLocation) {
      finalLocation = locationFromUninstaller(e.UninstallString);
      locationGuessed = Boolean(finalLocation);
    }
    out.push({
      id: `reg:${e.view}:${e.key}`,
      source: 'registry',
      key: e.key,
      regPath: e.regPath,
      name,
      publisher: typeof e.Publisher === 'string' ? e.Publisher.trim() : '',
      version: e.DisplayVersion ? String(e.DisplayVersion) : '',
      installDate: parseInstallDate(e.InstallDate),
      location: finalLocation,
      locationGuessed,
      size: est > 0 ? est * 1024 : 0,
      sizeSource: est > 0 ? 'estimated' : '',
      iconPath: iconFromDisplayIcon(e.DisplayIcon),
      system,
      uninstall,
      url: typeof e.URLInfoAbout === 'string' ? e.URLInfoAbout : '',
      kind: 'app',
      platform: 'win32',
    });
  }
  return out;
}

// Quando o programa não informa a pasta, usa a pasta do próprio desinstalador
// (ex.: "C:\Program Files\obs-studio\uninstall.exe"), exceto instaladores genéricos/caches.
function locationFromUninstaller(cmd) {
  if (typeof cmd !== 'string' || !cmd.trim()) return '';
  const { file } = splitCommand(cmd);
  if (!file || !path.isAbsolute(file)) return '';
  if (/(^|\\)(msiexec|rundll32|cmd|powershell|wscript|cscript)(\.exe)?$/i.test(file)) return '';
  const dir = path.dirname(file);
  const l = dir.toLowerCase();
  if (/\\(package cache|installer|temp|tmp|\$patchcache\$|downloaded installations)(\\|$)/.test(l)) return '';
  if (/\\programdata\\(?!.*\\uninstall)/.test(l) && /\{[0-9a-f-]{36}\}/i.test(l)) return '';
  if (/\\(uninstall|uninst|_uninst)$/i.test(l)) {
    const up = path.dirname(dir);
    return isDir(up) && !isSharedRoot(up) ? up : '';
  }
  return isDir(dir) && !isSharedRoot(dir) ? dir : '';
}

function storeItems(list) {
  const out = [];
  for (const p of list || []) {
    if (!p || !p.location) continue;
    const name = p.displayName && !String(p.displayName).startsWith('ms-resource:') ? p.displayName : prettifyPackageName(p.name);
    out.push({
      id: `appx:${p.family}`,
      source: 'store',
      fullName: p.fullName,
      name,
      publisher: p.publisher || '',
      version: p.version || '',
      installDate: parseInstallDate(p.installDate),
      location: cleanPath(p.location),
      size: 0,
      sizeSource: '',
      logo: p.logo ? path.join(p.location, p.logo) : '',
      system: p.signature !== 'Store' && p.signature !== 'Developer' && p.signature !== 'None',
      uninstall: p.nonRemovable ? null : { type: 'appx', fullName: p.fullName },
      kind: p.isGame ? 'game' : 'app',
      platform: p.isGame ? 'xbox' : 'store',
    });
  }
  return out;
}

function prettifyPackageName(n) {
  const base = String(n || '').split('.').pop() || String(n || '');
  return base.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').trim() || String(n || '');
}

function readText(p) {
  try { return fs.readFileSync(p, 'utf8'); } catch { return ''; }
}

function steamItems(steamPath) {
  const out = [];
  if (!steamPath) {
    const guess = path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Steam');
    if (!isDir(guess)) return out;
    steamPath = guess;
  }
  steamPath = realCase(cleanPath(steamPath));
  const libs = new Set([lower(steamPath)]);
  const libPaths = [steamPath];
  const vdf = readText(path.join(steamPath, 'steamapps', 'libraryfolders.vdf'));
  if (vdf) {
    const root = vget(parseVdf(vdf), 'libraryfolders') || {};
    for (const v of Object.values(root)) {
      const p = typeof v === 'object' ? vget(v, 'path') : typeof v === 'string' && /^[a-z]:/i.test(v) ? v : '';
      if (p && !libs.has(lower(p))) { libs.add(lower(p)); libPaths.push(realCase(cleanPath(p))); }
    }
  }
  const cache = path.join(steamPath, 'appcache', 'librarycache');
  for (const lib of libPaths) {
    const apps = path.join(lib, 'steamapps');
    let files;
    try { files = fs.readdirSync(apps); } catch { continue; }
    for (const f of files) {
      if (!/^appmanifest_\d+\.acf$/i.test(f)) continue;
      const manifestPath = path.join(apps, f);
      const st = vget(parseVdf(readText(manifestPath)), 'AppState');
      if (!st) continue;
      const appid = String(vget(st, 'appid') || '');
      if (!appid) continue;
      const installdir = vget(st, 'installdir') || '';
      const location = installdir ? path.join(apps, 'common', installdir) : '';
      const updated = Number(vget(st, 'LastUpdated')) || 0;
      out.push({
        id: `steam:${appid}`,
        source: 'steam',
        appid,
        name: vget(st, 'name') || `App ${appid}`,
        publisher: '',
        version: vget(st, 'buildid') ? `build ${vget(st, 'buildid')}` : '',
        installDate: updated ? new Date(updated * 1000).toISOString().slice(0, 10) : '',
        location: isDir(location) ? location : '',
        size: Number(vget(st, 'SizeOnDisk')) || 0,
        sizeSource: 'steam',
        image: findSteamImage(cache, appid),
        iconPath: '',
        system: appid === '228980',
        uninstall: { type: 'url', url: `steam://uninstall/${appid}` },
        manifestPath,
        kind: appid === '228980' ? 'app' : 'game',
        platform: 'steam',
      });
    }
  }
  return out;
}

// Capas do Steam (formato horizontal). O cliente já usou três layouts de cache:
//   librarycache/<appid>_header.jpg · librarycache/<appid>/header.jpg · librarycache/<appid>/<hash>/library_header.jpg
const STEAM_ART = ['header.jpg', 'library_header.jpg', 'library_hero.jpg'];

function findSteamImage(cache, appid) {
  for (const name of STEAM_ART) {
    const flat = path.join(cache, `${appid}_${name}`);
    if (exists(flat)) return flat;
    const nested = path.join(cache, appid, name);
    if (exists(nested)) return nested;
  }
  let subs = [];
  try {
    subs = fs.readdirSync(path.join(cache, appid), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  } catch {
    return '';
  }
  for (const name of STEAM_ART) {
    for (const sub of subs) {
      const p = path.join(cache, appid, sub, name);
      if (exists(p)) return p;
    }
  }
  return '';
}

function epicItems() {
  const out = [];
  const dir = path.join(process.env.ProgramData || 'C:\\ProgramData', 'Epic', 'EpicGamesLauncher', 'Data', 'Manifests');
  let files;
  try { files = fs.readdirSync(dir); } catch { return out; }
  for (const f of files) {
    if (!/\.item$/i.test(f)) continue;
    let m;
    try { m = JSON.parse(readText(path.join(dir, f))); } catch { continue; }
    if (!m || !m.DisplayName) continue;
    if (m.MainGameAppName && m.AppName && m.MainGameAppName !== m.AppName) continue; // DLC
    if (m.bIsIncompleteInstall) continue;
    const location = cleanPath(m.InstallLocation);
    const isGame = !Array.isArray(m.AppCategories) || m.AppCategories.includes('games');
    out.push({
      id: `epic:${m.AppName}`,
      source: 'epic',
      name: m.DisplayName,
      publisher: '',
      version: m.AppVersionString || '',
      installDate: '',
      location: isDir(location) ? location : '',
      size: Number(m.InstallSize) || 0,
      sizeSource: 'epic',
      iconPath: m.LaunchExecutable && location ? path.join(location, m.LaunchExecutable) : '',
      system: false,
      uninstall: { type: 'launcher', url: 'com.epicgames.launcher://store', hint: 'Na Epic Games, abra a Biblioteca, clique nos três pontos do jogo e escolha Desinstalar.' },
      manifestPath: path.join(dir, f),
      kind: isGame ? 'game' : 'app',
      platform: 'epic',
    });
  }
  return out;
}

// ---------------------------------------------------------------- junção

/**
 * Junta todas as fontes, elimina duplicatas e classifica jogos.
 * overrides: { [id]: 'app' | 'game' }
 */
function mergeInventory({ registry, store, steam, epic, gog, ubisoft }, overrides = {}) {
  const items = [];
  const byLocation = new Map();
  const steamById = new Map();

  const addLauncherGame = (it) => {
    items.push(it);
    if (it.location) byLocation.set(lower(it.location), it);
    if (it.source === 'steam') steamById.set(it.appid, it);
  };
  steam.forEach(addLauncherGame);
  epic.forEach(addLauncherGame);

  const gogByPath = new Map();
  for (const g of gog || []) {
    const p = lower(g.path);
    if (p) gogByPath.set(p, g);
  }
  const ubiById = new Map();
  for (const u of ubisoft || []) ubiById.set(String(u.key), cleanPath(u.InstallDir));

  const seenGog = new Set();
  const seenUbi = new Set();

  for (const r of registry) {
    // Steam App 123 → já veio pelo manifesto do Steam
    const steamMatch = r.key.match(/^Steam App (\d+)$/i);
    if (steamMatch) {
      const s = steamById.get(steamMatch[1]);
      if (s) {
        if (!s.iconPath && r.iconPath) s.iconPath = r.iconPath;
        if (!s.publisher) s.publisher = r.publisher;
        continue;
      }
      r.kind = 'game';
      r.platform = 'steam';
      r.uninstall = { type: 'url', url: `steam://uninstall/${steamMatch[1]}` };
    }

    const loc = lower(r.location);
    const launcherGame = loc ? byLocation.get(loc) : null;
    if (launcherGame) {
      if (!launcherGame.iconPath && r.iconPath) launcherGame.iconPath = r.iconPath;
      if (launcherGame.source === 'epic' && r.uninstall) launcherGame.uninstall = r.uninstall;
      continue;
    }

    const gogInfo = loc ? gogByPath.get(loc) : null;
    const ubiMatch = r.key.match(/^Uplay Install (\d+)$/i);
    if (gogInfo) {
      seenGog.add(lower(gogInfo.path));
      r.kind = 'game';
      r.platform = 'gog';
      if (gogInfo.gameName) r.name = gogInfo.gameName;
      if (!r.iconPath && gogInfo.exe) r.iconPath = cleanPath(gogInfo.exe);
    } else if (ubiMatch) {
      seenUbi.add(ubiMatch[1]);
      r.kind = 'game';
      r.platform = 'ubisoft';
      if (!r.location && ubiById.get(ubiMatch[1])) r.location = ubiById.get(ubiMatch[1]);
    } else if (/^Riot Game /i.test(r.key)) {
      r.kind = 'game';
      r.platform = 'riot';
    } else if (r.kind !== 'game' && !r.system && !looksLikeLauncher(r.name)) {
      if (loc && GAME_PATH.test(loc + '\\')) {
        r.kind = 'game';
        r.platform = platformFromPath(loc + '\\') || 'other';
      } else if (GAME_PUBLISHER.test(r.publisher)) {
        r.kind = 'game';
        r.platform = platformFromPublisher(r.publisher) || 'other';
      }
    }
    if (r.location && isSharedRoot(r.location)) r.location = '';
    items.push(r);
  }

  // jogos GOG/Ubisoft sem entrada de desinstalação
  for (const g of gog || []) {
    const p = lower(g.path);
    if (!p || seenGog.has(p) || !isDir(g.path)) continue;
    items.push({
      id: `gog:${g.gameID || g.key}`, source: 'gog', name: g.gameName || path.basename(g.path), publisher: '', version: '',
      installDate: '', location: cleanPath(g.path), size: 0, sizeSource: '', iconPath: cleanPath(g.exe), system: false,
      uninstall: null, kind: 'game', platform: 'gog',
    });
  }
  for (const [id, dir] of ubiById) {
    if (seenUbi.has(id) || !dir || !isDir(dir)) continue;
    items.push({
      id: `ubi:${id}`, source: 'ubisoft', name: path.basename(dir), publisher: 'Ubisoft', version: '',
      installDate: '', location: dir, size: 0, sizeSource: '', iconPath: '', system: false,
      uninstall: { type: 'url', url: `uplay://uninstall/${id}` }, kind: 'game', platform: 'ubisoft',
    });
  }

  for (const s of store) items.push(s);

  // ícones de reserva e ajustes finais
  const unique = new Map();
  for (const it of items) {
    if (unique.has(it.id)) continue;
    if (!it.iconPath && it.location && it.source !== 'store') it.iconPath = guessExeIcon(it.location, it.name);
    const ov = overrides[it.id];
    if (ov === 'app' || ov === 'game') {
      it.kindOverride = true;
      it.kind = ov;
      if (ov === 'game' && (it.platform === 'win32' || it.platform === 'store')) it.platform = platformFromPath((it.location || '') + '\\') || platformFromPublisher(it.publisher) || 'other';
    }
    unique.set(it.id, it);
  }
  return [...unique.values()];
}

/** Carrega todo o inventário. Erros de uma fonte não derrubam as outras. */
async function loadInventory(overrides = {}) {
  const errors = [];
  const [regData, storeData] = await Promise.all([
    runPowerShellJson(REGISTRY_SCRIPT).catch((e) => { errors.push(`Registro: ${e.message}`); return null; }),
    runPowerShellJson(STORE_SCRIPT, { timeout: 120000 }).catch((e) => { errors.push(`Microsoft Store: ${e.message}`); return null; }),
  ]);
  const reg = regData || {};
  const registry = registryItems(Array.isArray(reg.uninstall) ? reg.uninstall : reg.uninstall ? [reg.uninstall] : []);
  const store = storeItems(Array.isArray(storeData) ? storeData : storeData ? [storeData] : []);
  let steam = [];
  let epic = [];
  try { steam = steamItems(reg.steamPath); } catch (e) { errors.push(`Steam: ${e.message}`); }
  try { epic = epicItems(); } catch (e) { errors.push(`Epic: ${e.message}`); }
  const gog = Array.isArray(reg.gog) ? reg.gog : [];
  const ubisoft = Array.isArray(reg.ubisoft) ? reg.ubisoft : [];
  const items = mergeInventory({ registry, store, steam, epic, gog, ubisoft }, overrides);
  return { items, errors, loadedAt: Date.now() };
}

// ---------------------------------------------------------------- desinstalação

/** Separa "programa.exe argumentos" mesmo sem aspas e com espaços no caminho. */
function splitCommand(cmd) {
  const s = String(cmd || '').trim();
  if (!s) return { file: '', args: '' };
  if (s.startsWith('"')) {
    const end = s.indexOf('"', 1);
    if (end > 0) return { file: s.slice(1, end), args: s.slice(end + 1).trim() };
  }
  const m = s.match(/^(.*?\.(?:exe|com|bat|cmd))(?:\s+(.*))?$/i);
  if (m) return { file: m[1], args: (m[2] || '').trim() };
  const sp = s.indexOf(' ');
  return sp < 0 ? { file: s, args: '' } : { file: s.slice(0, sp), args: s.slice(sp + 1).trim() };
}

/** Ajustes conhecidos: MsiExec /I (modificar) vira /X (remover). */
function normalizeUninstall(cmd) {
  const parts = splitCommand(cmd);
  if (/(^|\\)msiexec(\.exe)?$/i.test(parts.file)) {
    parts.args = parts.args.replace(/^\/I\s*/i, '/X');
  }
  return parts;
}

module.exports = {
  loadInventory,
  listDrives,
  splitCommand,
  normalizeUninstall,
  mergeInventory,
  registryItems,
  steamItems,
  isSharedRoot,
  looksLikeLauncher,
  parseInstallDate,
  iconFromDisplayIcon,
  cleanPath,
};
