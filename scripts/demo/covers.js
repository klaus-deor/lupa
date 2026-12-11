'use strict';

// Capas procedurais para os jogos fictícios do modo demonstração.
// Cada cena é céu em gradiente + astro + camadas de silhueta (morros, picos, pinheiros,
// cidade, dunas, mar), renderizada com superamostragem.

const { encodePng } = require('../lib/png');

const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const mix = (a, b, t) => a + (b - a) * t;
const mixc = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const smooth = (e0, e1, x) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const fract = (x) => x - Math.floor(x);

function hash1(n) {
  return fract(Math.sin(n * 127.1 + 311.7) * 43758.5453);
}
function hash2(x, y) {
  return fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453);
}
function noise1(x) {
  const i = Math.floor(x);
  const f = x - i;
  return mix(hash1(i), hash1(i + 1), f * f * (3 - 2 * f));
}
function fbm1(x, oct = 4) {
  let s = 0;
  let a = 0.5;
  let n = 0;
  for (let o = 0; o < oct; o++) {
    s += a * noise1(x);
    n += a;
    x *= 2.03;
    a *= 0.5;
  }
  return s / n;
}
function noise2(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  return mix(mix(hash2(ix, iy), hash2(ix + 1, iy), ux), mix(hash2(ix, iy + 1), hash2(ix + 1, iy + 1), ux), uy);
}
function fbm2(x, y, oct = 5) {
  let s = 0;
  let a = 0.5;
  let n = 0;
  for (let o = 0; o < oct; o++) {
    s += a * noise2(x, y);
    n += a;
    x *= 2.01;
    y *= 2.01;
    a *= 0.5;
  }
  return s / n;
}
const tri = (x) => 1 - Math.abs(fract(x) * 2 - 1);

/** Altura (y, 0 = topo) da silhueta de uma camada na posição u. */
function ridge(layer, u) {
  const { type, base, amp, freq, seed = 0 } = layer;
  switch (type) {
    case 'peaks': {
      let h = 0;
      let a = 1;
      let f = freq;
      for (let k = 0; k < 4; k++) {
        h += a * Math.pow(tri(u * f + hash1(seed + k) * 7), 1.6);
        a *= 0.45;
        f *= 2.1;
      }
      return base - amp * (h / 1.8);
    }
    case 'pines': {
      const x = u * freq + seed;
      let top = base - amp * 0.25 * fbm1(u * 3 + seed);
      for (const off of [-1, 0, 1]) {
        const cell = Math.floor(x) + off;
        const cx = cell + 0.3 + hash1(cell + seed) * 0.4;
        const h = amp * (0.55 + 0.45 * hash1(cell * 3.7 + seed));
        const w = 0.42 + 0.2 * hash1(cell * 1.3);
        const d = Math.abs(x - cx) / w;
        if (d < 1) {
          // pinheiro em "degraus"
          const jag = 0.12 * tri((1 - d) * 3.5);
          top = Math.min(top, base - h * (1 - d) + jag * h * 0.35);
        }
      }
      return top;
    }
    case 'city': {
      const x = u * freq + seed;
      const cell = Math.floor(x);
      const r = hash1(cell);
      const h = amp * (0.25 + 0.75 * r * r);
      const inset = fract(x) < 0.06 || fract(x) > 0.94;
      return inset ? base - h * 0.4 : base - h;
    }
    case 'dunes':
      return base - amp * (0.5 + 0.5 * Math.sin(u * freq + seed + 0.9 * Math.sin(u * freq * 0.37 + seed)));
    case 'sea':
      return base;
    default:
      return base - amp * fbm1(u * freq + seed);
  }
}

