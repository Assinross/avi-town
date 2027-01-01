// Службы и сети колонии: реактор, ледовая станция, рудник, школа с планетарием, госпиталь,
// ангар восстановления, застава. Фасад - к дороге (+f). Силуэт и цвет у каждой службы свои.

import type { GeoBuilder } from '../builder';
import { type Frame } from '../buildings/parts';
import { BEACON, C, COLD, moonKit, WARM, WORK } from './kit';

/** Реактор 2x2: защитный купол со светящимся поясом, машинный зал, рёбра охлаждения, панели. */
export function reactor(g: GeoBuilder, o: Frame, seed: number) {
  const k = moonKit(g, o, 0, 0, 0);
  const y = k.plate(1.94, 1.94, 0, 0, C.pad);
  const u = 0.36, f = -0.34;
  k.round(u, y, f, [[0.56, 0], [0.54, 0.08], [0.47, 0.1], [0.47, 0.34], [0.49, 0.35], [0.49, 0.42], [0.45, 0.43]], [C.dark, C.steel, C.shell, C.steel, 0x57e0d0, C.steel], 22);
  k.dome(u, y + 0.43, f, 0.45, 0.42, [C.shell, C.shell, C.grey, C.orange], 22, 5);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    k.box(u + Math.sin(a) * 0.48, y, f + Math.cos(a) * 0.48, 0.07, 0.36, 0.07, C.grey, C.orange);
    k.lamp('lab', u + Math.sin(a + 0.39) * 0.51, y + 0.385, f + Math.cos(a + 0.39) * 0.51, seed + i, 0x7dfff0, 0.28, 0.07, 1, a + 0.39);
  }
  k.round(u, y + 0.84, f, [[0.1, 0], [0.09, 0.1], [0, 0.11]], [C.steel, C.dark], 10);
  k.lamp('beacon', u, y + 1.0, f, seed * 2, BEACON, 0.07, 0.07);
  // Машинный зал у улицы
  k.vault(-0.42, y, 0.48, 0.92, 0.3, 'u', [C.dark, C.shell, C.shell, C.yellow], C.shell, 1.25);
  for (const t of [-0.46, -0.15, 0.15, 0.46]) k.vault(-0.42 + t, y, 0.48, 0.03, 0.31, 'u', [C.steel, C.steel, C.steel], C.steel, 1.25);
  for (const t of [-0.3, 0.3]) k.port(-0.42 + t, y + 0.12, 0.48, 0.285, 0, 0.14, 0.1, seed + t, C.steel, 'worklight', WORK, 0.25);
  k.box(-0.42, y, 0.77, 0.24, 0.24, 0.1, C.shell, C.yellow);
  k.box(-0.42, y, 0.822, 0.16, 0.19, 0.01, C.dark);
  // Паропровод от реактора к залу
  k.tube(0.06, y + 0.22, 0.3, 0.5, 0.05, 'u', C.orange, C.orange, 8, 0);
  k.tube(0.3, y + 0.22, 0.18, 0.26, 0.05, 'f', C.orange, C.orange, 8, 0);
  // Рёбра охлаждения: высокие светлые пластины с трубками
  for (let i = 0; i < 4; i++) {
    const r = -0.78 + i * 0.2;
    k.box(r, y + 0.06, -0.5, 0.03, 0.62, 0.66, C.shell, C.orange);
    for (const h of [0.2, 0.36, 0.52]) k.box(r, y + h, -0.5, 0.042, 0.018, 0.67, C.red);
    for (const d of [-0.26, 0.26]) k.box(r, y, -0.5 + d, 0.05, 0.08, 0.05, C.dark);
  }
  k.box(-0.48, y + 0.02, -0.12, 0.7, 0.05, 0.05, C.red);
  // Подстанция: трансформаторы и солнечные панели у выезда
  for (const d of [0.34, 0.6]) {
    k.box(d, y, 0.42, 0.18, 0.16, 0.16, 0x7d93a0, C.dark);
    for (const s of [-0.05, 0.05]) k.round(d + s, y + 0.16, 0.42, [[0.016, 0], [0.012, 0.07]], C.orange, 6);
  }
  k.box(0.47, y + 0.25, 0.42, 0.44, 0.014, 0.014, C.steel);
  k.solar(0.32, y + 0.14, 0.76, 0.36, 0.24);
  k.solar(0.74, y + 0.14, 0.76, 0.36, 0.24);
  k.box(0.53, y, 0.74, 0.04, 0.12, 0.04, C.steel);
}

