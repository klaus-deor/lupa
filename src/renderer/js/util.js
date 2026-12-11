// Utilitários da interface: formatação, criação de elementos e ícones.
// Nomes de arquivos e caminhos sempre entram como texto (nunca como HTML).

export const CATEGORIES = [
  { id: 'videos', label: 'Vídeos', color: '#f472b6' },
  { id: 'images', label: 'Imagens', color: '#fbbf24' },
  { id: 'audio', label: 'Áudio', color: '#a78bfa' },
  { id: 'documents', label: 'Documentos', color: '#60a5fa' },
  { id: 'design', label: 'Design e 3D', color: '#2dd4bf' },
  { id: 'archives', label: 'Compactados e ISOs', color: '#fb923c' },
  { id: 'installers', label: 'Instaladores', color: '#f87171' },
  { id: 'games', label: 'Jogos', color: '#34d399' },
  { id: 'apps', label: 'Programas e sistema', color: '#38bdf8' },
  { id: 'ai', label: 'Modelos de IA', color: '#a3e635' },
  { id: 'dev', label: 'Desenvolvimento', color: '#c084fc' },
  { id: 'temp', label: 'Temporários e cache', color: '#facc15' },
  { id: 'trash', label: 'Lixeira', color: '#94a3b8' },
  { id: 'other', label: 'Outros', color: '#64748b' },
];

export const CAT = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));

export const PLATFORMS = {
  steam: 'Steam',
  epic: 'Epic Games',
  gog: 'GOG',
  xbox: 'Xbox',
  ea: 'EA',
  ubisoft: 'Ubisoft',
  battlenet: 'Battle.net',
  riot: 'Riot',
  rockstar: 'Rockstar',
  other: 'Outro',
  win32: 'Windows',
  store: 'Microsoft Store',
};

export const MB = 1024 * 1024;
export const GB = 1024 * MB;

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];

export function formatBytes(n) {
  if (!Number.isFinite(n) || n <= 0) return '0 B';
  let i = Math.min(UNITS.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  if (i === 0) return `${Math.round(n)} B`;
  let v = n / 1024 ** i;
  // como o Explorer: 1.006 GB vira 0,98 TB (evita números de 4 dígitos)
  if (v >= 1000 && i < UNITS.length - 1) {
    i++;
    v /= 1024;
  }
  const digits = i === 0 || v >= 100 ? 0 : v >= 10 ? 1 : 2;
  return `${v.toLocaleString('pt-BR', { maximumFractionDigits: digits })} ${UNITS[i]}`;
}

export function formatCount(n) {
  return Math.round(Number(n) || 0).toLocaleString('pt-BR');
}

export function plural(n, one, many) {
  return `${formatCount(n)} ${Math.round(n) === 1 ? one : many}`;
}

export function formatDate(ms) {
  if (!ms || ms < 0) return '—';
  return new Date(ms).toLocaleDateString('pt-BR');
}

export function formatIsoDate(s) {
  if (!s) return '—';
  const [y, m, d] = String(s).split('-');
  return d && m && y ? `${d}/${m}/${y}` : '—';
}

export function timeAgo(ms) {
  if (!ms) return '';
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 60) return 'agora mesmo';
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
  const d = Math.floor(s / 86400);
  return d === 1 ? 'ontem' : `há ${d} dias`;
}

export function formatDuration(ms) {
  if (ms < 1000) return '< 1 s';
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  return `${m} min ${String(s % 60).padStart(2, '0')} s`;
}

export function pct(part, total) {
  if (!total || total <= 0) return 0;
  return Math.max(0, Math.min(100, (part / total) * 100));
}

export function formatPct(part, total) {
  const p = pct(part, total);
  if (p > 0 && p < 0.1) return '<0,1%';
  return `${p.toLocaleString('pt-BR', { maximumFractionDigits: p < 10 ? 1 : 0 })}%`;
}

export function debounce(fn, ms) {
  let t = null;
  const wrapped = (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
  wrapped.cancel = () => clearTimeout(t);
  return wrapped;
}

export function hueOf(text) {
  let h = 0;
  for (const ch of String(text)) h = (h * 31 + ch.codePointAt(0)) % 360;
  return h;
}

// ------------------------------------------------------------------ DOM

const PROPS = new Set(['checked', 'value', 'indeterminate', 'disabled', 'hidden', 'selected']);

export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style') {
        for (const [sk, sv] of Object.entries(v)) {
          if (sv === null || sv === undefined) continue;
          if (sk.startsWith('--')) el.style.setProperty(sk, sv);
          else el.style[sk] = sv;
        }
      } else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (PROPS.has(k)) el[k] = v;
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  appendChildren(el, children);
  return el;
}

/** Substitui o conteúdo de `el`, ignorando null/false (o replaceChildren nativo escreveria "null"). */
export function fill(el, ...children) {
  el.replaceChildren();
  appendChildren(el, children);
  return el;
}

/** Acrescenta filhos a `el`, ignorando null/false. */
export function add(el, ...children) {
  appendChildren(el, children);
  return el;
}

function appendChildren(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false || c === '') continue;
    el.append(c instanceof Node ? c : String(c));
  }
}

// ------------------------------------------------------------------ ícones (24×24, traço)

