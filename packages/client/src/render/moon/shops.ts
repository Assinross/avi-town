// Торговля колонии: павильон со стеклянным фасадом (уровень 1), крытая галерея лавок (уровень 2),
// купол торгового центра или деловые башни (уровень 3). Вывески светятся ночью. Фасад - к улице.

import type { GeoBuilder } from '../builder';
import { type Frame } from '../buildings/parts';
import { BEACON, C, COLD, moonKit, SHOP_ACCENT, WARM, type MoonKit } from './kit';

/** Витрина с вывеской и навесом шириной w. */
function front(k: MoonKit, u: number, y: number, f: number, w: number, h: number, accent: number, seed: number) {
  k.box(u, y, f, w, h, 0.02, C.dark);
  k.box(u, y + 0.015, f + 0.008, w - 0.03, h - 0.03, 0.02, C.glass);
  for (const t of [-w / 6, w / 6]) k.box(u + t, y, f + 0.014, 0.014, h, 0.018, C.shell);
  k.box(u, y + h + 0.01, f + 0.06, w + 0.02, 0.02, 0.15, accent);
  k.box(u, y + h + 0.03, f + 0.02, w * 0.8, 0.07, 0.025, accent);
  k.box(u, y + h + 0.05, f + 0.03, w * 0.55, 0.03, 0.02, C.shell);
  k.lamp('shopwindow', u, y + h / 2, f + 0.03, seed, WARM, w - 0.04, h - 0.03, 2);
  k.lamp('sign', u, y + h + 0.065, f + 0.05, seed * 1.3, COLD, w * 0.7, 0.05, 2);
}

export function moonShop(g: GeoBuilder, o: Frame, v: number) {
  const k = moonKit(g, o, 0, 0, 0);
  const y = k.plate();
  const accent = SHOP_ACCENT[(v >> 2) % SHOP_ACCENT.length], seed = v * 4.7;
  if (v % 3 === 0) { // круглый павильон
    k.round(0, y, -0.06, [[0.35, 0], [0.34, 0.06], [0.34, 0.24], [0.41, 0.26], [0.41, 0.3], [0.3, 0.32]], [C.dark, C.glass, C.shell, accent, C.shell], 16);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.box(Math.sin(a) * 0.342, y, -0.06 + Math.cos(a) * 0.342, 0.022, 0.25, 0.022, C.shell); }
    k.dome(0, y + 0.32, -0.06, 0.3, 0.12, [C.shell, C.glassLight], 16, 2);
    for (const t of [-0.8, 0, 0.8]) k.lamp('shopwindow', Math.sin(t) * 0.37, y + 0.15, -0.06 + Math.cos(t) * 0.37, seed + t, WARM, 0.2, 0.14, 2, t);
    k.box(0, y, 0.32, 0.18, 0.22, 0.1, C.shell, accent);
    k.box(0, y + 0.01, 0.372, 0.12, 0.18, 0.01, C.glass);
    // Вывеска-стрелка на мачте
    k.box(0.36, y, 0.34, 0.025, 0.5, 0.025, C.steel);
    k.box(0.36, y + 0.4, 0.34, 0.16, 0.13, 0.03, accent, C.shell);
    k.lamp('sign', 0.36, y + 0.46, 0.365, seed * 2, COLD, 0.14, 0.11, 2);
  } else if (v % 3 === 1) { // свод с витриной в торце
    k.vault(0, y, -0.06, 0.66, 0.35, 'f', [C.dark, C.shell, accent, C.shell], C.shell, 1.15);
    front(k, 0, y, 0.275, 0.44, 0.2, accent, seed);
    for (const t of [Math.PI / 2, -Math.PI / 2]) k.port(0, y + 0.1, -0.08, 0.325, t, 0.14, 0.1, seed + t, C.steel, 'window', WARM, 0.3);
    k.box(0.1, y + 0.38, -0.2, 0.14, 0.07, 0.12, C.steel);
  } else { // кубик с плоской крышей
    k.box(0, y, -0.08, 0.74, 0.34, 0.56, C.shell, C.grey);
    k.box(0, y, -0.08, 0.76, 0.05, 0.58, C.dark);
    k.box(0, y + 0.34, -0.08, 0.78, 0.03, 0.6, accent, C.grey);
    front(k, -0.06, y + 0.02, 0.205, 0.5, 0.2, accent, seed);
    for (const t of [Math.PI / 2, -Math.PI / 2]) k.port(0, y + 0.14, -0.1, 0.36, t, 0.24, 0.1, seed + t, C.steel);
    k.box(-0.16, y + 0.37, -0.14, 0.2, 0.08, 0.16, C.steel, C.dark);
    k.solar(0.17, y + 0.43, -0.12, 0.26, 0.24, 0, 0.35);
  }
  k.box(v & 1 ? 0.36 : -0.36, y, -0.4, 0.14, 0.1, 0.1, C.foil);
}

