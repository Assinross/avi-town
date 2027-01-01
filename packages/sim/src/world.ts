// Состояние мира и генерация карты пустоши.
// Только целые числа и ГСЧ из состояния - результат зависит лишь от сида и команд.

import { ECONOMY, WASTELAND, type SiteKind } from '@avi/data';
import { nextInt, nextU32, seedRng, type RngState } from './rng';
import { initialSquad } from './squad';
import { newCampaign } from './campaign';
import { newMilitary } from './military';
import { startScenario } from './scenario';
import type { Mission } from './tactical';
import type { ColonyState } from './colony';
import { newTransit, type TransitState } from './transit';

export type Terrain = 'wasteland' | 'soil' | 'contaminated' | 'water' | 'rock';
export type TileObject = 'none' | 'road' | 'ruin' | 'tree' | 'rubble' | 'zone' | 'building' | 'crash';
export type ZoneType = 'R' | 'C' | 'I' | 'A';
export type GameMode = 'ufo' | 'peaceful' | 'colony';
export type CampaignPhase = 'contact' | 'invasion' | 'counterattack';
export type CampaignScenario = 'frontier' | 'salvage' | 'science';
export type OpeningChoice = 'recon' | 'fortify' | 'none';

/** Одноразовые события первых дней. Отсутствует у старых городов и в песочнице. */
export interface OpeningState {
  choice: OpeningChoice | null;
  wreckLocated: boolean;
  firstRaidWarned: boolean;
  firstRaidStarted: boolean;
  firstRaidFinished: boolean;
  researchStarted: boolean;
  complete: boolean;
}

export type InvasionKind = 'recon' | 'strike' | 'landing' | 'sabotage' | 'assault';
export type InvasionTarget = 'city' | 'housing' | 'power' | 'water' | 'science' | 'defense' | 'industry';

export interface InvasionPlan {
  kind: InvasionKind;
  target: number;
  targetType: InvasionTarget;
  arrivalDay: number;
  intel: 'none' | 'suspected' | 'confirmed';
}
export interface InvasionState {
  pending: InvasionPlan | null;
  completed: number;
  last: { kind: InvasionKind; result: 'repelled' | 'escaped' | 'landed' } | null;
  outages: { root: number; untilDay: number }[];
}

export interface CampaignState {
  phase: CampaignPhase;
  /** Условия, выбранные по сиду новой кампании; у старых сохранений null. */
  scenario: CampaignScenario | null;
  opening: OpeningState | null;
  invasion: InvasionState;
  threat: number;
  /** Последнее изменение для понятного объяснения игроку. */
  threatDelta: number;
  threatReason: string;
  firstContact: boolean;
  shipsDown: number;
  wrecksCleared: number;
  nestsCleared: number;
  peakPopulation: number;
  collapseDays: number;
  finalStatus: 'locked' | 'preparing' | 'incoming' | 'crashed' | 'destroyed';
  finalLaunchDay: number | null;
}

export interface CivicState {
  homes: Record<number, { residents: number; hardship: number }>;
  unhoused: number;
  campCenter: number;
  camps: Record<number, number>;
  /** Потеря доходов от труда из-за плохих условий, %. */
  incomeLoss: number;
}

export interface Tile {
  terrain: Terrain;
  object: TileObject;
  /** Случайный вариант 0..255 для внешнего вида (этажность, цвет, поворот). */
  variant: number;
  zone: ZoneType | null;
  /** Уровень застройки зоны: 0 - пустой участок, 1..3 - здание. */
  level: number;
  /** Индекс главной клетки здания (для 2x2 - левый верхний угол), иначе -1. */
  root: number;
  /** Определение здания из @avi/data (object = 'building') или тип НЛО (object = 'crash'). */
  def: string | null;
  /** Оставшиеся попадания до разрушения здания. */
  hp: number;
  powered: boolean;
  watered: boolean;
  /** Сколько дней осталось строить (здание - на главной клетке, зона - до следующего уровня); 0 - готово. */
  build: number;
  /** Форма участка дома (только на главной клетке участка жилья/торговли, см. lots.ts); 0 - нет. */
  lot: number;
  /** Поле сохранения для совместимости: единственный тип дороги всегда 0. */
  road: number;
}

