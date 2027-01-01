// Команды игрока. Каждая команда проверяется, меняет мир и пишет запись для отмены (Ctrl+Z).

import { BUILDING_BY_ID, RECOVERY, SQUAD, TACTICS, TECH_BY_ID, UPGRADE_BY_ID, WASTELAND, type Cost } from '@avi/data';
import { BAND_TARGET, checkUpgrade, dispatchConvoy, hasGarage } from './bunker';
import { buildDaysOf, cardCost, colonyCommand, ownLand, type ColonyCommand, type ColonyReason } from './colony';
import { clampTax } from './economy';
import { syncTransit, transitCommand, type TransitCommand, type TransitState } from './transit';
import { exploredAt, expeditionCost, irradiated, launchExpedition, reveal, scoutsFor } from './explore';
import { lotCells, releaseLot } from './lots';
import { awaySoldiers, newSoldier, PERSONAL_ID, readySoldiers, rosterCap } from './squad';
import { focusFight, retreatFight, startFight } from './fight';
import { chooseDoctrine, orderProduction, useProducedKit } from './military';
import { markChanged, tileAt, type MilitaryDoctrine, type MilitaryRecipe, type Resources, type SoldierKit, type SoldierRole, type SquadStance, type Tile, type World, type ZoneType } from './world';
import { chooseOpening, openingResearchStarted } from './opening';
import { PRICES, bulldozeCost } from './prices';
import { manualClearRecovery } from './recovery';
import { municipalTier } from './services';
import { planLink, planStreets } from './streets';
import { releaseOccupiedHomes } from './occupation';

export { PRICES };

export interface Rect { x0: number; y0: number; x1: number; y1: number }

export type Command = TransitCommand
  | ColonyCommand
  | { type: 'buildRoad'; x: number; y: number }
  | { type: 'zone'; rect: Rect; zone: ZoneType }
  | { type: 'bulldoze'; rect: Rect }
  | { type: 'placeBuilding'; def: string; x: number; y: number }
  | { type: 'setSpeed'; speed: number }
  | { type: 'startResearch'; tech: string }
  | { type: 'openingChoice'; choice: 'recon' | 'fortify' }
  | { type: 'assaultCrash' }
  | { type: 'setSoldierRole'; id: number; role: SoldierRole }
  | { type: 'equipSoldier'; id: number; kit: SoldierKit }
  | { type: 'setSquadStance'; stance: SquadStance }
  | { type: 'setMilitaryDoctrine'; doctrine: MilitaryDoctrine }
  | { type: 'militaryOrder'; recipe: MilitaryRecipe }
  | { type: 'focusFire'; enemy: number }
  | { type: 'retreatSquad' }
  | { type: 'hireSoldier' }
  | { type: 'dismissSoldier'; id: number }
  | { type: 'setTax'; rate: number }
  | { type: 'upgradeBunker'; id: string }
  | { type: 'upgradeRecoveryOffice'; x: number; y: number }
  | { type: 'upgradeService'; x: number; y: number }
  | { type: 'sendExpedition'; x: number; y: number; soldiers: number }
  | { type: 'assaultSite'; site: number }
  | { type: 'assaultBand' };

export type ReasonCode =
  | 'out_of_map' | 'no_money' | 'no_resources' | 'blocked' | 'no_road' | 'no_way_road' | 'nothing' | 'water'
  | 'wrong_terrain' | 'not_researched' | 'no_lab' | 'busy' | 'no_squad' | 'squad_full' | 'game_over' | 'unknown'
  | 'fog' | 'radiation' | 'no_path' | 'no_bunker' | 'no_food' | 'no_depot' | 'stop_limit' | 'bad_stop' | 'transit_growth'
  | 'peaceful_mode' | 'no_workshop' | 'not_yours' | 'need_card' | ColonyReason;

export type CommandResult = { ok: true; cost: number; count: number; /** Улицы, проложенные вместе с разметкой. */ roads?: number } | { ok: false; reason: ReasonCode };

interface UndoRecord {
  transit: TransitState;
  tiles: [number, Tile][];
  money: number;
  resources: Resources;
  recoverySites: World['recoverySites'];
}

/** Стек отмены: хранится у клиента/хоста, в сохранение не входит. */
export class History {
  private stack: UndoRecord[] = [];
  private current: UndoRecord | null = null;
  private grouped = false;

