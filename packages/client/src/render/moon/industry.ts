// Промзона и фермы колонии на одной клетке: мастерская, цех под сводом, завод с колоннами и шаром;
// грядки под плёнкой, большая теплица, ярусная ферма с розовым светом. Фасад - к улице.

import type { GeoBuilder } from '../builder';
import { type Frame } from '../buildings/parts';
import { BEACON, C, moonKit, WORK } from './kit';

const WALLS = [0xa7b0ba, 0xb9b2a4, 0x9db0b8] as const;

export function moonIndustry(g: GeoBuilder, o: Frame, level: number, v: number) {
  const k = moonKit(g, o, 0, 0, 0);
  const y = k.plate(0.94, 0.94, 0, 0, C.pad);
  // Соседние цеха зеркальны и разного цвета: ряд не выглядит штамповкой
  const wall = WALLS[v % 3], seed = v * 6.7, e = (v >> 1) & 1 ? 1 : -1;
  const trim = [C.yellow, C.orange, C.teal][(v >> 2) % 3];
  const gate = (u: number, f: number, w: number, h: number) => {
    k.box(u, y, f, w + 0.05, h + 0.03, 0.02, C.dark);
    k.box(u, y, f + 0.008, w, h, 0.02, C.steel);
    for (let i = 1; i < 5; i++) k.box(u, y + (h * i) / 5, f + 0.012, w, 0.008, 0.02, C.dark);
    for (const s of [-1, 1]) k.box(u + s * (w / 2 + 0.012), y, f + 0.012, 0.022, h, 0.02, C.yellow);
    k.lamp('worklight', u, y + h + 0.05, f + 0.03, seed, WORK, 0.12, 0.04, 1);
  };
  if (level === 1) {
    k.box(e * -0.08, y, -0.12, 0.66, 0.32, 0.5, wall, C.grey);
    k.box(e * -0.08, y + 0.26, -0.12, 0.67, 0.035, 0.51, trim);
    k.box(e * -0.08, y + 0.32, -0.12, 0.7, 0.025, 0.54, C.dark, C.steel);
    gate(e * -0.16, 0.135, 0.28, 0.22);
    k.port(e * 0.15, y + 0.12, 0.13, 0, 0, 0.12, 0.08, seed + 1, C.dark, 'worklight', WORK);
    k.port(e * -0.41, y + 0.13, -0.12, 0, -e * Math.PI / 2, 0.22, 0.08, seed + 2, C.dark, 'worklight', WORK);
    k.box(e * -0.24, y + 0.345, -0.18, 0.18, 0.08, 0.16, C.steel, C.dark);
    k.round(e * 0.14, y + 0.345, -0.24, [[0.04, 0], [0.04, 0.2], [0.055, 0.2], [0.055, 0.23]], [C.steel, C.steel, C.red], 8);
    k.tube(e * 0.37, y + 0.14, -0.14, 0.34, 0.08, 'f', C.shell, C.yellow, 10);
    k.container(e * 0.22, y, 0.36, v & 1 ? C.teal : C.orange, 'u', 0.26);
    k.box(e * -0.38, y, 0.38, 0.1, 0.08, 0.1, C.foil);
  } else if (level === 2) {
    k.vault(e * -0.06, y, -0.1, 0.74, 0.3, 'u', [C.dark, wall, wall, C.glassLight], wall, 1.35);
    for (const t of [-0.37, -0.12, 0.12, 0.37]) k.vault(e * -0.06 + t, y, -0.1, 0.03, 0.31, 'u', [C.steel, C.steel, C.steel], C.steel, 1.35);
    k.box(e * -0.06, y, 0.15, 0.36, 0.3, 0.1, wall, trim);
    gate(e * -0.06, 0.2, 0.26, 0.22);
    k.port(e * -0.06, y + 0.14, -0.1, 0.37, -e * Math.PI / 2, 0.24, 0.12, seed, C.dark, 'worklight', WORK);
    // Силос и наклонный транспортёр к крыше
    k.round(e * 0.38, y, -0.28, [[0.09, 0], [0.09, 0.44], [0.03, 0.52], [0, 0.52]], [C.shell, trim, trim], 12);
    k.round(e * 0.38, y + 0.2, -0.28, [[0.095, 0], [0.095, 0.02]], C.steel, 12);
    k.strut(e * 0.4, y + 0.02, 0.36, e * 0.24, y + 0.36, 0.0, 0.06, C.yellow);
    k.round(e * 0.4, y, 0.38, [[0.1, 0], [0.02, 0.1], [0, 0.1]], C.ore, 8);
    k.container(e * -0.3, y, 0.39, C.blue, 'u', 0.26);
    k.round(e * -0.3, y + 0.4, -0.1, [[0.035, 0], [0.035, 0.16], [0.05, 0.16], [0.05, 0.19]], [C.steel, C.steel, C.red], 8);
  } else {
    // Завод: колонны, шар под давлением, трубный мост
    k.box(e * -0.18, y, 0.02, 0.5, 0.36, 0.44, wall, C.grey);
    k.box(e * -0.18, y + 0.3, 0.02, 0.51, 0.035, 0.45, trim);
    gate(e * -0.18, 0.245, 0.24, 0.2);
    for (const [u, f, h, r] of [[-0.32, -0.32, 0.98, 0.075], [-0.1, -0.34, 0.78, 0.06]] as const) {
      k.round(e * u, y, f, [[r + 0.03, 0], [r + 0.03, 0.05], [r, 0.07], [r, h * 0.45], [r, h * 0.5], [r, h], [0, h + 0.05]], [C.dark, C.dark, C.shell, trim, C.shell, C.steel], 12);
      for (const s of [0.35, 0.68]) k.round(e * u, y + h * s, f, [[r + 0.03, 0], [r + 0.03, 0.014], [r, 0.014]], C.steel, 10);
      k.box(e * u + r + 0.012, y, f, 0.01, h, 0.03, C.dark);
      k.lamp('beacon', e * u, y + h + 0.09, f, seed + u, BEACON);
    }
    k.ball(e * 0.28, y + 0.24, -0.26, 0.17, C.shell, 14);
    k.round(e * 0.28, y + 0.225, -0.26, [[0.175, 0], [0.175, 0.03]], C.teal, 14);
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) k.box(e * 0.28 + a * 0.11, y, -0.26 + b * 0.11, 0.022, 0.2, 0.022, C.dark);
    k.box(e * 0.02, y + 0.46, -0.33, 0.5, 0.03, 0.03, C.orange);
    k.box(e * 0.02, y + 0.52, -0.3, 0.5, 0.025, 0.025, C.teal);
    k.strut(e * 0.2, y + 0.46, -0.3, e * 0.28, y + 0.38, -0.26, 0.028, C.orange);
    k.box(e * 0.3, y, 0.12, 0.26, 0.16, 0.2, C.steel, C.dark);
    for (const t of [-0.07, 0, 0.07]) k.box(e * 0.3 + t, y + 0.16, 0.12, 0.03, 0.03, 0.16, C.shell);
    k.container(e * 0.28, y, 0.37, C.orange, 'u', 0.28);
    k.box(e * -0.26, y + 0.36, 0.02, 0.2, 0.08, 0.2, C.steel, C.dark);
  }
}

