import { signal } from '@preact/signals';
import type { Budget, CampaignState, CrashSite, InvasionKind, JournalEntry, MilitaryState, ResearchState, Resources, SoldierKit, SoldierRole, SquadStance, Stats, TransitState } from '@avi/sim';
import type { ColonyView } from './colonyView';
import type { Overlay } from '../render/sceneView';

/** `b:<id>` - поставить здание из @avi/data. */
export type Tool = 'inspect' | 'busStop' | 'road' | 'zoneR' | 'zoneC' | 'zoneI' | 'zoneA' | 'bulldoze' | 'expedition' | `b:${string}` | `c:${number}`;

/** Выбранный отряд: следующий щелчок по своему участку отправит его туда. */
export const selectedSquad = signal<number | null>(null);

export interface RaidInfo {
  ufo: string;
  operation?: InvasionKind;
  militaryAA?: boolean;
  hp: number;
  maxHp: number;
  phase: 'approach' | 'attack' | 'leave';
  detected: boolean;
}

export interface HudState {
  civic: { unhoused: number; incomeLoss: number } | null;
  /** Борьба за землю; null в остальных режимах. */
  colony: ColonyView | null;
  campaign: CampaignState | null;
  journal: JournalEntry[];
  military: MilitaryState | null;
  militaryWorkshops: number;
  money: number;
  transit: TransitState;
  depotReady: boolean;
  food: number;
  day: number;
  speed: number;
  hungerDays: number;
  stats: Stats;
  resources: Resources;
  research: ResearchState;
  raid: RaidInfo | null;
  crash: CrashSite | null;
  nextRaidDay: number;
  summary: CitySummary;
  squad: SquadMember[];
  squadStance: SquadStance;
  budget: Budget;
  over: 'bankrupt' | 'colonyLost' | 'victory' | null;
  /** Бункер: улучшения, стройка, мест в казарме; null - города без бункера. */
  bunker: BunkerInfo | null;
  /** Есть гараж (бункер или застава): отряд выезжает на броневике. */
  garage: boolean;
  /** Броневик в пути и куда едет. */
  convoy: { phase: 'out' | 'back'; hours: number; target: 'crash' | 'nest' | 'band' } | null;
  /** Кочующая банда: в пути или уже в городе; days - через сколько дней уйдёт. */
  band: { kind: 'mutants' | 'aliens'; count: number; arrived: boolean; terror: boolean; days: number } | null;
  /** Идущий автобой: полоски здоровья обеих сторон. */
  fight: {
    target: 'crash' | 'nest' | 'band';
    stance: SquadStance;
    focusTarget: number | null;
    squad: { name: string; hp: number; maxHp: number }[];
    enemies: { name: string; hp: number; maxHp: number }[];
  } | null;
  /** Прикидка исхода, если выслать здоровых бойцов сейчас: шанс победы в % и сколько вернутся ранеными. */
  odds: { crash: Odds | null; band: Odds | null };
  expeditions: { id: number; soldiers: number; phase: 'out' | 'back'; hours: number }[];
  /** Сколько найдено довоенных архивов, ещё не потраченных на исследования. */
  archives: number;
}

export interface BunkerInfo {
  upgrades: string[];
  work: { id: string; days: number } | null;
  roster: number;
}

export interface Odds { win: number; wounded: number }

/** Боец в составе отряда для панели "Отряд". */
export interface SquadMember {
  id: number;
  name: string;
  hp: number;
  maxHp: number;
  /** Дней до выздоровления при нынешней скорости лечения; 0 - готов к бою. */
  days: number;
  /** Тяжело ранен (здоровье 0). */
  down: boolean;
  personal: boolean;
  /** Звание (индекс SQUAD.ranks) и опыт. */
  rank: number;
  xp: number;
  role: SoldierRole;
  kit: SoldierKit;
  /** Вне бункера: в броневике или в экспедиции. */
  away: 'convoy' | 'expedition' | null;
}

export interface CitySummary {
  /** По типу зоны: участки без дома, дома 1..3 уровня, в стройке. */
  zones: Record<'R' | 'C' | 'I' | 'A', [number, number, number, number, number]>;
  /** Пустые участки, где дом может встать: жилью и торговле нужна дорога вплотную. */
  free: Record<'R' | 'C' | 'I' | 'A', number>;
  buildings: number;
  buildingSites: number;
  roads: number;
}

