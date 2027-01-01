// Борьба за землю: участки планеты, колода грузов, приказы и ходы пришельцев.
// Исход ударов и штурмов считается без случайности: игрок видит все числа заранее.
// Случайны только карты в грузе, виды участков и выбор цели - всё через ГСЧ мира.

import { primeNetworks } from './city';
import { BUILDING_BY_ID, CARD_BY_ID, COLONY, type CardDef, type ColonyMods, type SectorKind } from '@avi/data';
import { answerEvent, eventDay } from './events';
import { landAt, landInfo, makeLand } from './land';
import { releaseLot } from './lots';
import { battleBonus, battleCost, createBattle, toggleBlock, type Battle } from './night';
import { nextInt } from './rng';
import { addSquad, alienRoute, assaultForce, squadRoute, squadsAt, startAssault, strikeSquads, type Squad } from './squads';
import { createWorld, markChanged, tileAt, type World } from './world';

const C = COLONY;
const S = C.sectorSize;

export type SectorOwner = 'none' | 'human' | 'alien';
export interface Sector { kind: SectorKind; owner: SectorOwner; hp: number }
export interface ColonyCard { uid: number; id: string; plus?: boolean }
/** Объявленный ход пришельцев: исполнится в начале следующего рейса. */
export interface AlienPlan {
  kind: 'strike' | 'expand'; target: number; power: number;
  /** Участки пути отряда пришельцев: первый - откуда идут. Взял его штурмом - ход сорван. */
  route: number[];
}
export interface ColonyReport { flight: number; lines: string[] }

export interface ColonyState {
  flight: number;
  /** Чья каждая клетка и где середина участка (land.ts). */
  land: string;
  centers: number[];
  sectors: Sector[];
  draw: ColonyCard[];
  discard: ColonyCard[];
  hand: ColonyCard[];
  policies: ColonyCard[];
  /** Груз на выбор; пока он не разобран, время стоит. */
  offer: ColonyCard[] | null;
  nextUid: number;
  /** Сколько приказов осталось в этом рейсе. */
  orders: number;
  plan: AlienPlan | null;
  /** Разовая защита цели удара: купол и мобилизация. */
  shield: number;
  mobilized: number;
  squads: Squad[];
  nextSquad: number;
  data: number;
  /** Ночной бой за цель удара; пока он идёт, город стоит. */
  battle: Battle | null;
  /** Память о тёмной ночи: минус к довольству, тает по дням. */
  gloom: number;
  /** Ежедневный платёж по кредитам. */
  debtDay: number;
  /** Событие рейса ждёт ответа (events.ts); seen - недавние, чтобы не повторялись. */
  event: string | null;
  seen: string[];
  report: ColonyReport | null;
  /** Чем закончилось: строка для итогового экрана. */
  ending: string | null;
  tally: { repelled: number; lost: number; stormed: number; played: number };
}

export type ColonyCommand =
  | { type: 'takeCard'; uid: number }
  | { type: 'scrapCard'; uid: number }
  | { type: 'skipOffer' }
  | { type: 'rerollOffer' }
  | { type: 'answerEvent'; choice: number }
  | { type: 'playCard'; uid: number; x?: number; y?: number }
  | { type: 'discardCard'; uid: number }
  | { type: 'dropPolicy'; uid: number }
  | { type: 'upgradeCard'; uid: number }
  | { type: 'mergeCard'; uid: number }
  | { type: 'claimSector'; sector: number }
  | { type: 'assaultSector'; sector: number }
  | { type: 'moveSquad'; squad: number; sector: number }
  | { type: 'mobilize' }
  | { type: 'battleStart' }
  | { type: 'battleAuto' }
  | { type: 'battleToggle'; block: number };

/** Сколько участков в ряду. */
/** Срок стройки: на Луне модули приходят готовыми, собирать быстрее. */
export const buildDaysOf = (w: { colony: unknown }, def: { buildDays: number }) => (w.colony ? Math.ceil((def.buildDays * C.buildPct) / 100) : def.buildDays);
export const sectorsPerRow = (w: World) => Math.floor(w.size / S);
/** Участок клетки; -1 - горы между участками. */
export function sectorAt(w: World, x: number, y: number): number {
  return w.colony ? landAt(w.colony.land, y * w.size + x) : -1;
}
/** Самое просторное место участка: улица, камера и купол. */
export function sectorCenter(w: World, i: number): { x: number; y: number } {
  const at = w.colony!.centers[i];
  return { x: at % w.size, y: Math.floor(at / w.size) };
}
/** Короткое имя участка: буква столбца и номер ряда. */
export const sectorCode = (w: World, i: number) => 'ABCD'[i % sectorsPerRow(w)] + (Math.floor(i / sectorsPerRow(w)) + 1);

/** Соседи через проход: горы землю разделяют. */
export const sectorNeighbors = (w: World, i: number): number[] => landInfo(w.colony!.land, w.size).neighbors[i];
/** Теснина: мало проходов, участок легче держать. */
export const isGorge = (w: World, i: number) => sectorNeighbors(w, i).length <= C.relief.gorge;

