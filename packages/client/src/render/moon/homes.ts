// Жильё колонии: купол, капсула на опорах, сдвоенный купол, свод (уровень 1); двухъярусный модуль
// с зимним садом (уровень 2); капсульная башня - ядро и навесные модули (уровень 3). Фасад - к улице.

import type { GeoBuilder } from '../builder';
import { hash, type Frame } from '../buildings/parts';
import { C, HOME_ACCENT, moonKit, WARM, type MoonKit } from './kit';

const SHELLS = [C.shell, C.shellWarm, 0xdfe5ea] as const;

/** Шлюз у входа: короб, дверь, лампа, ступень. */
function airlock(k: MoonKit, u: number, y: number, f: number, accent: number, seed: number) {
  k.box(u, y, f, 0.19, 0.2, 0.16, C.shell, accent);
  k.box(u, y + 0.2, f + 0.01, 0.22, 0.02, 0.2, accent);
  k.box(u, y + 0.01, f + 0.082, 0.11, 0.16, 0.01, C.dark);
  k.box(u, y + 0.07, f + 0.088, 0.05, 0.05, 0.008, C.glassLight);
  k.box(u, 0, f + 0.13, 0.15, Math.max(0.03, y * 0.6), 0.09, C.steel, C.grey);
  k.lamp('window', u, y + 0.18, f + 0.1, seed, WARM, 0.07, 0.04, 1);
}

/** Мелочи у дома: бак, ящик, антенна, грядка под колпаком. */
function yard(k: MoonKit, v: number, y: number) {
  const e = v & 1 ? 1 : -1;
  if (v % 3 !== 1) {
    k.round(e * 0.37, y, -0.36, [[0.065, 0], [0.065, 0.14], [0.03, 0.17], [0, 0.17]], [C.ice, C.steel, C.steel], 8);
    k.box(e * 0.37, y + 0.06, -0.36, 0.14, 0.014, 0.14, C.steel);
  }
  if (v % 3 !== 0) k.dome(-e * 0.35, y, 0.34, 0.09, 0.09, [C.leaf, C.leafLight, C.glassLight], 8, 3);
  else k.box(-e * 0.36, y, 0.35, 0.1, 0.07, 0.08, C.foil);
}