/** Галерея 2x1: ряд лавок под стеклянным сводом. */
export function moonArcade(g: GeoBuilder, o: Frame, v: number) {
  const k = moonKit(g, o, 0, 0, 0);
  const y = k.plate(1.94, 0.94);
  const seed = v * 7.3;
  k.box(0, y, -0.1, 1.72, 0.28, 0.6, C.shell, C.grey);
  k.box(0, y, -0.1, 1.74, 0.04, 0.62, C.dark);
  for (let i = 0; i < 4; i++) front(k, -0.64 + i * 0.427, y + 0.02, 0.205, 0.37, 0.18, SHOP_ACCENT[(v + i) % 4], seed + i * 2.1);
  // Стеклянный свод галереи над лавками
  k.vault(0, y + 0.28, -0.1, 1.66, 0.25, 'u', [C.shell, C.glass, C.glassLight], C.shell, 0.9);
  for (let i = 0; i <= 5; i++) k.vault(-0.83 + i * 0.332, y + 0.28, -0.1, 0.028, 0.258, 'u', [C.shell, C.shell, C.shell], C.shell, 0.9);
  for (const t of [-0.5, 0, 0.5]) k.lamp('window', t, y + 0.42, 0.12, seed * 2 + t, WARM, 0.28, 0.08, 2);
  for (const u of [-0.5, 0.1, 0.55]) k.port(u, y + 0.1, -0.1, 0.285, Math.PI, 0.18, 0.1, seed + u, C.steel);
  k.box(0.7, y, -0.43, 0.2, 0.12, 0.07, C.steel);
  for (const u of [-0.9, 0.9]) k.dome(u, y, 0.38, 0.055, 0.06, [C.leaf, C.glassLight], 8, 2);
}