  private fresh(w: World): UndoRecord {
    return { tiles: [], money: w.money, resources: { ...w.resources }, transit: JSON.parse(JSON.stringify(w.transit)),
      recoverySites: w.recoverySites.map((s) => ({ ...s, cells: [...s.cells], zones: s.zones.map((z) => ({ ...z })) })) };
  }
  /** Несколько команд подряд (протянутая дорога) отменяются одним шагом. */
  beginGroup(w: World) {
    this.current = this.fresh(w);
    this.grouped = true;
  }
  endGroup() {
    this.grouped = false;
    this.commit();
  }
  begin(w: World) {
    if (!this.grouped) this.current = this.fresh(w);
  }
  touch(w: World, idx: number) {
    if (this.current && !this.current.tiles.some(([i]) => i === idx)) this.current.tiles.push([idx, { ...w.tiles[idx] }]);
  }
  commit() {
    if (this.grouped) return;
    if (this.current && this.current.tiles.length) this.stack.push(this.current);
    if (this.stack.length > 100) this.stack.shift();
    this.current = null;
  }
  /** Налёт или исследование меняют мир не через игрока - старые записи отмены становятся опасны. */
  clear() {
    this.stack = [];
  }
  get canUndo() {
    return this.stack.length > 0;
  }
  undo(w: World): boolean {
    const rec = this.stack.pop();
    if (!rec) return false;
    for (const [idx, prev] of rec.tiles) {
      w.tiles[idx] = { ...prev };
      markChanged(w, idx);
    }
    w.money = rec.money;
    w.resources = { ...rec.resources };
    w.transit = rec.transit;
    w.recoverySites = rec.recoverySites.map((s) => ({ ...s, cells: [...s.cells], zones: s.zones.map((z) => ({ ...z })) }));
    syncTransit(w);
    return true;
  }
}

function normRect(r: Rect): Rect {
  return { x0: Math.min(r.x0, r.x1), y0: Math.min(r.y0, r.y1), x1: Math.max(r.x0, r.x1), y1: Math.max(r.y0, r.y1) };
}

function* rectTiles(w: World, r: Rect) {
  const n = normRect(r);
  for (let y = Math.max(0, n.y0); y <= Math.min(w.size - 1, n.y1); y++) {
    for (let x = Math.max(0, n.x0); x <= Math.min(w.size - 1, n.x1); x++) yield { x, y, idx: y * w.size + x };
  }
}

export function hasRoadNear(w: World, x: number, y: number, dist: number): boolean {
  for (let dy = -dist; dy <= dist; dy++) {
    for (let dx = -dist; dx <= dist; dx++) {
      if (tileAt(w, x + dx, y + dy)?.object === 'road') return true;
    }
  }
  return false;
}

const freeForBuilding = (t: Tile) => t.terrain !== 'water' && (t.object === 'none' || t.object === 'tree');

/** Можно ли зонировать клетку (для подсветки и самой команды). */
export function canZone(t: Tile, zone: ZoneType): boolean {
  if (t.terrain === 'water') return false;
  if (t.object === 'zone') return t.level === 0 && t.zone !== zone;
  return t.object === 'none' || t.object === 'tree';
}

/** Что выйдет из разметки рамкой: клетки зоны, улицы к ним (на Луне прокладываются сами) и цена всего вместе. */
export function planZone(w: World, rect: Rect, zone: ZoneType): { cells: number[]; roads: number[]; cost: number } {
  const all = [...rectTiles(w, rect)].filter((c) => ownLand(w, c.x, c.y) && canZone(w.tiles[c.idx], zone) && w.explored[c.idx] && !irradiated(w, c.x, c.y)).map((c) => c.idx);
  const roads = planStreets(w, normRect(rect), all), paved = new Set(roads);
  const cells = all.filter((i) => !paved.has(i));
  return { cells, roads, cost: cells.length * PRICES.zone + roads.length * PRICES.road };
}

export function canAfford(w: World, cost: Cost): boolean {
  return (cost.money ?? 0) <= w.money
    && (cost.metal ?? 0) <= w.resources.metal
    && (cost.alloys ?? 0) <= w.resources.alloys
    && (cost.elerium ?? 0) <= w.resources.elerium
    && (cost.fragments ?? 0) <= w.resources.fragments;
}

function pay(w: World, cost: Cost) {
  w.money -= cost.money ?? 0;
  w.resources.metal -= cost.metal ?? 0;
  w.resources.alloys -= cost.alloys ?? 0;
  w.resources.elerium -= cost.elerium ?? 0;
  w.resources.fragments -= cost.fragments ?? 0;
}

export function clearTile(t: Tile) {
  t.object = 'none';
  t.zone = null;
  t.level = 0;
  t.root = -1;
  t.def = null;
  t.hp = 0;
  t.powered = false;
  t.watered = false;
  t.build = 0;
  t.lot = 0;
  t.road = 0;
}