/** Ледовая станция 1x1: бур плавит лёд, вода копится в шаре на опорах. */
export function iceWorks(g: GeoBuilder, o: Frame, seed: number) {
  const k = moonKit(g, o, 0, 0, 0);
  const y = k.plate(0.94, 0.94, 0, 0, C.pad);
  const u = 0.17, f = -0.16;
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.strut(u + a * 0.2, y, f + b * 0.2, u + a * 0.13, y + 0.5, f + b * 0.13, 0.026, C.steel);
  k.round(u, y, f, [[0.05, 0], [0.05, 0.4]], C.blue, 8);
  k.round(u, y + 0.24, f, [[0.19, 0], [0.19, 0.016]], C.steel, 8);
  k.ball(u, y + 0.62, f, 0.235, [C.blue, C.ice, C.ice, C.shell, C.shell, C.shell], 16);
  k.round(u, y + 0.605, f, [[0.241, 0], [0.241, 0.03]], C.blue, 16);
  k.round(u, y + 0.85, f, [[0.05, 0], [0.04, 0.04], [0, 0.045]], C.steel, 8);
  k.lamp('beacon', u, y + 0.94, f, seed * 6.3, BEACON);
  // Насосная с иллюминатором и трубами, буровая мачта
  k.box(-0.22, y, 0.2, 0.36, 0.22, 0.3, C.shell, C.grey);
  k.box(-0.22, y + 0.17, 0.2, 0.37, 0.03, 0.31, C.blue);
  k.box(-0.3, y, 0.355, 0.1, 0.16, 0.01, C.dark);
  k.port(-0.14, y + 0.08, 0.34, 0, 0, 0.1, 0.08, seed * 3.7, C.steel, 'window', WARM);
  k.tube(0.05, y + 0.08, 0.14, 0.24, 0.03, 'u', C.blue, C.blue, 8, 0);
  for (const a of [-1, 1]) k.strut(-0.28 + a * 0.09, y, -0.24, -0.28, y + 0.5, -0.24, 0.022, C.yellow);
  k.strut(-0.28, y, -0.34, -0.28, y + 0.5, -0.24, 0.022, C.yellow);
  k.round(-0.28, y, -0.24, [[0.07, 0], [0.06, 0.04]], C.ice, 8);
  k.round(-0.28, y + 0.04, -0.24, [[0.02, 0], [0.02, 0.44]], C.steel, 6);
  k.round(0.34, y, 0.34, [[0.07, 0], [0.07, 0.03], [0, 0.03]], C.ice, 10);
}

/** Рудник 2x2: буровая вышка, дробилка, транспортёр, отвалы, луноход-самосвал. */
export function moonMine(g: GeoBuilder, o: Frame, seed: number) {
  const k = moonKit(g, o, 0, 0, 0);
  k.box(0, 0, 0, 1.92, 0.016, 1.92, 0x8f8078);
  const y = 0.016, u = -0.38, f = -0.36, H = 1.2;
  k.round(u, y, f, [[0.38, 0], [0.36, 0.06], [0.2, 0.06]], [C.steel, C.grey], 16);
  k.round(u, y + 0.061, f, [[0.2, 0], [0, 0.001]], C.black, 16);
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.strut(u + a * 0.27, y + 0.06, f + b * 0.27, u + a * 0.09, y + H, f + b * 0.09, 0.034, C.yellow);
  for (const [h, r] of [[0.34, 0.225], [0.64, 0.175], [0.92, 0.13]] as const) for (const s of [-1, 1]) {
    k.box(u, y + h, f + s * r, r * 2, 0.02, 0.02, C.yellow);
    k.box(u + s * r, y + h, f, 0.02, 0.02, r * 2, C.yellow);
  }
  k.box(u, y + H, f, 0.3, 0.05, 0.3, C.dark, C.orange);
  k.round(u, y + 0.06, f, [[0.045, 0], [0.045, H]], C.steel, 8);
  k.round(u, y + 0.5, f, [[0.1, 0], [0.1, 0.16]], C.orange, 10);
  k.box(u, y + H + 0.05, f, 0.016, 0.22, 0.016, C.steel);
  k.lamp('beacon', u, y + H + 0.3, f, seed * 5.9, BEACON);
  // Дробилка: корпус с воронкой, иллюминаторы
  k.box(0.5, y, -0.45, 0.58, 0.42, 0.48, 0xa9a29a, C.grey);
  k.box(0.5, y + 0.34, -0.45, 0.59, 0.04, 0.49, C.yellow);
  k.round(0.4, y + 0.42, -0.45, [[0.08, 0], [0.18, 0.16]], C.steel, 10);
  k.round(0.4, y + 0.56, -0.45, [[0.165, 0], [0, 0.03]], C.ore, 10);
  for (const d of [-0.16, 0.16]) k.port(0.5 + d, y + 0.14, -0.21, 0, 0, 0.16, 0.1, seed + d, C.dark, 'worklight', WORK);
  k.port(0.79, y + 0.14, -0.45, 0, Math.PI / 2, 0.24, 0.1, seed * 2, C.dark, 'worklight', WORK);
  k.strut(u + 0.3, y + 0.1, f - 0.05, 0.36, y + 0.66, -0.45, 0.075, C.steel);
  // Отвалы, рельсы не нужны: руду возит луноход
  k.round(0.36, y, 0.5, [[0.38, 0], [0.24, 0.16], [0.05, 0.3], [0, 0.31]], [C.oreDark, C.ore, C.ore], 11);
  k.round(0.74, y, 0.66, [[0.2, 0], [0.04, 0.17], [0, 0.17]], C.oreDark, 9);
  k.strut(0.6, y + 0.12, -0.2, 0.4, y + 0.42, 0.34, 0.06, C.yellow);
  k.rover(-0.3, y, 0.42, 0.9, C.yellow);
  k.container(-0.62, y, 0.74, C.orange);
  k.box(-0.3, y, 0.76, 0.12, 0.1, 0.12, C.foil);
}