/** Строить можно только на своей земле; вне режима колонии ограничения нет. */
export function ownLand(w: World, x: number, y: number): boolean {
  return !w.colony || w.colony.sectors[sectorAt(w, x, y)]?.owner === 'human';
}

export const countSectors = (c: ColonyState, owner: SectorOwner) => c.sectors.filter((s) => s.owner === owner).length;
/** Счёт борьбы: ценная земля идёт за два участка. */
export const landScore = (c: ColonyState, owner: SectorOwner) => c.sectors.reduce((a, s) => a + (s.owner === owner ? C.sectors[s.kind].worth ?? 1 : 0), 0);

// --- Поправки ------------------------------------------------------------------------------------

/** Улучшенная карта: выгоды в полтора раза больше, штрафы те же. */
const scale = (v: number, plus?: boolean) => (plus && v > 0 ? Math.ceil(v * 1.5) : v);

type Totals = Required<Omit<ColonyMods, 'perSector'>>;

export function colonyMods(w: World): Totals {
  const out: Totals = { money: 0, metal: 0, food: 0, data: 0, offer: 0, powerPct: 0, waterPct: 0, taxPct: 0, compactPct: 0, claimPct: 0, defense: 0, happiness: 0, repelMoney: 0 };
  const c = w.colony;
  if (!c) return out;
  // Земля доплачивает колонистам: партия короткая, обычных налогов города не хватило бы
  out.taxPct = C.taxPct;
  const add = (m: ColonyMods | undefined, plus?: boolean) => {
    if (!m) return;
    for (const k of Object.keys(out) as (keyof Totals)[]) {
      // Лишняя карта в грузе от улучшения не растёт: иначе из одной вышло бы две
      out[k] += k === 'offer' ? m[k] ?? 0 : scale(m[k] ?? 0, plus);
    }
    for (const [kind, v] of Object.entries(m.perSector ?? {})) {
      out.money += scale(v, plus) * c.sectors.filter((s) => s.owner === 'human' && s.kind === kind).length;
    }
  };
  for (const s of c.sectors) if (s.owner === 'human') add(C.sectorMods[s.kind]);
  for (const p of c.policies) add(CARD_BY_ID[p.id].mod, p.plus);
  if (countSectors(c, 'human') <= 5) out.taxPct += out.compactPct;
  out.happiness -= c.gloom;
  return out;
}

/** Содержание земли в день: чем шире колония, тем дороже каждый следующий участок. */
export function landUpkeep(c: ColonyState): number {
  const n = countSectors(c, 'human');
  return (C.landUpkeep * n * (n - 1)) / 2 + c.debtDay;
}

// --- Числа для решений ----------------------------------------------------------------------------

/** Работающие здания по участкам. */
function defenseBuildings(w: World): { sector: number; def: string }[] {
  const out: { sector: number; def: string }[] = [];
  w.tiles.forEach((t, i) => {
    if (t.object !== 'building' || t.root !== i || t.build > 0 || !t.powered || !(t.def! in C.defense)) return;
    out.push({ sector: sectorAt(w, i % w.size, Math.floor(i / w.size)), def: t.def! });
  });
  return out;
}

/** Оборона на участке, которая пока не защищает: стройка или нет тока. */
export function idleDefense(w: World, i: number): { def: string; build: number }[] {
  const out: { def: string; build: number }[] = [];
  w.tiles.forEach((t, at) => {
    if (t.object !== 'building' || t.root !== at || !(t.def! in C.defense) || (t.build <= 0 && t.powered)) return;
    if (sectorAt(w, at % w.size, Math.floor(at / w.size)) === i) out.push({ def: t.def!, build: t.build });
  });
  return out;
}

/** Из чего складывается защита участка: строки для подсказки и сумма. */
export function sectorDefense(w: World, i: number): { total: number; parts: [string, number][] } {
  const c = w.colony!;
  const s = c.sectors[i];
  const parts: [string, number][] = [['Основа', C.defense.base]];
  if (s.kind === 'home') parts.push(['Космопорт', C.defense.home]);
  if (s.kind === 'crater') parts.push(['Кратер', 2]);
  if (isGorge(w, i)) parts.push(['Теснина', C.defense.gorge]);
  const near = new Set(sectorNeighbors(w, i));
  let guns = 0, radar = 0;
  for (const b of defenseBuildings(w)) {
    if (b.def === 'radar') { if (b.sector === i || near.has(b.sector)) radar = C.defense.radar; }
    else if (b.sector === i) guns += C.defense[b.def];
  }
  if (guns) parts.push(['Батареи', guns]);
  if (radar) parts.push(['Радар', radar]);
  const troops = squadsAt(w, i).reduce((a, x) => a + x.power, 0);
  if (troops) parts.push(['Отряды', troops]);
  const law = colonyMods(w).defense;
  if (law) parts.push(['Законы', law]);
  if (c.plan?.kind === 'strike' && c.plan.target === i) {
    if (c.shield) parts.push(['Купол', c.shield]);
    if (c.mobilized) parts.push(['Мобилизация', c.mobilized]);
    const current = c.battle ? battleBonus(c.battle) : 0;
    if (current) parts.push(['Ток кварталов', current]);
  }
  return { total: Math.max(0, parts.reduce((a, [, v]) => a + v, 0)), parts };
}