export interface TileCard {
  title: string;
  lines: string[];
  x: number;
  y: number;
  /** Прогресс стройки 0..100, если клетка строится. */
  progress?: number;
  /** Подпись кнопки сноса, если тут есть что сносить. */
  demolish?: string;
  /** Гнездо пришельцев на клетке: id находки для штурма. */
  nest?: number;
  /** Платная модернизация существующего управления восстановления. */
  recoveryUpgrade?: { x: number; y: number; price: number };
  /** Следующий уровень школы или клиники - без нового здания. */
  serviceUpgrade?: { x: number; y: number; price: number; name: string };
}

export const tool = signal<Tool>('inspect');
/** Открытый выдвижной список категории в нижней панели. */
export const drawer = signal<string | null>(null);
export const statsOpen = signal(false);
export const overlay = signal<Overlay>('none');
export const hud = signal<HudState | null>(null);
export const commandOpen = signal(false);
/** Время суток словом для шапки: рассвет, день, вечер, ночь. */
export const clock = signal('рассвет');
/** Сколько осталось до нового груза: 1 - рейс только ушёл, 0 - прилетел. */
export const flightLeft = signal(1);
export const hoverInfo = signal('');
export const card = signal<TileCard | null>(null);
export const canUndo = signal(false);
export const researchOpen = signal(false);
export const settingsOpen = signal(false);
export const squadOpen = signal(false);
export const budgetOpen = signal(false);
export const bunkerOpen = signal(false);
/** Сколько бойцов отправить в экспедицию. */
export const scoutCount = signal(1);

export interface CombatUnit {
  id: number;
  name: string;
  side: 'xcom' | 'alien';
  hp: number;
  maxHp: number;
  ap: number;
  personal: boolean;
  /** Патроны в магазине. */
  ammo: number;
  /** Ёмкость магазина; 0 - бесконечное оружие. */
  mag: number;
  /** Укрытие против ближайшего видимого врага: 80 - с приседом, 0 - фланг. */
  cover: 0 | 20 | 40 | 80;
  /** Рядом есть укрытие - присед пройдёт проверку симуляции. */
  adjacentCover: boolean;
  /** Стоит на наблюдении. */
  overwatch: boolean;
  /** Присел в укрытии. */
  hunkered: boolean;
}

export interface CombatState {
  ufo: string;
  phase: 'explore' | 'turn' | 'result';
  turn: number;
  result: 'win' | 'lose' | 'retreat' | null;
  units: CombatUnit[];
  log: string[];
  aliensSeen: number;
}

export const combat = signal<CombatState | null>(null);
export const selectedUnit = signal(0);

export interface Note {
  id: number;
  text: string;
  kind: 'flash' | 'alert';
}

/** Очередь уведомлений: столбик под шапкой, каждое живёт своё время и исчезает само. */
export const notes = signal<Note[]>([]);

const MAX_NOTES = 5;
let noteId = 0;
const noteTimers = new Map<number, number>();

function pushNote(text: string, kind: Note['kind'], ttl: number) {
  const id = ++noteId;
  // Лимит очереди: если навалилось больше положенного, самое старое уходит сразу
  notes.value = [...notes.value, { id, text, kind }].slice(-MAX_NOTES);
  noteTimers.set(
    id,
    window.setTimeout(() => {
      noteTimers.delete(id);
      notes.value = notes.value.filter((n) => n.id !== id);
    }, ttl),
  );
}

export function flash(text: string) {
  pushNote(text, 'flash', 2600);
}

/** Важное событие (налёт, крушение) - красная плашка подольше. */
export function raiseAlert(text: string) {
  pushNote(text, 'alert', 6000);
}

export const transitOpen = signal(false);

// Все большие окна города открываются взаимоисключающе, независимо от точки входа.
export const cityPanels = [researchOpen, squadOpen, bunkerOpen, statsOpen, settingsOpen, budgetOpen, transitOpen] as const;

export function closeCityPanels() {
  for (const panel of cityPanels) panel.value = false;
}

export function openCityPanel(panel: (typeof cityPanels)[number]) {
  closeCityPanels();
  drawer.value = null;
  card.value = null;
  panel.value = true;
}

/** Снимки карт и кнопок стройки (render/cardArt.ts): id карты или инструмента -> картинка. Пусто - рисуются значки. */
export const cardArt = signal<Record<string, string>>({});