/** Проверка постройки здания в точке (левый верхний угол). */
/** card - цена карты, если здание ставят картой: её списывает colonyCommand, здесь только проверка денег на улицу. */
export function checkBuilding(w: World, defId: string, x: number, y: number, card: number | false = false): CommandResult {
  const def = BUILDING_BY_ID[defId];
  if (defId === 'bus_depot' && w.tiles.some((t) => t.object === 'building' && t.def === defId)) return { ok: false, reason: 'stop_limit' };
  if (!def || def.fixed) return { ok: false, reason: 'unknown' };
  if (w.civic && (def.category === 'xcom' || def.category === 'defense')) return { ok: false, reason: 'peaceful_mode' };
  // В колонии без карты доступны только сети: ток и вода
  if (w.colony && card === false && def.category !== 'utility') return { ok: false, reason: 'need_card' };
  if (card === false && def.requires && !w.research.done.includes(def.requires)) return { ok: false, reason: 'not_researched' };
  let road = false;
  for (let dy = 0; dy < def.size; dy++) {
    for (let dx = 0; dx < def.size; dx++) {
      const t = tileAt(w, x + dx, y + dy);
      if (!t) return { ok: false, reason: 'out_of_map' };
      if (!ownLand(w, x + dx, y + dy)) return { ok: false, reason: 'not_yours' };
      if (!exploredAt(w, x + dx, y + dy)) return { ok: false, reason: 'fog' };
      if (irradiated(w, x + dx, y + dy)) return { ok: false, reason: 'radiation' };
      if (def.terrain && !def.terrain.includes(t.terrain)) return { ok: false, reason: 'wrong_terrain' };
      if (!freeForBuilding(t)) return { ok: false, reason: t.terrain === 'water' ? 'water' : 'blocked' };
      if (hasRoadNear(w, x + dx, y + dy, 1)) road = true;
    }
  }
  // На Луне улица к зданию прокладывается сама и сразу связана с базой
  const link = w.colony ? planLink(w, x, y, def.size) : road ? [] : null;
  if (!link) return { ok: false, reason: w.colony ? 'no_way_road' : 'no_road' };
  const street = link.length * PRICES.road;
  if (card !== false) return w.money < card + street ? { ok: false, reason: 'no_money' } : { ok: true, cost: street, count: 1, roads: link.length };
  if (!canAfford(w, def.cost)) return { ok: false, reason: (def.cost.money ?? 0) > w.money ? 'no_money' : 'no_resources' };
  if (w.money < (def.cost.money ?? 0) + street) return { ok: false, reason: 'no_money' };
  return { ok: true, cost: (def.cost.money ?? 0) + street, count: 1, roads: link.length };
}

/** Максимальный ярус среди работающих (запитанных, достроенных) лабораторий. */
function maxLabTier(w: World): number {
  let tier = 0;
  w.tiles.forEach((t, i) => {
    if (t.object !== 'building' || t.root !== i || t.build > 0 || !t.powered) return;
    const lab = BUILDING_BY_ID[t.def!]?.labTier ?? 0;
    if (lab > tier) tier = lab;
  });
  return tier;
}

/** Можно ли начать исследование: есть лаборатория нужного яруса, хватает денег, все требования изучены, артефакты на складе. */
export function checkResearch(w: World, techId: string): CommandResult {
  if (w.civic) return { ok: false, reason: 'peaceful_mode' };
  const tech = TECH_BY_ID[techId];
  if (!tech) return { ok: false, reason: 'unknown' };
  if (w.research.done.includes(techId)) return { ok: false, reason: 'nothing' };
  if (w.research.current) return { ok: false, reason: 'busy' };
  if (!tech.requires.every((r) => w.research.done.includes(r))) return { ok: false, reason: 'not_researched' };
  if (maxLabTier(w) < (tech.lab ?? 1)) return { ok: false, reason: 'no_lab' };
  if (w.money < (tech.price ?? 0)) return { ok: false, reason: 'no_money' };
  if (!canAfford(w, tech.items)) return { ok: false, reason: 'no_resources' };
  return { ok: true, cost: tech.price ?? 0, count: 1 };
}