export interface Stats {
  population: number;
  jobs: number;
  /** Спрос -100..100 по типам зон. */
  demand: Record<ZoneType, number>;
  powerCap: number;
  powerUsed: number;
  waterCap: number;
  waterUsed: number;
  foodProd: number;
  foodUse: number;
  incomeDay: number;
  upkeepDay: number;
  happiness: number;
  /** Что и насколько меняет довольство: ключ причины и очки. */
  mood?: [string, number][];
  researchPerDay: number;
  /** Максимальный ярус работающих лабораторий (0 - нет лабораторий). */
  labTier: number;
  metalPerDay: number;
  /** Во сколько раз быстрее обычного лечатся раненые (1 - без лазарета). */
  healRate: number;
  /** Безработные среди работников, %. */
  unemployment: number;
  /** Доля жилья (клеток), где есть и школа, и лазарет, %. */
  serviced: number;
  /** Доля жилья (клеток) в загрязнении, %. */
  polluted: number;
}

export type IncomeItem = 'taxR' | 'taxC' | 'taxI' | 'taxA' | 'metal' | 'land';
export type ExpenseItem = 'buildings' | 'defense' | 'services' | 'roads' | 'squad' | 'interest' | 'land';

/** Итог закрытой недели: статьи в ¢, net - на сколько изменилась казна. */
export interface WeekReport {
  week: number;
  income: Record<IncomeItem, number>;
  expense: Record<ExpenseItem, number>;
  net: number;
  unemployment: number;
  /** Сколько недель подряд долг больше предела (после этой недели). */
  debtWeeks: number;
}

export interface Budget {
  /** Ставка налога, %. */
  tax: number;
  /** Накоплено с начала недели, в сотых долях ¢; в казну переходит в первый день новой недели. */
  income: Record<IncomeItem, number>;
  expense: Record<ExpenseItem, number>;
  debtWeeks: number;
  last: WeekReport | null;
}

export interface Resources {
  metal: number;
  alloys: number;
  elerium: number;
  fragments: number;
}

export interface ResearchState {
  done: string[];
  current: string | null;
  progress: number;
  /** Найденные довоенные архивы: каждый ускоряет следующее начатое исследование. */
  archives: number;
}

export interface Ufo {
  def: string;
  /** Позиция и скорость в сотых долях клетки. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  cooldown: number;
  /** Точка атаки (центр города) и текущая путевая точка, в сотых долях клетки. */
  tx: number;
  ty: number;
  wx: number;
  wy: number;
  phase: 'approach' | 'attack' | 'leave';
  /** Сколько тиков осталось кружить над городом. */
  timer: number;
}

export interface Raid {
  ufo: Ufo;
  /** Одноразовые улучшенные снаряды для этого налёта (запас расходуется при появлении). */
  militaryAA?: boolean;
  /** Стратегическая операция после первого контакта. */
  operation?: InvasionKind;
  target?: number;
  specialDone?: boolean;
  /** Первый разведывательный налёт стартового сценария. */
  intro?: boolean;
  /** Решающий корабль кампании; тип НЛО остаётся terrorShip. */
  final?: boolean;
  detected: boolean;
  /** Перезарядка ПВО по индексу главной клетки здания. */
  aaCooldown: Record<number, number>;
}

/** Боец XCOM между миссиями. Здоровье выводится из heal (см. squad.ts). */
/** Три боевые специализации и четыре комплекта снаряжения. */
export type SoldierRole = 'assault' | 'marksman' | 'medic';
export type SoldierKit = 'standard' | 'scope' | 'armor' | 'laser';
export type SquadStance = 'balanced' | 'cautious' | 'assault';
export type MilitaryDoctrine = 'air' | 'ground' | 'science';
export type MilitaryRecipe = 'scope' | 'armor' | 'laser' | 'aaCharge';
export type MilitaryStockItem = MilitaryRecipe;

export interface MilitaryState {
  doctrine: MilitaryDoctrine | null;
  doctrineDay: number | null;
  produced: number;
  stock: Record<MilitaryStockItem, number>;
  job: { recipe: MilitaryRecipe; remaining: number } | null;
}

