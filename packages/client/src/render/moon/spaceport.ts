// Космопорт 3x3 - сердце колонии: круглая пусковая площадка с кораблём, башня обслуживания,
// терминал со стеклянной вышкой диспетчеров, топливные шары и груз у выезда. Фасад - к дороге (+f).

import type { GeoBuilder } from '../builder';
import type { Frame } from '../buildings/parts';
import { BEACON, C, COLD, moonKit, WARM, WORK } from './kit';

/** Корабль на опорах: стоит на площадке и виден с любого конца карты. */
function rocket(k: ReturnType<typeof moonKit>, u: number, f: number, y: number, seed: number) {
  const r = 0.19;
  // Сопла и опоры
  for (const [a, b] of [[-0.07, -0.05], [0.07, -0.05], [0, 0.08]] as const) k.round(u + a, y + 0.06, f + b, [[0.075, 0], [0.035, 0.12]], C.black, 8);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2, du = Math.sin(a), df = Math.cos(a);
    k.box(u + du * 0.3, y, f + df * 0.3, 0.09, 0.02, 0.09, C.dark);
    k.strut(u + du * 0.29, y + 0.02, f + df * 0.29, u + du * 0.15, y + 0.34, f + df * 0.15, 0.028, C.steel);
  }
  // Корпус: белый, оранжевый пояс, тёмный нос
  k.round(u, y + 0.18, f, [[0.13, 0], [r, 0.08], [r, 0.3], [r, 0.38], [r, 0.78]], [C.dark, C.shell, C.orange, C.shell], 16);
  k.round(u, y + 0.96, f, [[r, 0], [r * 0.93, 0.14], [r * 0.7, 0.28], [r * 0.36, 0.4], [0, 0.46]], [C.shell, C.shell, C.orange, C.orange], 16, true);
  // Кили
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2, du = Math.sin(a), df = Math.cos(a);
    const along = Math.abs(du) > 0.5;
    k.box(u + du * 0.25, y + 0.2, f + df * 0.25, along ? 0.16 : 0.025, 0.2, along ? 0.025 : 0.16, C.orange);
    k.box(u + du * 0.22, y + 0.4, f + df * 0.22, along ? 0.09 : 0.02, 0.12, along ? 0.02 : 0.09, C.orange);
  }
  // Иллюминаторы, люк и шов
  for (const turn of [-0.5, 0, 0.5, Math.PI - 0.4, Math.PI + 0.4]) k.port(u, y + 0.84, f, r - 0.012, turn, 0.05, 0.06, seed + turn, C.grey);
  k.port(u, y + 0.58, f, r - 0.012, 0.9, 0.09, 0.13, seed * 1.7, C.steel);
  k.round(u, y + 0.76, f, [[r + 0.004, 0], [r + 0.004, 0.012]], C.seam, 16);
}

