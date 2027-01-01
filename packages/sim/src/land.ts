// Форма участков планеты: неровные земли, горы между ними и проходы.
// Карта хранится строкой: буква - номер участка, точка - горы (ничья земля).
// Форма симметрична относительно центра: у людей и пришельцев одинаковые шансы.

import { COLONY } from '@avi/data';
import { nextInt } from './rng';
import type { World } from './world';

const S = COLONY.sectorSize;
const A = 97;
const COUNT = 16;

export interface Land { land: string; centers: number[] }

const encode = (cells: ArrayLike<number>) => Array.from(cells, (c) => (c < 0 ? '.' : String.fromCharCode(A + c))).join('');
/** Номер участка клетки; -1 - горы. */
export function landAt(land: string, idx: number): number {
  const c = land.charCodeAt(idx) - A;
  return c >= 0 ? c : -1;
}

/** Ровные квадраты: так выглядели партии до появления рельефа. */
export function squareLand(size: number): Land {
  const n = Math.floor(size / S);
  const at = (i: number) => Math.floor(Math.floor(i / size) / S) * n + Math.floor((i % size) / S);
  return {
    land: encode(Array.from({ length: size * size }, (_, i) => at(i))),
    centers: Array.from({ length: n * n }, (_, i) => (Math.floor(i / n) * S + S / 2) * size + (i % n) * S + S / 2),
  };
}

function around(size: number, i: number): number[] {
  const x = i % size, out: number[] = [];
  if (x > 0) out.push(i - 1);
  if (x < size - 1) out.push(i + 1);
  if (i >= size) out.push(i - size);
  if (i < size * (size - 1)) out.push(i + size);
  return out;
}

export interface LandInfo { cells: number[][]; neighbors: number[][] }
let known: { land: string; info: LandInfo } | null = null;

/** Клетки участков и соседство через проходы; считается один раз на карту. */
export function landInfo(land: string, size: number): LandInfo {
  if (known?.land === land) return known.info;
  const cells: number[][] = Array.from({ length: COUNT }, () => []);
  const near = Array.from({ length: COUNT }, () => new Set<number>());
  for (let i = 0; i < land.length; i++) {
    const s = landAt(land, i);
    if (s < 0) continue;
    cells[s].push(i);
    for (const n of around(size, i)) {
      const o = landAt(land, n);
      if (o >= 0 && o !== s) near[s].add(o);
    }
  }
  const info = { cells, neighbors: near.map((s) => [...s].sort((a, b) => a - b)) };
  known = { land, info };
  return info;
}

function connected(links: [number, number][]): boolean {
  const seen = new Set([0]), queue = [0];
  while (queue.length) {
    const at = queue.pop()!;
    for (const [a, b] of links) {
      const next = a === at ? b : b === at ? a : -1;
      if (next >= 0 && !seen.has(next)) { seen.add(next); queue.push(next); }
    }
  }
  return seen.size === COUNT;
}

/** Самое просторное место участка: там стоит улица и парит купол. */
function middle(cells: number[], land: Int8Array, size: number): number {
  const s = land[cells[0]];
  const gap = new Map<number, number>();
  let wave = cells.filter((i) => around(size, i).length < 4 || around(size, i).some((n) => land[n] !== s));
  for (const i of wave) gap.set(i, 1);
  for (let d = 2; wave.length; d++) {
    const next: number[] = [];
    for (const i of wave) for (const n of around(size, i)) if (land[n] === s && !gap.has(n)) { gap.set(n, d); next.push(n); }
    wave = next;
  }
  const mx = cells.reduce((a, i) => a + (i % size), 0) / cells.length, my = cells.reduce((a, i) => a + Math.floor(i / size), 0) / cells.length;
  const far = (i: number) => Math.abs((i % size) - mx) + Math.abs(Math.floor(i / size) - my);
  return cells.reduce((best, i) => {
    const d = gap.get(i)! - gap.get(best)!;
    return d > 0 || (d === 0 && far(i) < far(best)) ? i : best;
  });
}