export interface Soldier {
  id: number;
  name: string;
  /** Сколько очков лечения осталось; 0 - здоров и готов к бою. Без лазарета - 1 очко в день. */
  heal: number;
  /** Опыт за бои: от него звание (меткость и умение не подставляться). */
  xp: number;
  role: SoldierRole;
  kit: SoldierKit;
}

/** Боец кочующей банды или экипажа: вид из aliens.json и оставшееся здоровье. */
export interface Fiend {
  kind: string;
  hp: number;
}

/** Кочующая банда: идёт из пустоши к ближайшему дому и громит дома вокруг, пока её не разгонят или не выйдет срок. */
export interface Band {
  kind: 'mutants' | 'aliens';
  /** Позиция в сотых долях клетки. */
  x: number;
  y: number;
  members: Fiend[];
  /** Цель - главная клетка дома или здания; -1 - ищет новую. */
  target: number;
  /** Тиков до следующего удара по дому. */
  timer: number;
  /** Дошла до города: бьёт дома, жители разбегаются. */
  arrived: boolean;
  /** Отряд проиграл: банда больше не ломает дома, но горожане в страхе. */
  terror: boolean;
  /** В этот день банда уходит. */
  leaveDay: number;
}

/** Стрелок автобоя: боец отряда или враг. */
export interface Fighter {
  /** Soldier.id для бойца, вид из aliens.json для врага. */
  soldier?: number;
  kind?: string;
  hp: number;
  maxHp: number;
  aim: number;
  damage: [number, number];
  /** Насколько реже попадают по нему (звание и укрытие). */
  guard: number;
  cooldown: number;
  /** Скорость стрелка учитывает роль и план операции. */
  tempo?: number;
}

/** Автобой на общей карте: идёт в реальном времени, пока одна из сторон не выбыла. */
export interface Fight {
  /** Тактика фиксируется в момент выезда, цель можно менять в процессе боя. */
  stance: SquadStance;
  focusTarget: number | null;
  target: 'crash' | 'nest' | 'band';
  /** Тарелка для трофеев крушения и гнезда; id находки для гнезда. */
  ufo?: string;
  site?: number;
  /** Где стоят враги и откуда подошёл отряд - в сотых долях клетки. */
  x: number;
  y: number;
  fromX: number;
  fromY: number;
  squad: Fighter[];
  enemies: Fighter[];
}

export interface CrashSite {
  /** Повреждённый разведчик первого контакта, найденный в пустоши. */
  opening?: boolean;
  /** После зачистки командного корабля наступает победа. */
  final?: boolean;
  x: number;
  y: number;
  ufo: string;
  expiresDay: number;
  /** Десант: тарелка села целой, и пришельцы громят дома вокруг, пока не приедет отряд. */
  landed?: boolean;
  /** Тиков до следующего удара десанта. */
  timer?: number;
}

/** Находка пустоши: лежит под туманом, пока клетку не разведают. */
export interface Site {
  id: number;
  x: number;
  y: number;
  kind: SiteKind;
  /** Клетка разведана - находку видно. */
  found: boolean;
  /** Разовая находка забрана, гнездо зачищено. */
  done: boolean;
  /** Что лежит в тайнике. */
  reward: { money?: number; metal?: number };
}

/** Бункер: место, откуда вышли люди, казарма отряда и гараж броневика. */
export interface BunkerState {
  /** Главная клетка здания бункера. */
  root: number;
  upgrades: string[];
  /** Улучшение в работе и сколько дней ещё строить. */
  work: { id: string; days: number } | null;
}

/** Цель выезда: место крушения или десанта (site = -1), банда (site = -2) либо гнездо пришельцев (id находки). */
export interface ConvoyTarget {
  x: number;
  y: number;
  site: number;
}

/** Броневик отряда: едет по клеткам маршрута от гаража к цели и обратно. */
export interface Convoy {
  path: number[];
  /** Номер клетки маршрута, где броневик сейчас, и тики, проведённые в ней. */
  seg: number;
  acc: number;
  phase: 'out' | 'back';
  target: ConvoyTarget;
  /** Бойцы в броневике (Soldier.id): на это время их нет в бункере. */
  soldiers: number[];
  /** С гаражом броневик быстрее. */
  fast: boolean;
}