export function spaceport(g: GeoBuilder, o: Frame, seed: number) {
  const k = moonKit(g, o, 0, 0, 0);
  const pu = -0.38, pf = -0.32;
  // Плита порта со швами и жёлтой кромкой у выезда
  k.box(0, 0, 0, 2.92, 0.03, 2.92, C.steel, C.pad);
  for (const t of [-0.97, 0, 0.97]) {
    k.box(t, 0.03, 0, 0.014, 0.003, 2.9, C.padDark);
    k.box(0, 0.03, t, 2.9, 0.003, 0.014, C.padDark);
  }
  // Пусковой круг: борт, жёлтое кольцо, подпалины, крест наведения
  const ring = (r: number, y: number, color: number) => k.round(pu, 0.03, pf, [[r, 0], [r, y], [0, y + 0.0005]], color, 28);
  ring(1.0, 0.035, C.grey);
  ring(0.94, 0.04, C.dark);
  ring(0.84, 0.044, C.yellow);
  ring(0.77, 0.048, 0x6f7883);
  ring(0.42, 0.052, 0x59616b);
  ring(0.27, 0.056, 0x3d434b);
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) k.box(pu + a * 0.6, 0.078, pf + b * 0.6, a ? 0.24 : 0.05, 0.006, a ? 0.05 : 0.24, C.shell);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, u = pu + Math.sin(a) * 0.97, f = pf + Math.cos(a) * 0.97;
    k.box(u, 0.06, f, 0.045, 0.035, 0.045, i % 2 ? C.orange : C.shell);
    if (i % 2) k.lamp('beacon', u, 0.11, f, seed + i, i % 4 === 1 ? COLD : 0xffb45a, 0.05, 0.05);
  }
  rocket(k, pu, pf, 0.085, seed);

  // Башня обслуживания: четыре стойки, площадки, рукав к люку, маяк
  const tu = pu - 0.46, tf = pf - 0.5, H = 1.38;
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(tu + a * 0.1, 0.07, tf + b * 0.1, 0.026, H, 0.026, C.red);
  for (let y = 0.3; y < H; y += 0.27) {
    k.box(tu, y, tf, 0.25, 0.02, 0.25, C.dark, C.steel);
    k.box(tu, y + 0.12, tf + 0.1, 0.2, 0.016, 0.016, C.red);
    k.box(tu + 0.1, y + 0.12, tf, 0.016, 0.016, 0.2, C.red);
  }
  k.box(tu, H + 0.07, tf, 0.28, 0.03, 0.28, C.dark, C.yellow);
  k.box(tu, H + 0.1, tf, 0.02, 0.24, 0.02, C.steel);
  k.lamp('beacon', tu, H + 0.36, tf, seed * 2.3, BEACON, 0.07, 0.07);
  k.strut(tu + 0.1, 0.99, tf + 0.1, pu - 0.13, 0.99, pf - 0.14, 0.06, C.shell);
  k.strut(tu + 0.1, 0.62, tf + 0.1, pu - 0.13, 0.6, pf - 0.14, 0.03, C.orange);

  // Терминал: стеклянный свод вдоль улицы, вход с козырьком, табло
  const eu = 0.74, ef = 0.94;
  k.box(eu, 0.03, ef, 1.3, 0.03, 0.74, C.dark);
  k.vault(eu, 0.06, ef, 1.2, 0.32, 'u', [C.shell, C.glass, C.glassLight, C.shell], C.shell, 1.15);
  for (const t of [-0.6, -0.3, 0, 0.3, 0.6]) k.vault(eu + t, 0.06, ef, 0.035, 0.33, 'u', [C.shell, C.shell, C.shell], C.shell, 1.15);
  for (const t of [-0.45, 0.45, 0.15]) k.lamp('window', eu + t, 0.24, ef + 0.31, seed + t, WARM, 0.22, 0.14, 2);
  k.box(eu - 0.15, 0.06, ef + 0.3, 0.3, 0.24, 0.1, C.shell);
  k.box(eu - 0.15, 0.07, ef + 0.352, 0.22, 0.18, 0.01, C.window);
  k.box(eu - 0.15, 0.3, ef + 0.35, 0.36, 0.022, 0.2, C.orange);
  k.lamp('shopwindow', eu - 0.15, 0.16, ef + 0.37, seed * 3.1, WARM, 0.22, 0.18, 2);
  k.box(eu - 0.15, 0.322, ef + 0.38, 0.3, 0.07, 0.02, C.black);
  k.lamp('sign', eu - 0.15, 0.357, ef + 0.4, seed * 4.1, COLD, 0.26, 0.05, 2);

  // Вышка диспетчеров: ствол, стеклянная кабина, крыша с антеннами
  const cu = 1.12, cf = 0.18;
  k.round(cu, 0.03, cf, [[0.17, 0], [0.11, 0.12], [0.1, 0.84], [0.22, 0.95]], [C.grey, C.shell, C.orange], 12);
  k.round(cu, 0.98, cf, [[0.22, 0], [0.26, 0.15]], C.window, 12);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; k.strut(cu + Math.sin(a) * 0.222, 0.98, cf + Math.cos(a) * 0.222, cu + Math.sin(a) * 0.264, 1.13, cf + Math.cos(a) * 0.264, 0.016, C.shell); }
  k.round(cu, 1.13, cf, [[0.28, 0], [0.28, 0.03], [0.1, 0.08], [0, 0.085]], C.shell, 12);
  for (const a of [0, Math.PI / 2]) k.lamp('window', cu + Math.sin(a) * 0.27, 1.06, cf + Math.cos(a) * 0.27, seed * 5 + a, COLD, 0.3, 0.1, 1, a);
  k.box(cu, 1.2, cf, 0.015, 0.3, 0.015, C.steel);
  k.lamp('beacon', cu, 1.52, cf, seed * 7.1, BEACON);
  k.dish(cu + 0.14, 1.16, cf - 0.08, 0.1, 0.05, 2.2);

  // Топливо: два шара на опорах, обвязка трубами к площадке
  for (const [u, f, color] of [[0.98, -0.5, C.shell], [0.98, -1.06, C.ice]] as const) {
    k.round(u, 0.03, f, [[0.17, 0], [0.17, 0.05]], C.dark, 12);
    k.ball(u, 0.32, f, 0.235, color);
    k.round(u, 0.3, f, [[0.24, 0], [0.24, 0.035]], C.orange, 14);
    for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(u + a * 0.15, 0.03, f + b * 0.15, 0.025, 0.28, 0.025, C.steel);
    k.box(u, 0.55, f, 0.07, 0.03, 0.07, C.steel);
  }
  k.box(0.98, 0.14, -0.78, 0.04, 0.04, 0.3, C.steel);
  k.box(0.72, 0.1, -0.5, 0.4, 0.04, 0.04, C.steel);
  k.box(0.56, 0.03, -0.5, 0.08, 0.14, 0.08, C.yellow);

  // Груз у выезда: контейнеры, погрузчик, жёлтая дорожка
  k.container(-1.16, 0.03, 1.2, C.teal);
  k.container(-0.8, 0.03, 1.2, C.orange);
  k.container(-1.0, 0.16, 1.2, C.grey);
  k.container(-1.2, 0.03, 0.98, C.blue);
  for (let i = 0; i < 4; i++) k.box(-0.38, 0.033, 0.76 + i * 0.19, 0.05, 0.004, 0.11, C.yellow);
  k.rover(-0.14, 0.03, 1.12, 0.5, C.yellow);
  // Мачты света по углам
  for (const [u, f] of [[-1.36, -1.36], [1.36, -1.36], [-1.36, 0.72]] as const) {
    k.box(u, 0.03, f, 0.025, 0.72, 0.025, C.steel);
    k.box(u, 0.74, f, 0.13, 0.04, 0.06, C.dark);
    k.lamp('worklight', u, 0.73, f, seed + u * 3 + f, WORK, 0.14, 0.05);
  }
}