export function claimCost(w: World): number {
  const c = w.colony!;
  const pct = Math.max(20, 100 + colonyMods(w).claimPct);
  return Math.floor(((C.claim.base + C.claim.perSector * (countSectors(c, 'human') - 1)) * pct) / 100);
}
export function garrison(w: World, i: number): number {
  const c = w.colony!;
  return C.alien.garrison + Math.floor(c.flight * C.alien.garrisonPerFlight) + (c.sectors[i].kind === 'nest' ? C.alien.homeGarrison : 0);
}
export const mobilizeCost = (c: ColonyState) => C.mobilize.base + C.mobilize.step * c.mobilized;
export function cardCost(card: ColonyCard): { money: number; metal: number } {
  const cost = CARD_BY_ID[card.id].cost;
  const k = card.plus ? 0.6 : 1;
  return { money: Math.floor((cost.money ?? 0) * k), metal: Math.floor((cost.metal ?? 0) * k) };
}
/** Пара для слияния: такая же неулучшенная карта в руке. */
export const mergeTwin = (c: ColonyState, card: ColonyCard) =>
  card.plus ? undefined : c.hand.find((x) => x !== card && x.id === card.id && !x.plus);
/** Текст карты с числами: {now.money} подставляется с учётом улучшения. */
export function cardText(card: ColonyCard): string {
  const def = CARD_BY_ID[card.id];
  return def.text.replace(/\{([\w.]+)\}/g, (_, path: string) => {
    let v: unknown = def;
    for (const k of path.split('.')) v = (v as Record<string, unknown>)?.[k];
    const n = Number(v);
    return String(path === 'mod.offer' || path === 'now.debtDay' || path === 'now.orders' ? n : scale(n, card.plus));
  });
}
/** Своя земля касается участка: только такой можно занять или штурмовать. */
export const reachable = (w: World, i: number) => sectorNeighbors(w, i).some((n) => w.colony!.sectors[n].owner === 'human');
export const daysToFlight = (w: World) => C.daysPerFlight - ((w.day - 1) % C.daysPerFlight);

// --- Новая партия -------------------------------------------------------------------------------

