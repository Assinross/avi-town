// Отряды на карте: стоят на участках и усиливают их защиту, ходят по проходам, берут землю
// пришельцев штурмом. Идут по своей земле, последний участок пути может быть чужим.
// Случайности нет: сила, время в пути и потери известны до приказа.

import { COLONY } from '@avi/data';
import { capture, garrison, sectorNeighbors, type AlienPlan } from './colony';
import { type World } from './world';

const C = COLONY.squads;
const DAY = 400;

export interface March {
  /** Участки пути, первый - откуда вышли. */
  route: number[];
  /** Тики с приказа. */
  t: number;
  /** Сколько ждать перед выходом: к штурму отряды подходят вместе. */
  wait: number;
  assault: boolean;
}
export interface Squad { id: number; power: number; sector: number; march: March | null }

const NAMES = ['Альфа', 'Браво', 'Чарли', 'Дельта', 'Эхо', 'Фокстрот', 'Гольф', 'Отель', 'Индия', 'Кило', 'Лима', 'Оскар'];
export function squadName(id: number): string {
  const round = Math.floor((id - 1) / NAMES.length);
  return NAMES[(id - 1) % NAMES.length] + (round ? `-${round + 1}` : '');
}

/** Кратчайший путь по участкам; pass - через какие можно идти (цель проверяет сам вызывающий). */
function route(w: World, from: number, to: number, pass: (i: number) => boolean): number[] | null {
  const prev = new Map<number, number>([[from, -1]]), queue = [from];
  for (let q = 0; q < queue.length; q++) {
    const at = queue[q];
    if (at === to) {
      const out: number[] = [];
      for (let i = to; i >= 0; i = prev.get(i)!) out.unshift(i);
      return out;
    }
    for (const n of sectorNeighbors(w, at)) if (!prev.has(n) && (n === to || pass(n))) { prev.set(n, at); queue.push(n); }
  }
  return null;
}
/** Путь отряда: только по своей земле. */
export const squadRoute = (w: World, from: number, to: number) => route(w, from, to, (i) => w.colony!.sectors[i].owner === 'human');

/** Откуда и через что пойдут пришельцы: от ближайшей их земли. */
export function alienRoute(w: World, target: number): number[] {
  const c = w.colony!;
  const ways = c.sectors.flatMap((s, i) => (s.owner === 'alien' ? [route(w, i, target, () => true)] : [])).filter((r): r is number[] => !!r);
  return ways.reduce((best, r) => (r.length < best.length ? r : best), ways[0] ?? [target]);
}

export const marchLength = (m: March) => m.wait + (m.route.length - 1) * C.legTicks + (m.assault ? C.fightTicks : 0);
/** Где отряд на пути: доля 0..1 и идёт ли уже бой. */
export function marchState(m: March): { share: number; fight: boolean } {
  const way = (m.route.length - 1) * C.legTicks;
  return { share: Math.min(1, Math.max(0, m.t - m.wait) / way), fight: m.assault && m.t >= m.wait + way };
}
/** Путь пришельцев к цели: выходят так, чтобы подойти ко дню хода. left - тики до хода. */
export function alienShare(plan: AlienPlan, left: number): number {
  const way = Math.max(1, plan.route.length - 1) * C.alienLegDays * DAY;
  return Math.min(1, Math.max(0, 1 - left / way));
}

export const squadsAt = (w: World, sector: number) => w.colony!.squads.filter((s) => !s.march && s.sector === sector);
export const totalPower = (w: World) => w.colony!.squads.reduce((a, s) => a + s.power, 0);

/** Кто пойдёт на штурм: ближние первыми, защитники участка под ударом - последними. Хватит ли сил - решает сумма. */
export function assaultForce(w: World, target: number): { squads: { squad: Squad; route: number[] }[]; power: number } {
  const c = w.colony!;
  const guard = c.plan?.kind === 'strike' ? c.plan.target : -1;
  const ready = c.squads.flatMap((squad) => {
    const way = squad.march ? null : squadRoute(w, squad.sector, target);
    return way ? [{ squad, route: way, rank: way.length + (squad.sector === guard ? 100 : 0) }] : [];
  }).sort((a, b) => a.rank - b.rank || b.squad.power - a.squad.power || a.squad.id - b.squad.id);
  const need = garrison(w, target), squads: typeof ready = [];
  let power = 0;
  for (const x of ready) {
    if (power >= need) break;
    squads.push(x);
    power += x.squad.power;
  }
  return { squads, power };
}

export function addSquad(w: World, power: number) {
  const c = w.colony!;
  if (power > 0) c.squads.push({ id: c.nextSquad++, power, sector: c.sectors.findIndex((s) => s.kind === 'home'), march: null });
}

export function startAssault(w: World, target: number) {
  const { squads } = assaultForce(w, target);
  const longest = Math.max(...squads.map((x) => x.route.length));
  for (const { squad, route: way } of squads) squad.march = { route: way, t: 0, wait: (longest - way.length) * C.legTicks, assault: true };
}

/** Потери несут самые слабые: сильные отряды живут дольше. */
function lose(w: World, squads: Squad[], loss: number) {
  const c = w.colony!;
  for (const s of [...squads].sort((a, b) => a.power - b.power || b.id - a.id)) {
    const hit = Math.min(loss, s.power);
    s.power -= hit;
    loss -= hit;
  }
  c.squads = c.squads.filter((s) => s.power > 0);
}

/** Удар прорвался: каждый отряд на участке теряет бойца; с потерянной земли выжившие отходят к своим. */
export function strikeSquads(w: World, sector: number) {
  const c = w.colony!;
  for (const s of squadsAt(w, sector)) s.power--;
  c.squads = c.squads.filter((s) => s.power > 0);
  if (c.sectors[sector].owner !== 'human') for (const s of squadsAt(w, sector)) retreat(w, s, sector);
}

function retreat(w: World, s: Squad, from: number) {
  const ways = w.colony!.sectors.flatMap((x, i) => (x.owner === 'human' ? [route(w, from, i, () => true)] : [])).filter((r): r is number[] => !!r);
  const way = ways.reduce((best, r) => (r.length < best.length ? r : best), ways[0]);
  s.sector = from;
  s.march = way ? { route: way, t: 0, wait: 0, assault: false } : null;
}

/** Тик отрядов: движение и исход штурма. */
export function squadsTick(w: World) {
  const c = w.colony!;
  const storm = new Map<number, Squad[]>();
  for (const s of c.squads) {
    if (!s.march) continue;
    s.march.t++;
    const { route: way, assault } = s.march;
    if (assault && s.march.t === s.march.wait + (way.length - 1) * C.legTicks) w.revision++;
    if (s.march.t < marchLength(s.march)) continue;
    const to = way[way.length - 1];
    s.march = null;
    s.sector = to;
    w.revision++;
    if (assault) storm.set(to, [...(storm.get(to) ?? []), s]);
    // Пока шли, участок заняли пришельцы
    else if (c.sectors[to].owner !== 'human') retreat(w, s, to);
  }
  for (const [sector, squads] of storm) {
    lose(w, squads, COLONY.assault.squadLoss);
    capture(w, sector);
  }
}
