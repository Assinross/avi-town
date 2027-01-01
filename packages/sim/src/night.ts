// Ночной бой за участок: город сам себе оружие. Погашенный квартал шлёт ток по дорогам куполу,
// горящий приносит доход, но по самому яркому бьют пришельцы. Случайности в исходе нет.
import { COLONY } from '@avi/data';
import { colonyMods, ruin, sectorAt, startFlight } from './colony';
import { POWER_USE, ZONE_REACH } from './city';
import { type World } from './world';

const B = COLONY.battle;
const HZ = 20;
export const BATTLE_TICKS = B.seconds * HZ;

export interface BattleBlock {
  cells: number[];
  /** Сколько тока берёт квартал: столько же отдаёт погашенным. */
  use: number;
  /** Путь тока по дорогам от квартала до купола, клетки. */
  path: number[];
  dark: boolean;
  /** Тик последнего переключения и все переключения: ток приходит с задержкой пути. */
  flips: number[];
}
export interface Battle {
  phase: 'ready' | 'fight';
  t: number;
  target: number;
  /** Клетка здания, которое принимает ток и держит купол. */
  node: number;
  blocks: BattleBlock[];
  /** Ток всех кварталов на начало боя. */
  total: number;
  charge: number;
  /** Накопленная темнота: из неё считается цена боя. */
  darkUse: number;
  /** Куда целятся: номер квартала, -1 - сам купол. */
  aim: { block: number; at: number } | null;
  hits: number;
  dodged: number;
}

export const pathTicks = (b: BattleBlock) => Math.ceil((b.path.length * HZ) / B.roadSpeed);

/** Был ли квартал погашен в этот тик. */
const darkAt = (b: BattleBlock, t: number) => b.flips.filter((f) => f <= t).length % 2 === 1;

const around = (w: World, i: number) => {
  const x = i % w.size, out: number[] = [];
  if (x > 0) out.push(i - 1);
  if (x < w.size - 1) out.push(i + 1);
  if (i >= w.size) out.push(i - w.size);
  if (i < w.size * (w.size - 1)) out.push(i + w.size);
  return out;
};

/** Большой квартал делится пополам по длинной стороне: решений должно быть несколько. */
function split(w: World, cells: number[]): number[][] {
  if (cells.length <= B.blockCells) return [cells];
  const xs = cells.map((c) => c % w.size), ys = cells.map((c) => Math.floor(c / w.size));
  const wide = Math.max(...xs) - Math.min(...xs) >= Math.max(...ys) - Math.min(...ys);
  const key = (c: number) => (wide ? (c % w.size) * w.size + Math.floor(c / w.size) : c);
  const sorted = [...cells].sort((a, b) => key(a) - key(b));
  const mid = Math.ceil(sorted.length / 2);
  return [...split(w, sorted.slice(0, mid)), ...split(w, sorted.slice(mid))];
}

/** Бой за участок или null, если драться нечем: тогда удар считается сразу. */
export function createBattle(w: World, target: number): Battle | null {
  const inTarget = (i: number) => sectorAt(w, i % w.size, Math.floor(i / w.size)) === target;
  // Купол держит батарея, а без неё - любое здание участка с током
  let node = -1, best = 0;
  w.tiles.forEach((t, i) => {
    if (t.object !== 'building' || t.root !== i || t.build > 0 || !t.powered || t.def === 'bunker' || !inTarget(i)) return;
    const rank = (COLONY.defense[t.def!] ?? 0) + 1;
    if (rank > best) { best = rank; node = i; }
  });
  if (node < 0) return null;
  // Волна по дорогам от купола: у каждой клетки дороги - следующий шаг к нему
  const next = new Int32Array(w.tiles.length).fill(-2);
  const queue: number[] = [];
  w.tiles.forEach((t, i) => {
    if (t.object !== 'building' || t.root !== node) return;
    for (const n of around(w, i)) if (w.tiles[n].object === 'road' && next[n] === -2) { next[n] = -1; queue.push(n); }
  });
  for (let q = 0; q < queue.length; q++) {
    for (const n of around(w, queue[q])) if (w.tiles[n].object === 'road' && next[n] === -2) { next[n] = queue[q]; queue.push(n); }
  }
  const order = new Map(queue.map((c, i) => [c, i]));
  const seen = new Uint8Array(w.tiles.length);
  const blocks: BattleBlock[] = [];
  w.tiles.forEach((t, i) => {
    if (seen[i] || t.object !== 'zone') return;
    const group = [i];
    seen[i] = 1;
    for (let q = 0; q < group.length; q++) {
      for (const n of around(w, group[q])) if (!seen[n] && w.tiles[n].object === 'zone') { seen[n] = 1; group.push(n); }
    }
    for (const cells of split(w, group)) {
      const use = blockUse(w, cells);
      if (!use) continue;
      // Ближайший к куполу выезд на дорогу: зона подключена не дальше ZONE_REACH клеток
      let exit = -1, rank = Infinity;
      for (const c of cells) {
        const cx = c % w.size, cy = Math.floor(c / w.size);
        for (let y = cy - ZONE_REACH; y <= cy + ZONE_REACH; y++) for (let x = cx - ZONE_REACH; x <= cx + ZONE_REACH; x++) {
          if (x < 0 || y < 0 || x >= w.size || y >= w.size) continue;
          const at = order.get(y * w.size + x);
          if (at !== undefined && at < rank) { rank = at; exit = y * w.size + x; }
        }
      }
      if (exit < 0) continue;
      const path: number[] = [];
      for (let c = exit; c >= 0; c = next[c]) path.push(c);
      blocks.push({ cells, use, path, dark: false, flips: [] });
    }
  });
  if (blocks.length < 2) return null;
  return { phase: 'ready', t: 0, target, node, blocks, total: blocks.reduce((a, b) => a + b.use, 0), charge: 0, darkUse: 0, aim: null, hits: 0, dodged: 0 };
}