/** Центр 2x2: большой купол или две башни; перед ним площадь. */
export function moonMall(g: GeoBuilder, o: Frame, v: number) {
  const k = moonKit(g, o, 0, 0, 0);
  const y = k.plate(1.94, 1.94);
  const accent = SHOP_ACCENT[(v >> 1) % 4], seed = v * 8.3;
  const bf = -0.36;
  if (v % 2 === 0) {
    k.round(-0.1, y, bf, [[0.64, 0], [0.63, 0.05], [0.62, 0.05], [0.62, 0.24], [0.68, 0.25], [0.68, 0.3], [0.58, 0.31]], [C.dark, C.shell, C.window, C.shell, accent, C.shell], 24);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; k.box(-0.1 + Math.sin(a) * 0.62, y, bf + Math.cos(a) * 0.62, 0.035, 0.25, 0.035, C.shell); }
    k.dome(-0.1, y + 0.31, bf, 0.58, 0.44, [C.glass, C.glassLight, C.glass, C.shell], 24, 4);
    // Рёбра купола
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      for (let j = 0; j < 3; j++) {
        const p = (n: number) => { const b = (n / 3) * 1.3; return [-0.1 + Math.sin(a) * Math.cos(b) * 0.59, y + 0.31 + Math.sin(b) * 0.45, bf + Math.cos(a) * Math.cos(b) * 0.59] as const; };
        const [a1, b1, c1] = p(j), [a2, b2, c2] = p(j + 1);
        k.strut(a1, b1, c1, a2, b2, c2, 0.02, C.shell);
      }
    }
    for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2; k.lamp('window', -0.1 + Math.sin(a) * 0.56, y + 0.5, bf + Math.cos(a) * 0.56, seed + i, WARM, 0.22, 0.16, 2, a); }
    k.round(-0.1, y + 0.73, bf, [[0.09, 0], [0.07, 0.05], [0, 0.06]], accent, 10);
    front(k, -0.1, y, bf + 0.66, 0.46, 0.22, accent, seed);
    // Пристроенная башенка с рекламой
    k.box(0.72, y, bf, 0.3, 0.86, 0.34, C.shell, C.grey);
    for (let i = 0; i < 4; i++) k.port(0.72, y + 0.08 + i * 0.19, bf, 0.15, Math.PI / 2, 0.22, 0.1, seed + i * 3, C.steel);
    k.box(0.72, y + 0.3, bf + 0.18, 0.22, 0.48, 0.03, accent);
    k.lamp('sign', 0.72, y + 0.54, bf + 0.21, seed * 3, COLD, 0.2, 0.44, 2);
  } else {
    for (const [u, r, n, c] of [[-0.45, 0.32, 7 + (v >> 2) % 3, accent], [0.46, 0.3, 4 + (v >> 3) % 3, SHOP_ACCENT[(v >> 3) % 4]]] as const) {
      // Башня: чередование стекла и поясов
      const H = 0.2, profile: [number, number][] = [[r + 0.03, 0], [r + 0.03, 0.06]], colors: number[] = [C.dark, C.shell];
      for (let i = 0; i < n; i++) {
        const q = r * (1 - 0.018 * i), y1 = 0.07 + i * H;
        profile.push([q, y1], [q, y1 + 0.145]);
        profile.push([q + 0.018, y1 + 0.15], [q + 0.018, y1 + 0.19]);
        colors.push(C.glass, C.shell, i === n - 1 ? c : C.shell, C.shell);
        for (const t of [-0.5, 0.5, 2, -2]) k.lamp('window', u + Math.sin(t + i) * (q + 0.02), y + y1 + 0.07, bf + Math.cos(t + i) * (q + 0.02), seed + i * 1.9 + t, i % 3 ? WARM : COLD, 0.17, 0.11, 3, t + i);
      }
      const top = 0.07 + n * H;
      profile.push([r * 0.6, top + 0.02], [0, top + 0.06]);
      k.round(u, y, bf, profile, colors, 18);
      k.box(u, y + top + 0.04, bf, 0.016, 0.34, 0.016, C.steel);
      k.lamp('beacon', u, y + top + 0.4, bf, seed + u, BEACON);
    }
    k.tube(0, y + 0.62, bf, 0.4, 0.07, 'u', C.glass, C.glass, 8, 0);
    front(k, 0, y, bf + 0.3, 0.36, 0.22, accent, seed);
    k.box(0, y, bf, 0.4, 0.3, 0.58, C.shell, C.grey);
  }
  // Площадь перед входом: плиты, сад под колпаком, стоянка
  for (const t of [-0.64, -0.32, 0, 0.32, 0.64]) k.box(t, y, 0.62, 0.012, 0.003, 0.6, C.steel);
  const e = v & 1 ? 1 : -1;
  k.round(e * 0.6, y, 0.6, [[0.2, 0], [0.2, 0.05]], accent, 14);
  k.dome(e * 0.6, y + 0.05, 0.6, 0.185, 0.16, [C.leaf, C.leafLight, C.glassLight], 14, 3);
  k.rover(-e * 0.7, y, 0.62, 0.1, C.shell);
  k.rover(-e * 0.44, y, 0.6, -0.05, accent);
}
