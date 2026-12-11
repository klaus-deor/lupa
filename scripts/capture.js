'use strict';

// Abre o Lupa e salva uma captura de cada tela em artifacts/captures.
// Uso: npm run capture [-- <pasta para escanear>]

const { spawn } = require('child_process');
const path = require('path');

const root = path.join(__dirname, '..');
const electron = require('electron');
const scan = process.argv[2] || '';

const child = spawn(electron, ['.'], {
  cwd: root,
  stdio: 'inherit',
  env: {
    ...process.env,
    LUPA_CAPTURE_DIR: path.join(root, 'artifacts', 'captures'),
    LUPA_CAPTURE_SCAN: scan,
  },
});
child.on('exit', (code) => process.exit(code || 0));
