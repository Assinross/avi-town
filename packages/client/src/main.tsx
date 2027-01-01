import { transitOpen } from './ui/store';
import { depotReady, buildDaysOf, cardCost, planLink, planZone } from '@avi/sim';
import { effect } from '@preact/signals';
import { render } from 'preact';
import * as THREE from 'three';
import { ALIEN_BY_ID, BUILDING_BY_ID, CARD_BY_ID, CARDS, COLONY, ECONOMY, RECOVERY, setMoonNames, SQUAD, t as tr, techName, UFO_BY_ID, WASTELAND } from '@avi/data';
import {
  applyCommand, applyTactical, builtLevel, CAPACITY, decodeLot, dist, isFrontage, lotCells, usesLots, canSee, canZone, checkBuilding, coverOf, createWorld, deserialize, hasAdjacentCover, hasRoadNear, History, hitChance, municipalHeal, municipalRadius, municipalTier, municipalUpkeep,
  awaySoldiers, BAND_TARGET, hasGarage, bunkerCenter, convoyEta, fightOdds, rankOf, readySoldiers, daysToHeal, expeditionCost, expeditionPath, irradiated, magOf, moveCost, newWasteland, PERSONAL_ID, PRICES, rosterCap, serialize, soldierHp, SPEED_FACTOR, step, tacticalTick, TICK_HZ, TICKS_PER_DAY, tileAt, ZONE_BUILD_DAYS, demolishing,
  cityEnv, neighborhoodMood,
  INVASION_LABELS, INVASION_TARGETS, militaryWorkshops, newColony, ownLand, sectorAt, sectorCenter, sectorCode,
  type Command, type GameEvent, type GameMode, type Mission, type ReasonCode, type TacCommand, type TacUnit, type World, type ZoneType,
} from '@avi/sim';
import { CameraRig } from './input/cameraRig';
import { attachGestures } from './input/gestures';
import { fxFlags, drawHz, frameDue, QUALITY_BY_ID, qualityProfile, saveQuality, type QualityId } from './platform/device';
import { FrameScaler } from './platform/frameScaler';
import { loadModels } from './render/models';
import { loadCharacters } from './render/characters';
import { loadCivilians } from './render/civilians';
import { loadBattleProps } from './render/battleProps';
import { PHASE_NAME, phaseAt } from './render/dayCycle';
import { SceneView } from './render/sceneView';
import { Hud, UPGRADE_TEXT } from './ui/Hud';
import { pickMode } from './ui/ModePicker';
import { mountDevStats, recordFrame } from './ui/DevStats';
import { SITE_ICON, SITE_NAME } from './render/wastelandView';
import { colonyView } from './ui/colonyView';
import { installIcons } from './ui/icons';
import { shootCardArt } from './render/cardArt';
import { sendSquad } from './ui/ColonyUi';
import { coachSpot } from './ui/Coach';
import { journalEvent } from './ui/journal';
import { playBattleCue, playBattleEffects, playMoonCommand, watchMoon } from './ui/battleAudio';
import { bunkerOpen, canUndo, card, closeCityPanels, clock, commandOpen, combat, drawer, flash, flightLeft, hoverInfo, hud, overlay, raiseAlert, researchOpen, scoutCount, selectedSquad, selectedUnit, squadOpen, statsOpen, tool, type CitySummary, type CombatUnit, type TileCard, type Tool } from './ui/store';

const SAVE_KEY = 'avi-town.save';
const saveKey = (mode: GameMode) => mode === 'ufo' ? SAVE_KEY : `${SAVE_KEY}.${mode}`;
const modeOf = (w: World): GameMode => w.colony ? 'colony' : w.civic ? 'peaceful' : 'ufo';

const REASONS: Record<ReasonCode, string> = {
  out_of_map: 'За краем карты',
  no_money: 'Не хватает денег',
  no_depot: 'Сначала постройте автобусное депо и дождитесь завершения стройки',
  stop_limit: 'Достигнут предел или нет свободных остановок. Проверьте меню депо',
  bad_stop: 'Остановка нужна на прямой клетке дороги, вне перекрёстка',
  transit_growth: 'Для расширения транспортной сети нужно больше жителей',
  blocked: 'Место занято - сначала снос',
  no_road: 'Нужна дорога рядом',
  no_way_road: 'Сюда не проложить улицу: мешают горы, вода или дома',
  nothing: 'Здесь нечего делать',
  water: 'Нельзя строить на воде',
  no_resources: 'Не хватает ресурсов',
  wrong_terrain: 'Нужна другая земля (шахта - на камнях или заражённой земле)',
  not_researched: 'Сначала нужно исследование',
  no_lab: 'Нужна лаборатория',
  no_workshop: 'Нужна достроенная мастерская с электропитанием',
  busy: 'Учёные уже заняты',
  no_squad: `Мало здоровых бойцов: нужно хотя бы ${SQUAD.minSquad}. Дождись выздоровления или найми бойца`,
  squad_full: `В отряде уже ${SQUAD.maxRoster} бойцов - больше не нанять`,
  game_over: 'Кампания завершена - начни новую игру',
  unknown: 'Неизвестное действие',
  peaceful_mode: 'Это действие доступно в режиме с НЛО',
  fog: 'Неизвестная земля - сначала разведай: стройся рядом или отправь экспедицию',
  radiation: 'Радиоактивное пятно - здесь строить нельзя',
  no_path: 'Нет проезда по дорогам: проверьте связность маршрута',
  no_bunker: 'Нужен бункер',
  no_food: 'Не хватает еды в дорогу',
  not_yours: 'Чужая земля - сначала займи этот участок',
  need_card: 'Это здание прилетает картой с грузового рейса',
  no_orders: 'Приказ этого рейса уже отдан',
  not_adjacent: 'К участку нет прохода с твоей земли',
  hand_full: `В руке уже ${COLONY.handLimit} карт - сбрось лишнюю`,
  policy_full: `Действуют ${COLONY.policyLimit} закона - отмени один справа от руки`,
  weak_squad: 'Отряды слабее гарнизона - нужны десантники',
  on_march: 'Отряд в пути - дождись, пока дойдёт',
  no_way: 'Отряд не дойдёт: нет пути по твоей земле',
  storming: 'Штурм этого участка уже идёт',
  no_data: 'Не хватает данных',
  no_strike: 'Сейчас нечему помешать: подходящий ход пришельцев не объявлен',
  mobilize_max: 'Мобилизация на пределе',
  offer_open: 'Сначала разбери груз',
  in_battle: 'Идёт ночной бой',
};
const TERRAIN: Record<string, string> = {
  wasteland: 'Пустошь', soil: 'Плодородная земля', contaminated: 'Заражённая земля', water: 'Вода', rock: 'Камни',
};
const OBJECT: Record<string, string> = {
  none: '', road: 'дорога', ruin: 'руины', tree: 'дерево', rubble: 'завал', zone: '', building: '', crash: 'НЛО',
};
const ZONE_NAME: Record<ZoneType, string> = { R: 'Жильё', C: 'Торговля', I: 'Промзона', A: 'Ферма' };
const ZONE_TOOLS: Partial<Record<Tool, ZoneType>> = { zoneR: 'R', zoneC: 'C', zoneI: 'I', zoneA: 'A' };
const buildDef = (t: Tool) => (t.startsWith('b:') ? t.slice(2) : cardInHand(t)?.building ?? null);
/** Карта-здание из руки, которую сейчас ставят на поле. */
const cardUid = (t: Tool) => (t.startsWith('c:') ? Number(t.slice(2)) : null);
function cardInHand(t: Tool) {
  const held = world.colony?.hand.find((x) => x.uid === cardUid(t));
  return held ? CARD_BY_ID[held.id] : null;
}
/** Поставить здание: обычное из меню или картой из руки - карта после этого уходит, инструмент снимается. */
function placeBuilding(t: Tool, c: { x: number; y: number }) {
  const uid = cardUid(t);
  if (uid === null) run({ type: 'placeBuilding', def: buildDef(t)!, ...c });
  else if (run({ type: 'playCard', uid, ...c }).ok) tool.value = 'inspect';
}
const objectName = (t: { object: string; def: string | null }) =>
  t.object === 'building' && t.def ? tr(BUILDING_BY_ID[t.def]?.nameKey ?? t.def) : OBJECT[t.object];

// --- Мир: загрузка сохранения или новая игра ------------------------------------------------
const params = new URLSearchParams(location.search);
function freshWorld(seed: number, mode: GameMode): World {
  if (mode === 'colony') return newColony(seed, 64);
  if (mode === 'peaceful') return createWorld(seed, 64, mode);
  return params.has('sandbox') ? createWorld(seed, 64) : newWasteland(seed, 64);
}
function hasSave(mode: GameMode): boolean {
  try { return !params.get('seed') && localStorage.getItem(saveKey(mode)) !== null; } catch { return false; }
}

/** Перед новой игрой сохраняем предыдущий город. Оставляем не больше двух копий на режим,
 *  иначе localStorage переполняется и создание новой игры перестаёт работать. */
function backupExistingSave(mode: GameMode): boolean {
  try {
    const key = saveKey(mode);
    const raw = localStorage.getItem(key);
    if (!raw) return true;
    const prefix = `${key}.backup-`;
    const backups = Object.keys(localStorage).filter((name) => name.startsWith(prefix)).sort();
    for (const stale of backups.slice(0, Math.max(0, backups.length - 1))) localStorage.removeItem(stale);
    localStorage.setItem(`${prefix}${Date.now()}`, raw);
    return true;
  } catch {
    return false;
  }
}
function loadOrCreate(mode: GameMode): World {
  if (!params.get('seed')) {
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(saveKey(mode));
      if (raw) {
        const res = deserialize(raw);
        if (res.ok && modeOf(res.world) === mode) return res.world;
        backupSave(mode, raw, res.ok ? 'другой режим' : res.reason);
      }
    } catch (e) {
      // Упала миграция или хранилище недоступно
      if (raw) backupSave(mode, raw, String(e));
    }
  }
  return freshWorld(Number(params.get('seed')) || 2026, mode);
}

/** Сохранение не загрузилось - копия в сторону, чтобы автосохранение нового мира её не затёрло. */
function backupSave(mode: GameMode, raw: string, reason: string) {
  try {
    localStorage.setItem(`${saveKey(mode)}.backup-${Date.now()}`, raw);
  } catch { /* места нет - хотя бы предупредим */ }
  setTimeout(() => raiseAlert(`Сохранение не загрузилось (${reason}) - копия отложена, начат новый город`), 500);
}
// ?props - страница предметов render/props/ (только dev): ровный пустырь вместо сохранения
const propsPage = import.meta.env.DEV && params.has('props') ? await import('./dev/propsPage') : null;
// ?slice - срез квартала (этап S плана 010, только dev): перекрёсток с участками вместо сохранения
const slicePage = import.meta.env.DEV && params.has('slice') ? await import('./dev/slice') : null;
const demo = import.meta.env.DEV && ['bench', 'spritedemo', 'spritecity', 'shot'].some((name) => params.has(name));
const startChoice = propsPage || slicePage || demo || params.has('sandbox') || params.has('hour')
  ? { mode: 'ufo' as GameMode, newGame: false }
  // Прежняя кампания убрана из меню, но её сохранения целы и открываются адресом ?mode=ufo
  : params.get('mode') === 'ufo' ? { mode: 'ufo' as GameMode, newGame: false }
  : await pickMode(hasSave, true);
