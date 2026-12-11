'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('url');

const { CATEGORIES, HINT, dirHint, extOf, fileCategory, CAT_INDEX } = require('../src/core/categories');
const { checkPath, _resetForTests } = require('../src/core/safety');
const { parseVdf, vget } = require('../src/core/vdf');
const inv = require('../src/core/inventory');

// ------------------------------------------------------------------ categorias

test('extensões e dicas de pasta', () => {
  assert.equal(extOf('Filme.MKV'), 'mkv');
  assert.equal(extOf('.gitignore'), '');
  assert.equal(extOf('arquivo.'), '');
  assert.equal(extOf('sem'), '');
  assert.equal(fileCategory(HINT.none, 'mp4'), CAT_INDEX.videos);
  assert.equal(fileCategory(HINT.none, 'xyz'), CAT_INDEX.other);
  assert.equal(fileCategory(HINT.games, 'mp4'), CAT_INDEX.games, 'vídeo dentro de jogo conta como jogo');
  assert.equal(fileCategory(HINT.downloads, 'exe'), CAT_INDEX.installers);
  assert.equal(fileCategory(HINT.none, 'crdownload'), CAT_INDEX.temp);
  assert.equal(fileCategory(HINT.none, 'safetensors'), CAT_INDEX.ai);
  assert.equal(fileCategory(HINT.apps, 'gguf'), CAT_INDEX.ai, 'modelo dentro de programa continua modelo');
  assert.equal(fileCategory(HINT.ai, 'bin'), CAT_INDEX.ai, '.bin em pasta de modelos');
  assert.equal(fileCategory(HINT.none, 'bin'), CAT_INDEX.other);
  assert.equal(fileCategory(HINT.ai, 'py'), CAT_INDEX.dev, 'código em pasta "models" segue sendo código');
  assert.equal(fileCategory(HINT.none, 'blend'), CAT_INDEX.design);
  assert.equal(dirHint(HINT.none, 'models', 'c:\\comfy\\models', 2), HINT.ai);
  assert.equal(dirHint(HINT.dev, 'models', 'c:\\p\\node_modules\\x\\models', 4), HINT.dev);
  assert.equal(dirHint(HINT.none, '.local', 'c:\\users\\ana\\.local', 3), HINT.apps);
  assert.equal(dirHint(HINT.none, '.local', 'c:\\projetos\\x\\.local', 3), HINT.none);

  assert.equal(dirHint(HINT.none, '$Recycle.Bin', 'c:\\$recycle.bin', 1), HINT.trash);
  assert.equal(dirHint(HINT.none, 'Temp', 'c:\\users\\x\\appdata\\local\\temp', 5), HINT.temp);
  assert.equal(dirHint(HINT.none, 'temp', 'c:\\projetos\\temp', 2), HINT.none, 'pasta "temp" qualquer não vira temporário');
  assert.equal(dirHint(HINT.none, 'steamapps', 'd:\\steam\\steamapps', 2), HINT.games);
  assert.equal(dirHint(HINT.none, 'node_modules', 'c:\\p\\node_modules', 2), HINT.dev);
  assert.equal(dirHint(HINT.dev, 'cache', 'c:\\p\\node_modules\\.cache', 3), HINT.temp, 'dica mais forte vence a herdada');
  assert.equal(dirHint(HINT.trash, 'node_modules', 'c:\\$recycle.bin\\x\\node_modules', 3), HINT.trash, 'Lixeira domina');
  assert.equal(dirHint(HINT.none, 'Program Files', 'c:\\program files', 1), HINT.apps);
  const rules = new Map([['c:\\jogos\\meujogo', HINT.games]]);
  assert.equal(dirHint(HINT.none, 'MeuJogo', 'c:\\jogos\\meujogo', 2, rules), HINT.games);
});

test('categorias da interface iguais às do núcleo', async () => {
  const ui = await import(pathToFileURL(path.join(__dirname, '..', 'src', 'renderer', 'js', 'util.js')).href);
  assert.deepEqual(ui.CATEGORIES, CATEGORIES);
});

test('formatação de tamanhos', async () => {
  const ui = await import(pathToFileURL(path.join(__dirname, '..', 'src', 'renderer', 'js', 'util.js')).href);
  assert.equal(ui.formatBytes(0), '0 B');
  assert.equal(ui.formatBytes(1023), '1023 B');
  assert.equal(ui.formatBytes(1536), '1,5 KB');
  assert.equal(ui.formatBytes(5 * 1024 ** 3), '5 GB');
  assert.equal(ui.formatBytes(123.4 * 1024 ** 2), '123 MB');
  assert.equal(ui.formatBytes(1006 * 1024 ** 3), '0,98 TB');
  assert.equal(ui.formatDuration(300), '< 1 s');
  assert.equal(ui.formatDuration(95000), '1 min 35 s');
  assert.equal(ui.formatPct(0.0001, 100), '<0,1%');
});