function attempt(w: World, home: number, prizes: number[]): Land | null {
  const size = w.size, last = size * size - 1, n = Math.floor(size / S);
  const plain = squareLand(size);
  const seeds: [number, number][] = [];
  for (let i = 0; i < COUNT / 2; i++) {
    const jitter = () => (i === home ? 0 : nextInt(w.rng, 9) - 4);
    seeds[i] = [(i % n) * S + S / 2 - 0.5 + jitter(), Math.floor(i / n) * S + S / 2 - 0.5 + jitter()];
    seeds[COUNT - 1 - i] = [size - 1 - seeds[i][0], size - 1 - seeds[i][1]];
  }
  const ph = Array.from({ length: 4 }, () => nextInt(w.rng, 628) / 100);
  const wave = (x: number, y: number, k: number) => 1.5 * Math.sin(y * 0.33 + ph[k]) + 0.9 * Math.sin(x * 0.61 + y * 0.47 + ph[k + 1]);
  const warp = (x: number, y: number, k: number) => wave(x, y, k) - wave(size - 1 - x, size - 1 - y, k);
  // Площадка космопорта и её отражение у гнезда всегда целы
  const inBase = (i: number) => i % size < S && Math.abs(Math.floor(i / size) - (Math.floor(home / n) * S + S / 2)) <= 4;
  const raw = new Int8Array(size * size);
  for (let i = 0; i <= last; i++) {
    const x = i % size, y = Math.floor(i / size);
    const wx = x + warp(x, y, 0), wy = y + warp(x, y, 2);
    let best = 0, dist = Infinity;
    seeds.forEach(([sx, sy], s) => {
      const d = (wx - sx) ** 2 + (wy - sy) ** 2;
      if (d < dist - 1e-6) { dist = d; best = s; }
    });
    raw[i] = inBase(i) ? home : inBase(last - i) ? COUNT - 1 - home : best;
  }

  // Границы соседей; пары берём вместе с отражением
  const borders = new Map<number, [number, number][]>();
  const key = (a: number, b: number) => Math.min(a, b) * COUNT + Math.max(a, b);
  for (let i = 0; i <= last; i++) for (const j of [i + 1, i + size]) {
    if (j > last || (j === i + 1 && j % size === 0) || raw[i] === raw[j]) continue;
    const k = key(raw[i], raw[j]);
    borders.set(k, [...(borders.get(k) ?? []), [i, j]]);
  }
  const mirror = (k: number) => key(COUNT - 1 - Math.floor(k / COUNT), COUNT - 1 - (k % COUNT));
  const open = new Set([...borders].filter(([, list]) => list.length >= 5).map(([k]) => k));
  for (const p of prizes) { open.delete(key(home, p)); open.delete(mirror(key(home, p))); }
  const links = (set: Set<number>) => [...set].map((k): [number, number] => [Math.floor(k / COUNT), k % COUNT]);
  const pairs = [...open].filter((k) => k <= mirror(k)).sort((a, b) => a - b);
  for (let i = pairs.length - 1; i > 0; i--) { const j = nextInt(w.rng, i + 1); [pairs[i], pairs[j]] = [pairs[j], pairs[i]]; }
  let close = Math.round(pairs.length * COLONY.relief.closed);
  for (const k of pairs) {
    if (!close) break;
    const next = new Set(open);
    next.delete(k); next.delete(mirror(k));
    const list = links(next);
    const exits = (s: number) => list.filter(([a, b]) => a === s || b === s).length;
    if (!connected(list) || exits(home) < 2 || Array.from({ length: COUNT }, (_, s) => exits(s)).some((e) => e < 1)) continue;
    open.delete(k); open.delete(mirror(k));
    close--;
  }

  const land = Int8Array.from(raw);
  const wall = (i: number) => { if (!inBase(i) && !inBase(last - i)) land[i] = -1; };
  for (const [k, list] of borders) {
    if (k > mirror(k)) continue;
    let gates: number[] = [], r = 0;
    if (open.has(k)) {
      if (nextInt(w.rng, 100) < COLONY.relief.wide) continue;
      const gate = list[Math.floor(list.length / 4) + nextInt(w.rng, Math.ceil(list.length / 2))][0];
      gates = [gate, last - gate];
      r = 1 + nextInt(w.rng, 2);
    }
    const free = (i: number) => gates.some((g) => Math.max(Math.abs((i % size) - (g % size)), Math.abs(Math.floor(i / size) - Math.floor(g / size))) <= r);
    for (const pair of list) for (const i of pair) if (!free(i)) { wall(i); wall(last - i); }
  }
  // Отрезанные горами клочки становятся частью гор
  const centers: number[] = [];
  for (let s = 0; s < COUNT; s++) {
    const all = [...land.keys()].filter((i) => land[i] === s), seen = new Set<number>();
    let main: number[] = [];
    for (const from of all) {
      if (seen.has(from)) continue;
      const part = [from];
      seen.add(from);
      for (let q = 0; q < part.length; q++) for (const j of around(size, part[q])) if (land[j] === s && !seen.has(j)) { seen.add(j); part.push(j); }
      if (part.length > main.length) main = part;
    }
    if (main.length < COLONY.relief.minCells) return null;
    const keep = new Set(main);
    for (const i of all) if (!keep.has(i)) land[i] = -1;
    centers[s] = s === home || s === COUNT - 1 - home ? plain.centers[s] : middle(main, land, size);
  }
  const out = encode(land);
  const info = landInfo(out, size);
  const list = info.neighbors.flatMap((near, a) => near.filter((b) => b > a).map((b): [number, number] => [a, b]));
  return connected(list) && !info.neighbors[home].some((s) => prizes.includes(s)) && info.neighbors[home].length >= 2 && info.neighbors[COUNT - 1 - home].length >= 2 ? { land: out, centers } : null;
}

/** prizes - ценные места: от базы к ним нет прямого прохода, нужен хотя бы один ход в обход. */
export function makeLand(w: World, home: number, prizes: number[]): Land {
  for (let i = 0; i < 40; i++) {
    const land = attempt(w, home, prizes);
    if (land) return land;
  }
  return squareLand(w.size);
}