export function applyCommand(w: World, cmd: Command, history?: History): CommandResult {
  if (w.over) return { ok: false, reason: 'game_over' };
  // Ночью не строят: план улиц и кварталов на время боя неизменен
  if (w.colony?.battle && ['buildRoad', 'zone', 'bulldoze', 'placeBuilding'].includes(cmd.type)) return { ok: false, reason: 'in_battle' };
  switch (cmd.type) {
    case 'placeBusStop': case 'removeBusStop': case 'buyBusStop': case 'buyBus': case 'upgradeBus': case 'expandBusStops': case 'setBusRoute': {
      const res = transitCommand(w, cmd);
      if (res.ok) history?.clear();
      return res;
    }
    case 'takeCard': case 'scrapCard': case 'skipOffer': case 'rerollOffer': case 'answerEvent': case 'playCard': case 'discardCard':
    case 'dropPolicy': case 'upgradeCard': case 'mergeCard': case 'claimSector': case 'assaultSector': case 'moveSquad': case 'mobilize':
    case 'battleStart': case 'battleAuto': case 'battleToggle': {
      const res = colonyCommand(w, cmd, (def, card) => {
        if (cmd.type !== 'playCard' || cmd.x === undefined || cmd.y === undefined) return { ok: false, reason: 'nothing' };
        const check = checkBuilding(w, def.building!, cmd.x, cmd.y, cardCost(card).money);
        if (check.ok) {
          pave(w, planLink(w, cmd.x, cmd.y, BUILDING_BY_ID[def.building!].size) ?? []);
          raise(w, def.building!, cmd.x, cmd.y);
        }
        return check as ReturnType<typeof colonyCommand>;
      });
      if (res.ok) history?.clear();
      return res;
    }
    case 'openingChoice':
      if (w.civic) return { ok: false, reason: 'peaceful_mode' };
      if (!chooseOpening(w, cmd.choice)) return { ok: false, reason: 'nothing' };
      history?.clear();
      return { ok: true, cost: 0, count: 1 };
    case 'setTax':
      w.budget.tax = clampTax(cmd.rate);
      w.revision++;
      return { ok: true, cost: 0, count: 0 };
    case 'setSpeed':
      w.speed = Math.max(0, Math.min(3, cmd.speed | 0));
      w.revision++;
      return { ok: true, cost: 0, count: 0 };
    case 'startResearch': {
      const res = checkResearch(w, cmd.tech);
      if (!res.ok) return res;
      const tech = TECH_BY_ID[cmd.tech];
      w.money -= tech.price ?? 0;
      pay(w, tech.items);
      w.research.current = cmd.tech;
      w.research.progress = 0;
      openingResearchStarted(w);
      // Найденный довоенный архив: часть работы уже сделана
      if (w.research.archives > 0) {
        w.research.archives--;
        w.research.progress = Math.floor((tech.cost * WASTELAND.sites.archive.percent) / 100);
      }
      w.revision++;
      history?.clear();
      return res;
    }
    case 'assaultCrash':
      return w.civic ? { ok: false, reason: 'peaceful_mode' } : assaultCrash(w, history);
    case 'setMilitaryDoctrine': {
      const result = chooseDoctrine(w, cmd.doctrine);
      if (result !== 'ok') return { ok: false, reason: result };
      history?.clear();
      return { ok: true, cost: 0, count: 1 };
    }
    case 'militaryOrder': {
      const result = orderProduction(w, cmd.recipe);
      if (result !== 'ok') return { ok: false, reason: result };
      history?.clear();
      return { ok: true, cost: 0, count: 1 };
    }
    case 'setSoldierRole': {
      if (w.civic) return { ok: false, reason: 'peaceful_mode' };
      if (!Object.prototype.hasOwnProperty.call(TACTICS.roles, cmd.role)) return { ok: false, reason: 'unknown' };
      const s = w.soldiers.find((x) => x.id === cmd.id);
      if (!s) return { ok: false, reason: 'nothing' };
      if (w.convoy || w.fight || w.mission || awaySoldiers(w).has(s.id)) return { ok: false, reason: 'busy' };
      if (s.role === cmd.role) return { ok: false, reason: 'nothing' };
      s.role = cmd.role;
      w.revision++;
      history?.clear();
      return { ok: true, cost: 0, count: 1 };
    }
    case 'equipSoldier': {
      if (w.civic) return { ok: false, reason: 'peaceful_mode' };
      if (!Object.prototype.hasOwnProperty.call(TACTICS.kits, cmd.kit)) return { ok: false, reason: 'unknown' };
      const s = w.soldiers.find((x) => x.id === cmd.id);
      if (!s) return { ok: false, reason: 'nothing' };
      if (w.convoy || w.fight || w.mission || awaySoldiers(w).has(s.id)) return { ok: false, reason: 'busy' };
      if (s.kit === cmd.kit) return { ok: false, reason: 'nothing' };
      const kit = TACTICS.kits[cmd.kit];
      if ('requires' in kit && kit.requires && !w.research.done.includes(kit.requires)) return { ok: false, reason: 'not_researched' };
      const stocked = cmd.kit !== 'standard' && !!w.military?.stock[cmd.kit];
      const cost: Cost = stocked ? {} : kit.cost;
      if (!canAfford(w, cost)) return { ok: false, reason: (cost.money ?? 0) > w.money ? 'no_money' : 'no_resources' };
      if (stocked) useProducedKit(w, cmd.kit as Exclude<SoldierKit, 'standard'>);
      else pay(w, cost);
      s.kit = cmd.kit;
      w.revision++;
      history?.clear();
      return { ok: true, cost: cost.money ?? 0, count: 1 };
    }
    case 'setSquadStance': {
      if (w.civic) return { ok: false, reason: 'peaceful_mode' };
      if (!Object.prototype.hasOwnProperty.call(TACTICS.stances, cmd.stance)) return { ok: false, reason: 'unknown' };
      if (w.fight || w.convoy || w.mission) return { ok: false, reason: 'busy' };
      if (w.squadStance === cmd.stance) return { ok: false, reason: 'nothing' };
      w.squadStance = cmd.stance;
      w.revision++;
      history?.clear();
      return { ok: true, cost: 0, count: 1 };
    }
    case 'focusFire':
      if (w.civic) return { ok: false, reason: 'peaceful_mode' };
      if (!focusFight(w, cmd.enemy)) return { ok: false, reason: 'nothing' };
      history?.clear();
      return { ok: true, cost: 0, count: 1 };
    case 'retreatSquad':
      if (w.civic) return { ok: false, reason: 'peaceful_mode' };
      if (!retreatFight(w)) return { ok: false, reason: 'nothing' };
      history?.clear();
      return { ok: true, cost: 0, count: 1 };
    case 'hireSoldier': {
      if (w.civic) return { ok: false, reason: 'peaceful_mode' };
      if (w.mission) return { ok: false, reason: 'busy' };
      if (w.soldiers.length >= rosterCap(w)) return { ok: false, reason: 'squad_full' };
      if (w.money < SQUAD.hireCost) return { ok: false, reason: 'no_money' };
      w.money -= SQUAD.hireCost;
      w.soldiers.push(newSoldier(w));
      w.revision++;
      history?.clear();
      return { ok: true, cost: SQUAD.hireCost, count: 1 };
    }
    case 'dismissSoldier': {
      if (w.civic) return { ok: false, reason: 'peaceful_mode' };
      const i = w.soldiers.findIndex((s) => s.id === cmd.id);
      if (w.mission) return { ok: false, reason: 'busy' };
      if (i < 0 || cmd.id === PERSONAL_ID) return { ok: false, reason: 'nothing' };
      if (awaySoldiers(w).has(cmd.id)) return { ok: false, reason: 'busy' };
      w.soldiers.splice(i, 1);
      w.revision++;
      return { ok: true, cost: 0, count: 1 };
    }
    case 'upgradeBunker':
      return w.civic ? { ok: false, reason: 'peaceful_mode' } : upgradeBunker(w, cmd.id, history);
    case 'upgradeRecoveryOffice': {
      if (!Number.isInteger(cmd.x) || !Number.isInteger(cmd.y) ||
          cmd.x < 0 || cmd.y < 0 || cmd.x >= w.size || cmd.y >= w.size) return { ok: false, reason: 'out_of_map' };
      const selected = w.tiles[cmd.y * w.size + cmd.x];
      const root = selected.root;
      const office = root >= 0 ? w.tiles[root] : undefined;
      if (!office || office.object !== 'building' || office.def !== RECOVERY.officeId || office.root !== root)
        return { ok: false, reason: 'nothing' };
      if (office.build > 0) return { ok: false, reason: 'busy' };
      const level = office.level;
      if (!Number.isInteger(level) || level < 0 || level >= RECOVERY.upgradePrices.length)
        return { ok: false, reason: 'nothing' };
      const price = RECOVERY.upgradePrices[level];
      if (w.money < price) return { ok: false, reason: 'no_money' };
      w.money -= price;
      office.level = level + 1;
      markChanged(w, root);
      history?.clear(); // Платная модернизация не отменяется Ctrl+Z.
      return { ok: true, cost: price, count: 1 };
    }
    case 'upgradeService': {
      if (!Number.isInteger(cmd.x) || !Number.isInteger(cmd.y) ||
          cmd.x < 0 || cmd.y < 0 || cmd.x >= w.size || cmd.y >= w.size)
        return { ok: false, reason: 'out_of_map' };
      const selected = w.tiles[cmd.y * w.size + cmd.x];
      const root = selected.root;
      const tile = root >= 0 ? w.tiles[root] : undefined;
      const def = tile?.object === 'building' ? BUILDING_BY_ID[tile.def!] : undefined;
      if (!tile || tile.root !== root || !def?.municipalUpgrades || !def.service)
        return { ok: false, reason: 'nothing' };
      if (tile.build > 0) return { ok: false, reason: 'busy' };
      if (!Number.isInteger(tile.level) || tile.level < 0 ||
          tile.level >= def.municipalUpgrades.prices.length)
        return { ok: false, reason: 'nothing' };
      const next = municipalTier(def, tile);
      const price = def.municipalUpgrades.prices[next];
      if (w.money < price) return { ok: false, reason: 'no_money' };
      w.money -= price;
      tile.level = next + 1;
      markChanged(w, root);
      history?.clear(); // Платная модернизация не отменяется через историю строительства.
      return { ok: true, cost: price, count: 1 };
    }
    case 'sendExpedition':
      return w.civic ? { ok: false, reason: 'peaceful_mode' } : sendExpedition(w, cmd.x, cmd.y, cmd.soldiers, history);
    case 'assaultSite':
      return w.civic ? { ok: false, reason: 'peaceful_mode' } : assaultSite(w, cmd.site, history);
    case 'assaultBand':
      return w.civic ? { ok: false, reason: 'peaceful_mode' } : assaultBand(w, history);
  }
  history?.begin(w);
  const res = run(w, cmd, history);
  if (res.ok) { history?.commit(); syncTransit(w); }
  return res;
}

