// Снимок партии для интерфейса: все числа, по которым игрок принимает решения, считает симуляция.
import { CARD_BY_ID, COLONY, EVENT_BY_ID, type CardDef, type EventFx, type SectorKind } from '@avi/data';
import {
  BATTLE_TICKS, canAnswer, fxText, battleBonus, battleCharge, battleCost, type Battle,
  assaultForce, marchLength, squadName, squadRoute, totalPower,
  cardCost, cardText, claimCost, colonyMods, daysToFlight, garrison, idleDefense, isGorge, landScore, landUpkeep, mergeTwin, mobilizeCost,
  reachable, sectorCode, sectorDefense, sectorNeighbors, type AlienPlan, type ColonyCard, type ColonyReport, type ColonyState, type SectorOwner, type World,
} from '@avi/sim';

export interface CardView { uid: number; id: string; plus: boolean; name: string; icon: string; kind: CardDef['kind']; text: string; money: number; metal: number; affordable: boolean; twin: boolean }
export interface SectorView {
  index: number; code: string; kind: SectorKind; owner: SectorOwner; hp: number; maxHp: number;
  /** Почему батареи и радар участка пока не защищают. */
  idle: string[];
  /** Куда ведут проходы и теснина ли это. */
  passes: string[]; gorge: boolean;
  /** Кто пойдёт на штурм этого участка и с какой силой; идёт ли уже штурм. */
  force: { power: number; names: string[] }; storming: boolean;
  reachable: boolean; defense: number; parts: [string, number][]; garrison: number;
}
export interface SquadInfo {
  id: number; name: string; power: number; sector: number; code: string;
  /** Куда идёт и через сколько дней будет на месте. */
  to: { sector: number; code: string; days: number; assault: boolean } | null;
  /** Участки, куда отряд может дойти по своей земле, и время в днях. */
  reach: Record<number, number>;
}
export interface ColonyView {
  squads: SquadInfo[];
  flight: number; days: number; mine: number; theirs: number; orders: number; squad: number; data: number;
  /** Форма участков: меняется только с новой партией. */
  land: string; centers: number[]; size: number;
  sectors: SectorView[]; plan: (AlienPlan & { code: string }) | null;
  offer: CardView[] | null; hand: CardView[]; policies: CardView[];
  event: { name: string; text: string; art: string; options: { label: string; fx: string; lose: string | null; chance: number | null; can: boolean }[] } | null;
  deck: { draw: number; discard: number };
  claimCost: number; mobilizeCost: number; mobilized: number;
  /** Доход земли и законов и её содержание, ¢ в день. */
  landIncome: number; landUpkeep: number;
  canMobilize: boolean;
  battle: {
    phase: Battle['phase']; code: string; left: number; power: number; defense: number; exact: number; charge: number;
    money: number; gloom: number; dark: number; blocks: number; aim: 'dome' | 'safe' | 'lit' | null;
    /** Квартал, на который показать в обучении: под прицелом или самый большой из светлых. */
    spot: { x: number; z: number } | null;
  } | null;
  report: ColonyReport | null; ending: string | null; tally: ColonyState['tally'];
}

function cardView(w: World, card: ColonyCard): CardView {
  const def = CARD_BY_ID[card.id];
  const cost = cardCost(card);
  return {
    uid: card.uid, id: card.id, plus: !!card.plus, name: def.name, icon: def.icon, kind: def.kind, text: cardText(card),
    twin: !!mergeTwin(w.colony!, card),
    ...cost, affordable: cost.money <= w.money && cost.metal <= w.resources.metal,
  };
}

function battleView(w: World): ColonyView['battle'] {
  const c = w.colony!, b = c.battle;
  if (!b || !c.plan) return null;
  const { total } = sectorDefense(w, b.target);
  const lit = b.blocks.filter((x) => !x.dark && x.use > 0).sort((a, z) => z.use - a.use);
  const show = b.aim && b.aim.block >= 0 ? b.blocks[b.aim.block] : lit[0];
  const cell = show?.cells[Math.floor(show.cells.length / 2)];
  return {
    phase: b.phase, code: sectorCode(w, b.target), left: Math.ceil((BATTLE_TICKS - b.t) / 20), power: c.plan.power,
    defense: total, exact: total - battleBonus(b) + battleCharge(b), charge: battleCharge(b), ...battleCost(w, b),
    dark: b.blocks.filter((x) => x.dark).length, blocks: b.blocks.length,
    spot: cell === undefined ? null : { x: (cell % w.size) + 0.5, z: Math.floor(cell / w.size) + 0.5 },
    aim: !b.aim ? null : b.aim.block < 0 ? 'dome' : b.blocks[b.aim.block].dark ? 'safe' : 'lit',
  };
}

