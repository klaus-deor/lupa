'use strict';

// Jogos fictícios do modo demonstração (nomes e capas inventados).

const GB = 1024 ** 3;

const GAMES = [
  {
    id: 'demo:horizonte-rubro',
    name: 'Horizonte Rubro',
    publisher: 'Estúdio Lumen',
    platform: 'steam',
    source: 'steam',
    dir: 'E:\\SteamLibrary\\steamapps\\common\\Horizonte Rubro',
    size: 112.4 * GB,
    installDate: '2025-08-14',
    cover: {
      sky: ['#12062e', '#5b1663', '#ff4f8b'],
      stars: true,
      orb: { x: 0.5, y: 0.5, r: 0.3, c1: '#ffe066', c2: '#ff3d7f', glow: '#ff5ea8', stripes: true },
      layers: [
        { type: 'peaks', base: 0.7, amp: 0.2, freq: 2.2, seed: 3, color: '#2a0c46', color2: '#3b1060' },
        { type: 'sea', base: 0.7, color: '#14052b', color2: '#090214' },
      ],
      grid: '#ff4fd8',
      gridFrom: 0.7,
    },
  },
  {
    id: 'demo:ecos-de-aurora',
    name: 'Ecos de Aurora',
    publisher: 'Fiorde Games',
    platform: 'epic',
    source: 'epic',
    dir: 'E:\\Epic Games\\EcosDeAurora',
    size: 86.7 * GB,
    installDate: '2025-11-02',
    cover: {
      sky: ['#020617', '#0b2a3f', '#134e4a'],
      stars: true,
      aurora: ['#34d399', '#22d3ee'],
      layers: [
        { type: 'peaks', base: 0.72, amp: 0.38, freq: 1.6, seed: 11, color: '#1e3a4c' },
        { type: 'peaks', base: 0.86, amp: 0.3, freq: 2.4, seed: 5, color: '#10283a' },
        { type: 'hills', base: 1.0, amp: 0.22, freq: 3, seed: 2, color: '#071624' },
      ],
      fog: '#5eead4',
    },
  },
  {
    id: 'demo:orbita-zero',
    name: 'Órbita Zero',
    publisher: 'Vetor Interativo',
    platform: 'steam',
    source: 'steam',
    dir: 'E:\\SteamLibrary\\steamapps\\common\\Orbita Zero',
    size: 64.9 * GB,
    installDate: '2024-03-21',
    cover: {
      sky: ['#030712', '#0b1026'],
      stars: true,
      nebula: ['#7c3aed', '#0ea5e9'],
      orb: { x: 0.64, y: 0.56, r: 0.34, c1: '#fdba74', c2: '#9a3412', glow: '#fcd34d', shade: true, ring: true },
      vignette: true,
    },
  },
  {
    id: 'demo:vale-dos-ventos',
    name: 'Vale dos Ventos',
    publisher: 'Casa Moinho',
    platform: 'gog',
    source: 'gog',
    dir: 'E:\\GOG Games\\Vale dos Ventos',
    size: 41.3 * GB,
    installDate: '2025-02-09',
    cover: {
      sky: ['#fde68a', '#fdba74', '#fb923c'],
      orb: { x: 0.3, y: 0.42, r: 0.16, c1: '#fff7ed', c2: '#fef3c7', glow: '#fffbeb' },
      layers: [
        { type: 'hills', base: 0.62, amp: 0.18, freq: 2, seed: 7, color: '#c2723a' },
        { type: 'pines', base: 0.82, amp: 0.4, freq: 11, seed: 1, color: '#7c4a2d' },
        { type: 'pines', base: 0.98, amp: 0.55, freq: 7, seed: 4, color: '#3f2a1d' },
        { type: 'pines', base: 1.1, amp: 0.7, freq: 4.5, seed: 9, color: '#1c130d' },
      ],
      fog: '#fed7aa',
    },
  },
  {
    id: 'demo:mare-alta',
    name: 'Maré Alta',
    publisher: 'Coral Labs',
    platform: 'xbox',
    source: 'store',
    dir: 'E:\\XboxGames\\Mare Alta',
    size: 27.6 * GB,
    installDate: '2025-06-30',
    cover: {
      sky: ['#1e1b4b', '#be185d', '#fb923c'],
      orb: { x: 0.5, y: 0.62, r: 0.2, c1: '#fef08a', c2: '#fb923c', glow: '#fdba74' },
      layers: [
        { type: 'hills', base: 0.64, amp: 0.1, freq: 3, seed: 21, color: '#3b0764' },
        { type: 'sea', base: 0.64, color: '#4c1d95', color2: '#1e1b4b' },
      ],
    },
  },
  {
    id: 'demo:dunas-de-sal',
    name: 'Dunas de Sal',
    publisher: 'Ateliê Miragem',
    platform: 'ubisoft',
    source: 'ubisoft',
    dir: 'E:\\Ubisoft\\Dunas de Sal',
    size: 58.2 * GB,
    installDate: '2024-10-18',
    cover: {
      sky: ['#0f766e', '#5eead4', '#fde68a'],
      orb: { x: 0.72, y: 0.3, r: 0.13, c1: '#fffbeb', c2: '#fef3c7', glow: '#fef9c3' },
      layers: [
        { type: 'dunes', base: 0.7, amp: 0.14, freq: 5, seed: 1, color: '#f59e0b', color2: '#d97706' },
        { type: 'dunes', base: 0.86, amp: 0.16, freq: 3.4, seed: 4, color: '#ea580c', color2: '#c2410c' },
        { type: 'dunes', base: 1.02, amp: 0.18, freq: 2.2, seed: 2, color: '#9a3412', color2: '#7c2d12' },
      ],
    },
  },
  {
    id: 'demo:neon-drift',
    name: 'Neon Drift',
    publisher: 'Pulso Digital',
    platform: 'ea',
    source: 'registry',
    dir: 'E:\\EA Games\\Neon Drift',
    size: 38.4 * GB,
    installDate: '2025-09-05',
    cover: {
      sky: ['#0c0a29', '#3b0764', '#db2777'],
      stars: true,
      orb: { x: 0.24, y: 0.34, r: 0.11, c1: '#f0abfc', c2: '#e879f9', glow: '#f0abfc' },
      layers: [
        { type: 'city', base: 0.82, amp: 0.5, freq: 9, seed: 3, color: '#2e1065', windows: '#f472b6' },
        { type: 'city', base: 0.9, amp: 0.62, freq: 6, seed: 17, color: '#13052e', windows: '#22d3ee' },
        { type: 'sea', base: 0.9, color: '#0b0420', color2: '#05010f' },
      ],
      grid: '#22d3ee',
      gridFrom: 0.9,
    },
  },
  {
    id: 'demo:pedra-e-ferro',
    name: 'Pedra & Ferro',
    publisher: 'Forja Norte',
    platform: 'battlenet',
    source: 'registry',
    dir: 'E:\\Battle.net\\Pedra e Ferro',
    size: 19.8 * GB,
    installDate: '2023-12-11',
    cover: {
      sky: ['#1c0a05', '#7c2d12', '#f97316'],
      orb: { x: 0.56, y: 0.46, r: 0.22, c1: '#fed7aa', c2: '#f97316', glow: '#fb923c' },
      layers: [
        { type: 'peaks', base: 0.7, amp: 0.42, freq: 1.3, seed: 8, color: '#3b1208' },
        { type: 'peaks', base: 0.92, amp: 0.36, freq: 2, seed: 13, color: '#1f0904' },
        { type: 'hills', base: 1.02, amp: 0.12, freq: 4, seed: 6, color: '#0c0402' },
      ],
      fog: '#fdba74',
    },
  },
];

module.exports = { GAMES };