/**
 * Вызов отряда на место крушения - как вызов пожарных. Есть бункер или застава - из гаража
 * выезжает броневик, и автобой начнётся, когда он доедет; нет - бой начинается сразу.
 */
function assaultCrash(w: World, history?: History): CommandResult {
  if (!w.crash || w.mission) return { ok: false, reason: 'nothing' };
  if (w.convoy || w.fight) return { ok: false, reason: 'busy' };
  if (readySoldiers(w).length < SQUAD.minSquad) return { ok: false, reason: 'no_squad' };
  if (w.money < PRICES.assault) return { ok: false, reason: 'no_money' };
  const team = readySoldiers(w).slice(0, SQUAD.size);
  if (hasGarage(w)) {
    if (!dispatchConvoy(w, { x: w.crash.x, y: w.crash.y, site: -1 }, team)) return { ok: false, reason: 'no_path' };
  } else startFight(w, 'crash', w.crash, { x: w.crash.x - 1, y: w.crash.y }, team);
  w.money -= PRICES.assault;
  history?.clear();
  return { ok: true, cost: PRICES.assault, count: 1 };
}

/** Штурм найденного гнезда пришельцев: броневик выезжает из гаража. */
function assaultSite(w: World, id: number, history?: History): CommandResult {
  const site = w.sites.find((s) => s.id === id);
  if (!site || site.kind !== 'nest' || !site.found || site.done || w.mission) return { ok: false, reason: 'nothing' };
  if (w.convoy || w.fight) return { ok: false, reason: 'busy' };
  if (!hasGarage(w)) return { ok: false, reason: 'no_bunker' };
  if (readySoldiers(w).length < SQUAD.minSquad) return { ok: false, reason: 'no_squad' };
  if (w.money < PRICES.assault) return { ok: false, reason: 'no_money' };
  if (!dispatchConvoy(w, { x: site.x, y: site.y, site: site.id }, readySoldiers(w).slice(0, SQUAD.size))) return { ok: false, reason: 'no_path' };
  w.money -= PRICES.assault;
  history?.clear();
  return { ok: true, cost: PRICES.assault, count: 1 };
}