function shuffle<T>(w: World, list: T[]) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = nextInt(w.rng, i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** Космопорт людей на западном краю, гнездо пришельцев - зеркально на восточном. */
const HOME = 4, NEST = 11, PRIZES = [6, 9];
const PRIZE_KINDS: SectorKind[] = ['signal', 'helium'];

export function newColony(seed: number, size = 64): World {
  const w = createWorld(seed, size, 'colony');
  const pool: SectorKind[] = [];
  for (const [kind, def] of Object.entries(C.sectors)) for (let k = 0; k < (def.count ?? 0); k++) pool.push(kind as SectorKind);
  shuffle(w, pool);
  // Ценные места - ровно посередине между космопортом и гнездом
  const prizes = shuffle(w, [...PRIZE_KINDS]);
  const sectors: Sector[] = Array.from({ length: 16 }, (_, i) =>
    i === HOME ? { kind: 'home', owner: 'human', hp: C.homeHp }
      : i === NEST ? { kind: 'nest', owner: 'alien', hp: C.homeHp }
        : { kind: PRIZES.includes(i) ? prizes.pop()! : pool.pop()!, owner: 'none', hp: C.sectorHp });
  w.colony = {
    flight: 0, ...makeLand(w, HOME, PRIZES), sectors, draw: [], discard: [], hand: [], policies: [], offer: null, nextUid: 1,
    orders: 0, plan: null, shield: 0, mobilized: 0, squads: [], nextSquad: 1, data: C.startData, debtDay: 0, battle: null, gloom: 0, event: null, seen: [],
    report: null, ending: null, tally: { repelled: 0, lost: 0, stormed: 0, played: 0 },
  };
  const c = w.colony;
  addSquad(w, C.startSquad);
  c.draw = shuffle(w, C.startDeck.map((id) => ({ uid: c.nextUid++, id })));
  w.money = C.startMoney;
  w.resources.metal = C.startMetal;
  // Горы между участками
  w.tiles.forEach((t, i) => { if (landAt(w.colony!.land, i) < 0) Object.assign(t, { terrain: 'rock', object: 'none' }); });
  sectors.forEach((s, i) => shapeLand(w, i, s.kind));
  placePort(w);
  poison(w, NEST);
  primeNetworks(w);
  startFlight(w);
  w.events.length = 0;
  w.changes.length = 0;
  return w;
}

/** Вид участка видно на карте: озёра на льду, камни на руде и в кратере, почва на равнине. */
function shapeLand(w: World, i: number, kind: SectorKind) {
  const { x: cx, y: cy } = sectorCenter(w, i);
  const blob = (terrain: 'water' | 'rock' | 'soil', bx: number, by: number, r: number) => {
    for (let y = by - r; y <= by + r; y++) for (let x = bx - r; x <= bx + r; x++) {
      const t = tileAt(w, x, y);
      if (!t || sectorAt(w, x, y) !== i) continue;
      // Вода не перекрывает проходы
      if (terrain === 'water' && [-2, 0, 2].some((a) => [-2, 0, 2].some((b) => tileAt(w, x + a, y + b) && sectorAt(w, x + a, y + b) !== i))) continue;
      const d = (x - bx) ** 2 + (y - by) ** 2;
      if (d <= r * r - nextInt(w.rng, r + 1)) t.terrain = terrain;
    }
  };
  eachTile(w, i, (idx) => {
    w.tiles[idx].terrain = 'wasteland';
    w.tiles[idx].object = 'none';
  });
  const spot = () => nextInt(w.rng, 9) - 4;
  if (kind === 'home') { blob('soil', cx - 4, cy + 5, 3); blob('water', cx - 6, cy - 6, 2); blob('rock', cx + 6, cy + 6, 2); }
  if (kind === 'ice') { blob('water', cx + spot(), cy + (nextInt(w.rng, 2) ? 5 : -5), 4); blob('soil', cx + spot(), cy + spot(), 3); }
  if (kind === 'ore') { blob('rock', cx + spot(), cy + spot(), 5); blob('rock', cx + spot(), cy + spot(), 3); }
  if (kind === 'plain') { blob('soil', cx + spot(), cy + spot(), 5); blob('soil', cx + spot(), cy + spot(), 4); }
  if (kind === 'crater') {
    for (let y = cy - 7; y <= cy + 7; y++) for (let x = cx - 7; x <= cx + 7; x++) {
      const d = Math.hypot(x - cx, y - cy);
      const t = tileAt(w, x, y);
      if (t && sectorAt(w, x, y) === i && d > 5.4 && d < 6.8 && nextInt(w.rng, 4)) t.terrain = 'rock';
    }
  }
}

/** Космопорт и готовая база: улица, станция, насосная и первый ряд жилья. Партия начинается с роста, а не со стройки сетей. */
function placePort(w: World) {
  const { x, y } = sectorCenter(w, HOME);
  const x0 = x - 2, y0 = y - 3, root = y0 * w.size + x0;
  for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) {
    Object.assign(tileAt(w, x0 + dx, y0 + dy)!, { terrain: 'wasteland', object: 'building', def: 'bunker', root, hp: BUILDING_BY_ID.bunker.hp, build: 0 });
  }
  const left = x - S / 2, street = y0 + 3;
  for (let dx = 0; dx < S; dx++) Object.assign(tileAt(w, left + dx, street)!, { terrain: 'wasteland', object: 'road' });
  const ready = (def: string, bx: number, by: number) => {
    const { size, hp } = BUILDING_BY_ID[def];
    for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) {
      Object.assign(tileAt(w, bx + dx, by + dy)!, { terrain: 'wasteland', object: 'building', def, root: by * w.size + bx, hp, build: 0 });
    }
  };
  ready('plant', left + 13, street - 2);
  ready('pump', left + 11, street - 1);
  for (let dy = 1; dy <= 2; dy++) for (let dx = 1; dx <= 8; dx++) Object.assign(tileAt(w, left + dx, street + dy)!, { terrain: 'wasteland', object: 'zone', zone: 'R' });
}

function eachTile(w: World, i: number, fn: (idx: number) => void) {
  for (const idx of landInfo(w.colony!.land, w.size).cells[i]) fn(idx);
}

/**
 * Занятый участок сразу получает улицу, соединённую с базой: ток и вода приходят без ручной прокладки.
 * Дорога идёт по краям кварталов, дома и постройки не трогает, пустую разметку может занять.
 */
function layStreet(w: World, sector: number) {
  const free = (idx: number) => {
    const t = w.tiles[idx];
    if (c.sectors[landAt(c.land, idx)]?.owner !== 'human' || t.terrain === 'water') return false;
    return t.object === 'road' || t.object === 'none' || t.object === 'tree' || t.object === 'rubble' || (t.object === 'zone' && t.level === 0 && t.build === 0);
  };
  const c = w.colony!;
  const pave = (idx: number) => {
    const t = w.tiles[idx];
    if (t.object === 'road') return;
    Object.assign(t, { object: 'road', zone: null, level: 0, root: -1, def: null, hp: 0, build: 0, lot: 0, powered: false, watered: false });
    markChanged(w, idx);
  };
  const near = (idx: number) => {
    const x = idx % w.size, out: number[] = [];
    if (x > 0) out.push(idx - 1);
    if (x < w.size - 1) out.push(idx + 1);
    if (idx >= w.size) out.push(idx - w.size);
    if (idx + w.size < w.tiles.length) out.push(idx + w.size);
    return out;
  };
  const home = sectorCenter(w, HOME), { x: cx, y: cy } = sectorCenter(w, sector);
  // Вся сеть улиц базы
  const base = new Set<number>();
  const queue: number[] = [];
  for (let dx = -S / 2; dx < S / 2; dx++) {
    const idx = home.y * w.size + home.x + dx;
    if (w.tiles[idx].object === 'road') { base.add(idx); queue.push(idx); }
  }
  while (queue.length) for (const n of near(queue.pop()!)) {
    if (w.tiles[n].object === 'road' && !base.has(n)) { base.add(n); queue.push(n); }
  }
  // Улица тянется от середины участка в обе стороны до гор, воды или чужой земли
  const street = new Set<number>();
  for (const dir of [1, -1]) for (let k = dir > 0 ? 0 : 1; k <= S / 2; k++) {
    const x = cx + k * dir, idx = cy * w.size + x;
    if (x < 0 || x >= w.size || landAt(c.land, idx) !== sector || !free(idx)) break;
    street.add(idx);
  }
  for (const idx of street) pave(idx);
  // Самый дешёвый путь от базы к новой улице: готовая дорога даром, поворот дорогой - иначе улица идёт лесенкой
  const cost = new Map<number, number>(), from = new Map<number, number>();
  const buckets: number[][] = [[...base].sort((a, b) => a - b).map((i) => i * 5 + 4)];
  const step = [1, -1, w.size, -w.size];
  for (const state of buckets[0]) cost.set(state, 0);
  for (let k = 0; k < buckets.length; k++) for (const state of buckets[k] ?? []) {
    if (cost.get(state) !== k) continue;
    const idx = Math.floor(state / 5), way = state % 5;
    if (street.has(idx)) {
      for (let at: number | undefined = state; at !== undefined; at = from.get(at)) pave(Math.floor(at / 5));
      return;
    }
    step.forEach((d, dir) => {
      const n = idx + d;
      if (!near(idx).includes(n) || !free(n)) return;
      const t = w.tiles[n];
      const price = k + (t.object === 'road' ? 0 : 2 + (t.object === 'zone' ? 6 : 0)) + (way === 4 || way === dir ? 0 : 5);
      const next = n * 5 + dir;
      if (cost.has(next) && cost.get(next)! <= price) return;
      cost.set(next, price);
      from.set(next, state);
      (buckets[price] ??= []).push(next);
    });
  }
}