/** Экспедиция разведчиков: идёт от бункера к цели по прямой, открывая полосу тумана, и возвращается. */
export interface Expedition {
  id: number;
  soldiers: number[];
  path: number[];
  seg: number;
  acc: number;
  phase: 'out' | 'back';
  /** Тиков на клетку пути. */
  ticks: number;
  /** Радиус разведки у цели. */
  radius: number;
  /** Сколько находок открыто за поход. */
  found: number;
}

export type GameEvent =
  | { type: 'raidDetected'; ufo: string }
  | { type: 'raidArrived'; ufo: string }
  | { type: 'ufoDown'; ufo: string; x: number; y: number }
  | { type: 'ufoLeft'; ufo: string }
  | { type: 'buildingDestroyed'; x: number; y: number }
  | { type: 'researchDone'; tech: string }
  | { type: 'crashCleared'; ufo: string; salvage: Partial<Resources> & { money?: number }; wounded: number; down: number }
  | { type: 'missionFailed'; ufo: string; wounded: number; down: number; retreat: boolean }
  | { type: 'soldierRecovered'; name: string }
  | { type: 'weekReport'; report: WeekReport }
  | { type: 'bankrupt' }
  | { type: 'crashExpired'; ufo: string; landed?: boolean }
  | { type: 'siteFound'; kind: SiteKind; x: number; y: number; reward: { money?: number; metal?: number; soldier?: string; research?: string } }
  | { type: 'expeditionBack'; found: number; wounded: number }
  | { type: 'bunkerUpgraded'; id: string }
  | { type: 'convoyArrived' }
  | { type: 'convoyBack' }
  | { type: 'convoyTurned' }
  | { type: 'ufoLanded'; ufo: string; x: number; y: number }
  | { type: 'nestCleared'; salvage: Partial<Resources> & { money?: number }; wounded: number; down: number }
  | { type: 'bandSpotted'; kind: Band['kind']; count: number }
  | { type: 'bandArrived'; kind: Band['kind']; count: number }
  | { type: 'bandCleared'; kind: Band['kind']; salvage: Partial<Resources> & { money?: number }; wounded: number; down: number }
  | { type: 'bandLeft'; kind: Band['kind'] }
  | { type: 'fightStarted'; target: Fight['target'] }
  | { type: 'fightLost'; target: Fight['target']; down: number }
  | { type: 'rankUp'; name: string; rank: number }
  | { type: 'campaignPhase'; phase: CampaignPhase }
  | { type: 'finalShipWarning'; day: number }
  | { type: 'finalShipArrived' }
  | { type: 'campaignVictory' }
  | { type: 'campaignDefeat' }
  | { type: 'openingChoice'; choice: Exclude<OpeningChoice, 'none'> }
  | { type: 'openingWreck'; x: number; y: number }
  | { type: 'openingWarning'; day: number }
  | { type: 'openingRaid' }
  | { type: 'openingRaidFinished' }
  | { type: 'openingComplete' }
  | { type: 'invasionWarning'; kind: InvasionKind | null; day: number }
  | { type: 'invasionResult'; kind: InvasionKind; result: 'repelled' | 'escaped' | 'landed' }
  | { type: 'invasionSabotage'; target: InvasionTarget; x: number; y: number; days: number }
  | { type: 'invasionRestored'; x: number; y: number }
  | { type: 'squadRetreated'; down: number; wounded: number }
  | { type: 'squadFocus'; enemy: string | null }
  | { type: 'militaryDoctrine'; doctrine: MilitaryDoctrine }
  | { type: 'militaryOrder'; recipe: MilitaryRecipe }
  | { type: 'militaryProduced'; item: MilitaryStockItem; count: number }
  | { type: 'recoveryStarted'; x: number; y: number }
  | { type: 'recoveryCompleted'; x: number; y: number; restoredZones: number }
  | { type: 'homeOccupied'; x: number; y: number; source: OccupiedHome['source'] }
  | { type: 'homeFreed'; x: number; y: number }
  | { type: 'colonyNews'; text: string }
  | { type: 'eventResult'; text: string; good: boolean };