// ------------------------------------------------------------------ proteção

test('caminhos protegidos e avisos', () => {
  _resetForTests({
    USERPROFILE: 'C:\\Users\\ana',
    APPDATA: 'C:\\Users\\ana\\AppData\\Roaming',
    LOCALAPPDATA: 'C:\\Users\\ana\\AppData\\Local',
    SystemDrive: 'C:',
    SystemRoot: 'C:\\Windows',
    ProgramFiles: 'C:\\Program Files',
    'ProgramFiles(x86)': 'C:\\Program Files (x86)',
    ProgramData: 'C:\\ProgramData',
  });
  try {
    const level = (p, extra) => checkPath(p, extra).level;
    assert.equal(level('C:\\'), 'blocked');
    assert.equal(level('D:\\'), 'blocked');
    assert.equal(level('C:\\Windows\\System32\\x.dll'), 'blocked');
    assert.equal(level('c:\\windows'), 'blocked');
    assert.equal(level('C:\\Program Files'), 'blocked');
    assert.equal(level('C:\\Users\\ana'), 'blocked');
    assert.equal(level('C:\\Users\\ana\\Downloads'), 'blocked', 'a pasta Downloads em si fica');
    assert.equal(level('C:\\Users\\ana\\Downloads\\x.zip'), 'ok', 'o conteúdo pode sair');
    assert.equal(level('C:\\Users\\ana\\Documents\\velho'), 'ok');
    assert.equal(level('C:\\$Recycle.Bin\\S-1\\$R1.mp4'), 'blocked');
    assert.equal(level('C:\\pagefile.sys'), 'blocked');
    assert.equal(level('C:\\System Volume Information\\x'), 'blocked');
    assert.equal(level('C:\\Program Files\\App\\app.exe'), 'warn');
    assert.equal(level('C:\\Users\\ana\\AppData\\Roaming\\App\\cfg.json'), 'warn');
    assert.equal(level('D:\\SteamLibrary\\steamapps\\common\\Jogo\\data.pak'), 'warn');
    assert.equal(level('D:\\Coisas\\MeuApp', { knownInstallDirs: ['D:\\Coisas\\MeuApp'] }), 'warn');
    assert.equal(level('relativo\\x.txt'), 'blocked');
    assert.equal(level(''), 'blocked');
  } finally {
    _resetForTests(null);
  }
});

// ------------------------------------------------------------------ VDF (Steam)

test('leitura de VDF do Steam', () => {
  const text = `"libraryfolders"
{
  "0"
  {
    "path"   "C:\\\\Program Files (x86)\\\\Steam"
    "apps" { "228980" "123" }
  }
  // comentário
  "1" { "path" "D:\\\\SteamLibrary" }
}`;
  const v = parseVdf(text);
  const lf = vget(v, 'LibraryFolders');
  assert.equal(vget(lf['0'], 'path'), 'C:\\Program Files (x86)\\Steam');
  assert.equal(lf['1'].path, 'D:\\SteamLibrary');
  assert.equal(lf['0'].apps['228980'], '123');
});

// ------------------------------------------------------------------ inventário

test('comandos de desinstalação', () => {
  assert.deepEqual(inv.splitCommand('"C:\\Program Files\\App\\unins000.exe" /SILENT'), { file: 'C:\\Program Files\\App\\unins000.exe', args: '/SILENT' });
  assert.deepEqual(inv.splitCommand('C:\\Program Files\\App\\uninstall.exe --force'), { file: 'C:\\Program Files\\App\\uninstall.exe', args: '--force' });
  assert.deepEqual(inv.splitCommand('MsiExec.exe /I{ABC}'), { file: 'MsiExec.exe', args: '/I{ABC}' });
  assert.deepEqual(inv.normalizeUninstall('MsiExec.exe /I{ABC}'), { file: 'MsiExec.exe', args: '/X{ABC}' });
  assert.deepEqual(inv.normalizeUninstall('MsiExec.exe /X{ABC} /qn'), { file: 'MsiExec.exe', args: '/X{ABC} /qn' });
  assert.equal(inv.parseInstallDate('20240131'), '2024-01-31');
  assert.equal(inv.parseInstallDate('1/5/2023'), '2023-01-05');
  assert.equal(inv.parseInstallDate('lixo'), '');
  assert.equal(inv.iconFromDisplayIcon('"C:\\App\\app.exe",0'), 'C:\\App\\app.exe');
  assert.equal(inv.iconFromDisplayIcon('C:\\App\\app.ico'), 'C:\\App\\app.ico');
  assert.equal(inv.iconFromDisplayIcon('C:\\App\\app.png'), '');
});