/** Земля пришельцев: всё живое заражается, постройки людей - в завалы. */
function poison(w: World, i: number) {
  eachTile(w, i, (idx) => {
    const t = w.tiles[idx];
    if (t.object === 'zone' || t.object === 'building') ruin(w, idx);
    if (t.terrain === 'wasteland' || t.terrain === 'soil') {
      t.terrain = 'contaminated';
      markChanged(w, idx);
    }
  });
}
function cleanse(w: World, i: number) {
  eachTile(w, i, (idx) => {
    if (w.tiles[idx].terrain !== 'contaminated') return;
    w.tiles[idx].terrain = 'wasteland';
    markChanged(w, idx);
  });
}

/** Снести дом или здание целиком, на его месте завал. */
export function ruin(w: World, idx: number) {
  const t = w.tiles[idx];
  if (t.def === 'bunker') return;
  const root = t.root;
  const cells = t.object === 'building' ? w.tiles.flatMap((o, k) => (o.root === root && o.object === 'building' ? [k] : [])) : [idx];
  if (t.object === 'zone' && root >= 0) releaseLot(w, root);
  for (const k of cells) {
    Object.assign(w.tiles[k], { object: 'rubble', zone: null, level: 0, root: -1, def: null, hp: 0, powered: false, watered: false, build: 0, lot: 0 });
    markChanged(w, k);
  }
}

/** Удар прорвался: несколько построек участка в руины. */
function damage(w: World, i: number): number {
  const built: number[] = [];
  eachTile(w, i, (idx) => {
    const t = w.tiles[idx];
    if (t.def === 'bunker' || (t.root >= 0 && t.root !== idx)) return;
    if (t.object === 'building' || (t.object === 'zone' && t.level > 0)) built.push(idx);
  });
  shuffle(w, built);
  const hits = built.slice(0, C.alien.damage);
  for (const idx of hits) {
    w.fx.push({ type: 'explosion', x: (idx % w.size) * 100 + 50, y: Math.floor(idx / w.size) * 100 + 50, big: true });
    ruin(w, idx);
  }
  return hits.length;
}

// --- Рейс ----------------------------------------------------------------------------------------

function drawCard(w: World): ColonyCard | null {
  const c = w.colony!;
  if (!c.draw.length) c.draw = shuffle(w, c.discard.splice(0));
  return c.draw.pop() ?? null;
}

/** Новый груз: разные карты, чтобы выбор был выбором. Повторы возвращаются в сброс. */
function makeOffer(w: World) {
  const c = w.colony!;
  const size = C.offerSize + colonyMods(w).offer;
  const offer: ColonyCard[] = [], repeats: ColonyCard[] = [];
  for (let guard = 0; offer.length < size && guard < 40; guard++) {
    const card = drawCard(w);
    if (!card) break;
    (offer.some((o) => o.id === card.id) ? repeats : offer).push(card);
  }
  c.discard.push(...repeats);
  c.offer = offer.length ? offer : null;
}

