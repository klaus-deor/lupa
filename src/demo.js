'use strict';

// Modo demonstração (LUPA_DEMO=<arquivo.json>): usa inventário e discos fictícios em vez dos
// do computador. Serve para gerar as capturas do README (veja scripts/demo). Nesse modo o
// Lupa não desinstala nem apaga nada e guarda as configurações numa pasta temporária.

const fs = require('fs');
const os = require('os');
const path = require('path');

function loadDemo(file) {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  return {
    home: data.home,
    drives: data.drives,
    userData: path.join(os.tmpdir(), 'lupa-demo'),
    inventory: () => ({ items: data.items.map((it) => ({ ...it })), errors: [], loadedAt: Date.now() }),
  };
}

module.exports = { loadDemo };