function makeScene(spec, W, H) {
  const A = W / H;
  const sky = spec.sky.map(hex);
  const orb = spec.orb ? { ...spec.orb, c1: hex(spec.orb.c1), c2: hex(spec.orb.c2 || spec.orb.c1), glowC: hex(spec.orb.glow || spec.orb.c2 || spec.orb.c1) } : null;
  const layers = (spec.layers || []).map((l) => ({ ...l, c: hex(l.color), c2: l.color2 ? hex(l.color2) : null, win: l.windows ? hex(l.windows) : null }));
  const aurora = spec.aurora ? spec.aurora.map(hex) : null;
  const nebula = spec.nebula ? spec.nebula.map(hex) : null;
  const grid = spec.grid ? hex(spec.grid) : null;
  const fog = spec.fog ? hex(spec.fog) : null;

  return (u, v) => {
    // céu
    let c = sky.length === 3 ? (v < 0.5 ? mixc(sky[0], sky[1], smooth(0, 0.5, v)) : mixc(sky[1], sky[2], smooth(0.5, 1, v))) : mixc(sky[0], sky[1], smooth(0, 1, v));

    if (nebula) {
      const n = fbm2(u * 3 * A, v * 3);
      const m = fbm2(u * 2 * A + 9, v * 2 + 4);
      c = mixc(c, nebula[0], smooth(0.5, 0.85, n) * 0.55);
      c = mixc(c, nebula[1], smooth(0.55, 0.9, m) * 0.45);
    }

    if (spec.stars) {
      const gx = Math.floor(u * W * 0.5);
      const gy = Math.floor(v * H * 0.5);
      const r = hash2(gx, gy);
      if (r > 0.985) c = mixc(c, [255, 255, 255], (r - 0.985) / 0.015 * (1 - v));
    }

    if (aurora) {
      for (let k = 0; k < 2; k++) {
        const center = 0.22 + k * 0.12 + 0.08 * Math.sin(u * 5 + k * 2) + 0.05 * fbm1(u * 8 + k * 5);
        const d = (v - center) / 0.09;
        const a = Math.exp(-d * d) * (0.35 + 0.45 * fbm1(u * 14 + k * 3)) * (0.7 - k * 0.2);
        c = mixc(c, aurora[k % aurora.length], clamp01(a));
      }
    }

    if (orb) {
      const dx = (u - orb.x) * A;
      const dy = v - orb.y;
      const d = Math.hypot(dx, dy);
      if (d > orb.r) c = mixc(c, orb.glowC, 0.45 * Math.pow(Math.max(0, 1 - (d - orb.r) / (orb.r * 1.6)), 2));
      if (d <= orb.r) {
        const t = clamp01((v - (orb.y - orb.r)) / (2 * orb.r));
        let oc = mixc(orb.c1, orb.c2, t);
        if (orb.shade) {
          // esfera iluminada de cima/esquerda
          const nz = Math.sqrt(Math.max(0, 1 - (d / orb.r) ** 2));
          const light = clamp01((-dx / orb.r) * 0.5 + (-dy / orb.r) * 0.45 + nz * 0.6);
          oc = mixc(mixc(orb.c2, [8, 10, 20], 0.6), orb.c1, light);
          oc = mixc(oc, orb.c2, smooth(0.4, 0.8, fbm2(dx * 6, dy * 18)) * 0.35);
        }
        const striped = orb.stripes && dy > 0 && fract(dy * 32) < (dy / orb.r) * 0.75;
        if (!striped) c = oc;
      }
      if (orb.ring) {
        // anel inclinado (elipse), desenhado por cima apenas na metade da frente
        const rx = dx / (orb.r * 2.1);
        const ry = (dy + dx * 0.18) / (orb.r * 0.42);
        const e = Math.hypot(rx, ry);
        const front = dy + dx * 0.18 > 0 || d > orb.r;
        if (front && e > 0.72 && e < 1) c = mixc(c, orb.glowC, 0.75 * smooth(0.72, 0.8, e) * (1 - smooth(0.93, 1, e)));
      }
    }

    // camadas do fundo para a frente
    for (let i = 0; i < layers.length; i++) {
      const L = layers[i];
      const top = ridge(L, u);
      if (v < top) continue;
      if (L.type === 'sea') {
        let sc = mixc(L.c, L.c2 || L.c, smooth(top, 1, v));
        if (orb) {
          const width = orb.r * 1.2 * (0.4 + (v - top) * 2);
          const wave = fract(v * 70 + Math.sin(u * 40) * 0.3) < 0.45;
          if (Math.abs((u - orb.x) * A) < width && wave) sc = mixc(sc, orb.c2, 0.55 * (1 - (v - top) / (1 - top)));
        }
        c = sc;
      } else {
        let lc = L.c2 ? mixc(L.c, L.c2, smooth(top, Math.min(1, top + 0.45), v)) : L.c;
        if (L.type === 'dunes') {
          // lado iluminado das dunas
          const slope = (ridge(L, u + 0.002) - top) / 0.002;
          const k = Math.max(-1, Math.min(1, slope * 0.8));
          lc = k < 0 ? mixc(lc, [255, 236, 200], -k * 0.22) : mixc(lc, [40, 12, 4], k * 0.25);
        }
        if (L.type === 'city' && L.win) {
          const x = u * L.freq + (L.seed || 0);
          const wx = fract(x * 7);
          const wy = fract((v - top) * 70);
          if (wx > 0.3 && wx < 0.7 && wy > 0.35 && wy < 0.75 && hash2(Math.floor(x * 7), Math.floor((v - top) * 70)) > 0.62) lc = L.win;
        }
        c = lc;
      }
      if (fog && i < layers.length - 1) c = mixc(c, fog, 0.22 * (layers.length - 1 - i) / layers.length);
    }

    if (grid) {
      const hz = spec.gridFrom;
      if (v > hz) {
        const g = (v - hz) / (1 - hz);
        const z = 1 / (g + 0.04);
        // espessura constante na tela: converte ~0,5 px para unidades de z / x
        const zw = Math.min(0.45, (1.6 * 0.003 * z * z) / (1 - hz));
        const fz = fract(z * 1.6 - 0.2);
        const hl = Math.min(fz, 1 - fz) < zw;
        const fx = (u - 0.5) * A * z * 5;
        const xw = Math.min(0.45, 5 * A * z * 0.0018);
        const vl = Math.abs(fract(fx + 0.5) - 0.5) < xw;
        if (hl || vl) c = mixc(c, grid, 0.85 * smooth(0, 0.25, g));
      }
    }

    if (spec.vignette !== false) {
      const vx = (u - 0.5) * 1.6;
      const vy = (v - 0.5) * 1.4;
      c = mixc(c, [0, 0, 0], clamp01((vx * vx + vy * vy) * 0.35));
    }
    return c;
  };
}

function renderCoverRaw(spec, W = 460, H = 215, ss = 3) {
  const scene = makeScene(spec, W, H);
  const out = Buffer.alloc(W * H * 4);
  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const c = scene((px + (sx + 0.5) / ss) / W, (py + (sy + 0.5) / ss) / H);
          r += c[0];
          g += c[1];
          b += c[2];
        }
      }
      const n = ss * ss;
      const i = (py * W + px) * 4;
      out[i] = Math.round(r / n);
      out[i + 1] = Math.round(g / n);
      out[i + 2] = Math.round(b / n);
      out[i + 3] = 255;
    }
  }
  return out;
}

function renderCover(spec, W = 460, H = 215, ss = 3) {
  return encodePng(W, H, renderCoverRaw(spec, W, H, ss));
}

module.exports = { renderCover, renderCoverRaw };
