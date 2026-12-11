'use strict';

// Classificação de arquivos em categorias, no estilo do "gerenciador de armazenamento" do celular.
// Duas camadas:
//   1. Dica da pasta (herdada pelas subpastas): Lixeira, temporários, jogos, programas,
//      desenvolvimento, modelos de IA, downloads. Ex.: tudo dentro de steamapps conta como "Jogos".
//   2. Extensão do arquivo, quando a pasta não define a categoria.

const CATEGORIES = [
  { id: 'videos', label: 'Vídeos', color: '#f472b6' },
  { id: 'images', label: 'Imagens', color: '#fbbf24' },
  { id: 'audio', label: 'Áudio', color: '#a78bfa' },
  { id: 'documents', label: 'Documentos', color: '#60a5fa' },
  { id: 'design', label: 'Design e 3D', color: '#2dd4bf' },
  { id: 'archives', label: 'Compactados e ISOs', color: '#fb923c' },
  { id: 'installers', label: 'Instaladores', color: '#f87171' },
  { id: 'games', label: 'Jogos', color: '#34d399' },
  { id: 'apps', label: 'Programas e sistema', color: '#38bdf8' },
  { id: 'ai', label: 'Modelos de IA', color: '#a3e635' },
  { id: 'dev', label: 'Desenvolvimento', color: '#c084fc' },
  { id: 'temp', label: 'Temporários e cache', color: '#facc15' },
  { id: 'trash', label: 'Lixeira', color: '#94a3b8' },
  { id: 'other', label: 'Outros', color: '#64748b' },
];

const CAT_INDEX = Object.fromEntries(CATEGORIES.map((c, i) => [c.id, i]));

// Arquivos "da pessoa": ficam de fora jogos, programas, código, cache e Lixeira.
const PERSONAL_CATEGORIES = ['videos', 'images', 'audio', 'documents', 'design', 'archives', 'installers', 'ai', 'other'];

const EXTENSIONS = {
  videos: 'mp4 mkv avi mov wmv flv webm m4v mpg mpeg m2ts mts ts 3gp vob ogv rmvb divx f4v',
  images: 'jpg jpeg png gif bmp webp tif tiff heic heif avif jxl raw cr2 cr3 nef arw dng orf rw2 svg ico exr hdr tga dds',
  audio: 'mp3 wav flac aac ogg oga m4a wma opus aiff aif alac mid midi ape amr',
  documents: 'pdf doc docx docm xls xlsx xlsm ppt pptx odt ods odp txt rtf md csv tsv epub mobi azw3 djvu pages key numbers one xps',
  design: 'psd psb ai eps indd xcf kra afphoto afdesign cdr fig xd sketch blend blend1 fbx glb gltf stl 3mf c4d max ma mb usd usda usdc usdz spp sbs sbsar dwg dxf skp aep prproj drp',
  archives: 'zip rar 7z tar gz tgz bz2 xz zst lz lzma cab iso img dmg wim esd vhd vhdx vmdk vdi qcow2',
  installers: 'msi msix msixbundle appx appxbundle apk xapk aab',
  apps: 'exe dll sys ocx drv mui cpl scr efi',
  ai: 'safetensors gguf ggml ggjt onnx ort ckpt pt pth h5 keras tflite mlmodel caffemodel llamafile',
  dev: 'js mjs cjs ts tsx jsx py pyc pyd java class jar c cc cpp h hpp cs go rs rb php swift kt kts lua luau sql sh ps1 psm1 bat cmd vue svelte scss sass less map wasm pdb obj lib o a rlib rmeta json yaml yml toml ipynb whl rbxl rbxlx rbxm rbxmx',
};

const EXT_CATEGORY = new Map();
for (const [cat, list] of Object.entries(EXTENSIONS)) {
  for (const ext of list.split(' ')) EXT_CATEGORY.set(ext, cat);
}

// Em pastas de modelos (ComfyUI, Ollama, Hugging Face...) estes arquivos também são modelos.
const AI_WEAK_EXT = new Set(['', 'bin', 'model', 'pkl', 'npz', 'msgpack']);

// Dicas de pasta. Prioridade maior vence a herdada do pai.
const HINT = Object.freeze({ none: 0, downloads: 1, ai: 2, dev: 3, apps: 4, games: 5, temp: 6, trash: 7 });
const HINT_CATEGORY = ['', 'downloads', 'ai', 'dev', 'apps', 'games', 'temp', 'trash'];

const DEV_DIR_NAMES = new Set([
  'node_modules', '.git', '__pycache__', '.venv', 'venv', '.gradle', '.next', '.nuxt', '.turbo',
  '.cargo', '.rustup', '.nuget', '.m2', '.pnpm-store', '.yarn', 'site-packages', '.tox', '.mypy_cache',
  '.pytest_cache', '.angular', '.parcel-cache', '.svelte-kit',
]);