test('registro: filtra atualizações e monta desinstalação', () => {
  const items = inv.registryItems([
    { key: '{11111111-2222-3333-4444-555555555555}', view: 'x64', DisplayName: 'App MSI', WindowsInstaller: 1, UninstallString: 'MsiExec.exe /I{11111111-2222-3333-4444-555555555555}', EstimatedSize: 2048 },
    { key: 'KB500', view: 'x64', DisplayName: 'Atualização de Segurança (KB5000001)' },
    { key: 'Patch', view: 'x64', DisplayName: 'Patch', ParentKeyName: 'Office' },
    { key: 'Sys', view: 'x64', DisplayName: 'Driver', SystemComponent: 1, UninstallString: 'x.exe' },
    { key: 'Fixo', view: 'user', DisplayName: 'Não removível', NoRemove: 1, UninstallString: 'x.exe' },
    { key: 'Vazio', view: 'x64' },
  ]);
  assert.deepEqual(items.map((i) => i.name), ['App MSI', 'Driver', 'Não removível']);
  assert.equal(items[0].uninstall.command, 'MsiExec.exe /X{11111111-2222-3333-4444-555555555555}');
  assert.equal(items[0].size, 2048 * 1024);
  assert.equal(items[1].system, true);
  assert.equal(items[2].uninstall, null);
});

test('junção: Steam não duplica e jogos são reconhecidos', () => {
  const base = { publisher: '', version: '', installDate: '', size: 0, sizeSource: '', iconPath: '', system: false, kind: 'app', platform: 'win32', source: 'registry', uninstall: { type: 'command', command: 'x.exe' } };
  const steam = [{ ...base, id: 'steam:10', source: 'steam', appid: '10', name: 'Jogo Steam', location: '', kind: 'game', platform: 'steam', uninstall: { type: 'url', url: 'steam://uninstall/10' } }];
  const registry = [
    { ...base, id: 'reg:x64:Steam App 10', key: 'Steam App 10', name: 'Jogo Steam', location: '', iconPath: 'C:\\j.exe' },
    { ...base, id: 'reg:x64:Riot Game valorant', key: 'Riot Game valorant.live', name: 'VALORANT', location: '' },
    { ...base, id: 'reg:x64:wow', key: 'wow', name: 'World of Warcraft', publisher: 'Blizzard Entertainment', location: '' },
    { ...base, id: 'reg:x64:bnet', key: 'bnet', name: 'Battle.net', publisher: 'Blizzard Entertainment', location: '' },
    { ...base, id: 'reg:x64:7z', key: '7z', name: '7-Zip', publisher: 'Igor Pavlov', location: '' },
  ];
  const items = inv.mergeInventory({ registry, store: [], steam, epic: [], gog: [], ubisoft: [] }, { 'reg:x64:7z': 'game' });
  const byName = Object.fromEntries(items.map((i) => [i.name, i]));
  assert.equal(items.filter((i) => i.name === 'Jogo Steam').length, 1, 'entrada do registro do Steam é absorvida');
  assert.equal(byName['Jogo Steam'].iconPath, 'C:\\j.exe');
  assert.equal(byName.VALORANT.kind, 'game');
  assert.equal(byName.VALORANT.platform, 'riot');
  assert.equal(byName['World of Warcraft'].kind, 'game');
  assert.equal(byName['World of Warcraft'].platform, 'battlenet');
  assert.equal(byName['Battle.net'].kind, 'app', 'launcher não é jogo');
  assert.equal(byName['7-Zip'].kind, 'game', 'escolha manual do usuário prevalece');
});

test('pastas compartilhadas não são atribuídas a um programa', () => {
  assert.equal(inv.isSharedRoot('C:\\'), true);
  assert.equal(inv.isSharedRoot(process.env.ProgramFiles || 'C:\\Program Files'), true);
  assert.equal(inv.isSharedRoot(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32')), true);
  assert.equal(inv.isSharedRoot(path.join(process.env.ProgramFiles || 'C:\\Program Files', '7-Zip')), false);
});
