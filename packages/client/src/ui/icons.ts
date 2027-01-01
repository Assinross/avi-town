// Значки интерфейса: в данных и текстах остаются эмодзи, а на экран вместо них выводится
// один набор линейных значков (Tabler, MIT). Новый эмодзи в тексте - добавь строку в NAMES.
import { Fragment, h, options, type VNode } from 'preact';

const files = import.meta.glob<string>('./icons/*.svg', { query: '?raw', import: 'default', eager: true });

const NAMES: Record<string, string> = {
  '🚀': 'rocket', '🛡': 'shield', '⛨': 'shield', '⚔': 'swords', '👾': 'alien', '👹': 'alien', '🪖': 'user-shield', '🧑‍🚀': 'users', '👥': 'users',
  '🧑‍🤝‍🧑': 'users', '🌾': 'wheat', '♥': 'heart', '⚡': 'bolt', '💧': 'droplet', '⛏': 'pick', '📦': 'package', '🧬': 'database', '💡': 'bulb',
  '⚠': 'alert-triangle', '🎓': 'school', '🏫': 'school', '🚩': 'flag', '🏁': 'flag', '🎯': 'target', '◎': 'target', '⌖': 'target', '🌙': 'moon',
  '⚙': 'settings', '📊': 'chart-bar', '🔍': 'search', '🔎': 'search', '🛣': 'road', '🏠': 'home', '🏘': 'home', '🏪': 'building-store',
  '🏗': 'crane', '🏭': 'building-factory-2', '🚧': 'bulldozer', '🗺': 'layers-intersect', '↶': 'arrow-back-up', '↺': 'refresh', '🔄': 'refresh',
  '▶': 'player-play', '❚❚': 'player-pause', '☰': 'menu-2', '🔒': 'lock', '🛰': 'satellite', '📡': 'radar-2', '🏥': 'building-hospital', '🔬': 'microscope',
  '🔧': 'tool', '🚌': 'bus', '🚏': 'bus-stop', '🚙': 'car', '⛺': 'tent', '🎪': 'tent', '🛏': 'bed', '✚': 'plus', '🔆': 'sun-high', '💥': 'flame',
  '★': 'star', '☀': 'sun', '🌞': 'sun', '🧊': 'snowflake', '🟫': 'square-rounded', '🌑': 'moon', '💎': 'diamond', '📶': 'broadcast',
  '💰': 'coins', '🏦': 'building-bank', '🎭': 'sparkles', '🧭': 'compass', '🏙': 'building-skyscraper', '⚖': 'scale', '🏰': 'tower',
  '⛓': 'contract', '🥬': 'leaf', '✦': 'sparkles', '✋': 'hand-stop', '✓': 'check', '→': 'arrow-right', '🎒': 'backpack', '🛸': 'ufo',
  '👁': 'eye', '📜': 'file-certificate', '📍': 'map-pin', '🎖': 'military-award', '🏆': 'military-award',
};

const inner = (name: string) => (files[`./icons/${name}.svg`] ?? '').replace(/^[\s\S]*?<svg[\s\S]*?>|<\/svg>\s*$|<path stroke="none"[^>]*>/g, '');
const SVG: Record<string, string> = Object.fromEntries(Object.entries(NAMES).map(([emoji, name]) => [emoji, inner(name)]));

/** Содержимое значка для вставки в SVG-карту (поле 24x24). */
export const iconInner = (emoji: string) => SVG[emoji.replace('\uFE0F', '')] ?? '';
/** Контуры значка для рисования на холсте. */
export const iconPaths = (emoji: string) => [...iconInner(emoji).matchAll(/ d="([^"]+)"/g)].map((m) => new Path2D(m[1]));

// Длинные составные эмодзи - первыми, чтобы не разорвать их пополам
const FIND = new RegExp(`(?:(?:${Object.keys(NAMES).sort((a, b) => b.length - a.length).join('|')})\uFE0F?)`, 'gu');
const TEST = new RegExp(FIND.source, 'u');

function split(text: string): (string | VNode)[] {
  const out: (string | VNode)[] = [];
  let last = 0;
  for (const m of text.matchAll(FIND)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const key = m[0].replace('\uFE0F', '');
    out.push(h('svg', { class: `ic ic-${NAMES[key]}`, viewBox: '0 0 24 24', 'aria-hidden': true, dangerouslySetInnerHTML: { __html: SVG[key] } }));
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** Подменяет эмодзи значками во всём интерфейсе: один раз при запуске. */
export function installIcons() {
  const before = options.vnode;
  options.vnode = (node) => {
    const skip = typeof node.type === 'string' ? ['title', 'text', 'option', 'style', 'svg'].includes(node.type) : node.type !== Fragment;
    const props = node.props as { children?: unknown };
    if (!skip && props) {
      const c = props.children;
      if (typeof c === 'string') { if (TEST.test(c)) props.children = split(c); }
      else if (Array.isArray(c) && c.some((x) => typeof x === 'string' && TEST.test(x))) {
        // Каждый ребёнок остаётся на своём месте, иначе соседние элементы пересоздавались бы
        props.children = c.map((x) => (typeof x === 'string' && TEST.test(x) ? split(x) : x));
      }
    }
    before?.(node);
  };
}