/** Школа 2x2: планетарий под стеклянным куполом и два учебных крыла. */
export function academy(g: GeoBuilder, o: Frame, seed: number) {
  const k = moonKit(g, o, 0, 0, 0);
  const y = k.plate(1.94, 1.94);
  for (const s of [-1, 1]) {
    k.box(s * 0.58, y, -0.22, 0.66, 0.5, 0.72, C.shell, C.grey);
    k.box(s * 0.58, y, -0.22, 0.67, 0.05, 0.73, C.dark);
    k.box(s * 0.58, y + 0.25, -0.22, 0.67, 0.03, 0.73, C.blue);
    k.box(s * 0.58, y + 0.5, -0.22, 0.7, 0.03, 0.76, C.blue, C.grey);
    for (const h of [0.09, 0.32]) {
      for (const d of [-0.16, 0.16]) for (const t of [0, Math.PI]) k.port(s * 0.58 + d, y + h, -0.22, 0.355, t, 0.24, 0.12, seed + s + h * 9 + d + t, C.steel);
      for (const d of [-0.17, 0.17]) k.port(s * 0.58, y + h, -0.22 + d, 0.325, s * Math.PI / 2, 0.24, 0.12, seed * 2 + s + h * 9 + d, C.steel);
    }
    k.solar(s * 0.66, y + 0.6, -0.24, 0.36, 0.4, 0, 0.3);
  }
  // Планетарий
  k.round(0, y, 0.0, [[0.46, 0], [0.45, 0.06], [0.44, 0.06], [0.44, 0.4], [0.47, 0.41], [0.47, 0.46], [0.42, 0.47]], [C.dark, C.shell, C.shell, C.blue, C.blue, C.shell], 20);
  k.dome(0, y + 0.47, 0, 0.42, 0.36, [C.glass, 0x5c9cc4, 0x3f6f9e, C.shell], 20, 4);
  for (const t of [-0.85, 0.85]) k.port(0, y + 0.14, 0, 0.428, t, 0.16, 0.18, seed + t, C.steel);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; k.lamp('window', Math.sin(a) * 0.41, y + 0.58, Math.cos(a) * 0.41, seed * 3 + i, COLD, 0.24, 0.12, 2, a); }
  k.round(0, y + 0.82, 0, [[0.06, 0], [0.05, 0.05], [0, 0.06]], C.blue, 10);
  k.box(0, y, 0.48, 0.34, 0.26, 0.16, C.shell, C.blue);
  k.box(0, y + 0.01, 0.562, 0.22, 0.2, 0.01, C.glass);
  k.box(0, y + 0.26, 0.5, 0.42, 0.025, 0.28, C.blue);
  k.lamp('window', 0, y + 0.12, 0.58, seed * 4, WARM, 0.2, 0.18, 1);
  // Двор: ракета-горка, сад, модель планеты
  k.round(-0.6, y, 0.6, [[0.06, 0], [0.07, 0.05], [0.07, 0.2], [0, 0.34]], [C.dark, C.shell, C.orange], 10);
  for (const a of [-1, 1]) k.box(-0.6 + a * 0.08, y, 0.6, 0.05, 0.1, 0.014, C.orange);
  k.dome(0.58, y, 0.62, 0.17, 0.14, [C.leaf, C.leafLight, C.glassLight], 12, 3);
  k.box(0.28, y, 0.76, 0.02, 0.18, 0.02, C.steel);
  k.ball(0.28, y + 0.24, 0.76, 0.07, [C.blue, C.blue, C.leaf, C.blue, C.leaf, C.shell], 10);
  k.box(-0.28, y, 0.72, 0.2, 0.012, 0.2, C.yellow);
}