const startNew = !!startChoice?.newGame && backupExistingSave(startChoice.mode);
const startupStatus = document.createElement('p');
startupStatus.className = 'startup-status';
startupStatus.setAttribute('role', 'status');
startupStatus.textContent = 'Загружаем город…';
document.body.append(startupStatus);
let world = propsPage ? propsPage.propsWorld() : slicePage ? slicePage.buildSlice()
  : startNew ? freshWorld((Date.now() & 0x7fffffff) >>> 0, startChoice!.mode) : loadOrCreate(startChoice?.mode ?? 'ufo');
if (startChoice?.newGame && !startNew) {
  setTimeout(() => raiseAlert('Не удалось создать резервную копию - старый город оставлен без изменений'), 500);
}
// Игра всегда стартует на паузе: игрок сам решает, когда пустить время
world.speed = 0;
setMoonNames(!!world.colony);
if (world.colony) shootCardArt();
// Отладка ночи: ?hour=22 ставит видимое время суток на старте; сохранение не пишется (и на ?props, ?slice)
const hourArg = params.get('hour') ?? (propsPage || slicePage ? '13' : null);
const debugHourValue = hourArg === null || hourArg === '' ? NaN : Number(hourArg);
const debugHour = Number.isFinite(debugHourValue) && debugHourValue >= 0 && debugHourValue < 24 ? debugHourValue : null;
let history = new History();

function save(silent = false): boolean {
  try {
    writeSave();
    if (!silent) flash('Игра сохранена');
    return true;
  } catch {
    if (!silent) flash('Не удалось сохранить: хранилище браузера недоступно');
    return false;
  }
}

function writeSave() {
  localStorage.setItem(saveKey(modeOf(world)), serialize(world));
}
if (startNew && !save(true)) {
  setTimeout(() => raiseAlert('Новый город создан, но сохранить его пока не удалось'), 500);
}

const canvas = document.getElementById('scene') as HTMLCanvasElement;
const quality = qualityProfile();
const view = await loadView();
async function loadView() {
  try {
    await Promise.all([loadModels(), loadCharacters(), loadCivilians(), loadBattleProps()]);
    return new SceneView(canvas, world, document.getElementById('labels')!, quality);
  } catch (error) {
    startupStatus.textContent = 'Не удалось загрузить город. Обновите страницу.';
    console.error(error);
    throw error;
  }
}
const rig = new CameraRig(world.size);
if (debugHour !== null) view.cycle.set(debugHour);
propsPage?.showProps(view, rig);
// ?fps - плашка замеров (DevStats.tsx), работает и в сборке для телефона
const showStats = params.has('fps');
if (showStats) mountDevStats();
// Автоподстройка разрешения (frameScaler.ts); ?scale=0.7 - постоянный масштаб для замеров "до/после"
const scaleArg = Number(params.get('scale'));
const fixedScale = scaleArg > 0 && scaleArg <= 1 ? scaleArg : null;
const scaler = new FrameScaler(quality);
/** Итоговый pixelRatio: плотность экрана с суперсэмплингом, потолок профиля и ступень регулятора. */
const pixelRatio = () => Math.min(window.devicePixelRatio * quality.supersample, quality.maxPixelRatio) * (fixedScale ?? scaler.scale);

let pickingMode = false;
async function newGame() {
  if (pickingMode) return;
  pickingMode = true;
  const speed = world.speed;
  world.speed = 0;
  keys.clear();
  spaceHeld = false;
  const choice = await pickMode(hasSave, false);
  pickingMode = false;
  world.speed = speed;
  if (!choice) return;
  if (!save(true) || !backupExistingSave(choice.mode)) {
    raiseAlert('Новый город не создан: не удалось сохранить старый город или резервную копию');
    return;
  }
  world = freshWorld((Date.now() & 0x7fffffff) >>> 0, choice.mode);
  world.speed = 0;
  history = new History();
  canUndo.value = false;
  setMoonNames(!!world.colony);
  if (world.colony) shootCardArt();
  view.setWorld(world);
  view.cycle.reset();
  if (debugHour !== null) view.cycle.set(debugHour);
  tool.value = 'inspect';
  drawer.value = null;
  card.value = null;
  hoverInfo.value = '';
  overlay.value = 'none';
  researchOpen.value = squadOpen.value = bunkerOpen.value = transitOpen.value = false;
  view.setPreview([]);
  hudRevision = -1;
  tickAcc = 0;
  tacAcc = 0;
  inMission = false;
  oddsCache.clear();
  combat.value = null;
  selectedUnit.value = 0;
  focusStart();
  if (!save(true)) raiseAlert('Новый город создан, но сохранить его пока не удалось');
}

/** Камера на бункер: с него начинается игра. */
function focusBunker() {
  const c = bunkerCenter(world);
  if (!c) return;
  rig.target.set(c.x + 0.5, 0, c.y + 0.5);
  rig.zoomTo(2.2);
}

/** Камера на участок планеты. */
function focusSector(i: number, zoom = 1.2) {
  const c = sectorCenter(world, i);
  rig.target.set(c.x, 0, c.y);
  rig.zoomTo(zoom);
}

function focusStart() {
  if (world.colony) return focusSector(world.colony.sectors.findIndex((s) => s.kind === 'home'), 1.25);
  if (!world.civic) {
    focusBunker();
    return;
  }
  rig.target.set(world.size / 2, 0, world.size / 2);
  rig.zoomTo(2.2);
}

/** Выбор цели экспедиции: инструмент на карте, щелчок по клетке отправляет бойцов. */
function pickExpedition() {
  tool.value = 'expedition';
  bunkerOpen.value = false;
  drawer.value = null;
  card.value = null;
}

function sendExpedition(c: Cell) {
  const res = run({ type: 'sendExpedition', x: c.x, y: c.y, soldiers: scoutCount.value });
  if (!res.ok) return;
  flash(`Экспедиция вышла: бойцов ${res.count}, ${res.cost} ¢. Ушедшие не смогут штурмовать, пока не вернутся`);
  tool.value = 'inspect';
  hoverInfo.value = '';
  view.setPreview([]);
}

function setSpeed(speed: number) {
  applyCommand(world, { type: 'setSpeed', speed });
}

function focusCrash() {
  if (!world.crash) return;
  rig.target.set(world.crash.x + 0.5, 0, world.crash.y + 0.5);
  rig.zoomTo(2.5);
}

/** Камера на банду или на идущий автобой - крупно, чтобы разглядеть фигурки. */
function focusBand() {
  const p = world.fight ? { x: world.fight.x, y: world.fight.y } : world.band;
  if (!p) return;
  rig.target.set(p.x / 100, 0, p.y / 100);
  rig.zoomTo(4);
}

/** Прикидка исхода боя для панели: пересчёт, только когда меняются бойцы, враги или день. */
const oddsCache = new Map<string, { win: number; wounded: number }>();
function odds(target: 'crash' | 'band') {
  const team = readySoldiers(world).slice(0, SQUAD.size);
  const foe = target === 'band' ? world.band!.members.map((m) => `${m.kind}${m.hp}`).join() : world.crash!.ufo;
  const key = `${target}:${foe}:${team.map((s) => `${s.id}.${s.xp}.${s.role}.${s.kit}`).join()}:${world.squadStance}:${world.bunker?.upgrades.length ?? 0}:${world.day}`;
  let res = oddsCache.get(key);
  if (!res) {
    if (oddsCache.size > 20) oddsCache.clear();
    res = fightOdds(world, target, team);
    oddsCache.set(key, res);
  }
  return res;
}

installIcons();
render(
  <Hud actions={{
    transit: (cmd) => run(cmd),
    colony: (cmd) => run(cmd).ok,
    focusSector: (i) => focusSector(i),
    openingChoice: (choice) => { run({ type: 'openingChoice', choice }); },
    setSoldierRole: (id, role) => { if (run({ type: 'setSoldierRole', id, role }).ok) flash('Специализация бойца изменена'); },
    equipSoldier: (id, kit) => { if (run({ type: 'equipSoldier', id, kit }).ok) flash('Снаряжение бойца обновлено'); },
    setSquadStance: (stance) => { if (run({ type: 'setSquadStance', stance }).ok) flash('Боевой план отряда изменён'); },
    setMilitaryDoctrine: (doctrine) => { run({ type: 'setMilitaryDoctrine', doctrine }); },
    militaryOrder: (recipe) => { run({ type: 'militaryOrder', recipe }); },
    focusFire: (enemy) => { run({ type: 'focusFire', enemy }); },
    retreatSquad: () => { run({ type: 'retreatSquad' }); },
    focusInvasion: (target) => { rig.target.set(target % world.size + 0.5, 0, Math.floor(target / world.size) + 0.5); rig.zoomTo(4); },
    focusPoint: (x, y) => { rig.target.set(x + 0.5, 0, y + 0.5); rig.zoomTo(5); },
    focusStop: (id) => {
      const s = world.transit.stops.find((s) => s.id === id);
      if (s) { rig.target.set((s.road % world.size) + 0.5, 0, Math.floor(s.road / world.size) + 0.5); rig.zoomTo(5); transitOpen.value = false; }
    },
    rotate: (s) => rig.rotate(s), setSpeed, undo, save: () => save(), newGame, focusCrash, focusBand,
    setTax: (rate) => run({ type: 'setTax', rate }),
  setQuality: (id: QualityId) => {
    saveQuality(id);
    view.setQuality(QUALITY_BY_ID[id]);
  },
    research: (tech) => {
      const res = run({ type: 'startResearch', tech });
      if (res.ok) flash(`Учёные взялись за "${techName(tech)}"`);
    },
    assault: () => {
      // С бункером броневик сначала едет; бой (и камера на нём) - когда доедет
      if (run({ type: 'assaultCrash' }).ok) flash(world.convoy ? 'Броневик выехал из бункера' : 'Отряд на месте - бой начался');
    },
    assaultBand: () => {
      if (run({ type: 'assaultBand' }).ok) flash(world.convoy ? 'Броневик выехал на банду: машины уступают дорогу' : 'Отряд на месте - бой начался');
    },
    endTurn: () => tac({ type: 'tacEndTurn' }),
    retreat: () => tac({ type: 'tacRetreat' }),
    reload: () => tac({ type: 'tacReload', unit: selectedUnit.value }),
    overwatch: () => tac({ type: 'tacOverwatch', unit: selectedUnit.value }),
    hunker: () => tac({ type: 'tacHunker', unit: selectedUnit.value }),
    finishMission: () => {
      tac({ type: 'tacFinish' });
      rig.zoomTo(2.2);
    },
    selectUnit,
    hire: () => {
      const res = run({ type: 'hireSoldier' });
      if (res.ok) flash(`Новый боец в отряде: ${world.soldiers[world.soldiers.length - 1].name}`);
    },
    dismiss: (id) => {
      const name = world.soldiers.find((s) => s.id === id)?.name;
      if (run({ type: 'dismissSoldier', id }).ok) flash(`${name} покидает отряд`);
    },
    demolish: (x, y) => {
      const res = run({ type: 'bulldoze', rect: { x0: x, y0: y, x1: x, y1: y } });
      if (res.ok) flash(res.cost < 0 ? `Стройка свёрнута, возвращено ${-res.cost} ¢` : `Снесено за ${res.cost} ¢`);
    },
    upgradeBunker: (id) => {
      if (run({ type: 'upgradeBunker', id }).ok) flash(`Бункер: строится "${UPGRADE_TEXT[id]?.name ?? id}"`);
    },
    upgradeRecoveryOffice: (x, y) => {
      const res = run({ type: 'upgradeRecoveryOffice', x, y });
      if (res.ok) flash(`Управление восстановления улучшено за ${res.cost} ¢: расчистка ускорена`);
    },
    upgradeService: (x, y) => {
      const def = tileAt(world, x, y)?.def;
      const res = run({ type: 'upgradeService', x, y });
      if (res.ok) flash(`${def === 'school' ? 'Школа' : 'Клиника'} улучшена за ${res.cost} ¢`);
    },
    assaultSite: (id) => {
      if (run({ type: 'assaultSite', site: id }).ok) {
        card.value = null;
        flash('Броневик выехал к гнезду');
      }
    },
    pickExpedition,
    focusBunker,
  }} />,
  document.getElementById('ui')!,
);
effect(() => view.setOverlay(overlay.value));
if (import.meta.env.DEV) Object.assign(window, { avi: { get world() { return world; }, rig, run: (c: Command) => run(c), tac: (c: TacCommand) => tac(c), selectUnit, view, fx: fxFlags, checkStreets: () => view.checkStreets(), checkLanes: () => view.checkLanes(), traffic: () => view.trafficReport() } });
// Эталонный город и точки камеры для замеров - только в dev, в сборку не попадают
if (import.meta.env.DEV) void import('./dev/benchCity').then((m) => {
  // На срезе avi.shot - точки камеры среза (slice.ts)
  Object.assign((window as unknown as { avi: object }).avi, { benchCity: m.benchCity, spriteDemo: m.spriteDemo, spriteCity: m.spriteCity, ...(slicePage ? {} : { shot: (n: number) => m.shot(rig, n) }) });
  // Замеры одной ссылкой: ?bench - собрать эталонный город, ?shot=N - камера в точку N,
  // ?spritedemo и ?spritecity - тестовая сцена и город рисованных спрайтов
  if (params.has('bench')) m.benchCity();
  else if (params.has('spritedemo')) m.spriteDemo();
  else if (params.has('spritecity')) m.spriteCity();
  else if (params.has('shot') && !slicePage) m.shot(rig, Number(params.get('shot')));
});
slicePage?.attach(rig, params);
if (import.meta.env.DEV) void import('./dev/showcase').then((m) => m.attach(rig, params));
if (import.meta.env.DEV) void import('./dev/moonTown').then((m) => Object.assign((window as unknown as { avi: object }).avi, { moonTown: () => m.moonTown(world) }));
if (import.meta.env.DEV) void import('./dev/graphCheck').then((m) => Object.assign((window as unknown as { avi: object }).avi, { checkGraphShapes: m.checkGraphShapes, checkLaneShapes: m.checkLaneShapes }));

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  // Новый pixelRatio, затем setSize - он пересоздаёт буферы постобработки под него
  view.renderer.setPixelRatio(pixelRatio());
  view.setSize(w, h);
  rig.resize(w, h);
}
window.addEventListener('resize', resize);
resize();