/** Краткоживущие эффекты для отрисовки (выстрелы, взрывы); не сохраняются. */
export type Fx =
  | { type: 'aaShot'; fromX: number; fromY: number; toX: number; toY: number; hit: boolean }
  | { type: 'ufoShot'; fromX: number; fromY: number; toX: number; toY: number }
  | { type: 'explosion'; x: number; y: number; big: boolean }
  | { type: 'tacShot'; fromX: number; fromY: number; toX: number; toY: number; hit: boolean; alien: boolean; fromId: number; toId: number }
  /** Выстрел автобоя или банды по дому: from/to - индексы стрелков в своих списках (to = -1 - дом), alien - стреляет враг. */
  | { type: 'fightShot'; fromX: number; fromY: number; toX: number; toY: number; hit: boolean; alien: boolean; from: number; to: number };

/** Сохраняемые сообщения оперативного штаба; старые элементы отбрасываются после 80 записей. */
export interface JournalEntry {
  day: number;
  kind: 'intel' | 'combat' | 'science' | 'city' | 'industry';
  severity: 'info' | 'warning' | 'success' | 'critical';
  text: string;
  x?: number;
  y?: number;
}

/** Временная оккупация жилья. После освобождения дом продолжает автоматически развиваться. */
export interface OccupiedHome {
  root: number;
  source: 'band' | 'landing';
  sinceDay: number;
}

/** Завал после атаки: исходная зона хранится отдельно до завершения расчистки. */
export interface RecoverySite {
  id: number;
  cells: number[];
  zones: { index: number; zone: ZoneType }[];
  status: 'waiting' | 'clearing';
  officeRoot: number | null;
  remainingDays: number;
  createdDay: number;
}

export interface World {
  version: number;
  /** Городская симуляция режима без НЛО. В старых сохранениях и режиме с НЛО - null. */
  civic: CivicState | null;
  /** Борьба за землю планеты (colony.ts); в остальных режимах null. */
  colony: ColonyState | null;
  /** В мирном режиме кампании нет. */
  campaign: CampaignState | null;
  /** Военная промышленность и специализация; в мирном режиме отсутствует. */
  military: MilitaryState | null;
  seed: number;
  size: number;
  rng: RngState;
  tick: number;
  day: number;
  /** 0 - пауза, 1..3 - скорость. */
  speed: number;
  money: number;
  transit: TransitState;
  food: number;
  hungerDays: number;
  resources: Resources;
  research: ResearchState;
  raid: Raid | null;
  nextRaidDay: number;
  crash: CrashSite | null;
  budget: Budget;
  /** Итог игры: null - идёт; остальные значения останавливают время. */
  over: 'bankrupt' | 'colonyLost' | 'victory' | null;
  /** Состав отряда: здоровые и раненые. */
  soldiers: Soldier[];
  /** Тактика на следующий выезд; меняется только до отправки. */
  squadStance: SquadStance;
  /** Идущий тактический бой; пока он есть, город стоит. Отключён: бои идут автоматически (fight). */
  mission: Mission | null;
  /** Автобой отряда на общей карте; город при этом живёт. */
  fight: Fight | null;
  /** Кочующая банда в городе или на подходе. */
  band: Band | null;
  nextBandDay: number;
  /** Разведанные клетки: 1 - видно, 0 - туман войны. В песочнице открыто всё. */
  explored: number[];
  /** Находки пустоши; в песочнице их нет. */
  sites: Site[];
  /** Бункер; null - город без бункера (песочница, старое сохранение без места под него). */
  bunker: BunkerState | null;
  /** Броневик в пути; null - стоит в гараже. */
  convoy: Convoy | null;
  expeditions: Expedition[];
  /** Очередь расчистки после налётов; довоенные руины не входят. */
  recoverySites: RecoverySite[];
  /** Захваченные жилые дома: без населения и налогов до ухода противника. */
  occupiedHomes: OccupiedHome[];
  tiles: Tile[];
  stats: Stats;
  /** Индексы клеток, изменённых с прошлого чтения - отрисовка перестраивает только их участки. */
  changes: number[];
  /** Растёт при любом изменении - для UI и слоёв. */
  revision: number;
  /** Журнал войны - хранится в сохранении и ограничен последними 80 записями. */
  journal: JournalEntry[];
  /** События для оповещений и эффекты для отрисовки; клиент забирает и очищает, в сохранение не входят. */
  events: GameEvent[];
  fx: Fx[];
}