/** Госпиталь 2x2: белые палаты крестом, красные кресты, посадочный круг. */
export function hospital(g: GeoBuilder, o: Frame, seed: number) {
  const k = moonKit(g, o, 0, 0, 0);
  const y = k.plate(1.94, 1.94);
  const f = -0.2, rows = [C.grey, C.shell, C.shell, C.shell];
  k.vault(0, y, f, 1.66, 0.34, 'u', rows, C.shell, 1.15);
  k.vault(0, y, f + 0.06, 1.34, 0.3, 'f', rows, C.shell, 1.2);
  for (const t of [-0.83, -0.5, 0.5, 0.83]) k.vault(t, y, f, 0.04, 0.35, 'u', [C.red, C.red, C.red], C.red, 1.15);
  for (const t of [-0.66, 0.66]) for (const s of [0, Math.PI]) k.port(t, y + 0.13, f, 0.315, s, 0.18, 0.12, seed + t + s, C.steel, 'window', WARM, 0.2);
  for (const s of [-1, 1]) k.port(s * 0.83, y + 0.12, f, 0, s * Math.PI / 2, 0.3, 0.14, seed * 2 + s, C.steel);
  // Центр: башенка с крестом на крыше - знак виден сверху
  k.box(0, y, f, 0.56, 0.6, 0.56, C.shell, C.shell);
  k.box(0, y + 0.52, f, 0.58, 0.04, 0.58, C.red);
  k.box(0, y + 0.6, f, 0.4, 0.014, 0.13, C.red);
  k.box(0, y + 0.6, f, 0.13, 0.014, 0.4, C.red);
  k.box(0, y + 0.43, f + 0.285, 0.05, 0.08, 0.012, C.red);
  // Вход: стеклянные двери и навес для луноходов
  const e = f + 0.06 + 0.67;
  k.box(0, y, e, 0.3, 0.22, 0.03, C.dark);
  k.box(0, y + 0.01, e + 0.01, 0.26, 0.2, 0.03, C.glass);
  k.box(0, y + 0.26, e + 0.09, 0.5, 0.025, 0.22, C.red, C.shell);
  for (const s of [-1, 1]) k.box(s * 0.22, y, e + 0.17, 0.022, 0.26, 0.022, C.steel);
  k.lamp('window', 0, y + 0.11, e + 0.03, seed * 3, WARM, 0.24, 0.18, 1);
  // Посадочный круг и санитарный луноход
  k.round(0.62, y, 0.56, [[0.28, 0], [0.28, 0.02], [0, 0.021]], C.padDark, 18);
  k.round(0.62, y + 0.005, 0.56, [[0.23, 0], [0.23, 0.02], [0, 0.021]], C.shell, 18);
  k.round(0.62, y + 0.01, 0.56, [[0.2, 0], [0.2, 0.02], [0, 0.021]], C.padDark, 18);
  for (const d of [-0.06, 0.06]) k.box(0.62 + d, y + 0.03, 0.56, 0.03, 0.006, 0.18, C.shell);
  k.box(0.62, y + 0.03, 0.56, 0.1, 0.006, 0.03, C.shell);
  k.rover(-0.56, y, 0.58, 0.5, C.red);
  k.dome(-0.78, y, 0.36, 0.1, 0.1, [C.leaf, C.glassLight], 10, 3);
}

/** Ангар восстановления 2x2: ворота с полосами, кран-балка, ремонтный луноход; уровни добавляют посты. */
export function repairBase(g: GeoBuilder, o: Frame, level: number, seed: number) {
  const k = moonKit(g, o, 0, 0, 0);
  const y = k.plate(1.94, 1.94, 0, 0, C.pad);
  const f = -0.3;
  k.vault(-0.1, y, f, 1.5, 0.5, 'u', [C.dark, C.orange, C.shell, C.shell, C.orange], C.shell, 1.15);
  for (const t of [-0.75, -0.25, 0.25, 0.75]) k.vault(-0.1 + t, y, f, 0.045, 0.512, 'u', [C.steel, C.steel, C.steel, C.steel], C.steel, 1.15);
  for (const d of [-0.44, 0.24]) {
    k.box(d, y, 0.1, 0.5, 0.42, 0.28, C.shell, C.orange);
    k.box(d, y, 0.245, 0.4, 0.34, 0.012, C.dark);
    k.box(d, y, 0.25, 0.36, 0.31, 0.014, C.steel);
    for (let i = 1; i < 6; i++) k.box(d, y + i * 0.052, 0.256, 0.36, 0.008, 0.012, C.dark);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.box(d + s * 0.215, y + i * 0.09, 0.25, 0.035, 0.045, 0.016, i % 2 ? C.black : C.yellow);
    k.lamp('worklight', d, y + 0.38, 0.27, seed + d, WORK, 0.2, 0.05, 1);
  }
  k.port(0.65, y + 0.14, f, 0, Math.PI / 2, 0.4, 0.16, seed, C.steel, 'worklight', WORK);
  // Кран у выезда
  k.box(0.82, y, 0.5, 0.09, 0.9, 0.09, C.yellow);
  k.box(0.52, y + 0.86, 0.5, 0.74, 0.06, 0.06, C.yellow);
  k.box(0.94, y + 0.84, 0.5, 0.12, 0.1, 0.1, C.dark);
  k.box(0.24, y + 0.5, 0.5, 0.012, 0.36, 0.012, C.black);
  k.container(0.24, y + 0.36, 0.5, C.teal, 'u', 0.26);
  k.lamp('beacon', 0.82, y + 0.96, 0.5, seed * 3, 0xffb45a);
  k.rover(-0.45, y, 0.6, 0.3, C.orange);
  k.rover(-0.1, y, 0.68, -0.2, C.orange);
  k.container(0.66, y, 0.78, C.grey);
  if (level >= 1) for (const t of [-0.5, 0, 0.5]) k.solar(-0.1 + t, y + 0.6, f, 0.34, 0.3, 0, 0.1);
  if (level >= 2) { k.dish(-0.1, y + 0.6, f - 0.2, 0.16, 0.24); k.container(0.66, y + 0.13, 0.78, C.orange); }
}

