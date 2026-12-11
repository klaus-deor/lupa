'use strict';

// Monta o "computador de demonstração" usado nas capturas do README:
//   artifacts/demo/D  → vira o disco D: (dados da usuária fictícia "Ana")
//   artifacts/demo/E  → vira o disco E: (jogos e backups)
//   artifacts/demo/art → capas procedurais dos jogos
//   artifacts/demo/demo.json → inventário e discos fictícios
// Os arquivos grandes são esparsos: aparentam ~1,7 TB, mas ocupam algumas centenas de MB.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { writeSparse } = require('./sparse');
const { renderCover } = require('./covers');
const { GAMES } = require('./games');

const OUT = path.join(__dirname, '..', '..', 'artifacts', 'demo');
const KB = 1024;
const MB = 1024 * KB;
const GB = 1024 * MB;
const DAY = 86400000;
const NOW = Date.now();
const HOME = 'D:\\Users\\Ana';

// ------------------------------------------------------------------ utilidades

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = rng(20261210);
const between = (a, b) => a + (b - a) * rand();
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const pad = (n, w = 2) => String(n).padStart(w, '0');
const hexId = (n) => crypto.createHash('sha256').update(String(n)).digest('hex');

const files = []; // { drive, rel, size, mtime, key }

/** Registra um arquivo. `key` igual => conteúdo idêntico (duplicado proposital). */
function add(drive, rel, size, { daysAgo = between(5, 400), key } = {}) {
  files.push({ drive, rel, size: Math.max(0, Math.round(size)), mtime: NOW - daysAgo * DAY, key: key || `${drive}:${rel}` });
}
const D = (rel, size, opts) => add('D', rel, size, opts);
const E = (rel, size, opts) => add('E', rel, size, opts);

/** Divide `total` bytes entre `n` arquivos com pesos aleatórios. */
function split(total, n, spread = 0.6) {
  const w = Array.from({ length: n }, () => 1 - spread / 2 + rand() * spread);
  const s = w.reduce((a, b) => a + b, 0);
  return w.map((x) => (total * x) / s);
}

// ------------------------------------------------------------------ disco D: (dados)

const U = 'Users\\Ana';