export function moonHome(g: GeoBuilder, o: Frame, v: number) {
  const k = moonKit(g, o, 0, 0, 0);
  const y = k.plate();
  const accent = HOME_ACCENT[(v >> 2) % HOME_ACCENT.length], shell = SHELLS[(v >> 4) % SHELLS.length];
  const seed = v * 5.3;
  switch (v % 4) {
    case 0: { // купол
      k.round(0, y, -0.06, [[0.36, 0], [0.35, 0.09]], C.dark, 16);
      k.round(0, y + 0.09, -0.06, [[0.35, 0], [0.345, 0.045]], accent, 16);
      k.dome(0, y + 0.135, -0.06, 0.335, 0.25, shell, 16);
      for (const t of [-1, 1, -2.2, 2.2, Math.PI]) k.port(0, y + 0.16, -0.06, 0.315, t, 0.11, 0.08, seed + t, accent, 'window', WARM, 0.25);
      k.round(0, y + 0.37, -0.06, [[0.1, 0], [0.09, 0.035], [0, 0.04]], [C.steel, accent], 10);
      airlock(k, 0, y, 0.28, accent, seed);
      k.solar(-0.02, y + 0.33, -0.26, 0.26, 0.14, 0, -0.6);
      break;
    }
    case 1: { // капсула на опорах
      for (const u of [-0.2, 0.2]) k.box(u, y, -0.06, 0.05, 0.14, 0.34, C.dark);
      k.tube(0, y + 0.28, -0.06, 0.54, 0.19, 'u', shell, accent, 14);
      for (const u of [-0.19, 0.19]) for (const t of [0, Math.PI]) k.port(u, y + 0.26, -0.06, 0.178, t, 0.11, 0.09, seed + u + t, C.steel);
      k.box(0, y + 0.45, -0.06, 0.5, 0.025, 0.16, C.steel);
      k.solar(-0.1, y + 0.5, -0.06, 0.3, 0.17, 0, 0.3);
      k.dish(0.19, y + 0.47, -0.08, 0.06, 0.06);
      airlock(k, 0, y + 0.08, 0.2, accent, seed);
      break;
    }
    case 2: { // два купола
      for (const [u, f, r] of [[-0.16, -0.1, 0.27], [0.24, 0.1, 0.18]] as const) {
        k.round(u, y, f, [[r + 0.02, 0], [r + 0.01, 0.1]], r > 0.2 ? C.dark : accent, 14);
        k.dome(u, y + 0.1, f, r, r * 0.85, shell, 14);
      }
      k.round(-0.16, y + 0.1, -0.1, [[0.283, 0], [0.275, 0.03]], accent, 14);
      for (const t of [0.1, -1, -2, 2.9]) k.port(-0.16, y + 0.13, -0.1, 0.252, t, 0.1, 0.08, seed + t, accent, 'window', WARM, 0.3);
      k.port(0.24, y + 0.11, 0.1, 0.165, 1.5, 0.09, 0.07, seed * 2, C.steel, 'window', WARM, 0.3);
      airlock(k, 0.22, y, 0.31, accent, seed);
      k.dish(-0.16, y + 0.3, -0.1, 0.07, 0.08, 0.4);
      break;
    }
    default: { // свод
      k.vault(0, y, -0.05, 0.72, 0.29, 'u', [C.dark, shell, shell, accent], shell, 1.1);
      for (const u of [-0.24, 0.24]) {
        k.vault(u, y, -0.05, 0.03, 0.3, 'u', [C.steel, C.steel, C.steel], C.steel, 1.1);
        for (const t of [0, Math.PI]) k.port(u * 0.62, y + 0.1, -0.05, 0.262, t, 0.12, 0.1, seed + u + t, C.steel, 'window', WARM, 0.35);
      }
      k.port(0, y + 0.1, -0.05, 0.355, Math.PI / 2, 0.16, 0.11, seed, accent);
      k.port(0, y + 0.1, -0.05, 0.355, -Math.PI / 2, 0.16, 0.11, seed + 1, accent);
      airlock(k, 0, y, 0.28, accent, seed);
      k.round(0.2, y + 0.28, -0.1, [[0.03, 0], [0.03, 0.09], [0.045, 0.09], [0.045, 0.11], [0, 0.11]], C.steel, 8);
    }
  }
  yard(k, v, y);
}