// --- Выбор клетки и инструменты ---------------------------------------------------------------
const raycaster = new THREE.Raycaster();
const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hit = new THREE.Vector3();
type Cell = { x: number; y: number };

function tileFromPointer(e: { clientX: number; clientY: number }): Cell | null {
  const ndc = new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, rig.camera);
  if (!raycaster.ray.intersectPlane(ground, hit)) return null;
  const x = Math.floor(hit.x), y = Math.floor(hit.z);
  return tileAt(world, x, y) ? { x, y } : null;
}

// Клетки между двумя точками протягивания без диагональных разрывов - дорога остаётся связной
function* tileLine(a: Cell, b: Cell) {
  let { x, y } = a;
  const dx = Math.abs(b.x - x), dy = Math.abs(b.y - y);
  const sx = Math.sign(b.x - x), sy = Math.sign(b.y - y);
  for (let ix = 0, iy = 0; ix < dx || iy < dy; ) {
    // Шаг по той оси, вдоль которой отрезок "отстаёт" сильнее; деление на 0 даёт Infinity
    if ((0.5 + ix) / dx < (0.5 + iy) / dy) { x += sx; ix++; } else { y += sy; iy++; }
    yield { x, y };
  }
}

function rectCells(a: Cell, b: Cell): Cell[] {
  const out: Cell[] = [];
  for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y++) {
    for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) out.push({ x, y });
  }
  return out;
}

const isRectTool = (t: Tool) => t in ZONE_TOOLS || t === 'bulldoze';

// --- Тактический бой ----------------------------------------------------------------------------
const TAC_REASONS: Record<string, string> = {
  no_mission: 'Боя нет', not_your_turn: 'Сейчас нельзя', no_ap: 'Не хватает очков действия',
  unreachable: 'Туда не пройти', no_los: 'Цель не видна', dead: 'Цель или боец уже выбыли',
  no_ammo: 'Нет патронов', no_cover: 'Нужно укрытие', busy: 'Сейчас нельзя', nothing: 'Ничего не произошло',
};

/**
 * Укрытие бойца против ближайшего видимого врага: то же, что покажет подсказка при наведении.
 * Врагов не видно - 0: со стороны неизвестного противника укрытия нет.
 * Видимость берём отрядом (vis), а не личным обзором canSee: у присевшего обзор падает
 * до 6 клеток, и враг в 7-12 клетках пропал бы - панель показала бы "нет - фланг" в укрытии.
 */
function coverAgainstNearest(m: Mission, u: TacUnit): CombatUnit['cover'] {
  let nearest: TacUnit | null = null;
  let best = Infinity;
  for (const a of m.units) {
    if (a.side === u.side || a.hp <= 0 || !view.tactical.vis[a.y * m.w + a.x]) continue;
    const d = dist(a, u);
    if (d < best) { best = d; nearest = a; }
  }
  return nearest ? coverOf(m, u, nearest) : 0;
}

function tac(cmd: TacCommand) {
  const res = applyTactical(world, cmd);
  if (!res.ok) flash(TAC_REASONS[res.reason]);
  // После хода - следующий боец с очками действия
  const m = world.mission;
  const sel = m?.units.find((u) => u.id === selectedUnit.value);
  if (m && m.phase === 'turn' && (!sel || sel.ap === 0 || sel.hp <= 0)) {
    const next = m.units.find((u) => u.side === 'xcom' && u.hp > 0 && u.ap > 0);
    if (next) selectUnit(next.id);
  }
  return res;
}

function selectUnit(id: number) {
  selectedUnit.value = id;
  view.tactical.selected = id;
  if (world.mission) view.tactical.rebuildOverlays(world.mission);
}

function enterMission() {
  const m = world.mission;
  if (!m || !world.crash) return;
  card.value = null;
  researchOpen.value = false;
  squadOpen.value = false;
  rig.target.set(world.crash.x + 0.5, 0, world.crash.y + 0.5);
  rig.zoomTo(8);
  const first = m.units.find((u) => u.side === 'xcom');
  if (first) selectUnit(first.id);
}

function tacCell(e: { clientX: number; clientY: number }, m: Mission) {
  const ndc = new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, rig.camera);
  if (!raycaster.ray.intersectPlane(ground, hit)) return null;
  return view.tactical.cellAt(m, hit.x, hit.z);
}

function tacClick(e: { clientX: number; clientY: number }, m: Mission) {
  const c = tacCell(e, m);
  if (!c) return flash('За пределами зоны боя');
  const at = m.units.find((u) => u.hp > 0 && u.x === c.x && u.y === c.y);
  if (at?.side === 'xcom') return selectUnit(at.id);
  const sel = m.units.find((u) => u.id === selectedUnit.value && u.hp > 0);
  if (!sel) return flash('Выбери бойца');
  if (at?.side === 'alien' && view.tactical.vis[at.y * m.w + at.x]) {
    if (m.phase !== 'turn') return;
    tac({ type: 'tacShoot', unit: sel.id, target: at.id });
    return;
  }
  tac({ type: 'tacMove', unit: sel.id, x: c.x, y: c.y });
}

function tacHover(e: { clientX: number; clientY: number }, m: Mission) {
  const c = tacCell(e, m);
  if (!c) return (hoverInfo.value = '');
  const sel = m.units.find((u) => u.id === selectedUnit.value && u.hp > 0);
  const at = m.units.find((u) => u.hp > 0 && u.x === c.x && u.y === c.y);
  if (at?.side === 'alien' && view.tactical.vis[at.y * m.w + at.x]) {
    const name = tr(at.name);
    if (!sel) return (hoverInfo.value = name);
    const cover = coverOf(m, at, sel);
    // 80 - присевший пришелец: coverOf удваивает укрытие, иначе подсказка противоречила бы шансу в той же строке
    const coverText = cover === 80 ? 'полное укрытие + присед' : cover === 40 ? 'полное укрытие' : cover === 20 ? 'половинное укрытие' : 'без укрытия - фланг!';
    hoverInfo.value = canSee(m, sel, at)
      ? `${name}: шанс попадания ${hitChance(m, sel, at)}% · ${coverText}`
      : `${name}: не на линии огня`;
    return;
  }
  if (sel && m.phase === 'turn') {
    const cost = moveCost(m, sel, c.x, c.y);
    hoverInfo.value = cost < 0 ? 'Туда не пройти' : cost === 1 ? 'Ход: 1 очко' : 'Рывок: 2 очка';
  } else hoverInfo.value = '';
}

let dragStart: Cell | null = null;
/** Протяжка дороги: строим только при отпускании - начало растяжки, roadCur - последняя виденная клетка. */
let roadStart: Cell | null = null;
let roadCur: Cell | null = null;
let panning = false;
/** Средняя кнопка зажата: движение мыши вращает камеру. */
let orbiting = false;
/** Мышь над картой (клиентские пиксели) - для сдвига краями экрана; null - ушла с карты. */
let hoverAt: { x: number; y: number } | null = null;
/** Ширина полосы у края экрана, где мышь двигает карту. */
const EDGE_PX = 6;
/** Где нажата правая кнопка: щелчок без движения сбрасывает инструмент. */
let rightDown: { x: number; y: number } | null = null;
let spaceHeld = false;
let spacePanned = false;
let last = { x: 0, y: 0 };

function run(cmd: Command, silent = false) {
  const res = applyCommand(world, cmd, history);
  if (!res.ok && !silent) flash(REASONS[res.reason]);
  if (res.ok && world.colony) playMoonCommand(cmd);
  canUndo.value = history.canUndo;
  return res;
}

function undo() {
  if (world.colony?.battle) return;
  if (history.undo(world)) flash('Действие отменено');
  canUndo.value = history.canUndo;
}

// Обычная дорога: строим по одной клетке во всех направлениях.
function roadOk(cur: Cell, nth: number): boolean {
  const tile = tileAt(world, cur.x, cur.y);
  if (!tile || tile.terrain === 'water' || !ownLand(world, cur.x, cur.y)) return false;
  const free = ['none', 'tree', 'rubble'].includes(tile.object) ||
    (tile.object === 'zone' && tile.level === 0);
  return free && world.money >= nth * PRICES.road;
}