// Vídeos
for (let i = 0; i < 16; i++) {
  const d = new Date(NOW - between(10, 300) * DAY);
  const name = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(18 + (i % 5))}-${pad(i * 3 % 60)}-${pad(i * 7 % 60)}.mkv`;
  D(`${U}\\Videos\\Gravações OBS\\${name}`, between(2.5, 14) * GB, { daysAgo: (NOW - d.getTime()) / DAY });
}
for (let i = 0; i < 26; i++) D(`${U}\\Videos\\Viagem Chile 2024\\DJI_0${412 + i * 3}.MP4`, between(0.7, 3.4) * GB, { daysAgo: between(560, 620) });
D(`${U}\\Videos\\Viagem Chile 2024\\Viagem Chile 2024 - edição final.mp4`, 2.6 * GB, { daysAgo: 540, key: 'dup:chile' });
for (let i = 0; i < 38; i++) D(`${U}\\Videos\\Família\\VID_2025${pad(1 + (i % 12))}${pad(1 + ((i * 7) % 28))}_${pad(10 + (i % 12))}${pad(i % 60)}22.mp4`, between(0.08, 1.2) * GB, { daysAgo: between(60, 700) });

// Imagens
for (let i = 0; i < 620; i++) {
  const day = 1 + (i % 28);
  const month = 1 + Math.floor(i / 52);
  const name = `IMG_2025${pad(month)}${pad(day)}_${pad(8 + (i % 13))}${pad((i * 7) % 60)}${pad((i * 13) % 60)}.${i % 4 === 0 ? 'HEIC' : 'jpg'}`;
  D(`${U}\\Pictures\\Celular\\${name}`, between(1.8, 6.2) * MB, { daysAgo: between(30, 600), key: i < 40 ? `dup:foto${i}` : undefined });
}
for (let i = 0; i < 40; i++) {
  const day = 1 + (i % 28);
  const month = 1 + Math.floor(i / 52);
  const ext = i % 4 === 0 ? 'HEIC' : 'jpg';
  // cópias para o álbum (mesmo conteúdo, mesmo tamanho)
  const orig = files.find((f) => f.key === `dup:foto${i}`);
  D(`${U}\\Desktop\\fotos pro álbum\\IMG_2025${pad(month)}${pad(day)}_${i}.${ext}`, orig.size, { daysAgo: 20, key: `dup:foto${i}` });
}
for (let i = 0; i < 340; i++) D(`${U}\\Pictures\\Fotografia\\RAW\\_MG_${pad(3100 + i, 4)}.CR3`, between(24, 36) * MB, { daysAgo: between(200, 900) });
for (let i = 0; i < 180; i++) D(`${U}\\Pictures\\Fotografia\\Editadas\\ensaio_${pad(i + 1, 3)}.jpg`, between(8, 22) * MB, { daysAgo: between(150, 800) });
for (let i = 0; i < 230; i++) D(`${U}\\Pictures\\Screenshots\\Captura de tela 2026-${pad(1 + (i % 11))}-${pad(1 + (i % 28))} ${pad(9 + (i % 12))}${pad(i % 60)}${pad((i * 3) % 60)}.png`, between(0.2, 3.5) * MB, { daysAgo: between(5, 330) });

// Áudio
const albums = [
  ['Lia Moreno', 'Maré de Março'], ['Quarteto Sul', 'Ao Vivo no Teatro'], ['Rafa Lins', 'Neblina'],
  ['Orquestra Aurora', 'Suítes Brasileiras'], ['Duo Caatinga', 'Sertão Elétrico'], ['Bruna Vale', 'Janelas'],
  ['Coletivo Ilha', 'Ondas Curtas'], ['Teo Amaral', 'Primeira Luz'],
];
for (const [artist, album] of albums) {
  for (let t = 1; t <= 12; t++) D(`${U}\\Music\\${artist}\\${album}\\${pad(t)} - Faixa ${t}.flac`, between(22, 48) * MB, { daysAgo: between(100, 1200), key: artist === 'Lia Moreno' && t <= 6 ? `dup:musica${t}` : undefined });
}
for (let t = 1; t <= 6; t++) {
  const orig = files.find((f) => f.key === `dup:musica${t}`);
  D(`${U}\\Music\\Favoritas\\Lia Moreno - Faixa ${t}.flac`, orig.size, { daysAgo: 90, key: `dup:musica${t}` });
}
for (let i = 0; i < 60; i++) D(`${U}\\Music\\Podcasts\\episodio-${pad(i + 1, 3)}.mp3`, between(40, 95) * MB, { daysAgo: between(20, 500) });

// Documentos
const docNames = ['TCC - versão final', 'Artigo revisado', 'Slides apresentação', 'Relatório estágio', 'Resumo P2', 'Lista de exercícios', 'Plano de estudos', 'Cronograma'];
for (let i = 0; i < 70; i++) D(`${U}\\Documents\\Faculdade\\${pick(docNames)} ${i + 1}.${pick(['pdf', 'pdf', 'docx', 'pptx'])}`, between(0.2, 45) * MB, { daysAgo: between(60, 1400) });
for (let i = 0; i < 30; i++) D(`${U}\\Documents\\Finanças\\${pick(['extrato', 'fatura', 'recibo', 'IRPF'])}-${2023 + (i % 4)}-${pad(1 + (i % 12))}.${pick(['pdf', 'xlsx'])}`, between(0.05, 4) * MB, { daysAgo: between(30, 1200) });
D(`${U}\\Documents\\Currículo Ana 2026.pdf`, 380 * KB, { daysAgo: 12 });
D(`${U}\\Documents\\Livros\\Biblioteca.epub`, 3.4 * MB);

// Design e 3D
for (let i = 0; i < 14; i++) D(`${U}\\Documents\\Design\\Cliente Aurora\\${pick(['key-visual', 'post', 'banner', 'mockup', 'capa'])}-${pad(i + 1)}.psd`, between(0.15, 2.6) * GB, { daysAgo: between(30, 400) });
D(`${U}\\Documents\\Design\\Cliente Aurora\\logo-final.psd`, 384 * MB, { daysAgo: 70, key: 'dup:logo' });
D(`${U}\\Documents\\Design\\Cliente Aurora\\logo-final (cópia).psd`, 384 * MB, { daysAgo: 69, key: 'dup:logo' });
for (let i = 0; i < 8; i++) {
  const size = between(0.08, 1.8) * GB;
  D(`${U}\\Documents\\3D\\cena-${pad(i + 1)}.blend`, size, { daysAgo: between(20, 500) });
  D(`${U}\\Documents\\3D\\cena-${pad(i + 1)}.blend1`, size * between(0.9, 1), { daysAgo: between(20, 500) });
}
for (let i = 0; i < 24; i++) D(`${U}\\Documents\\3D\\texturas\\${pick(['madeira', 'pedra', 'metal', 'tecido', 'concreto'])}_${i}_4k.exr`, between(60, 180) * MB);
D(`${U}\\Documents\\Vídeo\\Curta Metragem\\Curta.prproj`, 46 * MB, { daysAgo: 220 });
D(`${U}\\Documents\\Vídeo\\Curta Metragem\\Abertura.aep`, 128 * MB, { daysAgo: 220 });

// Downloads
D(`${U}\\Downloads\\ubuntu-24.04.1-desktop-amd64.iso`, 5.74 * GB, { daysAgo: 410, key: 'dup:ubuntu' });
D(`${U}\\Downloads\\Win11_24H2_BrazilianPortuguese_x64.iso`, 5.41 * GB, { daysAgo: 470 });
D(`${U}\\Downloads\\sd_xl_base_1.0.safetensors`, 6.46 * GB, { daysAgo: 380, key: 'dup:sdxl' });
D(`${U}\\Downloads\\Viagem Chile 2024 - edição final (1).mp4`, 2.6 * GB, { daysAgo: 500, key: 'dup:chile' });
D(`${U}\\Downloads\\fotos-casamento-primo.zip`, 4.8 * GB, { daysAgo: 610, key: 'dup:casamento' });
D(`${U}\\Downloads\\curso-react-completo.rar`, 12.4 * GB, { daysAgo: 720 });
D(`${U}\\Downloads\\DaVinci_Resolve_19.1_Windows.zip`, 3.1 * GB, { daysAgo: 160 });
D(`${U}\\Downloads\\Docker Desktop Installer.exe`, 518 * MB, { daysAgo: 300, key: 'dup:docker' });
D(`${U}\\Downloads\\Docker Desktop Installer (1).exe`, 518 * MB, { daysAgo: 120, key: 'dup:docker' });
D(`${U}\\Downloads\\LM-Studio-0.3.5-Setup.exe`, 421 * MB, { daysAgo: 90 });
D(`${U}\\Downloads\\Blender-4.2.3-windows-x64.msi`, 356 * MB, { daysAgo: 140 });
D(`${U}\\Downloads\\OBS-Studio-31.0-Windows-Installer.exe`, 148 * MB, { daysAgo: 60 });
D(`${U}\\Downloads\\VSCodeUserSetup-x64-1.95.3.exe`, 98 * MB, { daysAgo: 30 });
D(`${U}\\Downloads\\node-v22.11.0-x64.msi`, 31 * MB, { daysAgo: 45 });
D(`${U}\\Downloads\\python-3.12.7-amd64.exe`, 26 * MB, { daysAgo: 75 });
D(`${U}\\Downloads\\SteamSetup.exe`, 2.3 * MB, { daysAgo: 800 });
D(`${U}\\Downloads\\app-release.apk`, 84 * MB, { daysAgo: 25 });
for (let i = 0; i < 45; i++) D(`${U}\\Downloads\\${pick(['boleto', 'comprovante', 'nota-fiscal', 'contrato', 'ingresso'])}-${1000 + i}.pdf`, between(0.05, 2) * MB, { daysAgo: between(2, 900) });
for (let i = 0; i < 12; i++) D(`${U}\\Downloads\\wallpaper-${i + 1}.png`, between(3, 18) * MB);
D(`${U}\\Downloads\\filme-ferias.mkv.crdownload`, 1.7 * GB, { daysAgo: 95 });

// Modelos de IA
const ckpts = [['sd_xl_base_1.0.safetensors', 6.46, 'dup:sdxl'], ['flux1-dev-fp8.safetensors', 11.1], ['juggernautXL_v9.safetensors', 6.62], ['realvisxlV40.safetensors', 6.46], ['sd_xl_refiner_1.0.safetensors', 5.68]];
for (const [n, s, key] of ckpts) D(`ComfyUI\\models\\checkpoints\\${n}`, s * GB, { daysAgo: key ? 372 : between(30, 300), key });
for (let i = 0; i < 28; i++) D(`ComfyUI\\models\\loras\\${pick(['estilo', 'personagem', 'detalhe', 'luz', 'anime', 'aquarela'])}_v${i + 1}.safetensors`, between(18, 420) * MB);
D('ComfyUI\\models\\clip\\t5xxl_fp16.safetensors', 9.12 * GB);
D('ComfyUI\\models\\clip\\clip_l.safetensors', 235 * MB);
D('ComfyUI\\models\\vae\\ae.safetensors', 320 * MB);
D('ComfyUI\\models\\upscale_models\\4x-UltraSharp.pth', 64 * MB);
D('ComfyUI\\models\\controlnet\\controlnet-union-sdxl.safetensors', 2.5 * GB);
for (let i = 0; i < 320; i++) D(`ComfyUI\\output\\ComfyUI_${pad(i + 1, 5)}_.png`, between(1.2, 3.4) * MB, { daysAgo: between(1, 200) });
for (let i = 0; i < 90; i++) D(`ComfyUI\\custom_nodes\\${pick(['comfyui-manager', 'was-node-suite', 'comfyui-impact-pack'])}\\${pick(['nodes', 'utils', 'loader', 'sampler'])}_${i}.py`, between(2, 90) * KB);
const ollama = [['llama3.1:8b', 4.92], ['qwen2.5:14b', 9.0], ['deepseek-r1:32b', 19.85], ['gemma2:27b', 15.6], ['mistral-nemo:12b', 7.07], ['nomic-embed-text', 0.27]];
for (const [n, s] of ollama) {
  D(`${U}\\.ollama\\models\\blobs\\sha256-${hexId(n)}`, s * GB, { daysAgo: between(20, 300) });
  D(`${U}\\.ollama\\models\\manifests\\registry.ollama.ai\\library\\${n.replace(':', '\\')}`, 860);
}
const hf = [['models--meta-llama--Llama-3.1-8B-Instruct', 16.07, 4], ['models--black-forest-labs--FLUX.1-schnell', 23.8, 3], ['models--openai--whisper-large-v3', 3.09, 1]];
for (const [n, s, parts] of hf) {
  split(s * GB, parts, 0.1).forEach((sz, i) => D(`${U}\\.cache\\huggingface\\hub\\${n}\\blobs\\${hexId(n + i)}`, sz));
}
D(`${U}\\.lmstudio\\models\\lmstudio-community\\Qwen2.5-14B-Instruct-GGUF\\Qwen2.5-14B-Instruct-Q4_K_M.gguf`, 8.37 * GB);
D(`${U}\\.lmstudio\\models\\lmstudio-community\\Meta-Llama-3.1-8B-Instruct-GGUF\\Meta-Llama-3.1-8B-Instruct-Q8_0.gguf`, 7.95 * GB);

// Projetos (desenvolvimento)
const pkgs = ['react', 'react-dom', 'next', 'typescript', '@babel\\core', '@babel\\parser', 'esbuild', 'lodash', 'zod', 'tailwindcss', 'postcss', 'eslint', 'prettier', 'vite', 'rollup', 'date-fns', 'axios', 'framer-motion', '@types\\node', '@types\\react', 'webpack', 'terser', 'sharp', 'prisma', '@prisma\\client', 'jest', 'vitest', 'chart.js', 'three', 'socket.io'];
function nodeModules(base, count) {
  for (let i = 0; i < count; i++) {
    const p = pkgs[i % pkgs.length];
    const sub = i < pkgs.length ? '' : `\\dist\\chunk-${i}`;
    D(`${base}\\node_modules\\${p}${sub}\\index.js`, between(1, 180) * KB);
    D(`${base}\\node_modules\\${p}${sub}\\index.d.ts`, between(0.5, 40) * KB);
    if (i < pkgs.length) {
      D(`${base}\\node_modules\\${p}\\package.json`, between(0.8, 6) * KB);
      D(`${base}\\node_modules\\${p}\\README.md`, between(2, 30) * KB);
      D(`${base}\\node_modules\\${p}\\LICENSE`, 1.1 * KB);
    }
  }
}
nodeModules('Projetos\\loja-online', 900);
D('Projetos\\loja-online\\node_modules\\@next\\swc-win32-x64-msvc\\next-swc.win32-x64-msvc.node', 131 * MB);
D('Projetos\\loja-online\\node_modules\\@esbuild\\win32-x64\\esbuild.exe', 10.2 * MB);
D('Projetos\\loja-online\\node_modules\\sharp\\vendor\\libvips-cpp.dll', 19 * MB);
for (let i = 0; i < 160; i++) D(`Projetos\\loja-online\\.next\\cache\\webpack\\client-development\\${i}.pack`, between(0.5, 22) * MB);
for (let i = 0; i < 120; i++) D(`Projetos\\loja-online\\src\\${pick(['components', 'pages', 'lib', 'hooks', 'styles'])}\\arquivo${i}.${pick(['tsx', 'ts', 'css'])}`, between(1, 14) * KB);
nodeModules('Projetos\\app-financas', 700);
D('Projetos\\app-financas\\android\\app\\build\\outputs\\apk\\debug\\app-debug.apk', 148 * MB);
for (let i = 0; i < 60; i++) D(`Projetos\\app-financas\\android\\.gradle\\8.10\\executionHistory\\part-${i}.bin`, between(1, 24) * MB);
const torch = [['torch_cuda.dll', 1.21 * GB], ['cudnn_engines_precompiled64_9.dll', 586 * MB], ['cublasLt64_12.dll', 522 * MB], ['torch_cpu.dll', 248 * MB], ['cusparse64_12.dll', 271 * MB], ['cufft64_11.dll', 285 * MB], ['dnnl.lib', 640 * MB]];
for (const [n, s] of torch) D(`Projetos\\pesquisa-ml\\.venv\\Lib\\site-packages\\torch\\lib\\${n}`, s);
for (let i = 0; i < 140; i++) D(`Projetos\\pesquisa-ml\\.venv\\Lib\\site-packages\\${pick(['numpy', 'pandas', 'scipy', 'transformers', 'sklearn'])}\\mod_${i}.py`, between(2, 160) * KB);
for (let i = 0; i < 6; i++) D(`Projetos\\pesquisa-ml\\dados\\amostra_${2020 + i}.csv`, between(0.4, 2.8) * GB, { daysAgo: between(200, 500) });
for (let i = 0; i < 5; i++) D(`Projetos\\pesquisa-ml\\checkpoints\\epoca_${pad((i + 1) * 10, 3)}.pt`, 1.37 * GB, { daysAgo: between(150, 300) });
D('Projetos\\pesquisa-ml\\.git\\objects\\pack\\pack-3f9a.pack', 2.2 * GB);
for (let i = 0; i < 40; i++) D(`Projetos\\pesquisa-ml\\notebooks\\analise_${i}.ipynb`, between(0.1, 18) * MB);

// Programas (pasta do usuário)
const progs = [
  ['AppData\\Local\\Programs\\Microsoft VS Code', 'Code.exe', 186 * MB, 460 * MB],
  ['AppData\\Local\\Programs\\Obsidian', 'Obsidian.exe', 172 * MB, 410 * MB],
  ['AppData\\Local\\Programs\\LM Studio', 'LM Studio.exe', 181 * MB, 1.34 * GB],
  ['AppData\\Local\\Programs\\Ollama', 'ollama.exe', 31 * MB, 2.1 * GB],
  ['AppData\\Local\\Programs\\Notion', 'Notion.exe', 165 * MB, 380 * MB],
  ['AppData\\Local\\Programs\\Python\\Python312', 'python.exe', 0.1 * MB, 410 * MB],
  ['AppData\\Local\\Discord\\app-1.0.9170', 'Discord.exe', 152 * MB, 520 * MB],
  ['AppData\\Local\\Figma\\app-124.6.5', 'Figma.exe', 158 * MB, 430 * MB],
  ['AppData\\Roaming\\Spotify', 'Spotify.exe', 31 * MB, 390 * MB],
  ['AppData\\Roaming\\Telegram Desktop', 'Telegram.exe', 152 * MB, 170 * MB],
  ['AppData\\Roaming\\Zoom\\bin', 'Zoom.exe', 0.4 * MB, 310 * MB],
];
for (const [dir, exe, exeSize, total] of progs) {
  D(`${U}\\${dir}\\${exe}`, exeSize);
  const rest = Math.max(0, total - exeSize);
  split(rest, 30).forEach((s, i) => D(`${U}\\${dir}\\${i < 18 ? `lib${i}.dll` : `resources\\pacote${i}.${pick(['pak', 'asar', 'dat'])}`}`, s));
}

// Temporários e cache
for (let i = 0; i < 180; i++) D(`${U}\\AppData\\Local\\Temp\\${pick(['tmp', 'wct', 'ns'])}${hexId(i).slice(0, 6).toUpperCase()}.tmp`, i < 6 ? between(0.6, 2.4) * GB : between(0.01, 40) * MB, { daysAgo: between(1, 400) });
for (let i = 0; i < 6; i++) D(`${U}\\AppData\\Local\\Temp\\{${hexId('g' + i).slice(0, 8)}-${hexId('h' + i).slice(0, 4)}}\\setup_${i}.exe`, between(80, 900) * MB, { daysAgo: between(30, 600) });
for (let i = 0; i < 420; i++) D(`${U}\\AppData\\Local\\Google\\Chrome\\User Data\\Default\\Cache\\Cache_Data\\f_${hexId('c' + i).slice(0, 6)}`, between(0.01, 6) * MB, { daysAgo: between(0, 60) });
for (let i = 0; i < 70; i++) D(`${U}\\AppData\\Local\\NVIDIA\\DXCache\\${hexId('n' + i).slice(0, 16)}.nvph`, between(5, 90) * MB);
for (let i = 0; i < 9; i++) D(`${U}\\AppData\\Local\\CrashDumps\\${pick(['Resolve.exe', 'Blender.exe', 'Code.exe'])}.${1000 + i * 37}.dmp`, between(120, 900) * MB, { daysAgo: between(10, 300) });
for (let i = 0; i < 240; i++) D(`${U}\\AppData\\Local\\pip\\cache\\http-v2\\${hexId('p' + i).slice(0, 2)}\\${hexId('q' + i).slice(0, 24)}`, between(0.1, 60) * MB);
for (let i = 0; i < 260; i++) D(`${U}\\AppData\\Local\\npm-cache\\_cacache\\content-v2\\sha512\\${hexId('m' + i).slice(0, 2)}\\${hexId('k' + i).slice(0, 30)}`, between(0.01, 12) * MB);

// Lixeira
const SID = 'S-1-5-21-3615290871-2810452356-1847503521-1001';
const binItems = [['mp4', 3.4 * GB], ['zip', 2.1 * GB], ['mkv', 1.6 * GB], ['psd', 640 * MB], ['iso', 1.2 * GB], ['jpg', 4.2 * MB], ['pdf', 1.1 * MB]];
binItems.forEach(([ext, s], i) => {
  const id = hexId('r' + i).slice(0, 6).toUpperCase();
  D(`$Recycle.Bin\\${SID}\\$R${id}.${ext}`, s, { daysAgo: between(3, 60) });
  D(`$Recycle.Bin\\${SID}\\$I${id}.${ext}`, 544);
});

D('Instaladores e drivers\\NVIDIA\\566.36-desktop-win10-win11-64bit.exe', 690 * MB, { daysAgo: 70 });
D('Instaladores e drivers\\chipset_amd_6.10.17.152.exe', 54 * MB, { daysAgo: 420 });

// ------------------------------------------------------------------ disco E: (jogos e backups)

const engineFiles = ['UnityPlayer.dll', 'GameAssembly.dll', 'steam_api64.dll', 'bink2w64.dll', 'D3D12Core.dll', 'amd_fidelityfx_dx12.dll', 'nvngx_dlss.dll', 'sl.interposer.dll', 'PhysX3_x64.dll', 'xinput1_3.dll'];
for (const g of GAMES) {
  const base = g.dir.slice(3); // sem "E:\"
  const exe = `${g.name.replace(/[^\w]+/g, '')}.exe`;
  let used = 0;
  const put = (rel, size) => {
    E(`${base}\\${rel}`, size, { daysAgo: (NOW - Date.parse(g.installDate)) / DAY });
    used += size;
  };
  put(exe, between(60, 240) * MB);
  for (const f of engineFiles) put(`Engine\\Binaries\\Win64\\${f}`, between(0.4, 48) * MB);
  for (let i = 0; i < 30; i++) put(`Config\\${pick(['Engine', 'Game', 'Input', 'Scalability'])}${i}.ini`, between(0.5, 12) * KB);
  for (let i = 0; i < 8; i++) put(`Content\\Movies\\cinematic_${pad(i + 1)}.bk2`, between(90, 900) * MB);
  const paks = 6 + Math.floor(rand() * 7);
  split(g.size - used, paks).forEach((s, i) => E(`${base}\\Content\\Paks\\pakchunk${i}-Windows.pak`, s, { daysAgo: (NOW - Date.parse(g.installDate)) / DAY }));
}
for (let i = 0; i < 40; i++) E(`SteamLibrary\\steamapps\\shadercache\\${1200000 + i * 731}\\fozpipelinesv6\\steamapp_pipeline_cache.foz`, between(10, 140) * MB);
E('SteamLibrary\\steamapps\\libraryfolders.vdf', 1.2 * KB);

for (let i = 0; i < 34; i++) E(`Gravações\\Horizonte Rubro\\Horizonte Rubro 2026.${pad(1 + (i % 11))}.${pad(1 + (i % 27))} - ${pad(20 + (i % 4))}.${pad(i % 60)}.${pad((i * 7) % 60)}.DVR.mp4`, between(0.3, 2.2) * GB, { daysAgo: between(5, 330) });
E('Backups\\celular-2023.zip', 23.6 * GB, { daysAgo: 1050 });
E('Backups\\Notebook antigo\\Documentos.7z', 31.2 * GB, { daysAgo: 1240 });
E('Backups\\Notebook antigo\\Fotos.7z', 28.4 * GB, { daysAgo: 1240 });
E('Backups\\ISOs\\ubuntu-24.04.1-desktop-amd64.iso', 5.74 * GB, { daysAgo: 400, key: 'dup:ubuntu' });
E('Backups\\ISOs\\debian-12.8.0-amd64-DVD-1.iso', 3.72 * GB, { daysAgo: 600 });
E('Backups\\fotos-casamento-primo.zip', 4.8 * GB, { daysAgo: 600, key: 'dup:casamento' });
E('Backups\\Viagem Chile 2024 - edição final.mp4', 2.6 * GB, { daysAgo: 530, key: 'dup:chile' });
for (let i = 0; i < 260; i++) E(`Backups\\Fotos 2019-2022\\IMG_${2019 + (i % 4)}${pad(1 + (i % 12))}${pad(1 + (i % 28))}_${pad(i, 4)}.jpg`, between(1.5, 5) * MB, { daysAgo: between(1200, 2400) });

// ------------------------------------------------------------------ gravação

function header(key, size) {
  const n = Math.min(size, 4096);
  const buf = Buffer.alloc(n);
  let off = 0;
  let i = 0;
  while (off < n) {
    const block = crypto.createHash('sha256').update(`${key}#${i++}`).digest();
    off += block.copy(buf, off);
  }
  return buf;
}