/** Застава 2x2: ангар броневика, вышка, стенка из мешков с реголитом. */
export function outpostBase(g: GeoBuilder, o: Frame, seed: number) {
  const k = moonKit(g, o, 0, 0, 0);
  const olive = 0x7f8f6c, y = k.plate(1.94, 1.94, 0, 0, C.pad);
  k.vault(-0.16, y, -0.24, 1.14, 0.5, 'f', [C.dark, olive, olive, 0x94a37f], olive, 1.05);
  for (const t of [-0.57, -0.19, 0.19, 0.57]) k.vault(-0.16, y, -0.24 + t, 0.045, 0.512, 'f', [0x5f6d50, 0x5f6d50, 0x5f6d50, 0x5f6d50], 0x5f6d50, 1.05);
  k.box(-0.16, y, 0.35, 0.58, 0.36, 0.014, C.dark);
  for (const s of [-1, 1]) k.box(-0.16 + s * 0.14, y, 0.358, 0.26, 0.33, 0.014, C.steel);
  for (let i = 0; i < 6; i++) k.box(-0.39 + i * 0.092, y, 0.368, 0.046, 0.05, 0.012, i % 2 ? C.black : C.yellow);
  k.lamp('worklight', -0.16, y + 0.42, 0.37, seed, WORK, 0.3, 0.05, 1);
  // Вышка с прожектором
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(0.66 + a * 0.12, y, -0.55 + b * 0.12, 0.028, 0.8, 0.028, C.steel);
  for (const h of [0.26, 0.52]) k.box(0.66, y + h, -0.55, 0.26, 0.016, 0.26, C.steel);
  k.box(0.66, y + 0.8, -0.55, 0.36, 0.1, 0.36, olive);
  k.box(0.66, y + 0.9, -0.55, 0.32, 0.1, 0.32, C.window);
  k.box(0.66, y + 1.0, -0.55, 0.4, 0.03, 0.4, 0x5f6d50);
  k.lamp('worklight', 0.66, y + 0.95, -0.36, seed * 2, WORK, 0.26, 0.08, 1);
  k.lamp('beacon', 0.66, y + 1.08, -0.55, seed * 5.3, BEACON);
  // Стенка из мешков вдоль выезда, ящики, броневик
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) {
    k.box(s * 0.62 + (i - 2) * 0.13 * (s > 0 ? 1 : 0.9), y, 0.82, 0.12, 0.07, 0.1, 0xb8ad97, 0xc8bea9);
    if (i < 4) k.box(s * 0.62 + (i - 1.5) * 0.13 * (s > 0 ? 1 : 0.9), y + 0.07, 0.82, 0.12, 0.06, 0.09, 0xaca18b, 0xc8bea9);
  }
  k.rover(0.56, y, 0.24, 0.2, olive);
  k.container(0.66, y, -0.02, 0x5f6d50);
  k.box(0.78, y, 0.5, 0.12, 0.1, 0.1, C.foil);
}

const LAB = 0x49c0e0;