function eventView(w: World): ColonyView['event'] {
  const e = EVENT_BY_ID[w.colony?.event ?? ''];
  if (!e) return null;
  const say = (fx: EventFx) => fxText(fx, (id) => CARD_BY_ID[id].name);
  return { name: e.name, text: e.text, art: e.art, options: e.options.map((o, i) => ({ label: o.label, fx: say(o.fx), lose: o.lose ? say(o.lose) : null, chance: o.chance ?? null, can: canAnswer(w, i) })) };
}

export function colonyView(w: World): ColonyView | null {
  const c = w.colony;
  if (!c) return null;
  const cards = (list: ColonyCard[]) => list.map((x) => cardView(w, x));
  return {
    flight: c.flight, days: daysToFlight(w), mine: landScore(c, 'human'), theirs: landScore(c, 'alien'),
    land: c.land, centers: c.centers, size: w.size,
    orders: c.orders, squad: totalPower(w), data: c.data,
    squads: c.squads.map((s) => {
      const to = s.march?.route.at(-1), reach: Record<number, number> = {};
      if (!s.march) c.sectors.forEach((x, i) => {
        const way = x.owner === 'human' && i !== s.sector ? squadRoute(w, s.sector, i) : null;
        if (way) reach[i] = ((way.length - 1) * COLONY.squads.legTicks) / 400;
      });
      return {
        id: s.id, name: squadName(s.id), power: s.power, sector: s.sector, code: sectorCode(w, s.sector), reach,
        to: s.march && to !== undefined ? { sector: to, code: sectorCode(w, to), days: (marchLength(s.march) - s.march.t) / 400, assault: s.march.assault } : null,
      };
    }),
    sectors: c.sectors.map((s, i) => {
      const d = s.owner === 'human' ? sectorDefense(w, i) : { total: 0, parts: [] as [string, number][] };
      return {
        index: i, code: sectorCode(w, i), kind: s.kind, owner: s.owner, hp: s.hp, maxHp: s.kind === 'home' ? COLONY.homeHp : COLONY.sectorHp,
        passes: sectorNeighbors(w, i).map((n) => sectorCode(w, n)), gorge: isGorge(w, i),
        force: s.owner === 'alien' && reachable(w, i) ? (({ squads, power }) => ({ power, names: squads.map((x) => squadName(x.squad.id)) }))(assaultForce(w, i)) : { power: 0, names: [] },
        storming: c.squads.some((x) => x.march?.assault && x.march.route.at(-1) === i),
        reachable: reachable(w, i), defense: d.total, parts: d.parts,
        idle: s.owner === 'human' ? idleDefense(w, i).map((b) => `${CARD_BY_ID[b.def].name}: ${b.build ? `достроят через ${b.build} дн., нужен ток` : 'нет тока'} - соедини дорогой с электростанцией`) : [], garrison: s.owner === 'alien' ? garrison(w, i) : 0,
      };
    }),
    plan: c.plan ? { ...c.plan, code: sectorCode(w, c.plan.target) } : null,
    offer: c.offer ? cards(c.offer) : null, hand: cards(c.hand), policies: cards(c.policies),
    event: eventView(w),
    deck: { draw: c.draw.length, discard: c.discard.length },
    claimCost: claimCost(w), mobilizeCost: mobilizeCost(c), mobilized: c.mobilized,
    landIncome: colonyMods(w).money, landUpkeep: landUpkeep(c),
    canMobilize: c.plan?.kind === 'strike' && c.mobilized < COLONY.mobilize.max, battle: battleView(w),
    report: c.report, ending: c.ending, tally: { ...c.tally },
  };
}