function planAliens(w: World) {
  const c = w.colony!;
  const border = (owner: SectorOwner) => c.sectors.flatMap((s, i) =>
    s.owner === owner && sectorNeighbors(w, i).some((n) => c.sectors[n].owner === 'alien') ? [i] : []);
  const free = border('none');
  const A = C.alien;
  const fight = c.flight >= A.everyFlightFrom || (c.flight >= A.strikeFrom && (c.flight - A.strikeFrom) % 2 === 0);
  if (!fight && free.length) {
    const target = free[nextInt(w.rng, free.length)];
    c.plan = { kind: 'expand', target, power: 0, route: alienRoute(w, target) };
    return;
  }
  if (c.flight < A.strikeFrom) { c.plan = null; return; }
  // Сначала бьют по соседям; пока границы не сошлись - рейдом по любому участку, кроме порта
  let targets = border('human');
  // Ценная земля манит вдвое сильнее
  targets = targets.flatMap((i) => (C.sectors[c.sectors[i].kind].worth ? [i, i] : [i]));
  if (!targets.length) targets = c.sectors.flatMap((s, i) => (s.owner === 'human' && s.kind !== 'home' ? [i] : []));
  if (!targets.length) targets = [HOME];
  const target = targets[nextInt(w.rng, targets.length)];
  c.plan = { kind: 'strike', target, route: alienRoute(w, target), power: Math.floor(A.power + c.flight * A.powerPerFlight) };
}

/** Исполнить объявленный ход пришельцев. */
function resolvePlan(w: World, lines: string[]) {
  const c = w.colony!;
  const plan = c.plan;
  if (!plan) return;
  const s = c.sectors[plan.target];
  const code = sectorCode(w, plan.target);
  if (plan.kind === 'expand') {
    if (s.owner === 'none') {
      s.owner = 'alien';
      poison(w, plan.target);
      lines.push(`👾 Пришельцы заняли ${code} (${C.sectors[s.kind].name})`);
    } else lines.push(`✋ Пришельцы опоздали: ${code} уже твой`);
  } else if (s.owner === 'human') {
    const mods = colonyMods(w);
    const { total } = sectorDefense(w, plan.target);
    const at = sectorCenter(w, plan.target);
    w.fx.push({ type: 'explosion', x: at.x * 100, y: at.y * 100, big: true });
    if (total >= plan.power) {
      const money = C.repel.money + mods.repelMoney;
      w.money += money;
      c.data += C.repel.data;
      s.hp = Math.min(s.kind === 'home' ? C.homeHp : C.sectorHp, s.hp + 1);
      c.tally.repelled++;
      lines.push(`🛡 Удар по ${code} отбит: защита ${total} против ${plan.power}. Трофеи +${money} ¢, +${C.repel.data} к данным`);
    } else {
      s.hp--;
      const ruined = damage(w, plan.target);
      if (s.hp > 0) strikeSquads(w, plan.target);
      if (s.hp <= 0) {
        s.owner = 'alien';
        s.hp = C.sectorHp;
        poison(w, plan.target);
        strikeSquads(w, plan.target);
        c.tally.lost++;
        lines.push(`💥 ${code} потерян: защита ${total} против ${plan.power}`);
        if (s.kind === 'home') finish(w, 'colonyLost', 'Космопорт пал. Снабжения с Земли больше нет.');
      } else lines.push(`💥 Удар по ${code} прорвался: защита ${total} против ${plan.power}. Разрушено построек: ${ruined}. Ещё ${s.hp} такой удар - и участок потерян`);
    }
  }
  c.plan = null;
  c.shield = 0;
  c.mobilized = 0;
}

function finish(w: World, over: 'victory' | 'colonyLost', ending: string) {
  if (w.over) return;
  w.over = over;
  w.speed = 0;
  w.colony!.ending = ending;
  w.colony!.offer = null;
  w.revision++;
}

/** Победа или поражение по земле - сразу, как только счёт дошёл до предела. */
function checkLand(w: World) {
  const c = w.colony!;
  const mine = landScore(c, 'human'), theirs = landScore(c, 'alien');
  if (mine >= C.winScore) finish(w, 'victory', `Твой счёт земли ${mine} из ${C.winScore}. Луна за людьми.`);
  else if (!theirs) finish(w, 'victory', 'У пришельцев не осталось земли. Луна за людьми.');
  else if (theirs >= C.winScore) finish(w, 'colonyLost', `Счёт пришельцев ${theirs} из ${C.winScore}. Луна потеряна.`);
}

export function startFlight(w: World) {
  const c = w.colony!;
  const lines: string[] = [];
  const night = c.battle;
  resolvePlan(w, lines);
  if (night) {
    // Цена боя видна игроку по ходу; здесь она только списывается
    const cost = battleCost(w, night);
    w.money -= cost.money;
    c.gloom += cost.gloom;
    lines.push(`🌙 Ток кварталов дал +${battleBonus(night)} к защите. Темнота стоила ${cost.money} ¢ и ${cost.gloom} довольства. Попаданий: ${night.hits}, мимо: ${night.dodged}`);
    c.battle = null;
  }
  if (!w.over) checkLand(w);
  if (!w.over && c.flight >= C.flights) {
    const mine = landScore(c, 'human'), theirs = landScore(c, 'alien');
    if (mine > theirs) finish(w, 'victory', `Последний рейс прошёл. Земли у тебя больше: ${mine} против ${theirs}.`);
    else finish(w, 'colonyLost', `Последний рейс прошёл. Земли у тебя не больше: ${mine} против ${theirs}.`);
  }
  if (lines.length) c.report = { flight: c.flight, lines };
  for (const text of lines) w.events.push({ type: 'colonyNews', text });
  w.revision++;
  if (w.over) return;
  c.flight++;
  c.orders = 1;
  if (c.flight > 1) {
    // Лаборатории и земля копят данные к каждому рейсу
    c.data += colonyMods(w).data + w.tiles.filter((t, i) => t.object === 'building' && t.def === 'lab' && t.root === i && t.build === 0 && t.powered).length;
  }
  planAliens(w);
  makeOffer(w);
}