function roadKind(t: Tool): 'street' | null {
  return t === 'road' ? 'street' : null;
}

/** Можно ли разметить или снести клетку: для подсветки под инструментом. */
function rectOk(t: Tool, c: Cell): boolean {
  const tile = tileAt(world, c.x, c.y), zone = ZONE_TOOLS[t];
  if (!tile || !world.explored[c.y * world.size + c.x] || !ownLand(world, c.x, c.y)) return false;
  return zone ? canZone(tile, zone) && !irradiated(world, c.x, c.y) : tile.object !== 'none';
}

function updatePreview(cur: Cell | null) {
  const t = tool.value;
  if (!cur) return view.setPreview([]);
  if (t === 'expedition') {
    // Путь экспедиции от бункера: голубой - по карману, красный - не хватает денег или еды
    const c = bunkerCenter(world);
    if (!c) return view.setPreview([]);
    const cost = expeditionCost(world, cur.x, cur.y);
    const ok = cost.money <= world.money && cost.food <= world.food;
    view.setPreview(expeditionPath(world, cur.x, cur.y).slice(1).map((i) => ({ x: i % world.size, y: Math.floor(i / world.size), ok })));
    hoverInfo.value = `Экспедиция: ${cost.cells} кл. · ${cost.money} ¢ · еда ${cost.food} · туда и обратно ~${Math.round((cost.cells * 2 * (world.research.done.includes(WASTELAND.expedition.fastTech) ? WASTELAND.expedition.fastTicksPerCell : WASTELAND.expedition.ticksPerCell)) / TICKS_PER_DAY)} дн.`;
    return;
  }
  if (dragStart && isRectTool(t)) {
    const cells = rectCells(dragStart, cur).map((c) => ({ ...c, ok: rectOk(t, c), area: false }));
    const zone = ZONE_TOOLS[t];
    if (zone) {
      // Улица к дальней разметке видна жёлтым до того, как отпустишь кнопку
      const plan = planZone(world, { x0: dragStart.x, y0: dragStart.y, x1: cur.x, y1: cur.y }, zone);
      const roads = new Set(plan.roads);
      view.setPreview([...cells.filter((c) => !roads.has(c.y * world.size + c.x)), ...plan.roads.map((i) => ({ x: i % world.size, y: Math.floor(i / world.size), ok: true, area: true }))]);
      hoverInfo.value = !plan.cells.length ? 'Здесь разметить нельзя' : `${ZONE_NAME[zone]}: ${plan.cells.length} кл.${plan.roads.length ? ` и улица ${plan.roads.length} кл.` : ''} за ${plan.cost} ¢${plan.cost > world.money ? ' - не хватает денег' : ''}`;
      return;
    }
    view.setPreview(cells);
    return;
  }
  if (roadStart) {
    // Одна полоса дороги по линии протяжки, одинаково во всех направлениях.
    const cells = [roadStart, ...tileLine(roadStart, cur)];
    view.setPreview(cells.map((c, i) => ({ ...c, ok: roadOk(c, i + 1) })));
    return;
  }
  const def = buildDef(t);
  if (def) {
    const held = world.colony?.hand.find((x) => x.uid === cardUid(t));
    const check = checkBuilding(world, def, cur.x, cur.y, held ? cardCost(held).money : false), ok = check.ok;
    const b = BUILDING_BY_ID[def];
    const size = b?.size ?? 1;
    const cells: (Cell & { ok: boolean; area?: boolean })[] = [];
    // Радиус действия (ПВО - круг, школа и лазарет - квадрат) - жёлтым вокруг места постройки
    // На Луне батарея защищает участок целиком, круг там ни о чём не говорит
    const range = world.colony ? 0 : b?.aa?.range ?? b?.service?.radius ?? 0;
    const c = (size - 1) / 2;
    for (let dy = -range; dy <= range + size - 1; dy++) {
      for (let dx = -range; dx <= range + size - 1; dx++) {
        const inside = dx >= 0 && dy >= 0 && dx < size && dy < size;
        if (inside || (!b?.service && (dx - c) ** 2 + (dy - c) ** 2 > range * range) || !tileAt(world, cur.x + dx, cur.y + dy)) continue;
        cells.push({ x: cur.x + dx, y: cur.y + dy, ok: true, area: true });
      }
    }
    for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) cells.push({ x: cur.x + dx, y: cur.y + dy, ok });
    if (check.ok && check.roads) {
      for (const i of planLink(world, cur.x, cur.y, size) ?? []) cells.push({ x: i % world.size, y: Math.floor(i / world.size), ok: true, area: true });
    }
    if (world.colony) {
      const guard = COLONY.defense[def], sector = sectorAt(world, cur.x, cur.y);
      hoverInfo.value = check.ok
        ? `${held ? CARD_BY_ID[held.id].name : tr(b.nameKey)} на ${sectorCode(world, sector)}${guard ? `: защита участка +${guard}` : ''}${check.roads ? ` · улица ${check.roads} кл. за ${check.roads * PRICES.road} ¢` : ''}`
        : REASONS[check.reason];
    }
    view.setPreview(cells);
    return;
  }
  if (roadKind(t)) {
    view.setPreview([{ ...cur, ok: roadOk(cur, 1) }]);
    return;
  }
  view.setPreview([{ ...cur, ok: !isRectTool(t) || rectOk(t, cur) }]);
}

/** Применение протяжки обычной улицы одним шагом отмены. */
function applyRoad(from: Cell, to: Cell) {
  history.beginGroup(world);
  const cells = [from, ...tileLine(from, to)];
  let built = 0, cost = 0;
  let fail: ReasonCode | null = null;
  for (const s of cells) {
    const res = run({ type: 'buildRoad', ...s }, built > 0);
    if (res.ok) { built += res.count; cost += res.cost; }
    else fail = res.reason;
  }
  history.endGroup();
  canUndo.value = history.canUndo;
  if (built) flash(`Построено дорог: ${built} · ${cost} ¢`);
  else if (fail) flash(REASONS[fail]);
}

/** Конец протяжки дороги: строит линию до последней клетки сброса и убирает предпросмотр. */
function finishRoad(c: Cell | null) {
  if (!roadStart) return;
  const to = roadCur ?? c;
  if (to) applyRoad(roadStart, to);
  roadStart = null;
  roadCur = null;
}

const BULLDOZE_FREE = new Set(['none', 'crash']);
const LUNAR_NAME: Partial<Record<string, string>> = { wasteland: 'Реголит', soil: 'Богатый грунт', water: 'Лёд', contaminated: 'Земля пришельцев' };
const terrainName = (terrain: keyof typeof TERRAIN) => world.colony ? LUNAR_NAME[terrain] ?? TERRAIN[terrain] : world.civic && terrain === 'wasteland' ? 'Луг' : TERRAIN[terrain];

/** Щелчок указателем: в ночном бою гасит и зажигает квартал, иначе открывает карточку клетки. */
function inspectAt(c: Cell) {
  const b = world.colony?.battle;
  if (world.colony && !b) {
    // Щелчок по отряду выбирает его, следующий - по своему участку - отправляет туда
    const squad = view.squads.pick(c.x + 0.5, c.y + 0.5), sector = sectorAt(world, c.x, c.y);
    if (squad !== null) { selectedSquad.value = selectedSquad.value === squad ? null : squad; card.value = null; return; }
    if (sector >= 0 && sendSquad(colonyView(world)!, sector, (cmd) => run(cmd).ok)) return;
  }
  if (!b) { card.value = describe(c); return; }
  // Дом выше своей клетки, поэтому берём и ближайший квартал в клетке от точки
  const idx = (dx: number, dy: number) => (c.y + dy) * world.size + c.x + dx;
  for (const [dx, dy] of [[0, 0], [1, 1], [1, 0], [0, 1], [-1, 0], [0, -1]]) {
    const block = b.blocks.findIndex((x) => x.cells.includes(idx(dx, dy)));
    if (block >= 0) { run({ type: 'battleToggle', block }, true); return; }
  }
}

/** Камера боя: в кадре и цель удара, и кварталы, которые её питают. */
let beforeBattle: { x: number; z: number; zoom: number } | null = null;
function watchBattle() {
  const b = world.colony?.battle;
  if (!b) {
    if (beforeBattle) { rig.target.set(beforeBattle.x, 0, beforeBattle.z); rig.zoomTo(beforeBattle.zoom); }
    beforeBattle = null;
    return;
  }
  if (beforeBattle) return;
  beforeBattle = { x: rig.target.x, z: rig.target.z, zoom: rig.zoom };
  tool.value = 'inspect';
  drawer.value = null;
  card.value = null;
  closeCityPanels();
  view.setPreview([]);
  const at = sectorCenter(world, b.target), cells = b.blocks.flatMap((x) => x.cells);
  const xs = [at.x - 6, at.x + 6, ...cells.map((i) => i % world.size)], ys = [at.y - 6, at.y + 6, ...cells.map((i) => Math.floor(i / world.size))];
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  rig.target.set((x0 + x1) / 2, 0, (y0 + y1) / 2);
  // На узком экране по ширине видно меньше, чем по высоте
  const narrow = Math.min(1, (window.innerWidth / window.innerHeight) * 1.1);
  rig.zoomTo(Math.min(1.8, Math.max(0.45, (27 * narrow) / Math.max(x1 - x0, y1 - y0))));
}