/** Двухъярусный модуль на участке 1x2: дом у улицы, сад под куполом позади. */
export function moonHouse(g: GeoBuilder, o: Frame, v: number) {
  const k = moonKit(g, o, 0, 0, 0);
  const y = k.plate(0.94, 1.94);
  const accent = HOME_ACCENT[(v >> 1) % HOME_ACCENT.length], shell = SHELLS[(v >> 3) % SHELLS.length];
  const seed = v * 6.1, hf = 0.44;
  if (v % 2) {
    // Башенка: два яруса иллюминаторов, пояс между ними, купол
    k.round(0, y, hf, [[0.38, 0], [0.37, 0.05]], C.dark, 18);
    k.round(0, y + 0.05, hf, [[0.36, 0], [0.36, 0.25], [0.385, 0.25], [0.385, 0.29], [0.34, 0.29], [0.34, 0.52], [0.36, 0.52], [0.36, 0.55]], [shell, accent, accent, accent, shell, C.steel, C.steel], 18);
    k.dome(0, y + 0.6, hf, 0.34, 0.16, shell, 18, 3);
    for (let i = 0; i < 7; i++) {
      const t = (i / 7) * Math.PI * 2;
      if (i) k.port(0, y + 0.13, hf, 0.345, t, 0.13, 0.11, seed + i, C.steel);
      k.port(0, y + 0.41, hf, 0.325, t, 0.13, 0.11, seed + i + 9, C.steel);
    }
    k.round(0, y + 0.75, hf, [[0.08, 0], [0.07, 0.04], [0, 0.05]], accent, 10);
  } else {
    // Две капсулы крест-накрест: нижняя вдоль улицы, верхняя торцом к ней
    for (const u of [-0.24, 0.24]) k.box(u, y, hf, 0.06, 0.1, 0.34, C.dark);
    k.tube(0, y + 0.24, hf, 0.62, 0.2, 'u', shell, accent, 14, 0.35);
    k.box(0, y + 0.38, hf, 0.3, 0.1, 0.3, C.steel);
    k.tube(0, y + 0.6, hf - 0.02, 0.58, 0.18, 'f', shell, accent, 14, 0.35);
    for (const u of [-0.22, 0.22]) for (const t of [0, Math.PI]) k.port(u, y + 0.19, hf, 0.188, t, 0.12, 0.1, seed + u + t, C.steel);
    for (const f of [-0.16, 0.12]) for (const t of [Math.PI / 2, -Math.PI / 2]) k.port(0, y + 0.56, hf + f, 0.168, t, 0.12, 0.1, seed * 2 + f + t, C.steel);
    k.port(0, y + 0.54, hf, 0.325, 0, 0.14, 0.13, seed * 3, accent);
    k.solar(0, y + 0.82, hf - 0.02, 0.22, 0.4, 0, 0.12);
  }
  airlock(k, 0, y, hf + 0.36, accent, seed);
  // Переход и зимний сад
  k.tube(0, y + 0.1, -0.06, 0.34, 0.08, 'f', C.grey, C.grey, 8, 0);
  k.round(0, y, -0.5, [[0.38, 0], [0.37, 0.06]], C.steel, 18);
  k.dome(0, y + 0.06, -0.5, 0.36, 0.3, [C.leaf, C.leafLight, C.glass, C.glassLight], 16);
  for (const t of [0, Math.PI / 3, (2 * Math.PI) / 3]) for (const s of [0, Math.PI]) {
    const a = t + s;
    for (let i = 0; i < 3; i++) {
      const p = (j: number) => { const b = (j / 3) * (Math.PI / 2); return [Math.sin(a) * Math.cos(b) * 0.366, y + 0.06 + Math.sin(b) * 0.306, -0.5 + Math.cos(a) * Math.cos(b) * 0.366] as const; };
      const [a1, b1, c1] = p(i), [a2, b2, c2] = p(i + 1);
      k.strut(a1, b1, c1, a2, b2, c2, 0.014, C.shell);
    }
  }
  k.box(v & 4 ? 0.38 : -0.38, y, -0.88, 0.12, 0.09, 0.1, C.foil);
}