function writeAll() {
  fs.rmSync(path.join(OUT, 'D'), { recursive: true, force: true });
  fs.rmSync(path.join(OUT, 'E'), { recursive: true, force: true });
  const made = new Set();
  let sparse = 0;
  let logical = 0;
  for (const f of files) {
    const full = path.join(OUT, f.drive, f.rel);
    const dir = path.dirname(full);
    if (!made.has(dir)) {
      fs.mkdirSync(dir, { recursive: true });
      made.add(dir);
    }
    const head = header(f.key, f.size);
    if (f.size > 256 * KB) {
      writeSparse(full, f.size, head);
      sparse++;
    } else {
      const buf = Buffer.alloc(f.size);
      head.copy(buf);
      fs.writeFileSync(full, buf);
    }
    const t = new Date(f.mtime);
    fs.utimesSync(full, t, t);
    logical += f.size;
  }
  return { sparse, logical };
}

function dirTotal(drive, relDir) {
  const prefix = relDir.toLowerCase() + '\\';
  return files.filter((f) => f.drive === drive && f.rel.toLowerCase().startsWith(prefix)).reduce((a, f) => a + f.size, 0);
}
const driveTotal = (drive) => files.filter((f) => f.drive === drive).reduce((a, f) => a + f.size, 0);

// ------------------------------------------------------------------ inventário

