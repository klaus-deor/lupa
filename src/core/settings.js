'use strict';

// Preferências locais (pasta de dados do app). Nada sai do computador.

const fs = require('fs');
const path = require('path');

const DEFAULTS = {
  overrides: {}, // { [itemId]: 'app' | 'game' }
  lastRoots: [],
  showSystemApps: false,
};

class Settings {
  constructor(dir) {
    this.file = path.join(dir, 'settings.json');
    this.data = { ...DEFAULTS };
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      this.data = { ...DEFAULTS, ...raw, overrides: { ...(raw.overrides || {}) } };
    } catch {
      // primeira execução
    }
  }

  get(key) {
    return this.data[key];
  }

  set(key, value) {
    this.data[key] = value;
    this.save();
  }

  setOverride(id, kind) {
    if (kind === 'app' || kind === 'game') this.data.overrides[id] = kind;
    else delete this.data.overrides[id];
    this.save();
  }

  save() {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = this.file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
      fs.renameSync(tmp, this.file);
    } catch {
      // sem permissão de escrita: segue só em memória
    }
  }
}

module.exports = { Settings };