/** День колонии: доход земли и законов, содержание, по расписанию - новый рейс. */
export function colonyDay(w: World) {
  const c = w.colony;
  if (!c || w.over) return;
  // Память о плохом и хорошем тает к нулю с обеих сторон
  c.gloom = c.gloom > 0 ? Math.max(0, c.gloom - C.battle.gloomFade) : Math.min(0, c.gloom + C.battle.gloomFade);
  eventDay(w);
  if ((w.day - 1) % C.daysPerFlight !== 0) return;
  // Удар по своей земле, где есть чем держаться, игрок встречает сам
  if (c.plan?.kind === 'strike' && c.sectors[c.plan.target].owner === 'human') c.battle = createBattle(w, c.plan.target);
  if (c.battle) w.revision++;
  else startFlight(w);
}

/** Участок переходит людям: карты земли в колоду, улица от базы, счёт. */
function takeLand(w: World, sector: number) {
  const c = w.colony!, s = c.sectors[sector];
  s.owner = 'human';
  s.hp = C.sectorHp;
  // Земля меняет колоду: её карты ложатся в ближайшие грузы
  for (const id of C.sectors[s.kind].cards) {
    c.draw.splice(Math.max(0, c.draw.length - nextInt(w.rng, 6)), 0, { uid: c.nextUid++, id });
  }
  layStreet(w, sector);
  checkLand(w);
}

/** Отряды взяли участок пришельцев. Если оттуда готовился их ход - он сорван. */
export function capture(w: World, sector: number) {
  const c = w.colony!;
  const lines = [`⚔ ${sectorCode(w, sector)} взят штурмом`];
  c.tally.stormed++;
  cleanse(w, sector);
  const at = sectorCenter(w, sector);
  w.fx.push({ type: 'explosion', x: at.x * 100, y: at.y * 100, big: true });
  if (c.plan?.route[0] === sector) {
    lines.push(c.plan.kind === 'strike' ? `удар по ${sectorCode(w, c.plan.target)} сорван` : 'пришельцы потеряли ход');
    c.plan = null;
    c.shield = 0;
    c.mobilized = 0;
  }
  w.events.push({ type: 'colonyNews', text: lines.join(', ') });
  takeLand(w, sector);
}

// --- Команды ------------------------------------------------------------------------------------

export type ColonyReason = 'no_orders' | 'not_adjacent' | 'hand_full' | 'policy_full' | 'weak_squad' | 'on_march' | 'no_way' | 'storming' | 'no_data' | 'no_strike' | 'mobilize_max' | 'offer_open' | 'in_battle';
type Result = { ok: true; cost: number; count: number } | { ok: false; reason: ColonyReason | 'nothing' | 'no_money' | 'no_resources' | 'unknown' };
const fail = (reason: Extract<Result, { ok: false }>['reason']): Result => ({ ok: false, reason });

/** Хватает ли денег и металла на карту. */
function payable(w: World, card: ColonyCard): 'no_money' | 'no_resources' | null {
  const cost = cardCost(card);
  if (cost.money > w.money) return 'no_money';
  return cost.metal > w.resources.metal ? 'no_resources' : null;
}