export function moonFarm(g: GeoBuilder, o: Frame, level: number, v: number) {
  const k = moonKit(g, o, 0, 0, 0);
  const y = k.plate(0.94, 0.94, 0, 0, 0xa9a296);
  const seed = v * 5.9;
  const crop = [C.leaf, 0x8fa83e, 0x4f9a68][v % 3];
  const ribs = (u: number, f: number, len: number, r: number, n: number, squash: number) => {
    for (let i = 0; i <= n; i++) k.vault(u, y, f - len / 2 + (len * i) / n, 0.02, r + 0.007, 'f', [C.shell, C.shell, C.shell], C.shell, squash);
  };
  const tunnel = (u: number, f: number, len: number, r: number, squash = 1) => {
    k.vault(u, y, f, len, r, 'f', [C.soil, crop, C.leafLight, C.glassLight], C.glass, squash);
    ribs(u, f, len, r, Math.round(len / 0.19), squash);
    k.box(u, y, f + len / 2 + 0.012, r * 0.7, r * 0.75, 0.02, C.shell);
    k.box(u, y + 0.01, f + len / 2 + 0.02, r * 0.45, r * 0.6, 0.02, C.dark);
    k.lamp('lab', u, y + r * squash * 0.5, f + len / 2 + 0.04, seed + u, 0xd8ffb0, r, r * 0.5, 1);
  };
  const tank = (u: number, f: number) => {
    k.round(u, y, f, [[0.07, 0], [0.07, 0.2], [0.03, 0.24], [0, 0.24]], [C.ice, C.steel, C.steel], 10);
    k.round(u, y + 0.1, f, [[0.074, 0], [0.074, 0.015]], C.steel, 10);
  };
  if (level === 1) {
    tunnel(-0.28, -0.04, 0.72, 0.14);
    tunnel(0.06, -0.04, 0.72, 0.14);
    tank(0.35, -0.32);
    k.box(0.35, y, 0.06, 0.2, 0.03, 0.44, C.soil);
    for (let i = 0; i < 4; i++) for (const d of [-0.05, 0.05]) k.dome(0.35 + d, y + 0.03, -0.1 + i * 0.11, 0.035, 0.04, crop, 6, 2);
    k.box(0.34, y, 0.38, 0.1, 0.07, 0.08, C.foil);
  } else if (level === 2) {
    tunnel(-0.12, -0.04, 0.78, 0.29, 1.05);
    k.box(-0.12, y + 0.3, -0.04, 0.05, 0.02, 0.74, C.shell);
    tank(0.34, -0.34);
    tank(0.34, -0.17);
    k.box(0.34, y, 0.14, 0.2, 0.2, 0.26, C.shell, C.orange);
    k.port(0.44, y + 0.07, 0.14, 0, Math.PI / 2, 0.12, 0.08, seed, C.steel);
    k.solar(0.34, y + 0.26, 0.14, 0.2, 0.24, 0, 0.35);
    k.rover(0.34, y, 0.37, Math.PI / 2, C.orange);
  } else {
    // Ярусная ферма: полки зелени за стеклом, розовый свет роста
    const H = 0.2, n = 4;
    k.box(-0.08, y, -0.08, 0.64, 0.06, 0.6, C.dark);
    for (let i = 0; i < n; i++) {
      const y1 = y + 0.06 + i * H;
      k.box(-0.08, y1, -0.08, 0.58, 0.085, 0.54, i % 2 ? C.leafLight : crop);
      k.box(-0.08, y1 + 0.085, -0.08, 0.57, 0.075, 0.53, C.grow);
      k.box(-0.08, y1 + 0.16, -0.08, 0.64, 0.04, 0.6, C.shell);
      for (const [s, t, l] of [[0, 0.24, 0.5], [Math.PI / 2, 0.3, 0.46], [Math.PI, 0.32, 0.5], [-Math.PI / 2, 0.3, 0.46]] as const) {
        k.lamp('lab', -0.08 + Math.sin(s) * (t + 0.02), y1 + 0.09, -0.08 + Math.cos(s) * (t + 0.02), seed + i + s, 0xff9ae0, l, 0.1, 2, s);
      }
    }
    for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(-0.08 + a * 0.3, y, -0.08 + b * 0.28, 0.03, n * H + 0.06, 0.03, C.shell);
    k.dome(-0.08, y + 0.06 + n * H, -0.08, 0.24, 0.14, [C.glass, C.glassLight], 14, 3);
    tank(0.36, -0.32);
    tank(0.36, -0.15);
    k.box(0.36, y, 0.06, 0.05, 0.5, 0.05, C.steel);
    k.box(0.28, y + 0.46, 0.06, 0.2, 0.03, 0.03, C.steel);
    k.box(-0.08, y, 0.24, 0.2, 0.2, 0.06, C.shell, C.orange);
    k.container(0.24, y, 0.38, C.leafLight, 'u', 0.26);
  }
}
