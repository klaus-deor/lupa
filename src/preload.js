'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const invoke = (channel) => (...args) => ipcRenderer.invoke(channel, ...args);

const EVENTS = new Set([
  'scan:progress', 'scan:state', 'dups:progress', 'trash:progress',
  'inventory:sizes', 'inventory:removed', 'inventory:measuring',
]);

contextBridge.exposeInMainWorld('lupa', {
  info: invoke('app:info'),
  drives: invoke('drives:list'),

  inventory: invoke('inventory:load'),
  art: invoke('inventory:art'),
  uninstall: invoke('inventory:uninstall'),
  setKind: invoke('inventory:setKind'),
  setSetting: invoke('settings:set'),

  scan: invoke('scan:start'),
  cancelScan: invoke('scan:cancel'),
  summary: invoke('files:summary'),
  query: invoke('files:query'),
  children: invoke('files:children'),
  extensions: invoke('files:extensions'),
  largest: invoke('files:largest'),
  topDirs: invoke('files:topDirs'),
  findDir: invoke('files:findDir'),

  duplicates: invoke('dups:find'),
  cancelDuplicates: invoke('dups:cancel'),

  check: invoke('fs:check'),
  trash: invoke('fs:trash'),
  show: invoke('shell:show'),
  open: invoke('shell:open'),
  system: invoke('shell:system'),
  copy: invoke('clipboard:write'),
  pickFolder: invoke('dialog:pickFolder'),

  on(event, cb) {
    if (!EVENTS.has(event)) throw new Error(`Evento desconhecido: ${event}`);
    const listener = (_e, data) => cb(data);
    ipcRenderer.on(event, listener);
    return () => ipcRenderer.removeListener(event, listener);
  },
});