/** Выезд на кочующую банду: броневик едет к ней по дорогам; без гаража отряд вступает в бой сразу. */
function assaultBand(w: World, history?: History): CommandResult {
  const b = w.band;
  if (!b || w.mission) return { ok: false, reason: 'nothing' };
  if (w.convoy || w.fight) return { ok: false, reason: 'busy' };
  if (readySoldiers(w).length < SQUAD.minSquad) return { ok: false, reason: 'no_squad' };
  if (w.money < PRICES.assault) return { ok: false, reason: 'no_money' };
  const x = Math.floor(b.x / 100), y = Math.floor(b.y / 100);
  const team = readySoldiers(w).slice(0, SQUAD.size);
  if (hasGarage(w)) {
    if (!dispatchConvoy(w, { x, y, site: BAND_TARGET }, team)) return { ok: false, reason: 'no_path' };
  } else startFight(w, 'band', { x, y }, { x: x - 1, y }, team);
  w.money -= PRICES.assault;
  history?.clear();
  return { ok: true, cost: PRICES.assault, count: 1 };
}

/** Улучшение бункера: деньги и ресурсы сразу, готово через несколько дней. */
function upgradeBunker(w: World, id: string, history?: History): CommandResult {
  const check = checkUpgrade(w, id);
  if (check !== 'ok') return { ok: false, reason: check === 'locked' ? 'not_researched' : check };
  const def = UPGRADE_BY_ID[id];
  if (!canAfford(w, def.cost)) return { ok: false, reason: (def.cost.money ?? 0) > w.money ? 'no_money' : 'no_resources' };
  pay(w, def.cost);
  w.bunker!.work = { id, days: def.days };
  w.revision++;
  history?.clear();
  return { ok: true, cost: def.cost.money ?? 0, count: 1 };
}

