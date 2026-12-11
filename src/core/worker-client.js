'use strict';

const path = require('path');
const { EventEmitter } = require('events');
const { Worker } = require('worker_threads');

// Dentro do pacote (.asar) o worker é carregado da cópia desempacotada.
function workerScriptPath() {
  return path.join(__dirname, 'scan-worker.js').replace(/app\.asar([\\/])/, 'app.asar.unpacked$1');
}

class WorkerClient extends EventEmitter {
  constructor(role) {
    super();
    this.role = role;
    this.stopBuffer = new SharedArrayBuffer(4);
    this.stop = new Int32Array(this.stopBuffer);
    this.pending = new Map();
    this.seq = 0;
    this.busy = 0;
    this._spawn();
  }

  _spawn() {
    this.worker = new Worker(workerScriptPath(), { workerData: { role: this.role, stopBuffer: this.stopBuffer } });
    this.worker.on('message', (msg) => {
      if (msg.event) {
        this.emit(msg.event, msg.data);
        return;
      }
      const p = this.pending.get(msg.id);
      if (!p) return;
      this.pending.delete(msg.id);
      this.busy--;
      if (msg.error) p.reject(new Error(msg.error));
      else p.resolve(msg.result);
    });
    this.worker.on('error', (err) => this._failAll(err));
    this.worker.on('exit', (code) => {
      this._failAll(new Error(`Worker encerrado (código ${code}).`));
      this.worker = null;
    });
  }

  _failAll(err) {
    for (const p of this.pending.values()) p.reject(err);
    this.pending.clear();
    this.busy = 0;
  }

  call(type, payload) {
    if (!this.worker) this._spawn();
    const id = ++this.seq;
    this.busy++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ id, type, payload });
    });
  }

  cancel() {
    Atomics.store(this.stop, 0, 1);
  }

  async terminate() {
    if (this.worker) await this.worker.terminate();
    this.worker = null;
  }
}

module.exports = { WorkerClient };