/** Лаборатория 2x2: корпус с лентами окон; 1 - купол, 2 - обсерватория, 3 - башня с кольцом ускорителя. */
export function moonLab(g: GeoBuilder, o: Frame, tier: number, seed: number) {
  const k = moonKit(g, o, 0, 0, 0);
  const y = k.plate(1.94, 1.94);
  const wing = (u: number, f: number, su: number, sf: number, floors: number) => {
    const H = 0.25;
    k.box(u, y, f, su, floors * H, sf, C.shell, C.grey);
    k.box(u, y, f, su + 0.012, 0.04, sf + 0.012, C.dark);
    for (let i = 0; i < floors; i++) {
      k.box(u, y + i * H + 0.09, f, su + 0.014, 0.1, sf + 0.014, C.window);
      k.box(u, y + (i + 1) * H - 0.03, f, su + 0.03, 0.03, sf + 0.03, i === floors - 1 ? LAB : C.shell, C.grey);
      for (const s of [-1, 1]) {
        for (const t of [-su / 2 + 0.01, 0, su / 2 - 0.01]) k.box(u + t, y + i * H, f + s * (sf / 2 + 0.004), 0.03, H - 0.02, 0.02, C.shell);
        k.lamp('lab', u, y + i * H + 0.14, f + s * (sf / 2 + 0.03), seed + i * 2.1 + s + u, COLD, su * 0.85, 0.09, 2);
      }
    }
  };
  // Вход со стеклянным тамбуром
  const entry = (u: number, f: number) => {
    k.box(u, y, f, 0.3, 0.24, 0.16, C.shell, LAB);
    k.box(u, y + 0.01, f + 0.082, 0.2, 0.19, 0.012, C.glass);
    k.lamp('window', u, y + 0.11, f + 0.1, seed * 3, COLD, 0.18, 0.17, 1);
  };
  if (tier === 1) {
    wing(-0.46, -0.1, 0.84, 0.96, 1);
    k.round(0.46, y, -0.3, [[0.45, 0], [0.44, 0.06], [0.43, 0.06], [0.43, 0.24], [0.45, 0.25], [0.45, 0.29]], [C.dark, C.shell, C.window, LAB, LAB], 20);
    k.dome(0.46, y + 0.29, -0.3, 0.43, 0.36, [C.glass, C.glassLight, C.glass, C.shell], 20, 4);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.28; k.lamp('lab', 0.46 + Math.sin(a) * 0.42, y + 0.42, -0.3 + Math.cos(a) * 0.42, seed + i, COLD, 0.24, 0.14, 2, a); }
    k.solar(-0.62, y + 0.34, -0.1, 0.36, 0.5, 0, 0.25);
    k.solar(-0.24, y + 0.34, -0.1, 0.3, 0.5, 0, 0.25);
    entry(-0.3, 0.44);
  } else if (tier === 2) {
    wing(0, -0.42, 1.6, 0.66, 2);
    k.round(-0.42, y, 0.28, [[0.35, 0], [0.34, 0.42], [0.38, 0.43], [0.38, 0.48]], [C.shell, LAB, C.shell], 18);
    k.dome(-0.42, y + 0.48, 0.28, 0.36, 0.34, [C.shell, C.shell, C.grey], 18, 4);
    // Телескоп в прорези купола
    k.strut(-0.42, y + 0.6, 0.3, -0.26, y + 1.0, 0.56, 0.13, C.dark);
    k.strut(-0.3, y + 0.9, 0.49, -0.24, y + 1.05, 0.59, 0.16, LAB);
    k.dish(0.5, y + 0.5, -0.5, 0.17, 0.16, -0.4);
    k.box(0.05, y + 0.5, -0.45, 0.3, 0.09, 0.26, C.steel, C.dark);
    entry(0.24, 0.0);
    k.dome(0.6, y, 0.56, 0.18, 0.15, [C.leaf, C.leafLight, C.glassLight], 12, 3);
  } else {
    wing(-0.5, -0.36, 0.74, 0.8, 2);
    const u = 0.42, f = -0.24, n = 6, H = 0.24;
    for (let i = 0; i < n; i++) {
      const y1 = y + i * H;
      k.round(u, y1, f, [[0.33, 0], [0.33, 0.07], [0.3, 0.08], [0.3, 0.19], [0.33, 0.2], [0.33, 0.24]], [C.shell, C.shell, C.window, C.shell, i % 2 ? C.shell : LAB], 16);
      for (const t of [0, 2.1, 4.2]) k.lamp('lab', u + Math.sin(t + i) * 0.32, y1 + 0.13, f + Math.cos(t + i) * 0.32, seed + i + t, COLD, 0.24, 0.09, 2, t + i);
    }
    const top = y + n * H;
    k.dome(u, top, f, 0.32, 0.18, [C.glass, C.glassLight, C.shell], 16, 3);
    k.box(u, top + 0.16, f, 0.018, 0.36, 0.018, C.steel);
    k.lamp('beacon', u, top + 0.55, f, seed * 2, BEACON);
    // Кольцо ускорителя вокруг башни
    k.round(u, y + 0.84, f, [[0.47, 0], [0.5, 0.05], [0.47, 0.1]], LAB, 22);
    k.round(u, y + 0.84, f, [[0.47, 0.1], [0.4, 0.1]], C.steel, 22);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283 + 0.4; k.strut(u + Math.sin(a) * 0.3, y + 0.89, f + Math.cos(a) * 0.3, u + Math.sin(a) * 0.48, y + 0.89, f + Math.cos(a) * 0.48, 0.05, C.steel); }
    k.solar(-0.5, y + 0.6, -0.36, 0.6, 0.5, 0, 0.25);
    entry(-0.2, 0.14);
    k.round(0.5, y, 0.64, [[0.12, 0], [0.12, 0.16], [0, 0.22]], [C.ice, C.steel], 12);
    k.round(0.76, y, 0.64, [[0.1, 0], [0.1, 0.16], [0, 0.22]], [C.ice, C.steel], 12);
  }
  k.rover(-0.66, y, 0.7, 1.4, LAB);
}

