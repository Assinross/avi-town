// Лунный городок для осмотра зданий: avi.moonTown() застраивает текущую партию "Борьба за Луну"
// домами всех зон и уровней и всеми зданиями вокруг базы. Только dev: в сборку не попадает.

import { BUILDING_BY_ID } from '@avi/data';
import { applyCommand, markChanged, setLot, tileAt, type World, type ZoneType } from '@avi/sim';

const ROWS: string[][] = [
  ['lab', 'lab2', 'lab3', 'workshop', 'outpost'],
  ['school', 'clinic', 'bus_depot', 'recovery_office', 'mine'],
  ['radar', 'aa_avalanche', 'aa_phoenix', 'aa_laser', 'aa_plasma', 'aa_fusion', 'pump'],
];

/** Ровная площадка 30x26 с углом (x0, y0): улицы через пять клеток, вдоль них дома и здания. */
export function moonTown(w: World, x0 = 1, y0 = 26) {
  const S = w.size;
  const W = 30, H = 26;
  w.money = 900000;
  for (let y = y0; y < y0 + H; y++) for (let x = x0; x < x0 + W; x++) {
    const t = tileAt(w, x, y);
    if (!t) continue;
    Object.assign(t, { terrain: 'wasteland', object: 'none', zone: null, level: 0, root: -1, def: null, build: 0, lot: 0 });
    w.explored[y * S + x] = 1;
  }
  const road = (x: number, y: number) => Object.assign(tileAt(w, x, y)!, { object: 'road' });
  for (let r = 0; r < 5; r++) for (let x = x0; x < x0 + W; x++) road(x, y0 + 3 + r * 5);
  for (let y = y0 + 3; y <= y0 + 23; y++) { road(x0 + 14, y); road(x0, y); }
  const put = (def: string, x: number, y: number) => {
    const { size, hp } = BUILDING_BY_ID[def];
    for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) Object.assign(tileAt(w, x + dx, y + dy)!, { object: 'building', def, root: y * S + x, hp, build: 0 });
  };
  ROWS.forEach((row, r) => {
    let x = x0 + 16;
    for (const def of row) {
      const size = BUILDING_BY_ID[def].size;
      put(def, x, y0 + 3 + r * 5 - size);
      x += size + (size > 1 ? 0 : 1);
    }
  });
  put('bunker', x0 + 17, y0 + 15);
  put('plant', x0 + 21, y0 + 16);
  // Участок растёт от улицы вглубь (в -y), дорога снизу
  const lot = (zone: ZoneType, level: number, x: number, y: number, lw: number, ld: number) => {
    const root = y * S + x;
    const cells: number[] = [];
    for (let f = 0; f < ld; f++) for (let u = 0; u < lw; u++) cells.push((y - f) * S + x - u);
    for (const c of cells) Object.assign(w.tiles[c], { object: 'zone', zone });
    w.tiles[root].variant = (x * 17 + y * 31 + level * 7) & 255;
    setLot(w, root, level, 0, { dir: 2, side: 1, w: lw, d: ld }, cells);
  };
  const near = (r: number) => y0 + 2 + r * 5;
  for (let x = 1; x <= 13; x++) lot('R', 1, x0 + x, near(0), 1, 1);
  for (let x = 1; x <= 6; x++) lot('R', 2, x0 + x, near(1), 1, 2);
  for (let x = 8; x <= 13; x += 2) lot('R', 3, x0 + x, near(1), 2, 2);
  for (let x = 1; x <= 5; x++) lot('C', 1, x0 + x, near(2), 1, 1);
  for (let x = 7; x <= 9; x += 2) lot('C', 2, x0 + x, near(2), 2, 1);
  for (let x = 11; x <= 13; x += 2) lot('C', 3, x0 + x, near(2), 2, 2);
  for (const [zone, r] of [['I', 3], ['A', 4]] as const) for (let x = 1; x <= 12; x++) {
    const t = tileAt(w, x0 + x, near(r))!;
    Object.assign(t, { object: 'zone', zone, level: 1 + Math.floor((x - 1) / 4), variant: (x * 23 + r * 41) & 255 });
  }
  for (let x = 1; x <= 13; x++) Object.assign(tileAt(w, x0 + x, near(4) + 2)!, { object: 'zone', zone: 'RCIA'[x % 4] as ZoneType, level: 0 });
  w.tiles.forEach((t, i) => { if (t.object === 'zone' || t.object === 'building') { t.powered = true; t.watered = true; } markChanged(w, i); });
  applyCommand(w, { type: 'setSpeed', speed: 0 });
}