export const SAVE_VERSION = 30;

/** Первый налёт - примерно через год (330-390 день): год на развитие города и накопление на первую ПВО. */
export const RAID_FIRST_DAY = 330;
export const RAID_FIRST_SPREAD = 61;

export function tileAt(w: World, x: number, y: number): Tile | undefined {
  if (x < 0 || y < 0 || x >= w.size || y >= w.size) return undefined;
  return w.tiles[y * w.size + x];
}

export function markChanged(w: World, idx: number) {
  w.changes.push(idx);
  w.revision++;
}

// Целочисленный value noise: решётка случайных значений 0..1023, билинейная интерполяция.
function noiseField(rng: RngState, size: number, cell: number): number[] {
  const g = Math.ceil(size / cell) + 2;
  const lattice = Array.from({ length: g * g }, () => nextInt(rng, 1024));
  const out = new Array<number>(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const gx = Math.floor(x / cell), gy = Math.floor(y / cell);
      const fx = x % cell, fy = y % cell;
      const a = lattice[gy * g + gx], b = lattice[gy * g + gx + 1];
      const c = lattice[(gy + 1) * g + gx], d = lattice[(gy + 1) * g + gx + 1];
      const top = a * (cell - fx) + b * fx;
      const bottom = c * (cell - fx) + d * fx;
      out[y * size + x] = Math.floor((top * (cell - fy) + bottom * fy) / (cell * cell));
    }
  }
  return out;
}

export function emptyStats(): Stats {
  return {
    population: 0, jobs: 0, demand: { R: 40, C: 0, I: 20, A: 30 },
    powerCap: 0, powerUsed: 0, waterCap: 0, waterUsed: 0,
    foodProd: 0, foodUse: 0, incomeDay: 0, upkeepDay: 0, happiness: 60, researchPerDay: 0, labTier: 0, metalPerDay: 0, healRate: 1,
    unemployment: 0, serviced: 0, polluted: 0,
  };
}

export function emptyLedger(): Pick<Budget, 'income' | 'expense'> {
  return {
    income: { taxR: 0, taxC: 0, taxI: 0, taxA: 0, metal: 0, land: 0 },
    expense: { buildings: 0, defense: 0, services: 0, roads: 0, squad: 0, interest: 0, land: 0 },
  };
}

export function newBudget(): Budget {
  return { tax: ECONOMY.tax.default, ...emptyLedger(), debtWeeks: 0, last: null };
}