/** Капсульная башня на участке 2x2: два ядра с навесными модулями, мостик между ними, двор с садом. */
export function moonTower(g: GeoBuilder, o: Frame, v: number) {
  const k = moonKit(g, o, 0, 0, 0);
  const y = k.plate(1.94, 1.94);
  const accent = HOME_ACCENT[(v >> 1) % HOME_ACCENT.length], second = HOME_ACCENT[(v >> 3) % HOME_ACCENT.length];
  const F = 0.215, tf = 0.38;
  // Общий вестибюль: стеклянная лента и козырёк входа
  k.box(0, y, tf, 1.74, 0.2, 0.74, C.shell, C.grey);
  k.box(0, y + 0.05, tf, 1.75, 0.1, 0.75, C.window);
  for (let i = 0; i <= 8; i++) k.box(-0.87 + i * 0.2175, y, tf, 0.02, 0.19, 0.76, C.shell);
  k.box(0, y + 0.2, tf + 0.36, 0.42, 0.025, 0.24, accent);
  for (const u of [-0.6, -0.2, 0.2, 0.6]) k.lamp('window', u, y + 0.1, tf + 0.39, v + u, WARM, 0.3, 0.09, 1);
  const floors = [5 + (v % 3), 4 + ((v >> 2) % 3)];
  for (const [n, u0] of [[0, -0.44], [1, 0.44]] as const) {
    const top = y + 0.2 + floors[n] * F;
    k.box(u0, y + 0.2, tf, 0.26, floors[n] * F + 0.1, 0.26, C.dark);
    for (let i = 0; i < floors[n]; i++) {
      const y1 = y + 0.215 + i * F, turn = i % 2 ? 1 : -1;
      for (const [s, a, b] of [[0, turn * 0.09, 0.25], [1, turn * 0.09, -0.25], [2, 0.27, -turn * 0.09], [3, -0.27, -turn * 0.09]] as const) {
        const h = hash(v + i * 7 + n * 31, s + 3);
        if (i === floors[n] - 1 && h < 0.3) continue; // верхний ярус неровный - башню ещё достраивают
        const color = h > 0.84 ? accent : h > 0.72 ? second : h > 0.4 ? C.shell : C.shellWarm;
        const su = s < 2 ? 0.34 : 0.24, sf = s < 2 ? 0.24 : 0.34;
        k.box(u0 + a, y1, tf + b, su, 0.19, sf, color, C.grey);
        // Большой круглый глаз модуля: рама и стекло на внешней стенке
        const out = s < 2 ? Math.sign(b) : Math.sign(a);
        const [pu, pf] = s < 2 ? [u0 + a, tf + b + out * 0.12] : [u0 + a + out * 0.12, tf + b];
        const turnTo = s === 0 ? 0 : s === 1 ? Math.PI : s === 2 ? Math.PI / 2 : -Math.PI / 2;
        k.port(pu, y1 + 0.035, pf, 0, turnTo, 0.13, 0.11, v * 3.1 + i * 1.7 + s * 5.3 + n, C.steel);
      }
    }
    k.box(u0, top + 0.1, tf, 0.3, 0.03, 0.3, C.steel);
    if (n) k.solar(u0, top + 0.16, tf, 0.36, 0.3, 0, 0.35);
    else {
      k.round(u0, top + 0.13, tf, [[0.09, 0], [0.09, 0.12], [0, 0.15]], C.ice, 10);
      k.box(u0 + 0.12, top + 0.13, tf + 0.1, 0.014, 0.3, 0.014, C.steel);
      k.lamp('beacon', u0 + 0.12, top + 0.45, tf + 0.1, v * 2.7, 0xff4a3a);
    }
  }
  // Переход между башнями на третьем ярусе
  k.tube(0, y + 0.2 + F * 2.5, tf, 0.34, 0.07, 'u', C.glass, C.glass, 8, 0);
  // Двор: сад под стеклом и стоянка луноходов
  const e = v & 1 ? 1 : -1;
  k.vault(e * 0.42, y, -0.5, 0.86, 0.34, 'u', [C.leaf, C.leafLight, C.glass, C.glassLight], C.glass, 0.95);
  for (const t of [-0.43, -0.14, 0.14, 0.43]) k.vault(e * 0.42 + t, y, -0.5, 0.025, 0.348, 'u', [C.shell, C.shell, C.shell], C.shell, 0.95);
  k.box(-e * 0.48, y, -0.5, 0.8, 0.004, 0.72, C.padDark);
  for (const t of [-0.36, -0.1, 0.16]) k.box(-e * 0.48 + t, y + 0.004, -0.58, 0.016, 0.003, 0.4, C.shell);
  k.rover(-e * 0.48 - 0.23, y, -0.58, 0, accent);
  if (v % 3) k.rover(-e * 0.48 + 0.03, y, -0.58, 0, C.shell);
}