/** Мастерская 2x2: цех с фонарями на крыше, ворота, кран-балка над двором, контейнеры. */
export function moonWorkshop(g: GeoBuilder, o: Frame, seed: number) {
  const k = moonKit(g, o, 0, 0, 0);
  const y = k.plate(1.94, 1.94, 0, 0, C.pad), f = -0.34;
  k.box(0, y, f, 1.66, 0.5, 0.98, C.grey, C.steel);
  k.box(0, y, f, 1.67, 0.06, 0.99, C.dark);
  k.box(0, y + 0.4, f, 1.68, 0.06, 1.0, C.blue);
  for (let i = -4; i <= 4; i++) for (const s of [-1, 1]) k.box(i * 0.205, y, f + s * 0.492, 0.03, 0.5, 0.02, C.seam);
  // Пилообразная крыша со светом
  for (let i = 0; i < 4; i++) {
    const u = -0.62 + i * 0.41;
    k.strut(u - 0.19, y + 0.5, f, u + 0.14, y + 0.66, f, 0.03, C.shell);
    k.box(u + 0.14, y + 0.5, f, 0.03, 0.17, 0.86, C.glassLight);
    g.boxM(k.mat(u - 0.025, y + 0.575, f).multiply(k.tiltF(0.45)), 0.37, 0.025, 0.88, C.shell, C.shell);
    k.lamp('workshop', u + 0.14, y + 0.58, f + 0.45, seed + i, WORK, 0.14, 0.12, 1);
  }
  for (const u of [-0.42, 0.42]) {
    k.box(u, y, 0.155, 0.56, 0.37, 0.016, C.dark);
    k.box(u, y, 0.163, 0.5, 0.33, 0.016, C.steel);
    for (let i = 1; i < 6; i++) k.box(u, y + i * 0.055, 0.17, 0.5, 0.008, 0.014, C.dark);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.box(u + s * 0.275, y + i * 0.09, 0.166, 0.036, 0.045, 0.018, i % 2 ? C.black : C.yellow);
    k.lamp('workshop', u, y + 0.41, 0.19, seed * 2 + u, WORK, 0.24, 0.05, 1);
  }
  // Козловой кран
  for (const s of [-1, 1]) for (const d of [0.34, 0.82]) k.box(s * 0.84, y, d, 0.04, 0.62, 0.04, C.yellow);
  for (const d of [0.34, 0.82]) k.box(0, y + 0.6, d, 1.74, 0.05, 0.045, C.yellow);
  k.box(0.2, y + 0.63, 0.58, 0.14, 0.07, 0.54, C.dark);
  k.box(0.2, y + 0.3, 0.58, 0.012, 0.34, 0.012, C.black);
  k.container(0.2, y + 0.18, 0.58, C.orange);
  k.container(-0.56, y, 0.72, C.blue);
  k.container(-0.56, y + 0.13, 0.72, C.teal);
  k.rover(-0.14, y, 0.66, 0.1, C.yellow);
  k.box(0.66, y, 0.7, 0.14, 0.12, 0.14, C.foil);
}

/** Радар 1x1: большая тарелка на поворотной опоре и аппаратная. */
export function moonRadar(g: GeoBuilder, o: Frame, seed: number) {
  const k = moonKit(g, o, 0, 0, 0);
  const y = k.plate(0.94, 0.94, 0, 0, C.pad);
  k.round(0.08, y, -0.08, [[0.24, 0], [0.22, 0.07], [0.12, 0.1], [0.1, 0.42], [0.15, 0.46], [0.15, 0.52]], [C.dark, C.grey, C.shell, LAB, C.steel], 14);
  const m = k.mat(0.08, y + 0.6, -0.08, 0.5, 0.75);
  g.lathe(m, [[0.05, -0.05], [0.26, 0.04], [0.4, 0.17]], 18, [C.grey, C.grey]);
  g.lathe(m, [[0.4, 0.17], [0.385, 0.172]], 18, LAB);
  g.lathe(m, [[0.385, 0.171], [0.25, 0.055], [0, 0.005]], 18, [C.shell, 0xdfe6ec], true);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * 6.283, p = k.tip(m, Math.cos(a) * 0.3, 0.1, Math.sin(a) * 0.3), q = k.tip(m, 0, 0.36, 0);
    k.strut(p[0], p[1], p[2], q[0], q[1], q[2], 0.014, C.steel);
  }
  const q = k.tip(m, 0, 0.36, 0);
  k.box(q[0], q[1] - 0.03, q[2], 0.06, 0.06, 0.06, C.orange);
  k.lamp('beacon', q[0], q[1] + 0.05, q[2], seed * 3, BEACON);
  k.box(-0.28, y, 0.26, 0.3, 0.2, 0.24, C.shell, C.grey);
  k.box(-0.28, y + 0.16, 0.26, 0.31, 0.03, 0.25, LAB);
  k.port(-0.28, y + 0.06, 0.38, 0, 0, 0.14, 0.07, seed, C.steel, 'lab', COLD);
  k.box(0.34, y, 0.34, 0.12, 0.1, 0.1, C.foil);
}

