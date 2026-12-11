'use strict';

// Desenha o ícone do Lupa (lupa sobre quadrado com gradiente) e grava assets/icon.png e assets/icon.ico.
// Sem dependências: rasterização com superamostragem + codificador PNG mínimo.

const fs = require('fs');
const path = require('path');
const { encodePng } = require('./lib/png');

// formas no espaço 0..1
function inRoundRect(x, y, x0, y0, x1, y1, r) {
  const cx = Math.max(x0 + r, Math.min(x, x1 - r));
  const cy = Math.max(y0 + r, Math.min(y, y1 - r));
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r && x >= x0 && x <= x1 && y >= y0 && y <= y1;
}

function distToSegment(x, y, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - (ax + t * dx), y - (ay + t * dy));
}

const LENS = { x: 0.43, y: 0.43, r: 0.215, w: 0.075 };
const BARS = [
  { x: 0.335, h: 0.1, c: [251, 191, 36] },
  { x: 0.41, h: 0.17, c: [244, 114, 182] },
  { x: 0.485, h: 0.13, c: [52, 211, 153] },
];

function sample(x, y) {
  // retorna [r,g,b,a] 0..1 (pré-composição simples, de baixo para cima)
  let col = [0, 0, 0, 0];
  const over = (c, a) => {
    const outA = a + col[3] * (1 - a);
    if (outA <= 0) return;
    col = [
      (c[0] * a + col[0] * col[3] * (1 - a)) / outA,
      (c[1] * a + col[1] * col[3] * (1 - a)) / outA,
      (c[2] * a + col[2] * col[3] * (1 - a)) / outA,
      outA,
    ];
  };
  if (inRoundRect(x, y, 0.04, 0.04, 0.96, 0.96, 0.22)) {
    const t = (x + y) / 2;
    const a = [91, 151, 255];
    const b = [125, 107, 255];
    over([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t].map((v) => v / 255), 1);
    // brilho no topo
    if (y < 0.5) over([1, 1, 1], 0.08 * (1 - y * 2));
  } else {
    return col;
  }
  const d = Math.hypot(x - LENS.x, y - LENS.y);
  if (d < LENS.r - LENS.w / 2) {
    over([0.06, 0.08, 0.16], 0.55);
    const base = LENS.y + 0.1;
    for (const bar of BARS) {
      if (x >= bar.x && x <= bar.x + 0.055 && y <= base && y >= base - bar.h) over(bar.c.map((v) => v / 255), 1);
    }
  }
  if (Math.abs(d - LENS.r) <= LENS.w / 2) over([1, 1, 1], 1);
  const hx = LENS.x + (LENS.r + LENS.w * 0.2) * Math.SQRT1_2;
  if (distToSegment(x, y, hx, hx, 0.79, 0.79) <= 0.062) over([1, 1, 1], 1);
  return col;
}

function render(size) {
  const ss = size <= 32 ? 6 : 4;
  const out = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const c = sample((px + (sx + 0.5) / ss) / size, (py + (sy + 0.5) / ss) / size);
          r += c[0] * c[3];
          g += c[1] * c[3];
          b += c[2] * c[3];
          a += c[3];
        }
      }
      const n = ss * ss;
      const i = (py * size + px) * 4;
      out[i] = a ? Math.round((r / a) * 255) : 0;
      out[i + 1] = a ? Math.round((g / a) * 255) : 0;
      out[i + 2] = a ? Math.round((b / a) * 255) : 0;
      out[i + 3] = Math.round((a / n) * 255);
    }
  }
  return out;
}

function buildIco(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  const entries = [];
  let offset = 6 + images.length * 16;
  for (const { size, png } of images) {
    const e = Buffer.alloc(16);
    e[0] = size >= 256 ? 0 : size;
    e[1] = size >= 256 ? 0 : size;
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(png.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += png.length;
    entries.push(e);
  }
  return Buffer.concat([header, ...entries, ...images.map((i) => i.png)]);
}

const assets = path.join(__dirname, '..', 'assets');
fs.mkdirSync(assets, { recursive: true });
const sizes = [16, 24, 32, 48, 64, 128, 256];
const images = sizes.map((size) => ({ size, png: encodePng(size, size, render(size)) }));
fs.writeFileSync(path.join(assets, 'icon.png'), images[images.length - 1].png);
fs.writeFileSync(path.join(assets, 'icon.ico'), buildIco(images));
console.log('assets/icon.png e assets/icon.ico gerados');