function blockUse(w: World, cells: number[]): number {
  return cells.reduce((a, c) => {
    const t = w.tiles[c];
    return a + (t.object === 'zone' && t.zone && t.powered ? POWER_USE[t.zone][t.level] : 0);
  }, 0);
}

/** Заряд купола в очках защиты, с долями - для шкалы. */
export const battleCharge = (b: Battle) => Math.min(B.maxBonus, (b.charge * B.maxBonus) / (b.total * BATTLE_TICKS));
export const battleBonus = (b: Battle) => Math.floor(battleCharge(b));

/** Цена темноты: потерянный доход и довольство. */
export function battleCost(w: World, b: Battle): { money: number; gloom: number } {
  const share = b.darkUse / (b.total * BATTLE_TICKS);
  return { money: Math.round(Math.max(0, w.stats.incomeDay) * B.incomeDays * share), gloom: Math.ceil(B.gloom * share) };
}

export function toggleBlock(b: Battle, i: number): boolean {
  const block = b.blocks[i];
  if (!block || b.phase !== 'fight' || !block.use) return false;
  block.dark = !block.dark;
  block.flips.push(b.t);
  return true;
}

/** Самый яркий горящий квартал; всё погашено - целью становится купол. */
function brightest(b: Battle): number {
  let best = -1;
  b.blocks.forEach((x, i) => { if (!x.dark && x.use > 0 && (best < 0 || x.use > b.blocks[best].use)) best = i; });
  return best;
}

function shoot(w: World, b: Battle) {
  const { block: i } = b.aim!;
  const boom = (c: number) => w.fx.push({ type: 'explosion', x: (c % w.size) * 100 + 50, y: Math.floor(c / w.size) * 100 + 50, big: true });
  b.aim = null;
  if (i < 0) {
    b.charge = Math.max(0, b.charge - Math.floor((b.total * BATTLE_TICKS) / B.maxBonus));
    b.hits++;
    boom(b.node);
    return;
  }
  const block = b.blocks[i];
  if (block.dark) { b.dodged++; return; }
  const homes = block.cells.filter((c) => { const t = w.tiles[c]; return t.object === 'zone' && t.level > 0 && (t.root < 0 || t.root === c); });
  if (!homes.length) return;
  const hit = homes[Math.floor(homes.length / 2)];
  boom(hit);
  ruin(w, hit);
  block.use = blockUse(w, block.cells);
  b.hits++;
}

/** Один тик боя. Часы города стоят: бой идёт внутри одной ночи. */
export function battleTick(w: World) {
  const b = w.colony!.battle!;
  if (b.phase !== 'fight') return;
  b.t++;
  for (const x of b.blocks) {
    if (x.dark) b.darkUse += x.use;
    if (darkAt(x, b.t - pathTicks(x))) b.charge += x.use;
  }
  if (b.aim && b.t >= b.aim.at) shoot(w, b);
  const since = b.t - B.firstAim * HZ;
  if (since >= 0 && since % (B.aimEvery * HZ) === 0 && b.t + B.lead * HZ < BATTLE_TICKS) b.aim = { block: brightest(b), at: b.t + B.lead * HZ };
  if (b.t % 4 === 0) w.revision++;
  if (b.t >= BATTLE_TICKS) startFlight(w);
}