function describe(c: Cell): TileCard {
  if (!world.explored[c.y * world.size + c.x]) {
    return { title: 'Неизвестная земля', lines: ['Туман войны: здесь ещё никто не был', 'Стройся рядом - туман отступит, или отправь экспедицию из бункера'], x: c.x, y: c.y };
  }
  // Любая клетка участка показывает дом целиком - по главной клетке
  const at = tileAt(world, c.x, c.y)!;
  if (at.object === 'zone' && usesLots(at) && at.root >= 0) c = { x: at.root % world.size, y: Math.floor(at.root / world.size) };
  const t = tileAt(world, c.x, c.y)!;
  const lines = [`${terrainName(t.terrain)} · ${world.colony ? sectorAt(world, c.x, c.y) < 0 ? 'горы, пройти нельзя' : `участок ${sectorCode(world, sectorAt(world, c.x, c.y))}` : `[${c.x}, ${c.y}]`}`];
  if (!ownLand(world, c.x, c.y) && sectorAt(world, c.x, c.y) >= 0) lines.push('Не твоя земля: строить здесь нельзя');
  let title = objectName(t) || terrainName(t.terrain);
  let progress: number | undefined;
  let recoveryUpgrade: TileCard['recoveryUpgrade'];
  let serviceUpgrade: TileCard['serviceUpgrade'];
  let demolish = BULLDOZE_FREE.has(t.object) ? undefined : 'Снести';
  if (t.object === 'zone' && t.zone) {
    const lvl = builtLevel(t);
    const lot = decodeLot(t.lot);
    const cells = lot ? lotCells(world, t.root).length : 1;
    const deep = usesLots(t) && !lot && !isFrontage(world, c.x, c.y);
    title = `${ZONE_NAME[t.zone]}${lvl ? ` · уровень ${lvl}` : ' · пустой участок'}`;
    if (lot) lines.push(`Участок ${lot.w}x${lot.d}: дом, двор${t.zone === 'R' && t.level === 1 ? ', дорожка с машиной' : ''}${t.level === 3 || t.zone === 'C' ? ', парковка' : ''}`);
    if (deep) lines.push('Дом растёт от улицы; эту клетку займёт участок соседнего дома, когда он вырастет');
    if (demolishing(t)) {
      progress = 0;
      lines.push(`🚧 Снос старых домов, потом стройка уровня ${t.level}: осталось ${t.build} дн.`);
    } else if (t.build > 0) {
      progress = Math.floor(((ZONE_BUILD_DAYS[t.level] - t.build) * 100) / ZONE_BUILD_DAYS[t.level]);
      lines.push(`🏗 Строится уровень ${t.level}: осталось ${t.build} дн.`);
    }
    const cap = CAPACITY[t.zone][lvl] * cells;
    if (t.zone === 'R' && world.civic) {
      const indices = lot ? lotCells(world, t.root) : [c.y * world.size + c.x];
      const residents = indices.reduce((sum, i) => sum + (world.civic?.homes[i]?.residents ?? 0), 0);
      const env = cityEnv(world);
      const mood = neighborhoodMood(world, c.y * world.size + c.x, env);
      if (lvl) lines.push(`Жильцы: ${residents}/${cap} · довольство по адресу: ${mood}%`);
      else if (!deep) lines.push(`Довольство по адресу: ${mood}%`);
      if (env.polluted[c.y * world.size + c.x]) lines.push('Рядом источник загрязнения');
    } else if (lvl) lines.push(t.zone === 'R' ? `Жителей: ${cap}` : `Рабочих мест: ${cap}`);
    lines.push(`Ток: ${t.powered ? 'есть' : 'нет'} · Вода: ${t.watered ? 'есть' : 'нет'}`);
    const why: string[] = [];
    if (!deep) {
      if (!hasRoadNear(world, c.x, c.y, 2)) why.push('нет дороги ближе 2 клеток');
      if (t.zone !== 'A' && !t.powered) why.push(`нет тока - поставь ${tr('own.building.plant').toLowerCase()} у дороги`);
      if (!t.watered) why.push(world.civic && t.zone === 'R' ? 'без воды жильцы не приедут' : 'без воды выше 1 уровня не вырастет');
      if (world.stats.demand[t.zone] <= 0) why.push('нет спроса на этот тип зоны');
      if (t.terrain === 'contaminated' && t.zone !== 'I') why.push('заражённая земля - максимум 1 уровень');
    }
    if (why.length) lines.push('Мешает: ' + why.join('; '));
    const occupied = world.occupiedHomes.find((o) => o.root === (t.root >= 0 ? t.root : c.y * world.size + c.x));
    if (occupied) lines.push(`⚠ Дом захвачен: ${occupied.source === 'landing' ? 'десантом НЛО' : 'мутантами/бандой'}. Жители эвакуированы, налоги не поступают. Освободи его, отправив отряд к противнику.`);
  } else if (t.object === 'building' && t.def) {
    const def = BUILDING_BY_ID[t.def];
    const root = world.tiles[t.root];
    if (root.build > 0) {
      const days = buildDaysOf(world, def);
      progress = Math.floor(((days - root.build) * 100) / days);
      lines.push(`🏗 Стройка: осталось ${root.build} из ${days} дн. Пока не достроено - не работает`);
      demolish = `Свернуть стройку · вернуть ${Math.floor(((def.cost.money ?? 0) * PRICES.siteRefund) / 100)} ¢`;
    } else demolish = `Снести · ${PRICES.bulldoze.building} ¢`;
    lines.push(`Прочность: ${t.hp}/${def.hp}${t.hp < def.hp ? ' - мастерская починит' : ''}`);
    if (def.needsPower) lines.push(`Ток: ${t.powered ? 'есть' : `нет - подведи дорогу от здания "${tr('own.building.plant')}"`}`);
    if (def.power) lines.push(`Даёт ${def.power} ед. тока в сеть дорог`);
    if (def.water) lines.push(world.colony ? `Даёт воду: рядом со льдом ${def.water.river}, вдали ${def.water.well}` : `Даёт воду: у реки ${def.water.river}, колодец ${def.water.well}`);
    // На Луне роль здания та же, что в тексте его карты; исследований, НЛО и радиусов там нет
    const card = world.colony ? CARDS.find((x) => x.building === def.id) : undefined;
    if (card) lines.push(card.text.replace('Поставь на участок. ', '').replace('Только на камнях. ', ''));
    if (def.research && !card) lines.push(`Исследования: +${def.research} очк./день`);
    if (def.metalPerDay && !card) lines.push(`Металл: +${def.metalPerDay}/день`);
    if (def.radar && !card) lines.push('Замечает НЛО при появлении и ставит игру на паузу');
    if (def.aa && !card) lines.push(`Радиус ${def.aa.range} кл. · урон ${def.aa.damage} · точность ${def.aa.accuracy}%`);
    if (def.id === 'bunker' && world.bunker) {
      const ups = world.bunker.upgrades.map((id) => UPGRADE_TEXT[id]?.name ?? id);
      lines.push(`Казарма: ${world.soldiers.length} из ${rosterCap(world)} бойцов`);
      lines.push(ups.length ? `Улучшения: ${ups.join(', ')}` : 'Улучшений нет - панель "Бункер" вверху');
      if (world.bunker.work) lines.push(`🏗 Строится: ${UPGRADE_TEXT[world.bunker.work.id]?.name}, ещё ${world.bunker.work.days} дн.`);
      lines.push('Отсюда выезжает броневик отряда. Бетон не разрушить до конца');
      demolish = undefined;
    }
    if (def.garage && def.id !== 'bunker') lines.push('Гараж броневика: отряд выезжает из ближайшего гаража');
    if (def.id === 'recovery_office') {
      const tasks = world.recoverySites.filter((s) => s.officeRoot === t.root);
      const grade = Number.isInteger(root.level) ? Math.max(0, Math.min(RECOVERY.workPerDay.length - 1, root.level)) : 0;
      lines.push(`🚧 Назначено площадок: ${tasks.length}. Всего ожидают: ${world.recoverySites.filter((s) => s.status === 'waiting').length}`);
      lines.push(`Бригада: уровень ${grade + 1} · скорость ${RECOVERY.workPerDay[grade]} ед./день`);
      lines.push('Одно управление расчищает один завал за раз. Для работы нужны ток и дороги.');
      if (root.build === 0 && grade < RECOVERY.upgradePrices.length) {
        recoveryUpgrade = { x: t.root % world.size, y: Math.floor(t.root / world.size),
          price: RECOVERY.upgradePrices[grade] };
      }
    }
    if (def.municipalUpgrades && def.service) {
      const tier = municipalTier(def, root);
      const radius = municipalRadius(def, root);
      lines.push(`Уровень службы: ${tier + 1}/${def.municipalUpgrades.prices.length + 1} · охват: ${radius} клеток`);
      if (def.id === 'clinic') lines.push(`Лечение бойцов: ×${municipalHeal(def, root)} (при наличии электричества)`);
      if (root.build === 0 && tier < def.municipalUpgrades.prices.length) {
        const nextRadius = def.municipalUpgrades.radii[tier + 1];
        const extra = def.municipalUpgrades.extraUpkeep[tier + 1] -
          def.municipalUpgrades.extraUpkeep[tier];
        lines.push(`Следующий уровень: охват ${nextRadius} кл., содержание +${extra} ¢/день`);
        serviceUpgrade = {
          x: t.root % world.size, y: Math.floor(t.root / world.size),
          price: def.municipalUpgrades.prices[tier], name: def.id === 'school' ? 'школу' : 'клинику',
        };
      }
    }
    lines.push(`Содержание: ${municipalUpkeep(def, root)} ¢/день`);
  } else {
    title = title.charAt(0).toUpperCase() + title.slice(1);
    const camp = t.object === 'none' ? world.civic?.camps[c.y * world.size + c.x] : undefined;
    if (camp) {
      title = 'Палатки';
      lines.push(`Жителей без жилья: ${camp}`, 'Расселятся, когда появятся свободные дома с водой, светом и хорошими условиями.');
    }
    if (t.object === 'ruin') lines.push(`Довоенные руины: снос даёт ${WASTELAND.ruins.metal} металла`);
    else if (t.object === 'rubble') {
      const site = world.recoverySites.find((s) => s.cells.includes(c.y * world.size + c.x));
      if (site) lines.push(site.status === 'clearing'
        ? `🚧 Управление восстанавливает участок: осталось ${site.remainingDays} дн.`
        : '🚧 Аварийные завалы: требуется работающее Управление восстановления и дорожный подъезд');
      else lines.push('Снеси, чтобы освободить место');
    }
    if (t.object === 'crash') lines.push(world.crash?.landed ? 'Десант пришельцев громит дома вокруг - вышли отряд!' : 'Отправь отряд, пока пришельцы не ушли');
  }
  // Находка на клетке или рядом
  let nest: number | undefined;
  for (const site of world.sites) {
    if (!site.found || site.done || Math.abs(site.x - c.x) > 1 || Math.abs(site.y - c.y) > 1) continue;
    title = `${SITE_ICON[site.kind]} ${SITE_NAME[site.kind]}`;
    if (site.kind === 'metal') lines.push(`Шахта рядом с залежью добывает металла в ${WASTELAND.sites.metal.multiplier} раза больше`);
    if (site.kind === 'spring') lines.push('Насосная рядом с источником качает воду, как у реки');
    if (site.kind === 'radiation') lines.push('В центре пятна строить нельзя, земля вокруг заражена');
    if (site.kind === 'nest') {
      lines.push('Гнездо пришельцев: охрана сильнее экипажа малой тарелки, трофеи богаче');
      nest = site.id;
    }
  }
  if (irradiated(world, c.x, c.y) && !lines.some((l) => l.includes('пятна'))) lines.push('☢ Радиация: строить нельзя');
  if (!ownLand(world, c.x, c.y)) demolish = undefined;
  if (world.colony && t.def === 'bunker') {
    title = 'Космопорт';
    lines.splice(1, lines.length, 'Сюда прилетают грузы с Земли. Потеряешь участок - партия окончена');
    demolish = undefined;
  }
  return { title, lines, x: c.x, y: c.y, progress, demolish, nest, recoveryUpgrade, serviceUpgrade };
}

function summarize(): CitySummary {
  const zones: CitySummary['zones'] = { R: [0, 0, 0, 0, 0], C: [0, 0, 0, 0, 0], I: [0, 0, 0, 0, 0], A: [0, 0, 0, 0, 0] };
  const free: CitySummary['free'] = { R: 0, C: 0, I: 0, A: 0 };
  let buildings = 0, buildingSites = 0, roads = 0;
  world.tiles.forEach((t, i) => {
    if (t.object === 'road') roads++;
    else if (t.object === 'zone' && t.zone) {
      zones[t.zone][builtLevel(t)]++;
      if (t.build > 0) zones[t.zone][4]++;
      else if (t.level === 0 && (!usesLots(t) || (t.root < 0 && isFrontage(world, i % world.size, Math.floor(i / world.size))))) free[t.zone]++;
    } else if (t.object === 'building' && t.root === i) {
      if (t.build > 0) buildingSites++;
      else buildings++;
    }
  });
  return { zones, free, buildings, buildingSites, roads };
}

canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  // Тач-события ведёт модуль жестов (attachGestures ниже)
  if (e.pointerType === 'touch') return;
  canvas.setPointerCapture(e.pointerId);
  last = { x: e.clientX, y: e.clientY };
  if (e.button === 1 || e.button === 2 || (e.button === 0 && spaceHeld)) {
    if (e.button === 1) e.preventDefault();
    // Панорама во время протяжки дороги отменяет её без стройки
    roadStart = null;
    roadCur = null;
    // Средняя кнопка вращает камеру, правая и пробел + левая - двигают карту
    if (e.button === 1) orbiting = true;
    else panning = true;
    rightDown = e.button === 2 ? { x: e.clientX, y: e.clientY } : null;
    if (spaceHeld) spacePanned = true;
    return;
  }
  if (world.mission) {
    if (e.button === 0) tacClick(e, world.mission);
    return;
  }
  const c = tileFromPointer(e);
  if (!c) return;
  const t = tool.value;
  if (t === 'inspect') {
    inspectAt(c);
  } else if (t === 'busStop') {
    run({ type: 'placeBusStop', ...c });
  } else if (t === 'expedition') {
    if (e.button === 0) sendExpedition(c);
  } else if (roadKind(t)) {
    roadStart = c;
  } else if (isRectTool(t)) {
    dragStart = c;
  } else if (buildDef(t)) {
    placeBuilding(t, c);
  }
  updatePreview(c);
});

canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return;
  hoverAt = { x: e.clientX, y: e.clientY };
  if (orbiting) {
    rig.orbit(e.clientX - last.x, e.clientY - last.y);
    last = { x: e.clientX, y: e.clientY };
    return;
  }
  if (panning) {
    if (rightDown) {
      if (Math.hypot(e.clientX - rightDown.x, e.clientY - rightDown.y) < 5) return;
      rightDown = null;
    }
    rig.pan(e.clientX - last.x, e.clientY - last.y, window.innerHeight);
    last = { x: e.clientX, y: e.clientY };
    return;
  }
  if (world.mission) {
    view.setPreview([]);
    return tacHover(e, world.mission);
  }
  const c = tileFromPointer(e);
  updatePreview(c);
  if (tool.value === 'expedition' || (dragStart && tool.value in ZONE_TOOLS) || (c && world.colony && buildDef(tool.value))) return;
  if (c && !world.explored[c.y * world.size + c.x]) hoverInfo.value = 'Неизвестная земля';
  else if (c) {
    const tile = tileAt(world, c.x, c.y)!;
    const site = tile.build > 0 || (tile.root >= 0 && world.tiles[tile.root].build > 0) ? ' · стройка' : '';
    const obj = (tile.object === 'zone' && tile.zone ? `${ZONE_NAME[tile.zone]}${builtLevel(tile) ? ' ур. ' + builtLevel(tile) : ''}` : objectName(tile)) + site;
    hoverInfo.value = `${terrainName(tile.terrain)}${obj ? ' · ' + obj : ''}`;
  } else hoverInfo.value = '';
  if (roadStart) roadCur = c;
});

canvas.addEventListener('pointerup', (e) => {
  if (e.pointerType === 'touch') return;
  if (panning || orbiting) {
    panning = false;
    orbiting = false;
    // Правый щелчок на месте - обратно к простому указателю
    if (rightDown && e.button === 2 && Math.hypot(e.clientX - rightDown.x, e.clientY - rightDown.y) < 5 && !world.mission) {
      tool.value = 'inspect';
      drawer.value = null;
      dragStart = null;
      updatePreview(tileFromPointer(e));
    }
    rightDown = null;
    return;
  }
  const c = tileFromPointer(e);
  const t = tool.value;
  if (dragStart && c) {
    const rect = { x0: dragStart.x, y0: dragStart.y, x1: c.x, y1: c.y };
    const zone = ZONE_TOOLS[t];
    const res = zone ? run({ type: 'zone', rect, zone }) : run({ type: 'bulldoze', rect });
    if (res.ok) hoverInfo.value = '';
    if (res.ok && res.cost) flash(`${zone ? `${ZONE_NAME[zone]}: размечено` : 'Снесено'} ${res.count} кл.${res.roads ? ` и проложена улица ${res.roads} кл.` : ''} за ${res.cost} ¢`);
  }
  finishRoad(c);
  dragStart = null;
  updatePreview(c);
});

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  // Приближение к точке под курсором: она остаётся под мышью
  const at = { x: (e.clientX / window.innerWidth) * 2 - 1, y: -(e.clientY / window.innerHeight) * 2 + 1 };
  rig.zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15, at);
}, { passive: false });
canvas.addEventListener('pointerleave', () => { hoverAt = null; });

// --- Тач-ввод: жесты поверх Pointer Events (десктопная мышь идёт по обработчикам выше) --
/** Клетка по экранным координатам - жесты отдают клиентские пиксели. */
const cellAt = (x: number, y: number) => tileFromPointer({ clientX: x, clientY: y });

attachGestures(canvas, {
  tap: (x, y) => {
    if (world.mission) return tacClick({ clientX: x, clientY: y }, world.mission);
    const c = cellAt(x, y);
    if (!c) return;
    const t = tool.value;
    if (t === 'inspect') inspectAt(c);
    else if (t === 'busStop') run({ type: 'placeBusStop', ...c });
    else if (t === 'expedition') sendExpedition(c);
    else if (roadKind(t)) {
      history.beginGroup(world);
      run({ type: 'buildRoad', ...c });
      history.endGroup();
      canUndo.value = history.canUndo;
    } else if (isRectTool(t)) {
      // Тап зоной/сносом - одна клетка
      const zone = ZONE_TOOLS[t];
      const res = zone ? run({ type: 'zone', rect: { x0: c.x, y0: c.y, x1: c.x, y1: c.y }, zone })
        : run({ type: 'bulldoze', rect: { x0: c.x, y0: c.y, x1: c.x, y1: c.y } });
      if (res.ok) hoverInfo.value = '';
      if (res.ok && res.cost) flash(`${zone ? `${ZONE_NAME[zone]}: размечено` : 'Снесено'} ${res.count} кл.${res.roads ? ` и проложена улица ${res.roads} кл.` : ''} за ${res.cost} ¢`);
    } else if (buildDef(t)) {
      placeBuilding(t, c);
    }
  },
  panStart: () => { panning = true; },
  panMove: (dx, dy) => rig.pan(dx, dy, window.innerHeight),
  panEnd: () => { panning = false; },
  buildStart: (x, y) => {
    if (world.mission) return;
    const c = cellAt(x, y);
    if (!c) return;
    const t = tool.value;
    if (t === 'busStop') run({ type: 'placeBusStop', ...c });
    else if (roadKind(t)) {
      roadStart = c;
    } else if (isRectTool(t)) dragStart = c;
    else if (buildDef(t)) placeBuilding(t, c);
    updatePreview(c);
  },
  buildMove: (x, y) => {
    if (world.mission) return;
    const c = cellAt(x, y);
    updatePreview(c);
    if (roadStart) roadCur = c;
  },
  buildEnd: (x, y) => {
    if (world.mission) return;
    const c = cellAt(x, y);
    if (dragStart && c) {
      const rect = { x0: dragStart.x, y0: dragStart.y, x1: c.x, y1: c.y };
      const zone = ZONE_TOOLS[tool.value];
      const res = zone ? run({ type: 'zone', rect, zone }) : run({ type: 'bulldoze', rect });
      if (res.ok) hoverInfo.value = '';
      if (res.ok && res.cost) flash(`${zone ? `${ZONE_NAME[zone]}: размечено` : 'Снесено'} ${res.count} кл.${res.roads ? ` и проложена улица ${res.roads} кл.` : ''} за ${res.cost} ¢`);
    }
    finishRoad(c);
    dragStart = null;
    updatePreview(c);
  },
  buildCancel: () => {
    // Второй палец: дорога ещё не построена - просто сбрасываем протяжку
    roadStart = null;
    roadCur = null;
    dragStart = null;
    view.setPreview([]);
  },
  zoom: (f, x, y) => rig.zoomBy(f, { x: (x / window.innerWidth) * 2 - 1, y: -(y / window.innerHeight) * 2 + 1 }),
  turn: (rad) => rig.turn(rad),
}, { isInspect: () => tool.value === 'inspect' && !world.mission });

const keys = new Set<string>();
/** Фокус в поле ввода - боевые горячие клавиши не перехватываем, чтобы не мешать печати. */
function isTyping(e: KeyboardEvent) {
  const el = e.target as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
}
window.addEventListener('keydown', (e) => {
  if (pickingMode) return;
  keys.add(e.code);
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
    e.preventDefault();
    undo();
    return;
  }
  if (e.code === 'Space') {
    e.preventDefault();
    if (!spaceHeld) { spaceHeld = true; spacePanned = false; }
    return;
  }
  if (world.mission) {
    const m = world.mission;
    if (e.code === 'Tab') {
      e.preventDefault();
      const alive = m.units.filter((u) => u.side === 'xcom' && u.hp > 0);
      const i = alive.findIndex((u) => u.id === selectedUnit.value);
      if (alive.length) selectUnit(alive[(i + 1) % alive.length].id);
    }
    if (e.code === 'Enter' && m.phase === 'turn') tac({ type: 'tacEndTurn' });
    if (m.phase === 'turn' && !isTyping(e)) {
      // R/O/C действуют только в бою: в городе R - это дорога
      const unit = selectedUnit.value;
      if (e.code === 'KeyR') { e.preventDefault(); tac({ type: 'tacReload', unit }); }
      if (e.code === 'KeyO') { e.preventDefault(); tac({ type: 'tacOverwatch', unit }); }
      if (e.code === 'KeyC') { e.preventDefault(); tac({ type: 'tacHunker', unit }); }
    }
  }
  if (e.code === 'KeyQ') rig.rotate(-1);
  if (e.code === 'KeyE') rig.rotate(1);
  if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') setSpeed(Number(e.code.slice(-1)));
  if (e.code === 'KeyR' && !world.mission) tool.value = 'road';
  if (e.code === 'KeyB') tool.value = 'bulldoze';
  if (e.code === 'KeyI' || e.code === 'Escape') {
    tool.value = 'inspect';
    dragStart = null;
    closeCityPanels();
    drawer.value = null;
    if (e.code === 'Escape') {
      commandOpen.value = false;
      selectedSquad.value = null;
      card.value = null;
    }
  }
});
window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
  if (e.code === 'Space' && spaceHeld) {
    // Короткое нажатие пробела без перетаскивания - пауза/продолжить
    if (!spacePanned) setSpeed(world.speed === 0 ? 1 : 0);
    spaceHeld = false;
  }
});