/** Автопарк 2x2: навес на колоннах, под ним лунобусы, зарядные столбы, диспетчерская. */
export function roverDepot(g: GeoBuilder, o: Frame, seed: number) {
  const k = moonKit(g, o, 0, 0, 0);
  const y = k.plate(1.94, 1.94, 0, 0, C.pad), teal = C.teal;
  k.box(0, y, -0.66, 1.7, 0.42, 0.46, C.shell, C.grey);
  k.box(0, y + 0.33, -0.66, 1.72, 0.05, 0.48, teal);
  for (const u of [-0.6, -0.2, 0.2, 0.6]) k.port(u, y + 0.13, -0.43, 0, 0, 0.24, 0.12, seed + u, C.steel);
  // Навес с солнечными панелями
  for (const u of [-0.84, -0.28, 0.28, 0.84]) k.strut(u, y, -0.02, u, y + 0.46, 0.06, 0.04, C.steel);
  k.box(0, y + 0.46, 0.04, 1.8, 0.035, 0.84, teal, C.shell);
  for (const u of [-0.6, 0, 0.6]) k.solar(u, y + 0.52, 0.04, 0.5, 0.66, 0, 0.08);
  for (const u of [-0.56, 0, 0.56]) {
    k.box(u + 0.28, y, 0.02, 0.016, 0.004, 0.9, C.yellow);
    k.box(u + 0.2, y, -0.34, 0.05, 0.2, 0.05, C.shell, teal);
    k.lamp('lab', u + 0.2, y + 0.15, -0.3, seed * 2 + u, 0x8dffd0, 0.05, 0.08, 1);
  }
  for (const [u, f] of [[-0.56, 0.06], [0, 0.12]] as const) {
    k.box(u, y + 0.05, f, 0.2, 0.17, 0.54, C.shell, C.grey);
    k.box(u, y + 0.11, f, 0.206, 0.07, 0.5, C.window);
    k.box(u, y + 0.05, f, 0.208, 0.03, 0.55, teal);
    for (const s of [-1, 1]) for (const d of [-0.18, 0, 0.18]) k.box(u + s * 0.1, y, f + d, 0.04, 0.08, 0.1, C.black);
  }
  k.rover(0.56, y, 0.72, 0.4, teal);
  k.box(-0.8, y, 0.78, 0.03, 0.5, 0.03, C.steel);
  k.box(-0.8, y + 0.36, 0.78, 0.2, 0.16, 0.03, teal, C.shell);
  k.lamp('sign', -0.8, y + 0.44, 0.805, seed * 4, COLD, 0.16, 0.12, 2);
}

/** Основание ПВО 1x1: шестигранная площадка, вал из реголита, снаряды, мачта с датчиком. Орудие ставит cityMesh. */
export function turretBase(g: GeoBuilder, o: Frame, color: number, seed: number) {
  const k = moonKit(g, o, 0, 0, 0);
  k.round(0, 0, 0, [[0.47, 0], [0.45, 0.05], [0, 0.0505]], [C.steel, C.pad], 8);
  k.round(0, 0.05, 0, [[0.36, 0], [0.36, 0.006], [0, 0.0065]], color, 20);
  k.round(0, 0.05, 0, [[0.32, 0], [0.32, 0.01], [0, 0.0105]], C.padDark, 20);
  // Вал: сегменты брони с трёх сторон, выход к дороге открыт
  for (let i = 1; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, du = Math.sin(a) * 0.4, df = Math.cos(a) * 0.4;
    g.boxM(k.mat(du, 0.05, df, a), 0.27, 0.11, 0.06, 0xaaa59c, C.shellWarm);
    if (i % 2) g.boxM(k.mat(du * 1.03, 0.085, df * 1.03, a), 0.14, 0.03, 0.06, color);
  }
  k.round(0, 0.05, 0, [[0.2, 0], [0.18, 0.08], [0.22, 0.085], [0.22, 0.115], [0, 0.116]], [C.dark, C.steel, C.steel, C.grey], 14);
  for (const s of [-1, 1]) k.box(s * 0.13, 0.16, 0, 0.04, 0.14, 0.16, C.grey);
  k.box(0.27, 0.06, 0.24, 0.1, 0.07, 0.08, C.foil);
  k.box(-0.3, 0.05, -0.3, 0.022, 0.4, 0.022, C.steel);
  k.lamp('beacon', -0.3, 0.48, -0.3, seed, BEACON);
}