export function createWorld(seed: number, size = 64, mode: GameMode = 'ufo'): World {
  // В колонии, как и в мирном городе, нет старой кампании с налётами; соперник там другой
  const peaceful = mode !== 'ufo';
  const rng = seedRng(seed);
  const wet = noiseField(rng, size, 12);
  const toxic = noiseField(rng, size, 9);
  const stone = noiseField(rng, size, 7);
  const tiles: Tile[] = [];
  for (let i = 0; i < size * size; i++) {
    let terrain: Terrain = 'wasteland';
    if (wet[i] > 700) terrain = 'water';
    else if (wet[i] > 560) terrain = 'soil';
    else if (!peaceful && toxic[i] > 720) terrain = 'contaminated';
    else if (stone[i] > 780) terrain = 'rock';
    tiles.push({ terrain, object: 'none', variant: nextU32(rng) & 255, zone: null, level: 0, root: -1, def: null, hp: 0, powered: false, watered: false, build: 0, lot: 0, road: 0 });
  }
  const w: World = {
    version: SAVE_VERSION, civic: mode === 'peaceful' ? { homes: {}, unhoused: 0, campCenter: -1, camps: {}, incomeLoss: 0 } : null,
    colony: null,
    campaign: peaceful ? null : newCampaign(),
    military: peaceful ? null : newMilitary(),
    seed, size, rng, tick: 0, day: 1, speed: 1,
    money: ECONOMY.startMoney, transit: newTransit(), food: 300, hungerDays: 0, budget: newBudget(), over: null,
    resources: { metal: 60, alloys: 0, elerium: 0, fragments: 0 },
    research: { done: [], current: null, progress: 0, archives: 0 },
    raid: null, nextRaidDay: 0, crash: null, soldiers: peaceful ? [] : initialSquad(), squadStance: 'balanced', mission: null, fight: null, band: null, nextBandDay: 0,
    explored: new Array(size * size).fill(1), sites: [], bunker: null, convoy: null, expeditions: [], recoverySites: [], occupiedHomes: [],
    tiles, stats: emptyStats(), changes: [], revision: 0, journal: [], events: [], fx: [],
  };
  if (!peaceful) startScenario(w);
  for (const t of tiles) {
    if (t.object === 'none' && (t.terrain === 'soil' || t.terrain === 'wasteland') && nextInt(rng, 100) < (t.terrain === 'soil' ? 18 : 3)) {
      t.object = 'tree';
    }
  }
  if (!peaceful) {
    w.nextRaidDay = RAID_FIRST_DAY + nextInt(rng, RAID_FIRST_SPREAD);
    w.nextBandDay = WASTELAND.bands.firstDay + nextInt(rng, WASTELAND.bands.firstSpread);
  }
  return w;
}