function inventoryItems() {
  const items = [];
  const app = (name, publisher, version, location, size, installDate, extra = {}) =>
    items.push({
      id: `demo:${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      name, publisher, version, location, installDate,
      size: Math.round(size), sizeSource: 'measured',
      system: false, kind: 'app', platform: 'win32', source: 'registry',
      uninstall: { type: 'demo' },
      ...extra,
    });
  const user = (rel) => ({ location: `${HOME}\\${rel}`, size: dirTotal('D', `${U}\\${rel}`) });
  const userApp = (name, publisher, version, rel, date, extra) => {
    const u = user(rel);
    app(name, publisher, version, u.location, u.size, date, extra);
  };

  userApp('Visual Studio Code', 'Microsoft Corporation', '1.95.3', 'AppData\\Local\\Programs\\Microsoft VS Code', '2026-11-20');
  userApp('Obsidian', 'Obsidian', '1.7.7', 'AppData\\Local\\Programs\\Obsidian', '2026-09-02');
  userApp('LM Studio', 'Element Labs', '0.3.5', 'AppData\\Local\\Programs\\LM Studio', '2026-09-11');
  userApp('Ollama', 'Ollama', '0.4.7', 'AppData\\Local\\Programs\\Ollama', '2026-08-19');
  userApp('Notion', 'Notion Labs, Inc.', '4.2.0', 'AppData\\Local\\Programs\\Notion', '2026-03-14');
  userApp('Python 3.12.7 (64-bit)', 'Python Software Foundation', '3.12.7', 'AppData\\Local\\Programs\\Python\\Python312', '2026-09-26');
  userApp('Discord', 'Discord Inc.', '1.0.9170', 'AppData\\Local\\Discord', '2025-05-02');
  userApp('Figma', 'Figma, Inc.', '124.6.5', 'AppData\\Local\\Figma', '2026-02-10');
  userApp('Spotify', 'Spotify AB', '1.2.52', 'AppData\\Roaming\\Spotify', '2024-11-30');
  userApp('Telegram Desktop', 'Telegram FZ-LLC', '5.8.3', 'AppData\\Roaming\\Telegram Desktop', '2025-07-21');
  userApp('Zoom Workplace', 'Zoom Video Communications, Inc.', '6.2.11', 'AppData\\Roaming\\Zoom', '2025-01-08');

  const pf = 'C:\\Program Files';
  const pf86 = 'C:\\Program Files (x86)';
  app('Adobe Premiere Pro 2025', 'Adobe Inc.', '25.0', `${pf}\\Adobe\\Adobe Premiere Pro 2025`, 9.4 * GB, '2026-04-03');
  app('Adobe After Effects 2025', 'Adobe Inc.', '25.0', `${pf}\\Adobe\\Adobe After Effects 2025`, 6.1 * GB, '2026-04-03');
  app('Adobe Photoshop 2025', 'Adobe Inc.', '26.1', `${pf}\\Adobe\\Adobe Photoshop 2025`, 5.8 * GB, '2026-04-02');
  app('DaVinci Resolve', 'Blackmagic Design', '19.1', `${pf}\\Blackmagic Design\\DaVinci Resolve`, 4.6 * GB, '2026-06-17');
  app('Microsoft 365 - pt-br', 'Microsoft Corporation', '16.0.18129', `${pf}\\Microsoft Office`, 4.3 * GB, '2025-02-21');
  app('Docker Desktop', 'Docker Inc.', '4.36.0', `${pf}\\Docker\\Docker`, 3.2 * GB, '2026-02-12');
  app('Steam', 'Valve Corporation', '2.10.91.91', `${pf86}\\Steam`, 1.9 * GB, '2023-08-30');
  app('Epic Games Launcher', 'Epic Games, Inc.', '1.3.128', `${pf86}\\Epic Games\\Launcher`, 1.4 * GB, '2024-01-15');
  app('NVIDIA App', 'NVIDIA Corporation', '11.0.1', `${pf}\\NVIDIA Corporation\\NVIDIA app`, 1.2 * GB, '2026-10-30');
  app('Blender 4.2', 'Blender Foundation', '4.2.3', `${pf}\\Blender Foundation\\Blender 4.2`, 1.1 * GB, '2026-07-01');
  app('EA app', 'Electronic Arts', '13.408', `${pf}\\Electronic Arts\\EA Desktop`, 0.94 * GB, '2025-09-05');
  app('Logitech G HUB', 'Logitech', '2024.9', `${pf}\\LGHUB`, 0.88 * GB, '2024-12-20');
  app('Ubisoft Connect', 'Ubisoft', '158.0', `${pf86}\\Ubisoft\\Ubisoft Game Launcher`, 0.71 * GB, '2024-10-18');
  app('Battle.net', 'Blizzard Entertainment', '2.39', `${pf86}\\Battle.net`, 0.63 * GB, '2023-12-11');
  app('Google Chrome', 'Google LLC', '131.0.6778.86', `${pf}\\Google\\Chrome\\Application`, 0.62 * GB, '2023-05-04');
  app('Krita (x64)', 'Krita Foundation', '5.2.6', `${pf}\\Krita (x64)`, 0.6 * GB, '2025-03-09');
  app('OBS Studio', 'OBS Project', '31.0.0', `${pf}\\obs-studio`, 0.58 * GB, '2026-10-11');
  app('GIMP 2.10.38', 'The GIMP Team', '2.10.38', `${pf}\\GIMP 2`, 0.42 * GB, '2024-06-02');
  app('Git', 'The Git Development Community', '2.47.0', `${pf}\\Git`, 0.35 * GB, '2025-10-28');
  app('VLC media player', 'VideoLAN', '3.0.21', `${pf}\\VideoLAN\\VLC`, 0.17 * GB, '2023-05-04');
  app('Node.js', 'Node.js Foundation', '22.11.0', `${pf}\\nodejs`, 0.11 * GB, '2026-10-26');
  app('qBittorrent', 'The qBittorrent project', '5.0.2', `${pf}\\qBittorrent`, 0.1 * GB, '2024-02-17');
  app('Audacity 3.7', 'Audacity Team', '3.7.0', `${pf}\\Audacity`, 0.09 * GB, '2025-11-12');
  app('HandBrake', 'HandBrake Team', '1.9.0', `${pf}\\HandBrake`, 0.07 * GB, '2025-08-08');
  app('7-Zip 24.08 (x64)', 'Igor Pavlov', '24.08', `${pf}\\7-Zip`, 5.8 * MB, '2023-05-04');
  const store = { platform: 'store', source: 'store' };
  app('WhatsApp', 'WhatsApp Inc.', '2.2447.4.0', `${pf}\\WindowsApps\\5319275A.WhatsAppDesktop_2.2447.4.0_x64__cv1g1gvanyjgm`, 0.48 * GB, '2026-11-28', store);
  app('Microsoft Teams', 'Microsoft Corporation', '24295.605', `${pf}\\WindowsApps\\MSTeams_24295.605.3225.8804_x64__8wekyb3d8bbwe`, 0.41 * GB, '2026-11-02', store);
  app('Clipchamp', 'Microsoft Corp.', '3.1.11', `${pf}\\WindowsApps\\Clipchamp.Clipchamp_3.1.11_neutral__yxz26nhyzhsrt`, 0.25 * GB, '2025-04-19', store);
  const sys = { system: true, uninstall: null };
  app('Microsoft Visual C++ 2015-2022 Redistributable (x64)', 'Microsoft Corporation', '14.42.34433', '', 21 * MB, '2026-11-05', sys);
  app('Microsoft Edge WebView2 Runtime', 'Microsoft Corporation', '131.0.2903.70', `${pf86}\\Microsoft\\EdgeWebView\\Application`, 0.6 * GB, '2026-12-01', sys);
  app('Microsoft .NET Runtime - 8.0.11 (x64)', 'Microsoft Corporation', '8.0.11', '', 72 * MB, '2026-11-13', sys);
  app('Microsoft Update Health Tools', 'Microsoft Corporation', '5.72.0', '', 1 * MB, '2025-06-20', sys);

  for (const g of GAMES) {
    items.push({
      id: g.id, name: g.name, publisher: g.publisher, version: '',
      installDate: g.installDate, location: g.dir, size: Math.round(g.size),
      sizeSource: g.platform === 'steam' ? 'steam' : g.platform === 'epic' ? 'epic' : 'measured',
      system: false, kind: 'game', platform: g.platform, source: g.source,
      uninstall: { type: g.platform === 'steam' ? 'url' : 'launcher', url: 'about:blank', hint: '' },
      image: path.join(OUT, 'art', `${g.id.split(':')[1]}.png`),
    });
  }
  return items;
}

// ------------------------------------------------------------------ main

const t0 = Date.now();
fs.mkdirSync(path.join(OUT, 'art'), { recursive: true });
for (const g of GAMES) fs.writeFileSync(path.join(OUT, 'art', `${g.id.split(':')[1]}.png`), renderCover(g.cover));
const { sparse, logical } = writeAll();

const TB = 1024 * GB;
const dUsed = driveTotal('D') * 1.035;
const eUsed = driveTotal('E') * 1.01;
const demo = {
  home: HOME,
  drives: [
    { id: 'C:', root: 'C:\\', label: 'Windows', size: 476.9 * GB, free: 188.4 * GB, used: 288.5 * GB, removable: false, fs: 'NTFS' },
    { id: 'D:', root: 'D:\\', label: 'Dados', size: 1.82 * TB, free: 1.82 * TB - dUsed, used: dUsed, removable: false, fs: 'NTFS' },
    { id: 'E:', root: 'E:\\', label: 'Jogos', size: 931.5 * GB, free: 931.5 * GB - eUsed, used: eUsed, removable: false, fs: 'NTFS' },
  ].map((d) => ({ ...d, size: Math.round(d.size), free: Math.round(d.free), used: Math.round(d.used) })),
  items: inventoryItems(),
};
fs.writeFileSync(path.join(OUT, 'demo.json'), JSON.stringify(demo, null, 2));
console.log(`${files.length} arquivos (${sparse} esparsos), ${(logical / GB).toFixed(1)} GB lógicos, ${demo.items.length} itens no inventário, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
console.log(`pastas: ${path.join(OUT, 'D')}  e  ${path.join(OUT, 'E')}`);