/** placeCard ставит здание карты на поле: проверку места и стройку ведёт commands.ts. */
export function colonyCommand(w: World, cmd: ColonyCommand, placeCard: (def: CardDef, card: ColonyCard) => Result): Result {
  const c = w.colony;
  if (!c) return fail('unknown');
  const done = (cost = 0): Result => { w.revision++; return { ok: true, cost, count: 1 }; };
  const inHand = (uid: number) => c.hand.find((x) => x.uid === uid);
  // В бою доступны сам бой, купол из руки и мобилизация
  if (c.battle && !cmd.type.startsWith('battle') && cmd.type !== 'mobilize' && !(cmd.type === 'playCard' && CARD_BY_ID[inHand(cmd.uid)?.id ?? '']?.now?.shield)) return fail('in_battle');
  switch (cmd.type) {
    case 'battleStart':
      if (c.battle?.phase !== 'ready') return fail('nothing');
      c.battle.phase = 'fight';
      if (!w.speed) w.speed = 1;
      return done();
    case 'battleAuto':
      if (c.battle?.phase !== 'ready') return fail('nothing');
      c.battle = null;
      startFlight(w);
      return done();
    case 'battleToggle':
      return c.battle && toggleBlock(c.battle, cmd.block) ? done() : fail('nothing');
    case 'takeCard':
    case 'scrapCard': {
      const card = c.offer?.find((x) => x.uid === cmd.uid);
      if (!card) return fail('nothing');
      if (cmd.type === 'takeCard') {
        if (c.hand.length >= C.handLimit) return fail('hand_full');
        c.hand.push(card);
      }
      // Списанная карта исчезает из колоды насовсем, остальные - в сброс
      c.discard.push(...c.offer!.filter((x) => x !== card));
      c.offer = null;
      return done();
    }
    case 'skipOffer':
      if (!c.offer) return fail('nothing');
      c.discard.push(...c.offer);
      c.offer = null;
      return done();
    case 'rerollOffer':
      if (!c.offer) return fail('nothing');
      if (c.data < C.rerollData) return fail('no_data');
      c.data -= C.rerollData;
      // Сначала новый набор, потом старый в сброс: те же карты не вернутся сразу
      { const old = c.offer; makeOffer(w); c.discard.push(...old); if (!c.offer) makeOffer(w); }
      return done();
    case 'answerEvent':
      return answerEvent(w, cmd.choice) ? done() : fail(c.event ? 'no_money' : 'nothing');
    case 'discardCard': {
      const card = inHand(cmd.uid);
      if (!card) return fail('nothing');
      c.hand.splice(c.hand.indexOf(card), 1);
      c.discard.push(card);
      return done();
    }
    case 'dropPolicy': {
      const card = c.policies.find((x) => x.uid === cmd.uid);
      if (!card) return fail('nothing');
      c.policies.splice(c.policies.indexOf(card), 1);
      c.discard.push(card);
      return done();
    }
    case 'upgradeCard': {
      const card = inHand(cmd.uid);
      if (!card || card.plus) return fail('nothing');
      if (c.data < C.upgradeData) return fail('no_data');
      c.data -= C.upgradeData;
      card.plus = true;
      return done();
    }
    case 'mergeCard': {
      // Две одинаковые обычные карты в руке становятся одной улучшенной
      const card = inHand(cmd.uid);
      const twin = card && mergeTwin(c, card);
      if (!card || !twin) return fail('nothing');
      c.hand.splice(c.hand.indexOf(twin), 1);
      card.plus = true;
      return done();
    }
    case 'playCard': {
      const card = inHand(cmd.uid);
      if (!card) return fail('nothing');
      if (c.offer) return fail('offer_open');
      const def = CARD_BY_ID[card.id];
      const lack = payable(w, card);
      if (lack) return fail(lack);
      const cost = cardCost(card);
      if (def.kind === 'policy' && c.policies.length >= C.policyLimit) return fail('policy_full');
      if (def.now?.cancel && !c.plan) return fail('no_strike');
      if (def.now?.shield && c.plan?.kind !== 'strike') return fail('no_strike');
      if (def.kind === 'building') {
        const res = placeCard(def, card);
        if (!res.ok) return res;
      }
      w.money -= cost.money;
      w.resources.metal -= cost.metal;
      c.hand.splice(c.hand.indexOf(card), 1);
      c.tally.played++;
      if (def.now) {
        const n = (v = 0) => scale(v, card.plus);
        w.money += n(def.now.money) + Math.min(4000, n(def.now.perResident) * w.stats.population);
        addSquad(w, n(def.now.squad));
        c.shield += n(def.now.shield);
        c.orders += def.now.orders ?? 0;
        c.debtDay += def.now.debtDay ?? 0;
        if (def.now.cancel) { c.plan = null; c.shield = 0; c.mobilized = 0; }
      }
      if (def.kind === 'policy') c.policies.push(card);
      else if (!def.once) c.discard.push(card);
      return done(cost.money);
    }
    case 'claimSector':
    case 'assaultSector': {
      const s = c.sectors[cmd.sector];
      const claim = cmd.type === 'claimSector';
      if (!s || s.owner !== (claim ? 'none' : 'alien')) return fail('nothing');
      if (!claim && c.squads.some((x) => x.march?.assault && x.march.route.at(-1) === cmd.sector)) return fail('storming');
      if (c.offer) return fail('offer_open');
      if (!reachable(w, cmd.sector)) return fail('not_adjacent');
      if (c.orders < 1) return fail('no_orders');
      const price = claim ? claimCost(w) : C.assault.money;
      if (!claim && assaultForce(w, cmd.sector).power < garrison(w, cmd.sector)) return fail('weak_squad');
      if (w.money < price) return fail('no_money');
      w.money -= price;
      c.orders--;
      if (claim) takeLand(w, cmd.sector);
      else startAssault(w, cmd.sector);
      return done(price);
    }
    case 'moveSquad': {
      const squad = c.squads.find((x) => x.id === cmd.squad);
      if (!squad || squad.sector === cmd.sector || c.sectors[cmd.sector]?.owner !== 'human') return fail('nothing');
      if (squad.march) return fail('on_march');
      const way = squadRoute(w, squad.sector, cmd.sector);
      if (!way) return fail('no_way');
      squad.march = { route: way, t: 0, wait: 0, assault: false };
      return done();
    }
    case 'mobilize': {
      if (c.plan?.kind !== 'strike') return fail('no_strike');
      if (c.mobilized >= C.mobilize.max) return fail('mobilize_max');
      const price = mobilizeCost(c);
      if (w.money < price) return fail('no_money');
      w.money -= price;
      c.mobilized++;
      return done(price);
    }
  }
}
