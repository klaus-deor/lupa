'use strict';

// Gera as capturas do README com o computador de demonstração.
// Uso: npm run demo:screens [-- <pasta de saída>]   (padrão: artifacts/demo/screens)
//
// 1. monta o disco fictício (scripts/demo/build.js) se ainda não existir;
// 2. associa artifacts/demo/D e artifacts/demo/E às letras D: e E: com `subst`;
// 3. abre o Lupa em modo demonstração, escaneia D: e E: e fotografa cada tela;
// 4. desfaz o `subst`, mesmo se algo falhar.

const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', '..');
const demoDir = path.join(root, 'artifacts', 'demo');
const outDir = path.resolve(process.argv[2] || path.join(demoDir, 'screens'));
const LETTERS = { 'D:': path.join(demoDir, 'D'), 'E:': path.join(demoDir, 'E') };

function substList() {
  try {
    return execFileSync('subst', [], { encoding: 'utf8' });
  } catch {
    return '';
  }
}

function mount() {
  const current = substList().toLowerCase();
  for (const [letter, target] of Object.entries(LETTERS)) {
    if (current.includes(`${letter.toLowerCase()}\\: => ${target.toLowerCase()}`)) continue;
    if (fs.existsSync(letter + '\\')) throw new Error(`A letra ${letter} já está em uso neste computador. Libere-a ou edite LETTERS em scripts/demo/screens.js.`);
    execFileSync('subst', [letter, target]);
  }
}

function unmount() {
  const current = substList().toLowerCase();
  for (const [letter, target] of Object.entries(LETTERS)) {
    if (current.includes(`${letter.toLowerCase()}\\: => ${target.toLowerCase()}`)) {
      try {
        execFileSync('subst', [letter, '/d']);
      } catch {
        /* já removido */
      }
    }
  }
}

if (!fs.existsSync(path.join(demoDir, 'demo.json'))) {
  execFileSync(process.execPath, [path.join(__dirname, 'build.js')], { stdio: 'inherit' });
}

mount();
let code = 1;
const electron = require('electron');
const child = spawn(electron, ['.'], {
  cwd: root,
  stdio: 'inherit',
  env: {
    ...process.env,
    LUPA_DEMO: path.join(demoDir, 'demo.json'),
    LUPA_CAPTURE_DIR: outDir,
    LUPA_CAPTURE_SCAN: 'D:\\;E:\\',
    LUPA_CAPTURE_STEPS: path.join(__dirname, 'steps.json'),
    LUPA_CAPTURE_HIDE_TOASTS: '1',
  },
});
const finish = () => {
  unmount();
  process.exit(code);
};
child.on('exit', (c) => {
  code = c || 0;
  finish();
});
child.on('error', (err) => {
  console.error(err);
  finish();
});
process.on('SIGINT', () => child.kill());