const AI_DIR_NAMES = new Set(['models', 'checkpoints', 'loras', 'huggingface', '.ollama', 'ollama', '.lmstudio', 'lm-studio', 'lmstudio']);

const TEMP_DIR_NAMES = new Set([
  'cache', 'caches', 'cache2', 'code cache', 'gpucache', 'inetcache', 'crashdumps', 'shadercache',
  'dxcache', 'glcache', 'd3dscache', 'crashpad', 'crash reports', 'temporary internet files',
  'webcache', 'service worker', 'cachestorage', 'dawncache', 'grshadercache', 'shader cache', 'logs',
  'pip-cache', 'npm-cache', '_cacache',
]);

const GAME_DIR_NAMES = new Set(['steamapps', 'xboxgames', 'epic games', 'gog games', 'riot games', 'ea games', 'origin games']);

const SYSTEM_ROOT_NAMES = new Set(['windows', 'program files', 'program files (x86)', 'programdata', 'msocache']);

/**
 * Calcula a dica de uma pasta a partir da dica do pai, do nome e do caminho completo.
 * `extraRules` pode trazer pastas conhecidas (jogos/programas detectados no inventário).
 */
function dirHint(parentHint, name, fullPathLower, depth, extraRules) {
  if (parentHint === HINT.trash) return HINT.trash;
  let own = HINT.none;
  const lower = name.toLowerCase();

  if (depth === 1 && lower === '$recycle.bin') own = HINT.trash;
  else if (TEMP_DIR_NAMES.has(lower)) own = HINT.temp;
  else if ((lower === 'temp' || lower === 'tmp') && (depth === 1 || /\\(appdata\\local|windows)\\te?mp$/.test(fullPathLower))) own = HINT.temp;
  else if (GAME_DIR_NAMES.has(lower) && !/\\steamapps\\workshop/.test(fullPathLower)) own = HINT.games;
  else if (DEV_DIR_NAMES.has(lower)) own = HINT.dev;
  else if (AI_DIR_NAMES.has(lower)) own = HINT.ai;
  else if (depth === 1 && SYSTEM_ROOT_NAMES.has(lower)) own = HINT.apps;
  else if (lower === 'programs' && /\\appdata\\local\\programs$/.test(fullPathLower)) own = HINT.apps;
  // ~\.local guarda programas instalados por ferramentas (Claude Code, uv, pipx...)
  else if (lower === '.local' && /^[a-z]:\\users\\[^\\]+\\\.local$/.test(fullPathLower)) own = HINT.apps;
  else if (lower === 'downloads' && depth <= 3) own = HINT.downloads;

  if (extraRules && own < HINT.games) {
    const ruleHint = extraRules.get(fullPathLower);
    if (ruleHint !== undefined && ruleHint > own) own = ruleHint;
  }

  return own > parentHint ? own : parentHint;
}

/** Extensão em minúsculas sem o ponto ('' quando não há ou é estranha). */
function extOf(name) {
  const dot = name.lastIndexOf('.');
  if (dot <= 0 || dot === name.length - 1) return '';
  const ext = name.slice(dot + 1).toLowerCase();
  if (ext.length > 12 || ext.includes(' ')) return '';
  return ext;
}

/** Categoria (índice em CATEGORIES) de um arquivo, dada a dica da pasta e a extensão. */
function fileCategory(hint, ext) {
  if (hint === HINT.trash) return CAT_INDEX.trash;
  if (hint === HINT.temp) return CAT_INDEX.temp;
  if (hint === HINT.games) return CAT_INDEX.games;
  const cat = EXT_CATEGORY.get(ext);
  // um modelo de IA continua sendo modelo mesmo dentro da pasta de um programa
  if (cat === 'ai') return CAT_INDEX.ai;
  if (hint === HINT.apps) return CAT_INDEX.apps;
  if (hint === HINT.dev) return CAT_INDEX.dev;
  if (hint === HINT.ai && AI_WEAK_EXT.has(ext)) return CAT_INDEX.ai;
  if (ext === 'tmp' || ext === 'temp' || ext === 'crdownload' || ext === 'part' || ext === 'dmp' || ext === 'etl') return CAT_INDEX.temp;
  if (hint === HINT.downloads && (ext === 'exe' || ext === 'msi')) return CAT_INDEX.installers;
  return cat === undefined ? CAT_INDEX.other : CAT_INDEX[cat];
}

module.exports = { CATEGORIES, CAT_INDEX, PERSONAL_CATEGORIES, HINT, HINT_CATEGORY, dirHint, extOf, fileCategory, EXT_CATEGORY };