/** Экспедиция к клетке (x, y): 1-2 свободных бойца, деньги и еда по расстоянию. */
function sendExpedition(w: World, x: number, y: number, count: number, history?: History): CommandResult {
  const E = WASTELAND.expedition;
  if (!w.bunker) return { ok: false, reason: 'no_bunker' };
  if (!w.research.done.includes(E.tech)) return { ok: false, reason: 'not_researched' };
  if (!tileAt(w, x, y)) return { ok: false, reason: 'out_of_map' };
  const n = Math.max(1, Math.min(E.maxSoldiers, count | 0));
  const scouts = scoutsFor(w, n);
  if (scouts.length < n) return { ok: false, reason: 'no_squad' };
  const cost = expeditionCost(w, x, y);
  if (cost.cells < 1) return { ok: false, reason: 'nothing' };
  if (w.money < cost.money) return { ok: false, reason: 'no_money' };
  if (w.food < cost.food) return { ok: false, reason: 'no_food' };
  w.money -= cost.money;
  w.food -= cost.food;
  launchExpedition(w, x, y, scouts);
  history?.clear();
  return { ok: true, cost: cost.money, count: n };
}

export function removeCrash(w: World) {
  const c = w.crash;
  if (!c) return;
  if (c.landed) releaseOccupiedHomes(w, 'landing');
  const idx = c.y * w.size + c.x;
  clearTile(w.tiles[idx]);
  w.tiles[idx].object = 'rubble';
  markChanged(w, idx);
  w.crash = null;
}

/** Проложить и оплатить улицу, которую рассчитал streets.ts. */
function pave(w: World, cells: number[], touch: (idx: number) => void = (idx) => markChanged(w, idx)) {
  for (const idx of cells) {
    touch(idx);
    clearTile(w.tiles[idx]);
    w.tiles[idx].object = 'road';
  }
  w.money -= cells.length * PRICES.road;
}

/** Поставить стройплощадку здания; место уже проверено checkBuilding. */
function raise(w: World, defId: string, x: number, y: number, touch: (idx: number) => void = (idx) => markChanged(w, idx)) {
  const def = BUILDING_BY_ID[defId];
  const root = y * w.size + x;
  for (let dy = 0; dy < def.size; dy++) {
    for (let dx = 0; dx < def.size; dx++) {
      const idx = (y + dy) * w.size + x + dx;
      touch(idx);
      const t = w.tiles[idx];
      clearTile(t);
      t.object = 'building';
      t.def = def.id;
      t.root = root;
      t.hp = def.hp;
      t.build = buildDaysOf(w, def);
    }
  }
}