const ICONS = {
  overview: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  apps: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 9h18"/><path d="M6.5 6.5h.01M9.5 6.5h.01"/>',
  games: '<path d="M6 11h4M8 9v4"/><path d="M15 12h.01M18 10h.01"/><path d="M17.3 5H6.7a4 4 0 0 0-3.96 3.43l-.7 4.95A3 3 0 0 0 5 17c1 0 1.9-.5 2.4-1.3L8.5 14h7l1.1 1.7A2.9 2.9 0 0 0 19 17a3 3 0 0 0 2.96-3.62l-.7-4.95A4 4 0 0 0 17.3 5Z"/>',
  files: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/>',
  folders: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  types: '<path d="M21 12A9 9 0 1 1 12 3v9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/>',
  duplicates: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  refresh: '<path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/>',
  trash: '<path d="M4 7h16"/><path d="M10 11v6M14 11v6"/><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12"/><path d="M9 7V4h6v3"/>',
  open: '<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  more: '<circle cx="5" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="19" cy="12" r="1.4" fill="currentColor"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  warning: '<path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4M12 17h.01"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  drive: '<rect x="3" y="13" width="18" height="7" rx="2"/><path d="M5 13 7.5 5h9L19 13"/><path d="M17 16.5h.01"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  cloud: '<path d="M7 18a4 4 0 0 1-.6-7.95A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9z"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  back: '<path d="M15 6l-6 6 6 6"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5"/><path d="M5 20h14"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  recycle: '<path d="M4 7h16"/><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12"/><path d="M9 7V4h6v3"/><path d="M10 14.5a2.5 2.5 0 0 1 4.3-1.7M14 16.5a2.5 2.5 0 0 1-4.3.7"/>',
};

export function icon(name, size = 18) {
  const span = document.createElement('span');
  span.className = 'icon';
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>`;
  return span;
}

// ------------------------------------------------------------------ peças comuns

export function pageHead(title, subtitle, ...actions) {
  return h(
    'header',
    { class: 'page-head' },
    h('div', { class: 'page-titles' }, h('h1', null, title), subtitle ? h('p', { class: 'page-sub' }, subtitle) : null),
    h('div', { class: 'page-actions' }, actions),
  );
}

export function badge(text, kind = '') {
  return h('span', { class: `badge ${kind ? 'badge-' + kind : ''}` }, text);
}

export function emptyState(iconName, title, text, ...actions) {
  return h(
    'div',
    { class: 'empty' },
    h('div', { class: 'empty-icon' }, icon(iconName, 28)),
    h('h3', null, title),
    text ? h('p', null, text) : null,
    actions.length ? h('div', { class: 'empty-actions' }, actions) : null,
  );
}

export function loadingState(text) {
  return h('div', { class: 'loading' }, h('span', { class: 'spinner' }), h('span', null, text));
}

export function button(label, onClick, { kind = '', iconName = '', size = '', title = '', disabled = false } = {}) {
  return h(
    'button',
    {
      class: ['btn', kind && `btn-${kind}`, size && `btn-${size}`].filter(Boolean).join(' '),
      onclick: onClick,
      title: title || null,
      disabled,
      type: 'button',
    },
    iconName ? icon(iconName, size === 'sm' ? 15 : 17) : null,
    label ? h('span', null, label) : null,
  );
}

export function iconButton(name, title, onClick, extraClass = '') {
  return h('button', { class: `icon-btn ${extraClass}`, title, 'aria-label': title, onclick: onClick, type: 'button' }, icon(name, 17));
}

export function checkbox(checked, onChange, title = 'Selecionar') {
  return h('input', {
    type: 'checkbox',
    class: 'check',
    checked,
    title,
    'aria-label': title,
    onclick: (e) => e.stopPropagation(),
    onchange: (e) => onChange(e.target.checked),
  });
}

export function searchBox(value, onInput, placeholder = 'Buscar…') {
  const input = h('input', {
    type: 'search',
    class: 'search-input',
    placeholder,
    value,
    spellcheck: 'false',
  });
  const fire = debounce(() => onInput(input.value.trim()), 220);
  input.addEventListener('input', fire);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && input.value) {
      input.value = '';
      fire.cancel();
      onInput('');
    }
  });
  return h('label', { class: 'search' }, icon('search', 16), input);
}

export function select(options, value, onChange, title = '') {
  return h(
    'select',
    { class: 'select', title: title || null, onchange: (e) => onChange(e.target.value) },
    options.map(([v, label]) => h('option', { value: v, selected: String(v) === String(value) }, label)),
  );
}

export function segmented(options, value, onChange) {
  return h(
    'div',
    { class: 'segmented', role: 'group' },
    options.map(([v, label]) =>
      h('button', { type: 'button', class: String(v) === String(value) ? 'active' : '', onclick: () => onChange(v) }, label),
    ),
  );
}

/** Barra empilhada de categorias. `segments`: [{ size, color, label }]. */
export function stackBar(segments, total, extraClass = '') {
  const bar = h('div', { class: `stack-bar ${extraClass}` });
  for (const s of segments) {
    const w = pct(s.size, total);
    if (w < 0.15) continue;
    bar.append(h('span', { class: s.className || '', style: { width: `${w}%`, background: s.color || null }, title: `${s.label}: ${formatBytes(s.size)}` }));
  }
  return bar;
}

export function catDot(catId) {
  const c = CAT[catId] || CAT.other;
  return h('span', { class: 'cat-dot', style: { background: c.color } });
}

/** Ícone quadrado com a cor da categoria e a extensão. */
export function fileGlyph(catId, ext, isDir = false) {
  const c = CAT[catId] || null;
  if (isDir) return h('span', { class: 'glyph glyph-dir', style: { '--c': c ? c.color : '#7c8aa5' } }, icon('folder', 17));
  const label = (ext || '').slice(0, 4).toUpperCase() || '—';
  return h('span', { class: 'glyph', style: { '--c': (c || CAT.other).color } }, label);
}