/** Хеш состояния для проверки детерминизма (FNV-1a). */
export function hashWorld(w: World): string {
  let h = 0x811c9dc5;
  const mix = (n: number) => {
    for (let k = 0; k < 4; k++) h = Math.imul(h ^ ((n >>> (k * 8)) & 0xff), 0x01000193) >>> 0;
  };
  mix(w.money); mix(w.tick); mix(w.day); mix(w.food);
  mix(['balanced', 'cautious', 'assault'].indexOf(w.squadStance));
  if (w.military) {
    const m = w.military;
    mix(m.doctrine ? ['air', 'ground', 'science'].indexOf(m.doctrine) + 1 : 0);
    mix(m.doctrineDay ?? -1); mix(m.produced);
    mix(m.stock.scope); mix(m.stock.armor); mix(m.stock.laser); mix(m.stock.aaCharge);
    if (m.job) { mix(['scope', 'armor', 'laser', 'aaCharge'].indexOf(m.job.recipe)); mix(m.job.remaining); }
  }
  if (w.campaign?.opening) {
    const o = w.campaign.opening;
    mix(o.choice === 'recon' ? 1 : o.choice === 'fortify' ? 2 : o.choice === 'none' ? 3 : 0);
    mix(o.wreckLocated ? 1 : 0); mix(o.firstRaidWarned ? 1 : 0);
    mix(o.firstRaidStarted ? 1 : 0); mix(o.firstRaidFinished ? 1 : 0);
    mix(o.researchStarted ? 1 : 0); mix(o.complete ? 1 : 0);
  }
  if (w.campaign) {
    const director = w.campaign.invasion;
    if (director) {
      mix(director.completed);
      if (director.pending) {
        mix(['recon', 'strike', 'landing', 'sabotage', 'assault'].indexOf(director.pending.kind));
        mix(director.pending.target); mix(director.pending.arrivalDay);
        mix(['none', 'suspected', 'confirmed'].indexOf(director.pending.intel));
      }
      for (const outage of director.outages) { mix(outage.root); mix(outage.untilDay); }
    }
    const c = w.campaign;
    mix(['contact', 'invasion', 'counterattack'].indexOf(c.phase));
    mix(c.scenario ? ['frontier', 'salvage', 'science'].indexOf(c.scenario) + 1 : 0);
    mix(c.threat); mix(c.firstContact ? 1 : 0); mix(c.shipsDown);
    mix(c.wrecksCleared); mix(c.nestsCleared); mix(c.peakPopulation); mix(c.collapseDays);
    mix(['locked', 'preparing', 'incoming', 'crashed', 'destroyed'].indexOf(c.finalStatus));
    mix(c.finalLaunchDay ?? -1);
  }
  if (w.colony) {
    const c = w.colony;
    mix(c.flight); mix(c.orders); mix(c.data); mix(c.shield); mix(c.mobilized); mix(c.debtDay); mix(c.gloom);
    for (const ch of `${c.event ?? ''}|${c.seen.join()}`) mix(ch.charCodeAt(0));
    if (c.battle) { mix(c.battle.t); mix(c.battle.charge); for (const b of c.battle.blocks) mix(b.use * 2 + (b.dark ? 1 : 0)); }
    for (const s of c.sectors) { mix(['none', 'human', 'alien'].indexOf(s.owner)); mix(s.hp); }
    for (const pile of [c.draw, c.discard, c.hand, c.policies, c.offer ?? []]) for (const card of pile) mix(card.uid * 2 + (card.plus ? 1 : 0));
    if (c.plan) { mix(c.plan.target); mix(c.plan.power); for (const i of c.plan.route) mix(i); }
    for (const s of c.squads) { mix(s.id); mix(s.power); mix(s.sector); if (s.march) { mix(s.march.t); mix(s.march.wait); mix(s.march.assault ? 1 : 0); for (const i of s.march.route) mix(i); } }
  }
  if (w.civic) {
    mix(w.civic.unhoused); mix(w.civic.campCenter); mix(w.civic.incomeLoss);
    for (const [i, home] of Object.entries(w.civic.homes)) { mix(Number(i)); mix(home.residents); mix(home.hardship); }
    for (const [i, count] of Object.entries(w.civic.camps)) { mix(Number(i)); mix(count); }
  }
  mix(w.budget.tax); mix(w.budget.debtWeeks);
  for (const v of Object.values(w.budget.income)) mix(v);
  for (const v of Object.values(w.budget.expense)) mix(v);
  mix(w.resources.metal); mix(w.resources.alloys); mix(w.resources.elerium); mix(w.resources.fragments);
  mix(w.research.progress); mix(w.research.done.length);
  if (w.raid) { mix(w.raid.ufo.x); mix(w.raid.ufo.y); mix(w.raid.ufo.hp); mix(w.raid.militaryAA ? 1 : 0); }
  for (const s of w.soldiers) {
    mix(s.id); mix(s.heal); mix(s.xp);
    mix(['assault', 'marksman', 'medic'].indexOf(s.role));
    mix(['standard', 'scope', 'armor', 'laser'].indexOf(s.kit));
  }
  if (w.band) { mix(w.band.x); mix(w.band.y); mix(w.band.members.length); mix(w.band.timer); }
  if (w.fight) {
    mix(w.fight.focusTarget ?? -1);
    mix(['balanced', 'cautious', 'assault'].indexOf(w.fight.stance));
    for (const f of [...w.fight.squad, ...w.fight.enemies]) { mix(f.hp); mix(f.cooldown); }
  }
  mix(w.nextBandDay);
  mix(w.explored.reduce((a, v, i) => (v ? a + i : a), 0));
  for (const site of w.sites) { mix(site.id); mix(site.x); mix(site.y); mix(site.found ? 1 : 0); mix(site.done ? 1 : 0); }
  if (w.bunker) { mix(w.bunker.root); mix(w.bunker.upgrades.length); mix(w.bunker.work?.days ?? -1); }
  if (w.convoy) { mix(w.convoy.seg); mix(w.convoy.acc); mix(w.convoy.path.length); }
  for (const e of w.expeditions) { mix(e.id); mix(e.seg); mix(e.acc); }
  for (const o of w.occupiedHomes) { mix(o.root); mix(o.source === 'band' ? 1 : 2); mix(o.sinceDay); }
  for (const t of w.tiles) {
    mix(t.terrain.charCodeAt(0)); mix(t.object.charCodeAt(0) | (t.object.charCodeAt(1) << 8));
    mix(t.variant); mix(t.level); mix(t.zone ? t.zone.charCodeAt(0) : 0); mix(t.hp); mix(t.build); mix(t.lot); mix(t.root); mix(t.road);
  }
  return h.toString(16);
}