function run(w: World, cmd: Extract<Command, { type: 'buildRoad' | 'zone' | 'bulldoze' | 'placeBuilding' }>, h?: History): CommandResult {
  const touch = (idx: number) => {
    h?.touch(w, idx);
    markChanged(w, idx);
  };
  switch (cmd.type) {
    case 'buildRoad': {
      const t = tileAt(w, cmd.x, cmd.y);
      if (!t) return { ok: false, reason: 'out_of_map' };
      if (!ownLand(w, cmd.x, cmd.y)) return { ok: false, reason: 'not_yours' };
      if (!exploredAt(w, cmd.x, cmd.y)) return { ok: false, reason: 'fog' };
      if (t.terrain === 'water') return { ok: false, reason: 'water' };
      if (t.object === 'road') return { ok: false, reason: 'nothing' };
      if (irradiated(w, cmd.x, cmd.y)) return { ok: false, reason: 'radiation' };
      if (!(t.object === 'none' || t.object === 'tree' || t.object === 'rubble' ||
        (t.object === 'zone' && t.level === 0))) return { ok: false, reason: 'blocked' };
      if (w.money < PRICES.road) return { ok: false, reason: 'no_money' };
      touch(cmd.y * w.size + cmd.x);
      clearTile(t);
      t.object = 'road';
      reveal(w, cmd.x, cmd.y, WASTELAND.reveal.road);
      w.money -= PRICES.road;
      return { ok: true, cost: PRICES.road, count: 1 };
    }
    case 'zone': {
      const all = [...rectTiles(w, cmd.rect)];
      if (all.length && !all.some((c) => ownLand(w, c.x, c.y))) return { ok: false, reason: 'not_yours' };
      const { cells, roads, cost } = planZone(w, cmd.rect, cmd.zone);
      if (!cells.length) return { ok: false, reason: all.some((c) => !w.explored[c.idx]) ? 'fog' : all.some((c) => irradiated(w, c.x, c.y)) ? 'radiation' : 'blocked' };
      if (w.money < cost) return { ok: false, reason: 'no_money' };
      for (const idx of cells) {
        const t = w.tiles[idx];
        touch(idx);
        clearTile(t);
        t.object = 'zone';
        t.zone = cmd.zone;
      }
      pave(w, roads, touch);
      w.money -= cells.length * PRICES.zone;
      for (const idx of cells) reveal(w, idx % w.size, Math.floor(idx / w.size), WASTELAND.reveal.build);
      return { ok: true, cost, count: cells.length, roads: roads.length };
    }
    case 'bulldoze': {
      const targets = new Set<number>();
      const lots = new Set<number>();
      for (const c of rectTiles(w, cmd.rect)) {
        const t = w.tiles[c.idx];
        if (t.object === 'none' || t.object === 'crash' || !w.explored[c.idx] || !ownLand(w, c.x, c.y)) continue;
        // Бункер не сносится
        if (t.object === 'building' && BUILDING_BY_ID[t.def!]?.fixed) continue;
        if (t.object === 'zone') {
          // Дом на участке сносится целиком, разметка зоны снимается только под рамкой
          if (t.root >= 0) lots.add(t.root);
          targets.add(c.idx);
        } else if (t.root >= 0) {
          // Многоклеточное здание сносится целиком
          w.tiles.forEach((o, i) => { if (o.root === t.root) targets.add(i); });
        } else targets.add(c.idx);
      }
      if (!targets.size) return { ok: false, reason: 'nothing' };
      let cost = 0;
      const roots = new Set<number>();
      for (const i of targets) {
        const t = w.tiles[i];
        if (t.object === 'zone') { if (t.root < 0) cost += bulldozeCost(t); }
        else if (t.root >= 0) { if (!roots.has(t.root)) { roots.add(t.root); cost += bulldozeCost(w.tiles[t.root]); } }
        else cost += bulldozeCost(t);
      }
      for (const r of lots) cost += bulldozeCost(w.tiles[r]);
      // Ограничиваем только платный снос. Возврат за недостроенное здание
      // должен поступать в казну даже при долге, а не обнуляться из-за отрицательного баланса.
      if (cost > 0 && cost > w.money) cost = Math.max(0, w.money);
      for (const r of lots) {
        for (const c of lotCells(w, r)) h?.touch(w, c);
        releaseLot(w, r);
      }
      const restoredZones = manualClearRecovery(w, targets);
      let metal = 0;
      for (const i of targets) {
        touch(i);
        // Довоенные руины разбирают на металл
        if (w.tiles[i].object === 'ruin') metal += WASTELAND.ruins.metal;
        clearTile(w.tiles[i]);
        const zone = restoredZones.get(i);
        if (zone) {
          w.tiles[i].object = 'zone';
          w.tiles[i].zone = zone;
        }
      }
      w.money -= cost;
      w.resources.metal += metal;
      return { ok: true, cost, count: targets.size };
    }
    case 'placeBuilding': {
      const res = checkBuilding(w, cmd.def, cmd.x, cmd.y);
      if (!res.ok) return res;
      const def = BUILDING_BY_ID[cmd.def];
      if (w.colony) pave(w, planLink(w, cmd.x, cmd.y, def.size) ?? [], touch);
      raise(w, cmd.def, cmd.x, cmd.y, touch);
      pay(w, def.cost);
      reveal(w, cmd.x + (def.size >> 1), cmd.y + (def.size >> 1), WASTELAND.reveal.build);
      return res;
    }
  }
}