// --- События симуляции -> оповещения ---------------------------------------------------------
const ufoName = (id: string) => tr(UFO_BY_ID[id]?.nameKey ?? id);
const bandName = (kind: 'mutants' | 'aliens', capital = false) => {
  const s = kind === 'aliens' ? 'отряд пришельцев' : 'банда мутантов';
  return capital ? (kind === 'aliens' ? 'Пришельцы' : 'Мутанты') : s;
};
function announce(e: GameEvent) {
  switch (e.type) {
    case 'raidDetected': return raiseAlert(`⚠ Радар: к городу летит ${ufoName(e.ufo)}. Игра на паузе - готовь ПВО`);
    case 'raidArrived': return raiseAlert(`⚠ Над городом НЛО: ${ufoName(e.ufo)}! Построй радар, чтобы замечать их заранее`);
    case 'ufoDown': return raiseAlert(`✦ ${ufoName(e.ufo)} сбит и упал в городе! Отправь отряд к месту крушения`);
    case 'ufoLeft': return flash(`${ufoName(e.ufo)} ушёл. Ремонт - в мастерской`);
    case 'buildingDestroyed': return flash('НЛО разрушило здание');
    case 'homeOccupied': return raiseAlert(`⚠ Захвачен жилой дом [${e.x}, ${e.y}]! Отправь отряд против врага`);
    case 'homeFreed': return flash(`✓ Дом освобождён [${e.x}, ${e.y}]. Жители вернутся по городским правилам`);
    case 'recoveryStarted': return flash(`🚧 Начата расчистка завалов [${e.x}, ${e.y}]`);
    case 'recoveryCompleted': return flash(`✓ Завалы расчищены [${e.x}, ${e.y}]. Восстановлено зон: ${e.restoredZones}`);
    case 'researchDone': return raiseAlert(`🔬 Исследование завершено: ${techName(e.tech)}`);
    case 'crashExpired': return flash(`Пришельцы покинули место крушения (${ufoName(e.ufo)}) - трофеи потеряны`);
    case 'crashCleared': {
      const s = e.salvage;
      return raiseAlert(`Место крушения зачищено. Трофеи: ${s.money ?? 0} ¢, сплавы ${s.alloys ?? 0}, элерий ${s.elerium ?? 0}, фрагменты ${s.fragments ?? 0}${woundText(e)}${rankText()}`);
    }
    case 'bandSpotted': return flash(`На горизонте ${bandName(e.kind)}: ${e.count} - идут к городу`);
    case 'bandArrived': return raiseAlert(`⚠ ${bandName(e.kind, true)} в городе: ${e.count}! Громят дома, жители разбегаются. Игра на паузе - высылай отряд`);
    case 'bandCleared': {
      const s = e.salvage;
      const loot = [s.money ? `${s.money} ¢` : '', s.metal ? `металл ${s.metal}` : '', s.alloys ? `сплавы ${s.alloys}` : '', s.fragments ? `фрагменты ${s.fragments}` : ''].filter(Boolean).join(', ');
      return raiseAlert(`Банда разгромлена. Трофеи: ${loot}${woundText(e)}${rankText()}`);
    }
    case 'bandLeft': return flash(`${bandName(e.kind, true)} ушли из города`);
    case 'fightStarted': return;
    case 'fightLost':
      return raiseAlert(`Отряд разбит и эвакуирован: все ${e.down} в тяжёлом состоянии. ${e.target === 'band' ? 'Банда осталась и держит горожан в страхе, но дома больше не ломает' : 'Враги остались на месте'}${rankText()}`);
    case 'rankUp': {
      // Звания приходят вместе с итогом боя - дописываются в него, а не отдельной плашкой
      ranks.push(`${e.name} - ${SQUAD.ranks[e.rank].name}`);
      return;
    }
    case 'missionFailed':
      return raiseAlert(`${e.retreat ? 'Отряд отступил' : 'Отряд эвакуирован'}. Пришельцы остались у тарелки${woundText(e)}`);
    case 'soldierRecovered': return flash(`${e.name}: лечение окончено, снова в строю`);
    case 'weekReport': {
      const r = e.report;
      if (r.debtWeeks > 0) return raiseAlert(`⚠ Неделя ${r.week}: долг ${-world.money} ¢ больше предела ${r.debtWeeks} нед. подряд. Ещё ${(world.colony ? COLONY : ECONOMY).debt.weeks - r.debtWeeks} - и город банкрот`);
      return flash(`Неделя ${r.week} закрыта: ${r.net >= 0 ? '+' : ''}${r.net} ¢ - отчёт в панели бюджета`);
    }
    case 'eventResult': flash(e.text); return;
    case 'colonyNews': return; // новости рейса показаны вместе с грузом
    case 'bankrupt': return raiseAlert('Город обанкротился: долг больше предела слишком долго');
    case 'campaignPhase': return raiseAlert(`Новая фаза кампании: ${e.phase === 'invasion' ? 'Вторжение' : e.phase === 'counterattack' ? 'Контрнаступление' : 'Первый контакт'}`);
    case 'finalShipWarning': return raiseAlert(`⚠ Командный корабль готовит нападение! Ожидается к дню ${e.day}.`);
    case 'finalShipArrived': return raiseAlert('⚠ ФЛАГМАН ПРИШЕЛЬЦЕВ надвигается на колонию!');
    case 'campaignVictory': return raiseAlert('🏆 Победа! Командный корабль уничтожен, вторжение остановлено.');
    case 'campaignDefeat': return raiseAlert('Колония погибла. Кампания завершена.');
    case 'openingChoice': return flash(e.choice === 'recon'
      ? 'Разведка выбрана: найден архив, первая тревога придёт раньше'
      : 'Укрепление выбрано: +1500 ¢, +20 металла и помощь бункера в первом бою');
    case 'openingWreck': return raiseAlert('📡 Сигнал расшифрован: рядом с колонией найден повреждённый НЛО! Отправь броневик к месту падения.');
    case 'openingWarning': return raiseAlert(`⚠ Перехвачен сигнал приближающегося НЛО. Ожидаемый день: ${e.day}. Построй ПВО или укрепляй город.`);
    case 'openingRaid': return raiseAlert('⚠ Первый разведывательный налёт! НЛО приближается к городу.');
    case 'openingRaidFinished': return flash('Первый налёт завершён. Проверь повреждения и займись исследованиями.');
    case 'openingComplete': return raiseAlert('🎖 Первое испытание пройдено: война за колонию начинается!');
    case 'invasionWarning': return raiseAlert(e.kind
      ? `📡 Радар: операция «${INVASION_LABELS[e.kind]}» ожидается на день ${e.day}. Цель отмечена в панели кампании.`
      : `⚠ Неизвестный сигнал пришельцев. Возможная операция на день ${e.day}. Радар уточнит цель.`);
    case 'invasionSabotage': return raiseAlert(`⚡ Диверсия: ${INVASION_TARGETS[e.target]} отключена на ${e.days} дн. Обеспечь запас энергии и защиту.`);
    case 'invasionRestored': return flash(`🔧 Инфраструктура восстановлена в точке [${e.x}, ${e.y}]`);
    case 'invasionResult': return flash(`Операция «${INVASION_LABELS[e.kind]}»: ${e.result === 'repelled' ? 'НЛО сбит' : e.result === 'landed' ? 'высадка - отправь отряд' : 'НЛО отступил'}`);
    case 'squadFocus': return flash(e.enemy ? `Приказ: сосредоточить огонь — ${e.enemy}` : 'Приказ: свободный выбор целей');
    case 'squadRetreated': return raiseAlert(`Отряд отступил без трофеев. Ранены: ${e.wounded}, выбыли: ${e.down}. Броневик возвращается на базу.`);
    case 'militaryDoctrine': return raiseAlert(`Стратегия базы: ${e.doctrine === 'air' ? 'Воздушный щит' : e.doctrine === 'ground' ? 'Мобильные отряды' : 'Научный рывок'}.`);
    case 'militaryOrder': return flash('Мастерская приняла производственный заказ.');
    case 'militaryProduced': return raiseAlert(`Мастерская: изготовлено ${e.count} ед. (${({ scope: 'оптика', armor: 'броня', laser: 'лазерные комплекты', aaCharge: 'боеприпасы ПВО' })[e.item]}).`);
    case 'siteFound': return announceSite(e);
    case 'expeditionBack':
      return raiseAlert(`🎒 Экспедиция вернулась: находок ${e.found}${e.wounded ? `, ранены ${e.wounded} - сроки в панели "Отряд"` : ''}`);
    case 'bunkerUpgraded': return raiseAlert(`🛡 Бункер: готово "${UPGRADE_TEXT[e.id]?.name ?? e.id}"`);
    case 'convoyBack': return flash('Броневик вернулся в бункер');
    case 'convoyTurned': return flash('Цель исчезла - броневик поворачивает назад');
    case 'convoyArrived': return;
    case 'ufoLanded': return raiseAlert(`⚠ ${ufoName(e.ufo)} сел в городе! Десант громит дома вокруг - высылай отряд`);
    case 'nestCleared': {
      const s = e.salvage;
      return raiseAlert(`👾 Гнездо зачищено. Трофеи: ${s.money ?? 0} ¢, сплавы ${s.alloys ?? 0}, элерий ${s.elerium ?? 0}, фрагменты ${s.fragments ?? 0}${woundText(e)}${rankText()}`);
    }
  }
}

/** Находка в пустоши: что нашли и что это дало. */
function announceSite(e: Extract<GameEvent, { type: 'siteFound' }>) {
  const r = e.reward;
  const what = SITE_NAME[e.kind];
  switch (e.kind) {
    case 'cache': return raiseAlert(`📦 ${what}: ${r.money ? `${r.money} ¢` : `${r.metal} металла`}`);
    case 'archive': return raiseAlert(r.research ? `📜 ${what}: исследование "${techName(r.research)}" продвинулось на половину` : `📜 ${what}: следующее исследование начнётся с половины`);
    case 'survivors': return raiseAlert(r.soldier ? `🧑‍🤝‍🧑 ${what}: ${r.soldier} вступает в отряд` : `🧑‍🤝‍🧑 ${what}: мест в казарме нет, они отдали припасы - ${r.money} ¢`);
    default: return flash(`${SITE_ICON[e.kind]} Найдено: ${what}`);
  }
}

/** Бойцы, о тяжёлом ранении которых уже сказали в этом бою. */
const downShown = new Set<number>();
/** Тяжёлое ранение - всплывающим сообщением: на телефоне журнал боя скрыт. */
function announceDown(m: Mission | null) {
  if (!m) return downShown.clear();
  const fresh = m.units.filter((u) => u.side === 'xcom' && u.hp <= 0 && !downShown.has(u.id));
  if (!fresh.length) return;
  fresh.forEach((u) => downShown.add(u.id));
  flash(`✚ ${fresh.map((u) => u.name.replace(' (вы)', '')).join(', ')}: тяжёлое ранение, выбывает из боя`);
}

/** Новые звания за только что закончившийся бой. */
const ranks: string[] = [];
function rankText() {
  const out = ranks.length ? `. Новые звания: ${ranks.join(', ')}` : '';
  ranks.length = 0;
  return out;
}

function woundText(e: { wounded: number; down: number }) {
  if (!e.wounded && !e.down) return '';
  return `. На лечении: ранены ${e.wounded}, тяжело ${e.down} - сроки в панели "Отряд"`;
}

// --- Цикл: симуляция по реальному времени, отрисовка, автосохранение -------------------------
let prev = performance.now();
let tickAcc = 0;
let tacAcc = 0;
let hudRevision = -1;
let lastSave = performance.now();
let inMission = !!world.mission;
/** Тики игрового времени -> часы. */
const toHours = (ticks: number) => Math.max(0, Math.round((ticks * 24) / TICKS_PER_DAY));
window.addEventListener('beforeunload', () => { if (debugHour === null) save(true); });

