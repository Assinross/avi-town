// Лунная стройка: печатный портал на рельсах, каркас купола растёт поясами, внизу уже готовая
// оболочка. По высоте каркаса видно, сколько осталось. Кран ставит construction.ts - только большим.

import type { GeoBuilder } from '../builder';
import { type Frame } from '../buildings/parts';
import { C, moonKit } from './kit';

export function moonSite(g: GeoBuilder, o: Frame, su: number, sf: number, progress: number, seed: number) {
  const k = moonKit(g, o, 0, 0, 0);
  const y = k.plate(su - 0.06, sf - 0.06, 0, 0, C.pad);
  const size = Math.min(su, sf), r = size * 0.33, H = r * 1.05;
  const p = Math.max(0, Math.min(1, progress));
  k.round(0, y, 0, [[r + 0.04, 0], [r + 0.03, 0.045], [0, 0.046]], [C.dark, C.padDark], 16);
  const at = (t: number, turn: number) => {
    const a = t * Math.PI / 2;
    return [Math.sin(turn) * Math.cos(a) * r, y + 0.045 + Math.sin(a) * H, Math.cos(turn) * Math.cos(a) * r] as const;
  };
  // Каркас: рёбра поднимаются раньше оболочки
  const ribs = 8, steps = 4, built = Math.ceil(p * 1.3 * steps);
  for (let i = 0; i < ribs; i++) for (let j = 0; j < Math.min(steps, built); j++) {
    const a = at(j / steps, (i / ribs) * Math.PI * 2), b = at((j + 1) / steps, (i / ribs) * Math.PI * 2);
    k.strut(a[0], a[1], a[2], b[0], b[1], b[2], 0.018 * Math.max(1, size * 0.7), C.orange);
  }
  const bands = Math.floor(p * steps);
  if (bands > 0) k.round(0, y + 0.045, 0, Array.from({ length: bands + 1 }, (_, i) => {
    const a = (i / steps) * (Math.PI / 2);
    return [Math.cos(a) * r * 0.965, Math.sin(a) * H * 0.965] as const;
  }), [C.shell, C.grey], 16, true);
  // Портал принтера: едет вдоль участка вместе с ходом стройки
  const z = (p - 0.5) * sf * 0.5, h = H + 0.16, e = su / 2 - 0.09;
  for (const s of [-1, 1]) {
    k.box(s * e, y, 0, 0.03, 0.014, sf - 0.16, C.steel);
    k.box(s * e, y + 0.014, z, 0.035, h, 0.05, C.yellow);
    k.box(s * e, y + 0.014, z, 0.06, 0.04, 0.12, C.dark);
  }
  k.box(0, y + h, z, e * 2, 0.04, 0.045, C.yellow);
  const n = Math.sin(seed) * e * 0.5;
  k.box(n, y + h - 0.05, z, 0.08, 0.1, 0.08, C.dark);
  k.box(n, y + h - 0.12, z, 0.02, 0.07, 0.02, C.steel);
  k.lamp('worklight', n, y + h - 0.08, z + 0.05, seed, 0xffe2b0, 0.08, 0.05, 1);
  // Материал и маячки по углам
  k.box(-e + 0.1, y, sf / 2 - 0.12, 0.13, 0.08, 0.1, C.foil);
  k.round(e - 0.1, y, sf / 2 - 0.13, [[0.045, 0], [0.045, 0.1], [0, 0.11]], C.shell, 8);
  for (const a of [-1, 1]) k.box(a * (su / 2 - 0.05), y, -sf / 2 + 0.06, 0.03, 0.09, 0.03, C.orange);
}

/** Разборка перед стройкой побольше: от старого купола осталось кольцо с рёбрами, панели сложены стопками, луноход увозит детали. */
export function moonDismantle(g: GeoBuilder, o: Frame, su: number, sf: number, seed: number) {
  const k = moonKit(g, o, 0, 0, 0), big = Math.min(su, sf);
  const y = k.plate(su - 0.06, sf - 0.06, 0, 0, C.pad), r = Math.min(0.34, big * 0.33), u = -su / 2 + r + 0.12, turn = seed * 1.7;
  k.round(u, y, 0, [[r + 0.03, 0], [r + 0.03, 0.06], [r - 0.03, 0.06], [r - 0.03, 0.01], [0, 0.01]], [C.shell, C.orange, C.grey, C.padDark], 14, true);
  for (let i = 0; i < 6; i++) {
    const a = turn + i * 1.05, h = i % 2 ? 0.1 : 0.2;
    k.strut(u + Math.sin(a) * r, y + 0.05, Math.cos(a) * r, u + Math.sin(a) * r * 0.82, y + 0.05 + h, Math.cos(a) * r * 0.82, 0.02, C.steel);
  }
  const free = su / 2 - 0.16;
  for (let i = 0; i < 3; i++) k.box(free, y + i * 0.03, -sf / 2 + 0.2, 0.2, 0.025, 0.16, i % 2 ? C.grey : C.shell, i % 2 ? undefined : C.solar);
  k.container(free - 0.02, y, sf / 2 - 0.15, C.teal, 'u', 0.2);
  k.rover(su > 1.2 ? 0.12 : 0.02, y, sf / 2 - 0.2, turn, C.yellow);
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(a * (su / 2 - 0.05), y, b * (sf / 2 - 0.05), 0.03, 0.09, 0.03, C.orange);
}
