// Улицы, которые город прокладывает сам: к занятому участку и к новой разметке вдали от дорог.
// Здесь только расчёт клеток: деньги, отмена и отметки изменений - у того, кто улицу строит.

import { COLONY } from '@avi/data';
import { HOME, ownLand, sectorCenter } from './colony';
import { ZONE_REACH } from './city';
import type { World } from './world';

/** Соседи клетки по сторонам. */
function around(w: World, idx: number): number[] {
  const x = idx % w.size, out: number[] = [];
  if (x > 0) out.push(idx - 1);
  if (x < w.size - 1) out.push(idx + 1);
  if (idx >= w.size) out.push(idx - w.size);
  if (idx + w.size < w.tiles.length) out.push(idx + w.size);
  return out;
}

/** Тут может пройти улица: своя земля, не вода, не постройка; пустую разметку можно занять. */
export function streetFree(w: World, idx: number): boolean {
  const t = w.tiles[idx];
  if (!ownLand(w, idx % w.size, Math.floor(idx / w.size)) || t.terrain === 'water') return false;
  return t.object === 'road' || t.object === 'none' || t.object === 'tree' || t.object === 'rubble' || (t.object === 'zone' && t.level === 0 && t.build === 0);
}

/** Вся сеть улиц, связанная с главной улицей космопорта. */
export function streetNet(w: World): Set<number> {
  const home = sectorCenter(w, HOME), half = COLONY.sectorSize / 2;
  const base = new Set<number>(), queue: number[] = [];
  for (let dx = -half; dx < half; dx++) {
    const idx = home.y * w.size + home.x + dx;
    if (w.tiles[idx]?.object === 'road') { base.add(idx); queue.push(idx); }
  }
  while (queue.length) for (const n of around(w, queue.pop()!)) {
    if (w.tiles[n].object === 'road' && !base.has(n)) { base.add(n); queue.push(n); }
  }
  return base;
}

/**
 * Самый дешёвый путь от сети до любой клетки goal (включая её). Готовая дорога даром,
 * поворот дорогой - иначе улица идёт лесенкой. null - пути нет.
 */
export function streetPath(w: World, net: Set<number>, goal: Set<number>, avoid?: Set<number>): number[] | null {
  const cost = new Map<number, number>(), from = new Map<number, number>();
  const buckets: number[][] = [[...net].sort((a, b) => a - b).map((i) => i * 5 + 4)];
  const step = [1, -1, w.size, -w.size];
  for (const state of buckets[0]) cost.set(state, 0);
  for (let k = 0; k < buckets.length; k++) for (const state of buckets[k] ?? []) {
    if (cost.get(state) !== k) continue;
    const idx = Math.floor(state / 5), way = state % 5;
    if (goal.has(idx)) {
      const path: number[] = [];
      for (let at: number | undefined = state; at !== undefined; at = from.get(at)) path.push(Math.floor(at / 5));
      return path;
    }
    step.forEach((d, dir) => {
      const n = idx + d;
      if (!around(w, idx).includes(n) || !streetFree(w, n) || avoid?.has(n)) return;
      const t = w.tiles[n];
      const price = k + (t.object === 'road' ? 0 : 2 + (t.object === 'zone' ? 6 : 0)) + (way === 4 || way === dir ? 0 : 5);
      const next = n * 5 + dir;
      if (cost.has(next) && cost.get(next)! <= price) return;
      cost.set(next, price);
      from.set(next, state);
      (buckets[price] ??= []).push(next);
    });
  }
  return null;
}

/**
 * Улица к новому зданию (угол x, y, сторона size): пусто - сеть базы уже рядом, null - не дотянуться.
 * Дорога, оторванная от базы, не считается: тока по ней не будет.
 */
export function planLink(w: World, x: number, y: number, size: number): number[] | null {
  const own = new Set<number>(), ring = new Set<number>(), net = streetNet(w);
  for (let dy = -1; dy <= size; dy++) for (let dx = -1; dx <= size; dx++) {
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= w.size || ny >= w.size) continue;
    (dx >= 0 && dy >= 0 && dx < size && dy < size ? own : ring).add(ny * w.size + nx);
  }
  for (const i of ring) if (net.has(i)) return [];
  const path = streetPath(w, net, ring, own);
  return path && path.filter((i) => w.tiles[i].object !== 'road');
}

export interface Block { x0: number; y0: number; x1: number; y1: number }

/**
 * Улицы для новой разметки (рамка block, клетки cells): дома и фермы растут не дальше двух клеток
 * от дороги, поэтому через дальнюю часть рамки проходит улица и соединяется с сетью.
 * Там, где дорога уже рядом, ничего не добавляется. Возвращает клетки, которые станут дорогой.
 */
export function planStreets(w: World, block: Block, cells: number[]): number[] {
  if (!w.colony || !cells.length) return [];
  const wanted = new Set(cells), planned = new Set<number>();
  const wide = block.x1 - block.x0 >= block.y1 - block.y0;
  const [a0, a1, r0, r1] = wide ? [block.x0, block.x1, block.y0, block.y1] : [block.y0, block.y1, block.x0, block.x1];
  const at = (a: number, r: number) => {
    const [x, y] = wide ? [a, r] : [r, a];
    return x < 0 || y < 0 || x >= w.size || y >= w.size ? -1 : y * w.size + x;
  };
  const isRoad = (idx: number) => planned.has(idx) || w.tiles[idx].object === 'road';
  const served = (idx: number) => {
    const x = idx % w.size, y = Math.floor(idx / w.size);
    for (let dy = -ZONE_REACH; dy <= ZONE_REACH; dy++) for (let dx = -ZONE_REACH; dx <= ZONE_REACH; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < w.size && ny < w.size && isRoad(ny * w.size + nx)) return true;
    }
    return false;
  };
  /** Ряд без дороги: больше половины его разметки никуда не дотянется. */
  const lonely = (r: number) => {
    let all = 0, far = 0;
    for (let a = a0; a <= a1; a++) { const i = at(a, r); if (wanted.has(i)) { all++; if (!served(i)) far++; } }
    return far * 2 > all;
  };
  const net = streetNet(w);
  /** Самый длинный свободный кусок ряда и путь к нему от сети. */
  const lay = (r: number): number[] | null => {
    let best: number[] = [], run: number[] = [];
    for (let a = a0; a <= a1 + 1; a++) {
      const i = a <= a1 ? at(a, r) : -1;
      if (i >= 0 && streetFree(w, i)) { run.push(i); if (run.length > best.length) best = run; } else run = [];
    }
    const path = best.length ? streetPath(w, net, new Set(best)) : null;
    return path && [...best, ...path];
  };
  const accept = (list: number[]) => { for (const i of list) { net.add(i); if (w.tiles[i].object !== 'road') planned.add(i); } };
  for (let r = r0; r <= r1; r++) {
    if (!lonely(r)) continue;
    let end = r;
    while (end < r1 && lonely(end + 1)) end++;
    const whole = r === r0 && end === r1;
    // Одинокий крайний ряд рядом с обслуженными: его займут участки соседей
    if (end === r && !whole) continue;
    const thin = whole && end - r < ZONE_REACH;
    // Тонкой полосе улица нужна рядом, а не вместо неё: берём сторону, до которой ближе
    const options = (thin ? [r - 1, end + 1] : [Math.min(r + ZONE_REACH, end)]).map(lay).filter((x): x is number[] => !!x);
    const pick = options.sort((a, b) => a.length - b.length)[0];
    if (!pick) return [...planned];
    accept(pick);
    r = thin ? end : Math.min(r + ZONE_REACH, end);
  }
  return [...planned];
}