let drawAcc = 0;
/** Когда игрок последний раз трогал мышь, экран или клавиши: под рукой кадр идёт плавно. */
let lastInput = performance.now();
for (const type of ['pointermove', 'pointerdown', 'wheel', 'keydown']) window.addEventListener(type, () => { lastInput = performance.now(); }, { passive: true, capture: true });

const spotPos = new THREE.Vector3();
function frame(now: number) {
  // Ограничение кадров: рисуем и считаем не чаще, чем допускает темп (drawHz).
  // Пропущенные кадры ничего не делают - GPU и процессор отдыхают, а накопившееся
  // время не теряется: паузу игры оно ожидает в аккумуляторах ниже.
  requestAnimationFrame(frame);
  const sinceLast = (now - prev) / 1000, rawDt = Math.min(sinceLast, 0.1);
  prev = now;
  drawAcc += rawDt;
  // Зажатая клавиша камеры - тоже ввод
  if (keys.size) lastInput = now;
  if (!frameDue(drawAcc, drawHz(world.speed, !!world.mission, (now - lastInput) / 1000, quality.targetFps))) return;
  const dt = Math.min(drawAcc, 0.1);
  drawAcc = 0;
  const frameStart = performance.now();
  // Ночной бой идёт в своём темпе при любой скорости города, пауза останавливает и его
  tickAcc += dt * TICK_HZ * (world.colony?.battle ? Math.min(1, world.speed) : SPEED_FACTOR[world.speed]);
  const ticks = Math.min(Math.floor(tickAcc), 400);
  tickAcc -= ticks;
  if (ticks > 0 && step(world, ticks) > 0 && world.civic) {
    history.clear();
    canUndo.value = false;
  }
  if (world.mission) {
    // Разведка идёт в реальном времени, даже когда город на паузе
    tacAcc += dt * TICK_HZ;
    while (tacAcc >= 1) {
      tacAcc -= 1;
      tacticalTick(world);
    }
  }
  if (world.events.length) {
    // Налёт меняет мир не через игрока - старые шаги отмены больше не применимы
    if (world.events.some((e) => e.type !== 'researchDone' && e.type !== 'soldierRecovered')) {
      history.clear();
      canUndo.value = false;
    }
    // Обрабатываем события атомарно: запись в сохраняемый журнал, звуковая реакция и уведомление.
    // snapshot предотвращает пропуск сообщений, если обработчик породил новые события.
    const events = world.events.splice(0);
    for (const event of events) {
      journalEvent(world, event);
      playBattleCue(event.type);
      announce(event);
    }
  }

  const panStep = 600 * dt;
  if (keys.has('KeyW') || keys.has('ArrowUp')) rig.pan(0, panStep, window.innerHeight);
  if (keys.has('KeyS') || keys.has('ArrowDown')) rig.pan(0, -panStep, window.innerHeight);
  if (keys.has('KeyA') || keys.has('ArrowLeft')) rig.pan(panStep, 0, window.innerHeight);
  if (keys.has('KeyD') || keys.has('ArrowRight')) rig.pan(-panStep, 0, window.innerHeight);
  // Сдвиг краями экрана: мышь у края карты (не над панелями) и окно в фокусе
  if (hoverAt && !panning && !orbiting && document.hasFocus()) {
    const m = EDGE_PX, w = window.innerWidth, h = window.innerHeight;
    if (hoverAt.x < m) rig.pan(panStep, 0, h);
    else if (hoverAt.x > w - m) rig.pan(-panStep, 0, h);
    if (hoverAt.y < m) rig.pan(0, panStep, h);
    else if (hoverAt.y > h - m) rig.pan(0, -panStep, h);
  }
  watchBattle();
  rig.update(dt);

  // Эффекты будут очищены рендером; до этого озвучиваем только важный тип с ограничением частоты.
  playBattleEffects(world.fx);
  watchMoon(world);
  if (selectedSquad.value !== null && (world.colony?.offer || world.colony?.battle || !world.colony?.squads.some((s) => s.id === selectedSquad.value && !s.march))) selectedSquad.value = null;
  view.selectedSquad = selectedSquad.value;
  view.render(rig.camera, dt);
  const spot = world.colony?.battle ? hud.value?.colony?.battle?.spot : null;
  if (spot) {
    spotPos.set(spot.x, 0.3, spot.z).project(rig.camera);
    const x = Math.round((spotPos.x + 1) * window.innerWidth / 2), y = Math.round((1 - spotPos.y) * window.innerHeight / 2);
    if (coachSpot.value?.x !== x || coachSpot.value?.y !== y) coachSpot.value = { x, y };
  } else if (coachSpot.value) coachSpot.value = null;
  // В шапке - время суток словом: смена дня и ночи только картинка, часы бы спорили с датой
  const time = PHASE_NAME[phaseAt(view.cycle.hour)];
  if (clock.value !== time) clock.value = time;
  if (world.colony) {
    const total = COLONY.daysPerFlight * TICKS_PER_DAY;
    const passed = ((world.day - 1) % COLONY.daysPerFlight) * TICKS_PER_DAY + (world.tick % TICKS_PER_DAY);
    // Шаг в 0.5%: полоса идёт плавно, а панель не перерисовывается каждый кадр
    const left = world.colony.offer ? 0 : Math.round((1 - passed / total) * 200) / 200;
    if (flightLeft.value !== left) flightLeft.value = left;
  }
  // Бой начался (броневик доехал) - камера на место боя
  if (world.mission && !inMission) enterMission();
  inMission = !!world.mission;
  if (hudRevision !== world.revision) {
    hudRevision = world.revision;
    const awaySet = awaySoldiers(world);
    const u = world.raid?.ufo;
    hud.value = {
      civic: world.civic ? { unhoused: world.civic.unhoused, incomeLoss: world.civic.incomeLoss } : null,
      colony: colonyView(world),
      journal: world.journal.map((entry) => ({ ...entry })),
      campaign: world.campaign ? { ...world.campaign, opening: world.campaign.opening ? { ...world.campaign.opening } : null,
        invasion: { ...world.campaign.invasion, pending: world.campaign.invasion.pending ? { ...world.campaign.invasion.pending } : null,
          outages: world.campaign.invasion.outages.map((o) => ({ ...o })) } } : null,
      military: world.military ? { ...world.military, stock: { ...world.military.stock }, job: world.military.job ? { ...world.military.job } : null } : null,
      militaryWorkshops: militaryWorkshops(world),
      money: world.money, food: world.food, day: world.day, speed: world.speed, hungerDays: world.hungerDays,
      stats: { ...world.stats, demand: { ...world.stats.demand } },
      resources: { ...world.resources },
      research: { ...world.research, done: [...world.research.done] },
      raid: u && world.raid ? { ufo: u.def, operation: world.raid.operation, militaryAA: world.raid.militaryAA, hp: u.hp, maxHp: u.maxHp, phase: u.phase, detected: world.raid.detected } : null,
      crash: world.crash ? { ...world.crash } : null,
      nextRaidDay: world.nextRaidDay,
      summary: summarize(),
      transit: { ...world.transit, depots: [...world.transit.depots], stops: world.transit.stops.map((s) => ({ ...s })), buses: world.transit.buses.map((b) => ({ ...b, route: [...b.route] })) },
      depotReady: depotReady(world),
      squad: world.soldiers.map((s) => {
        const hp = soldierHp(s);
        const away = world.convoy?.soldiers.includes(s.id) ? 'convoy' as const : awaySet.has(s.id) ? 'expedition' as const : null;
        return { id: s.id, name: s.name, hp, maxHp: SQUAD.soldier.hp, days: daysToHeal(world, s), down: hp === 0, personal: s.id === PERSONAL_ID, away, rank: rankOf(s), xp: s.xp, role: s.role, kit: s.kit };
      }),
      squadStance: world.squadStance,
      budget: { ...world.budget, income: { ...world.budget.income }, expense: { ...world.budget.expense } },
      over: world.over,
      bunker: world.bunker ? { upgrades: [...world.bunker.upgrades], work: world.bunker.work ? { ...world.bunker.work } : null, roster: rosterCap(world) } : null,
      garage: hasGarage(world),
      convoy: world.convoy ? {
        phase: world.convoy.phase, hours: toHours(convoyEta(world, world.convoy)),
        target: world.convoy.target.site === BAND_TARGET ? 'band' : world.convoy.target.site >= 0 ? 'nest' : 'crash',
      } : null,
      band: world.band ? {
        kind: world.band.kind, count: world.band.members.length, arrived: world.band.arrived, terror: world.band.terror,
        days: world.band.arrived ? Math.max(0, world.band.leaveDay - world.day) : 0,
      } : null,
      fight: world.fight ? {
        target: world.fight.target, stance: world.fight.stance, focusTarget: world.fight.focusTarget,
        squad: world.fight.squad.map((x) => ({ name: world.soldiers.find((s) => s.id === x.soldier)?.name ?? '', hp: Math.max(0, x.hp), maxHp: x.maxHp })),
        enemies: world.fight.enemies.map((x) => ({ name: tr(ALIEN_BY_ID[x.kind!]?.nameKey ?? x.kind!), hp: Math.max(0, x.hp), maxHp: x.maxHp })),
      } : null,
      odds: { crash: world.crash ? odds('crash') : null, band: world.band ? odds('band') : null },
      expeditions: world.expeditions.map((x) => ({
        id: x.id, soldiers: x.soldiers.length, phase: x.phase,
        hours: toHours(((x.path.length - 1 - x.seg) * x.ticks - x.acc) + (x.phase === 'out' ? (x.path.length - 1) * x.ticks : 0)),
      })),
      archives: world.research.archives,
    };
    // Карточка открытой клетки живая: прогресс стройки, снос, рост
    const open = card.value;
    if (open) card.value = describe(open);
    const m = world.mission;
    announceDown(m);
    combat.value = m ? {
      ufo: m.ufo, phase: m.phase, turn: m.turn, result: m.result, log: [...m.log],
      units: m.units.map((u) => ({
        id: u.id, name: u.name, side: u.side, hp: u.hp, maxHp: u.maxHp, ap: u.ap, personal: !!u.personal,
        ammo: u.ammo, mag: magOf(u), cover: coverAgainstNearest(m, u), adjacentCover: hasAdjacentCover(m, u),
        overwatch: u.overwatch, hunkered: u.hunkered,
      })),
      aliensSeen: m.units.filter((u) => u.side === 'alien' && view.tactical.vis[u.y * m.w + u.x]).length,
    } : null;
  }
  // Автосохранение выключено в режиме отладочного часа, чтобы не затирать сохранение
  if (debugHour === null && now - lastSave > 30000) {
    lastSave = now;
    save(true);
  }
  // Плашка замеров (?fps): рисуются только отрисованные кадры - пропущенные в статистику не идут.
  // Разрешение меняется только при смене ступени: resize() пересоздаёт буферы кадра
  const work = (performance.now() - frameStart) / 1000;
  if (fixedScale === null && scaler.update(sinceLast, work)) resize();
  if (showStats) recordFrame(dt, work, fixedScale ?? scaler.scale, view.renderer.getPixelRatio());
}
if (world.mission) enterMission(); // бой продолжается после перезагрузки страницы
else focusStart();
startupStatus.remove();
requestAnimationFrame(frame);
