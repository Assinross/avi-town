import { BUILDINGS, COLONY, ECONOMY, SQUAD, TACTICS, TECHS, t, techDesc, techName, UFO_BY_ID, WASTELAND, type BuildingDef, type Cost } from '@avi/data';
import { buildDaysOf, DAYS_PER_WEEK, INVASION_LABELS, PRICES, ZONE_BUILD_DAYS, type MilitaryDoctrine, type MilitaryRecipe, type SoldierKit, type SoldierRole, type SquadStance } from '@avi/sim';
import { TransitPanel } from './TransitPanel';
import { BattleHud } from './BattleUi';
import { battleAudioEnabled, toggleBattleAudio } from './battleAudio';
import { Coach, coachOn, restartCoach, setCoach } from './Coach';
import { ColonyEvent, ColonyHand, ColonyOffer, ColonyOver, ColonyPanel, openLandMap, type ColonyActions } from './ColonyUi';
import { MilitaryPanel } from './MilitaryPanel';
import { CommandCenter, openCommandCenter } from './CommandCenter';
import { CampaignGameOver, CampaignPanel } from './CampaignUi';
import type { TransitCommand } from '@avi/sim';
import { transitOpen } from './store';
import { signal } from '@preact/signals';
import { currentQualityId, saveQuality, touchMode, type QualityId } from '../platform/device';
import { budgetOpen, bunkerOpen, canUndo, card, cardArt, cityPanels, closeCityPanels, clock, combat, commandOpen, drawer, flash, hoverInfo, hud, notes, openCityPanel, overlay, researchOpen, scoutCount, selectedUnit, settingsOpen, squadOpen, statsOpen, tool, type CombatState, type CombatUnit, type HudState, type SquadMember, type Tool } from './store';

export interface HudActions {
  transit: (cmd: TransitCommand) => void;
  colony: ColonyActions['colony'];
  focusSector: ColonyActions['focusSector'];
  openingChoice: (choice: 'recon' | 'fortify') => void;
  setSoldierRole: (id: number, role: SoldierRole) => void;
  equipSoldier: (id: number, kit: SoldierKit) => void;
  setSquadStance: (stance: SquadStance) => void;
  setMilitaryDoctrine: (doctrine: MilitaryDoctrine) => void;
  militaryOrder: (recipe: MilitaryRecipe) => void;
  focusFire: (enemy: number) => void;
  retreatSquad: () => void;
  focusInvasion: (target: number) => void;
  focusPoint: (x: number, y: number) => void;
  focusStop: (id: number) => void;
  rotate: (step: number) => void;
  setSpeed: (speed: number) => void;
  setTax: (rate: number) => void;
  /** Выбор графики в настройках. */
  setQuality: (id: QualityId) => void;
  undo: () => void;
  save: () => boolean;
  newGame: () => void;
  research: (tech: string) => void;
  assault: () => void;
  assaultBand: () => void;
  focusCrash: () => void;
  focusBand: () => void;
  endTurn: () => void;
  retreat: () => void;
  reload: () => void;
  overwatch: () => void;
  hunker: () => void;
  finishMission: () => void;
  selectUnit: (id: number) => void;
  hire: () => void;
  dismiss: (id: number) => void;
  demolish: (x: number, y: number) => void;
  upgradeBunker: (id: string) => void;
  upgradeRecoveryOffice: (x: number, y: number) => void;
  upgradeService: (x: number, y: number) => void;
  assaultSite: (id: number) => void;
  /** Выбрать цель экспедиции на карте. */
  pickExpedition: () => void;
  focusBunker: () => void;
}

interface ToolDef { id: Tool; label: string; icon: string; price?: string; hint: string; def?: BuildingDef; info?: string }
interface Group { id: string; label: string; icon: string; tip?: string; tools: ToolDef[] }

const ICON: Record<string, string> = {
  bus_depot: '🚌', recovery_office: '🚧', plant: '🏭', pump: '💧', mine: '⛏', lab: '🔬', lab2: '🔬', lab3: '🔬', workshop: '🔧', radar: '📡', clinic: '🏥', school: '🏫',
  aa_avalanche: '🚀', aa_phoenix: '🚀', aa_laser: '🔆', aa_plasma: '🟢', aa_fusion: '💥', outpost: '🚙',
};

/** Улучшения бункера: название, значок и что дают - строкой для панели. */
export const UPGRADE_TEXT: Record<string, { name: string; icon: string; what: string }> = {
  barracks2: { name: 'Казарма II', icon: '🛏', what: '+3 места в отряде' },
  barracks3: { name: 'Казарма III', icon: '🛏', what: 'ещё +3 места в отряде' },
  medbay: { name: 'Медблок', icon: '✚', what: 'бойцы лечатся быстрее (вместе с лазаретом)' },
  garage: { name: 'Гараж: броневик II', icon: '🚙', what: 'броневик быстрее по дорогам и вдвое быстрее по бездорожью' },
  command: { name: 'Командный пункт', icon: '📡', what: 'радар в бункере: налёт виден заранее; круг разведки шире' },
  shelter: { name: 'Убежище', icon: '🛡', what: 'жители рядом прячутся: половина попаданий по домам в 8 клетках не вредит' },
  armory: { name: 'Оружейная', icon: '🔫', what: 'бойцы метче (+10) и бьют сильнее (+1)' },
};
/** Легенда цветов слоёв грязи и услуг: подсказка кнопки и сообщение при включении (на телефоне подсказок нет). */
const LAYER_LEGEND = {
  pollution: 'Грязь: оранжевый - загрязнено (жильё до 1 ур., ферма - половина еды), фиолетовый - заражено навсегда, жёлтый - источник',
  services: 'Услуги: голубой - школа, розовый - лазарет, зелёный - оба (жильё до 3 ур.), красный - жильё без услуг',
};

function toggleLayer(mode: keyof typeof LAYER_LEGEND) {
  overlay.value = overlay.value === mode ? 'none' : mode;
  if (overlay.value === mode) flash(LAYER_LEGEND[mode]);
}

const TERRAIN_NAME: Record<string, string> = { rock: 'камни', contaminated: 'заражённая земля', soil: 'плодородная земля', wasteland: 'пустошь' };

const RES_LABEL: Record<string, string> = { money: '¢', metal: 'мет.', alloys: 'сплав.', elerium: 'элер.', fragments: 'фрагм.' };

function costText(c: Cost): string {
  return Object.entries(c).map(([k, v]) => (k === 'money' ? `${v} ¢` : `${v} ${RES_LABEL[k]}`)).join(' + ');
}

function buildingTool(b: BuildingDef): ToolDef {
  return { id: `b:${b.id}`, get label() { return t(b.nameKey); }, icon: ICON[b.id] ?? '🏗', price: costText(b.cost), get hint() { return t(b.hint); }, def: b };
}

// Бункер ставит генератор карты - в меню стройки его нет
const byCategory = (cats: string[]) => BUILDINGS.filter((b) => cats.includes(b.category) && !b.service && !b.fixed).map(buildingTool);
const zoneTime = `Стройка ${ZONE_BUILD_DAYS[1]}-${ZONE_BUILD_DAYS[3]} дн. на уровень`;

const GROUPS: Group[] = [
  { id: 'inspect', label: 'Осмотр', icon: '🔍', tools: [{ id: 'inspect', label: 'Осмотр', icon: '🔍', hint: 'Щелчок по клетке - карточка' }] },
  { id: 'road', label: 'Дороги', icon: '🛣', tools: [
    { id: 'road', label: 'Дорога', icon: '🛣', price: `${PRICES.road} ¢`, hint: 'Тяни по земле. Дороги несут ток и воду' },
  ] },
  {
    id: 'zones', label: 'Зоны', icon: '🏘', tip: 'Разметь землю под жильё, торговлю, промзону или фермы - дома построятся сами', tools: [
      { id: 'zoneR', label: 'Жильё', icon: '🏠', price: `${PRICES.zone} ¢/кл`, info: 'Люди и налоги. Нужны ток, вода, еда', hint: 'Тяни прямоугольник. Дом встаёт у дороги, его участок растёт вглубь квартала' },
      { id: 'zoneC', label: 'Торговля', icon: '🏪', price: `${PRICES.zone} ¢/кл`, info: 'Работа и налоги. Ставь возле домов', hint: 'Рабочие места и налоги, нужны жители. Магазины у дороги, рядом парковки' },
      { id: 'zoneI', label: 'Промзона', icon: '🏗', price: `${PRICES.zone} ¢/кл`, info: 'Много работы, на камнях - металл. Грязнит жильё рядом', hint: 'На камнях и заражённой земле добывает металл; загрязняет жильё' },
      { id: 'zoneA', label: 'Фермы', icon: '🌾', price: `${PRICES.zone} ¢/кл`, info: 'Еда для жителей', hint: 'Еда. Лучше всего на плодородной земле' },
    ],
  },
  { id: 'infra', label: 'Ток, вода, шахты', icon: '⚡', tip: 'Станции отдают ток и воду в сеть дорог; шахты добывают металл', tools: byCategory(['utility', 'industry']) },
  { id: 'transit', label: 'Транспорт', icon: '🚌', tools: [buildingTool(BUILDINGS.find((b) => b.id === 'bus_depot')!), { id: 'busStop', label: 'Остановка', icon: '🚏', hint: 'Клик по прямому участку дороги. Нужна свободная остановка из комплекта депо или купленная отдельно' }] },
  { id: 'services', label: 'Услуги', icon: '🏫', tip: 'Школа и лазарет помогают жителям, управление восстановления расчищает завалы после налётов', tools: BUILDINGS.filter((b) => b.service || b.id === 'recovery_office').map(buildingTool) },
  { id: 'xcom', label: 'XCOM', icon: '🛸', tip: 'Лаборатория, мастерская и радар - исследования, ремонт и раннее обнаружение НЛО', tools: byCategory(['xcom']) },
  { id: 'defense', label: 'ПВО', icon: '🎯', tip: 'Зенитные установки сбивают НЛО в своём радиусе', tools: byCategory(['defense']) },
  { id: 'bulldoze', label: 'Снос', icon: '🚧', tools: [{ id: 'bulldoze', label: 'Снос', icon: '🚧', hint: `Тяни рамку - снесёт всё внутри. Недостроенное вернёт ${PRICES.siteRefund}% цены` }] },
];

/** Почему здание сейчас не поставить: блокирующая причина (серая карточка) или null. */
function lockReason(d: BuildingDef, h: HudState): string | null {
  if (d.requires && !h.research.done.includes(d.requires)) return `Нужно исследование: ${techName(d.requires)}`;
  return null;
}

function shortage(d: BuildingDef, h: HudState): string | null {
  const miss = (Object.entries(d.cost) as [string, number][]).filter(([k, v]) => (k === 'money' ? h.money : h.resources[k as keyof HudState['resources']]) < v);
  return miss.length ? `Не хватает: ${miss.map(([k]) => (k === 'money' ? 'денег' : RES_LABEL[k])).join(', ')}` : null;
}

const groupOf = (tl: Tool) => GROUPS.find((g) => g.tools.some((x) => x.id === tl)) ?? GROUPS[0];

function fmt(n: number) {
  return n.toLocaleString('ru-RU');
}

function signed(n: number) {
  return (n >= 0 ? '+' : '') + fmt(n);
}

function Demand() {
  const h = hud.value;
  if (!h) return null;
  const items: [string, number, string, string][] = [
    ['Ж', h.stats.demand.R, '#7ec850', 'Жильё - растёт, когда рабочих мест больше, чем жителей'],
    ['Т', h.stats.demand.C, '#4fc3ff', 'Торговля - магазинам нужны покупатели-жители'],
    ['П', h.stats.demand.I, '#ffd66b', 'Промзона - рабочие места; на камнях и заражённой земле даёт металл'],
    ['Ф', h.stats.demand.A, '#c9a46a', 'Фермы - еда для жителей'],
  ];
  return (
    <div class="demand">
      {items.map(([k, v, c, what]) => (
        <div class="dcol" title={`Спрос ${k}: ${signed(v)}. ${what}. Выше черты - зона строится, ниже - пустеет`}>
          <div class="dbar"><div class={v >= 0 ? 'up' : 'down'} style={{ height: `${Math.abs(v) / 2}%`, background: c }} /></div>
          <span>{k}</span>
        </div>
      ))}
    </div>
  );
}

const MOOD_WHY: Record<string, string> = {
  hunger: 'голод', dry: 'домам не хватает воды', dark: 'домам не хватает тока', tax: 'налог', jobless: 'людям не хватает работы',
  dirt: 'промзона рядом с жильём', services: 'школа и лазарет рядом', land: 'земля, законы и события',
};
/** Довольство с причинами: сначала самая большая беда. */
function moodText(s: HudState['stats']): string {
  const why = [...(s.mood ?? [])].filter(([k]) => MOOD_WHY[k]).sort((a, b) => a[1] - b[1]).map(([k, v]) => `${MOOD_WHY[k]} ${signed(v)}`);
  return `Довольство: обычно ${ECONOMY.happiness.base}%. ${why.length ? `Сейчас: ${why.join(', ')}.` : 'Сейчас ничего не мешает.'} Чем выше, тем охотнее приезжают люди`;
}

function TopBar({ actions }: { actions: HudActions }) {
  const h = hud.value;
  if (!h) return null;
  const s = h.stats;
  const r = h.resources;
  const net = (s.incomeDay - s.upkeepDay) * DAYS_PER_WEEK;
  const week = Math.floor((h.day - 1) / DAYS_PER_WEEK) + 1;
  const dayOfWeek = ((h.day - 1) % DAYS_PER_WEEK) + 1;
  const foodNet = s.foodProd - s.foodUse;
  const tech = h.research.current ? TECHS.find((x) => x.id === h.research.current) : null;
  return (
    <div class="panel top">
      <div class="top-row">
        <span class="brand">Avi Town</span>
        <button class={`res money ${h.money < 0 ? 'alert' : ''} ${budgetOpen.value ? 'active' : ''}`} onClick={() => toggleTopPanel('budget')} title="Казна и прогноз за неделю: налоги и содержание переходят в казну в первый день новой недели. Нажми - бюджет и ставка налога">¢ {fmt(h.money)} <em class={net >= 0 ? 'pos' : 'neg'}>{signed(net)}</em></button>
        <span class="res" title="Жители / рабочие места">👥 {fmt(s.population)} <em>{fmt(s.jobs)} раб.</em></span>
        <span class={`res ${h.hungerDays > 0 ? 'alert' : ''}`} title="Еда: запас и баланс в день">🌾 {fmt(h.food)} <em class={foodNet >= 0 ? 'pos' : 'neg'}>{signed(foodNet)}</em></span>
        <span class="res" title={h.civic
          ? 'Довольство зависит от воды, света, работы, загрязнения, услуг и налогов. Низкое довольство замедляет заселение и снижает доход.'
          : h.colony ? moodText(s) : `Довольство: падает от голода, нехватки воды и тока, налога выше ${ECONOMY.tax.default}%, безработицы и грязи; растёт от школ и лазаретов. От ${ECONOMY.happiness.level3}% дома рядом со школой и лазаретом растут до 3 уровня`}>♥ {s.happiness}%</span>
        {!!h.civic?.unhoused && <span class="res alert" title="Жители без жилья">⛺ {fmt(h.civic.unhoused)}</span>}
        <span class={`res ${s.powerUsed >= s.powerCap && s.powerCap > 0 ? 'alert' : ''}`} title="Ток: занято / мощность">⚡ {fmt(s.powerUsed)}/{fmt(s.powerCap)}</span>
        <span class="res" title="Вода: занято / мощность">💧 {fmt(s.waterUsed)}/{fmt(s.waterCap)}</span>
        <span class="res" title="Металл и прирост в день">⛏ {fmt(r.metal)} <em class="pos">{signed(s.metalPerDay)}</em></span>
        {!h.civic && (r.alloys > 0 || r.elerium > 0 || r.fragments > 0) && (
          <span class="res xcom" title="Трофеи пришельцев: сплавы, элерий, фрагменты оружия">◆ {r.alloys} · ✦ {r.elerium} · ✱ {r.fragments}</span>
        )}
        <span class="date">Неделя {week}, день {dayOfWeek} из {DAYS_PER_WEEK} · {clock.value}</span>
        <div class="speed">
          {['❚❚', '▶', '▶▶', '▶▶▶'].map((label, i) => (
            <button class={h.speed === i ? 'active' : ''} onClick={() => actions.setSpeed(i)} title={i ? `Скорость ${i} (клавиша ${i})` : 'Пауза (пробел)'}>{label}</button>
          ))}
        </div>
      </div>
      <div class="menu-wrap mobile-speed" onPointerEnter={(e) => { if (e.pointerType === 'mouse') speedOpen.value = true; }}>
        <button class="active" aria-label="Скорость игры" aria-expanded={speedOpen.value} onClick={() => (speedOpen.value = true)}>{['❚❚', '×1', '×2', '×4'][h.speed]} ▾</button>
        {speedOpen.value && <div class="panel menu speed-options">
          {['Пауза', 'Скорость ×1', 'Скорость ×2', 'Скорость ×4'].map((label, speed) => <button key={speed} class={h.speed === speed ? 'active' : ''} aria-pressed={h.speed === speed} onClick={() => { actions.setSpeed(speed); speedOpen.value = false; }}>{label}{h.speed === speed ? ' ✓' : ''}</button>)}
        </div>}
      </div>
      <div class="menu-wrap">
        <button class={menuOpen.value ? 'active' : ''} onClick={() => (menuOpen.value = !menuOpen.value)} title="Меню игры">☰</button>
        {menuOpen.value && (
          <div class="panel menu">
            {!h.civic && !h.colony && <>
            <button onClick={() => { openCommandCenter(); menuOpen.value = false; }} title="Штаб, угрозы, оперативный журнал и звуки">🛰 Командный центр</button>
            <button class={researchOpen.value ? 'active' : ''} onClick={toggleResearch} title="Исследования XCOM">
              🔬 Исследования{tech ? ` · ${Math.floor((h.research.progress * 100) / tech.cost)}%` : ''}
            </button>
            <button class={squadOpen.value ? 'active' : ''} onClick={toggleSquad} title="Бойцы XCOM: кто готов к бою, кто лечится и сколько ещё">
              🪖 Отряд {h.squad.filter((x) => x.days === 0 && !x.away).length}/{h.squad.length}
            </button>
            {h.bunker && (
              <button class={bunkerOpen.value ? 'active' : ''} onClick={toggleBunker} title="Бункер: улучшения, броневик отряда и экспедиции в пустошь">
                🛡 Бункер{h.bunker.work ? ' 🏗' : ''}{h.expeditions.length ? ` · 🎒${h.expeditions.length}` : ''}{h.convoy ? ' · 🚙' : ''}
              </button>
            )}
            </>}
            {!h.colony && <button onClick={toggleTransit}>🚌 Автобусное депо</button>}
            <button class={statsOpen.value ? 'active' : ''} onClick={() => toggleTopPanel('stats')} title="Статистика города и спрос на зоны">📊 Город</button>
            <button class={settingsOpen.value ? 'active' : ''} onClick={() => toggleTopPanel('settings')} title="Настройки: качество графики">⚙ Настройки</button>
            <span class="menu-sep" />
            <button onClick={() => { actions.save(); menuOpen.value = false; }} title="Сохраняется и само раз в 30 секунд">Сохранить</button>
            <button onClick={() => { menuOpen.value = false; actions.newGame(); }}>Новая игра</button>
            <button onClick={() => checkUpdate(actions)} disabled={updateState.value === 'checking'} title="Скачать последнюю версию игры; город сохранится перед перезагрузкой">{UPDATE_LABEL[updateState.value]}</button>
          </div>
        )}
      </div>
    </div>
  );
}

/** На Луне улица к разметке прокладывается сама - подсказки короче, чем в мирном городе. */
const MOON_HINT: Partial<Record<Tool, string>> = {
  zoneR: 'Тяни прямоугольник. Улица проложится сама, она видна жёлтым',
  zoneC: 'Тяни прямоугольник возле домов: магазинам нужны покупатели',
  zoneI: 'Тяни прямоугольник подальше от жилья. На камнях добывает металл',
  zoneA: 'Тяни прямоугольник. Больше всего еды на богатом грунте - это бурые пятна',
};
const ZONE_KEY: Record<string, 'R' | 'C' | 'I' | 'A'> = { zoneR: 'R', zoneC: 'C', zoneI: 'I', zoneA: 'A' };

function ToolCard({ x, h }: { x: ToolDef; h: HudState }) {
  const d = x.def;
  const locked = d ? lockReason(d, h) : null;
  const lack = d && !locked ? shortage(d, h) : null;
  // В колонии на кнопке - снимок того, что построится
  const art = h.colony && !locked ? cardArt.value[d ? d.id : x.id] : undefined;
  // Чего сейчас не хватает городу: видно до выбора зоны
  const wanted = x.id in ZONE_KEY && h.stats.demand[ZONE_KEY[x.id]] > 0;
  const pick = () => {
    tool.value = x.id;
    drawer.value = null;
  };
  return (
    <button class={`bcard ${tool.value === x.id ? 'active' : ''} ${locked ? 'locked' : ''}`} disabled={!!locked} onClick={pick} title={locked ? undefined : x.id in ZONE_KEY ? `${(h.colony && MOON_HINT[x.id]) || x.hint}. ${zoneTime}` : x.hint}>
      {art ? <img class="cart" src={art} alt="" draggable={false} /> : <span class="bicon">{locked ? '🔒' : x.icon}</span>}
      {wanted && <em class="wanted">нужно сейчас</em>}
      {locked ? (
        // Неизученное: характеристики скрыты до исследования
        <>
          <b>???</b>
          <small>? ¢ · ? ¢/день · ? дн.</small>
          <small class="why">{locked}</small>
        </>
      ) : <ToolCardBody x={x} lack={lack} />}
    </button>
  );
}

function ToolCardBody({ x, lack }: { x: ToolDef; lack: string | null }) {
  const d = x.def;
  return (
    <>
      <b>{x.label}</b>
      {x.price && <small class={lack ? 'neg' : 'price'}>{x.price}</small>}
      {d && <small>{d.upkeep} ¢/день · {buildDaysOf({ colony: hud.value?.colony ?? null }, d)} дн. · {d.size}x{d.size}</small>}
      {x.info && <small>{x.info}</small>}
      {d?.terrain && <small>только: {d.terrain.map((k) => TERRAIN_NAME[k] ?? k).join(', ')}</small>}
      {lack && <small class="why">{lack}</small>}
    </>
  );
}

/** Выпадающее меню шапки (Сохранить и Новая игра переехали сюда из тулбара). */
const menuOpen = signal(false);
const speedOpen = signal(false);
/** Список слоёв карты в нижней панели: открывается наведением мыши или тапом. */
const layersOpen = signal(false);
// Выпадающие меню закрываются по клику мимо и по Esc
document.addEventListener('pointerdown', (e) => {
  const el = e.target as Element;
  if (!el.closest?.('.menu-wrap')) menuOpen.value = false;
  if (!el.closest?.('.mobile-speed')) speedOpen.value = false;
  if (!el.closest?.('.layers-wrap')) layersOpen.value = false;
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || (!menuOpen.value && !layersOpen.value && !speedOpen.value)) return;
  menuOpen.value = false;
  speedOpen.value = false;
  layersOpen.value = false;
  // Меню было открыто - Esc закрывает только его, инструмент не сбрасываем
  e.stopPropagation();
});

/** Проверка обновления: у сборки Vite имя главного скрипта меняется с каждой версией. */
type UpdateState = 'idle' | 'checking' | 'latest' | 'error' | 'saveFailed';
const UPDATE_LABEL: Record<UpdateState, string> = {
  idle: 'Проверить обновление',
  checking: 'Проверяю...',
  latest: 'Последняя версия ✓',
  error: 'Нет связи, ещё раз',
  saveFailed: 'Город не сохранён, повторить',
};
const updateState = signal<UpdateState>('idle');
async function checkUpdate(actions: HudActions) {
  updateState.value = 'checking';
  try {
    // cache: 'reload' - мимо кэша браузера и заодно кладёт свежий index.html в кэш для перезагрузки
    const response = await fetch(location.href.split('#')[0], { cache: 'reload' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const html = await response.text();
    const fresh = new DOMParser().parseFromString(html, 'text/html').querySelector('script[type="module"][src]')?.getAttribute('src');
    const current = document.querySelector('script[type="module"][src]')?.getAttribute('src');
    if (!fresh || !current) throw new Error('Не найден скрипт игры');
    if (fresh === current) {
      updateState.value = 'latest';
    } else if (actions.save()) {
      location.reload();
      return;
    } else {
      updateState.value = 'saveFailed';
    }
  } catch {
    updateState.value = 'error';
  }
  window.setTimeout(() => (updateState.value = 'idle'), 3000);
}

function Toolbar({ actions }: { actions: HudActions }) {
  const h = hud.value;
  if (!h) return null;
  // В колонии без карт доступна только основа: остальное прилетает с грузом
  const groups = h.colony ? GROUPS.filter((g) => ['inspect', 'road', 'zones', 'infra', 'bulldoze'].includes(g.id))
    // Шахта на Луне приходит картой, в меню её нет
    .map((g) => (g.id === 'infra' ? { ...g, label: 'Ток и вода', tip: 'Станции отдают ток и воду в сеть дорог' } : g)) : h.civic ? GROUPS.filter((g) => g.id !== 'xcom' && g.id !== 'defense') : GROUPS;
  const active = groupOf(tool.value);
  const current = active.tools.find((x) => x.id === tool.value) ?? active.tools[0];
  const placing = h.colony?.hand.find((c) => tool.value === `c:${c.uid}`);
  const open = groups.find((g) => g.id === drawer.value);
  // Здания, которым нужно неизученное исследование, скрыты - прогрессия открывается постепенно
  const shown = open?.tools.filter((x) => !h.colony || !x.def || x.def.category === 'utility').filter((x) => !x.def || !lockReason(x.def, h)).map((x) =>
    h.civic && x.def?.id === 'clinic' ? { ...x, hint: 'Повышает довольство в радиусе 8 клеток. Нужен ток.' } : x,
  ) ?? [];
  const hiddenCount = h.colony ? 0 : (open?.tools.length ?? 0) - shown.length;
  let startHint = '';
  if ((h.bunker || h.civic) && h.day <= DAYS_PER_WEEK && h.stats.population === 0 && tool.value === 'inspect' && !open) {
    if (!h.summary.zones.R.some((count) => count > 0)) {
      startHint = 'Проложи дорогу на чистой земле. Вдоль дороги поставь генератор и насосную, разметь жильё и фермы.';
    } else if (h.speed === 0) {
      startHint = h.civic
        ? 'Запусти время кнопкой ▶. Для заселения нужны ток и вода. Оставь место между жильём и генератором.'
        : 'Запусти время кнопкой ▶. Дома начнут расти, когда генератор даст ток.';
    }
  }
  const choose = (g: Group) => {
    closeCityPanels();
    card.value = null;
    if (g.tools.length === 1) {
      tool.value = g.tools[0].id;
      drawer.value = null;
    } else drawer.value = drawer.value === g.id ? null : g.id;
  };
  return (
    <div class="toolbar" style={{ maxHeight: `calc(100dvh - ${topbarBottom.value + 16}px)` }}>
      {open && (
        <div class={`panel drawer ${h.colony ? 'snug' : ''}`}>
          <div class="card-head"><b>{open.icon} {open.label}</b><button class="close" onClick={() => (drawer.value = null)}>×</button></div>
          <div class="bcards">{shown.map((x) => <ToolCard x={x} h={h} />)}</div>
          {hiddenCount > 0 && <div class="muted">Ещё зданий: {hiddenCount}. Откроются после исследований.</div>}
        </div>
      )}
      <ColonyHand actions={actions} />
      <div class={`hint ${startHint ? 'start-hint' : ''} ${h.colony && tool.value !== 'inspect' ? 'busy' : ''}`}>
        {startHint
          ? <span><b>Первый квартал</b> - {startHint}</span>
          : tool.value === 'expedition'
          ? <span>🎒 <b>Экспедиция</b> - выбери точку на карте: бойцы пойдут туда от бункера и откроют полосу тумана. Цена растёт с расстоянием</span>
          : placing
          ? <span>{placing.icon} <b>{placing.name}</b> - щёлкни клетку на своей земле. Улица с током проложится сама</span>
          : <span>{current.icon} <b>{current.label}</b>{current.price ? ` · ${current.price}` : ''} - {(h.colony && MOON_HINT[current.id]) || current.hint}</span>}
        {tool.value !== 'inspect' && <button class="close" onClick={() => (tool.value = 'inspect')} title="Убрать инструмент (Esc)">×</button>}
      </div>
      <div class={`panel bottom ${h.colony ? 'one-row' : ''}`}>
        <div class="bottom-row">
          {groups.map((g) => (
            <button class={`cat ${(active.id === g.id && !placing) || drawer.value === g.id ? 'active' : ''}`} onClick={() => choose(g)} title={h.civic && g.id === 'services' ? 'Школа и лазарет повышают довольство в ближайших кварталах' : g.tip ?? g.tools[0].hint}>
              <span class="bicon">{g.icon}</span>
              <span class="cat-label">{g.label}</span>
              <span class="cat-short">{g.id === 'infra' ? 'Сети' : g.label}</span>
            </button>
          ))}
          <span class="sep" />
          <button class="toolbar-action" onClick={actions.undo} disabled={!canUndo.value} title="Отменить последнее действие (Ctrl+Z)"><span class="bicon">↶</span><span>Отмена</span></button>
        </div>
        <div
          class="layers-wrap"
          onPointerEnter={(e) => { if (e.pointerType === 'mouse') layersOpen.value = true; }}
          onPointerLeave={(e) => { if (e.pointerType === 'mouse') layersOpen.value = false; }}
        >
          <button
            class={overlay.value !== 'none' ? 'active' : ''}
            onClick={() => { layersOpen.value = touchMode.value ? !layersOpen.value : true; }}
            title="Слои карты: ток, вода, грязь, услуги"
          >
            <span class="bicon">🗺</span><span>Слои{overlay.value !== 'none' ? ' •' : ''}</span>
          </button>
          {layersOpen.value && (
            <div class="panel menu layers">
              <button class={overlay.value === 'power' ? 'active' : ''} onClick={() => { overlay.value = overlay.value === 'power' ? 'none' : 'power'; layersOpen.value = false; }} title="Слой: кто получает ток">⚡ Ток</button>
              <button class={overlay.value === 'water' ? 'active' : ''} onClick={() => { overlay.value = overlay.value === 'water' ? 'none' : 'water'; layersOpen.value = false; }} title="Слой: кто получает воду">💧 Вода</button>
              <button class={overlay.value === 'pollution' ? 'active' : ''} onClick={() => { toggleLayer('pollution'); layersOpen.value = false; }} title={LAYER_LEGEND.pollution}>☣ Грязь</button>
              <button class={overlay.value === 'services' ? 'active' : ''} onClick={() => { toggleLayer('services'); layersOpen.value = false; }} title={LAYER_LEGEND.services}>🏫 Услуги</button>
            </div>
          )}
        </div>
      </div>
      {/* Подсказка по управлению - в той же колонке, чтобы не налезала на панель */}
      <div class="help">
        {touchMode.value
          ? 'Тап - действие · протяжка с инструментом - строить · два пальца - двигать карту · щипок - приближение'
          : 'ЛКМ - строить · ПКМ - двигать карту, щелчок - сбросить инструмент · СКМ - вращать камеру · колесо - приближение · пробел+ЛКМ - двигать карту · Q/E - поворот · Ctrl+Z - отмена · 1-3 скорость, пробел - пауза'}
        {!h.colony && !h.raid && h.nextRaidDay - h.day <= 5 && h.nextRaidDay > h.day ? ' · ⚠ радиоэфир шумит: скоро налёт' : ''}
      </div>
    </div>
  );
}

const INCOME_ROWS: [keyof HudState['budget']['income'], string][] = [
  ['taxR', 'Налог с жителей'], ['taxC', 'Налог с торговли'], ['taxI', 'Налог с промзоны'], ['taxA', 'Налог с ферм'], ['metal', 'Продажа металла'], ['land', 'Земля и законы'],
];
const EXPENSE_ROWS: [keyof HudState['budget']['expense'], string][] = [
  ['buildings', 'Содержание зданий'], ['defense', 'Содержание ПВО'], ['services', 'Услуги на жителей'], ['roads', 'Дороги'], ['squad', 'Зарплата отряда'], ['interest', 'Проценты по долгу'], ['land', 'Содержание земли'],
];

/** Бюджет: ставка налога, накопленное за неделю и отчёт за прошлую неделю. */
function BudgetPanel({ actions }: { actions: HudActions }) {
  const h = hud.value;
  if (!budgetOpen.value || !h) return null;
  const b = h.budget;
  const last = b.last;
  const dayOfWeek = ((h.day - 1) % DAYS_PER_WEEK) + 1;
  const cents = (v: number) => Math.floor(v / 100);
  const mood = (ECONOMY.tax.default - b.tax) * ECONOMY.tax.happinessPerPoint;
  const debt = h.colony ? COLONY.debt : ECONOMY.debt;
  const left = debt.weeks - b.debtWeeks;
  return (
    <div class="panel roster budget">
      <div class="card-head">
        <b>💰 Бюджет</b>
        <span class="muted">день {dayOfWeek} из {DAYS_PER_WEEK}</span>
        <button class="close" onClick={() => (budgetOpen.value = false)}>×</button>
      </div>
      <div class="tax">
        <span>Налог</span>
        <button disabled={b.tax <= ECONOMY.tax.min} onClick={() => actions.setTax(b.tax - 1)}>−</button>
        <b>{b.tax}%</b>
        <button disabled={b.tax >= ECONOMY.tax.max} onClick={() => actions.setTax(b.tax + 1)}>+</button>
        <span class={mood < 0 ? 'warn' : 'muted'}>довольство {signed(mood)}</span>
      </div>
      <div class="muted">Выше налог - больше денег, но жители недовольны и город растёт медленнее. Налог платят только работающие.</div>
      {h.money < 0 && (
        <div class="warn">
          В долгу нельзя строить, только сносить. На долг {ECONOMY.debt.interest}% в неделю.
          {b.debtWeeks > 0 ? ` Долг больше ${fmt(debt.limit)} ¢ уже ${b.debtWeeks} нед. - до банкротства ${left} нед.` : ` Долг больше ${fmt(debt.limit)} ¢ ${debt.weeks} недель подряд - банкротство.`}
        </div>
      )}
      <table>
        <tr><th></th><th>эта неделя</th><th>прошлая</th></tr>
        {INCOME_ROWS.filter(([k]) => h.colony || k !== 'land').map(([k, label]) => <tr><td>{label}</td><td>+{fmt(cents(b.income[k]))}</td><td>{last ? `+${fmt(last.income[k])}` : '-'}</td></tr>)}
        {EXPENSE_ROWS.filter(([k]) => (h.colony || k !== 'land') && (!h.civic || (k !== 'squad' && k !== 'defense'))).map(([k, label]) => <tr><td>{label}</td><td>−{fmt(cents(b.expense[k]))}</td><td>{last ? `−${fmt(last.expense[k])}` : '-'}</td></tr>)}
        <tr><td><b>Итог</b></td><td><b>{signed(cents(Object.values(b.income).reduce((a, v) => a + v, 0) - Object.values(b.expense).reduce((a, v) => a + v, 0)))}</b></td><td><b>{last ? signed(last.net) : '-'}</b></td></tr>
      </table>
      <div class="muted">Безработица {h.stats.unemployment}% · жильё со школой и лазаретом {h.stats.serviced}% · в загрязнении {h.stats.polluted}%</div>
      {h.civic && <div class="muted">Потеря налогов с труда из-за болезней и стресса: {h.civic.incomeLoss}%</div>}
    </div>
  );
}

const ZONE_ROWS: [keyof HudState['summary']['zones'], string][] = [['R', '🏠 Жильё'], ['C', '🏪 Торговля'], ['I', '🏗 Промзона'], ['A', '🌾 Фермы']];

/** Варианты графики: id, название, пояснение. Порядок - от экономной к красивой. */
const QUALITY_OPTIONS: [QualityId, string, string][] = [
  ['low', '⚡ Производительность', 'рендер без сглаживания, без свечения и ночных огней - для слабого ноутбука'],
  ['mid', '⚖ Сбалансированная', 'тени 2048, сглаживание слегка - разумный вариант по умолчанию'],
  ['high', '✦ Красивая', 'двойное сглаживание, тени 4096 - максимум деталей, греет сильнее'],
];

/** Текущий выбор графики: сигнал, чтобы панель подсвечивала изменённое сразу. */
const qualityId = signal<QualityId>(currentQualityId());

function chooseQuality(actions: HudActions, id: QualityId) {
  if (qualityId.value === id) return;
  qualityId.value = id;
  saveQuality(id);
  actions.setQuality(id);
  const name = QUALITY_OPTIONS.find((x) => x[0] === id)![1];
  flash(`Графика: ${name}`);
}

function SettingsPanel({ actions }: { actions: HudActions }) {
  if (!settingsOpen.value) return null;
  return (
    <div class="panel settings">
      <div class="card-head">
        <b>⚙ Настройки</b>
        <button class="close" onClick={() => (settingsOpen.value = false)}>×</button>
      </div>
      {QUALITY_OPTIONS.map(([id, name, hint]) => (
        <button class={`qopt ${qualityId.value === id ? 'active' : ''}`} onClick={() => chooseQuality(actions, id)}>
          <b>{name}</b>
          <small>{hint}</small>
        </button>
      ))}
      {hud.value?.colony && <>
        <button class={`qopt ${battleAudioEnabled.value ? 'active' : ''}`} onClick={toggleBattleAudio}>
          <b>♪ Звук: {battleAudioEnabled.value ? 'включён' : 'выключен'}</b>
          <small>короткие сигналы: груз, событие, захват земли, ночной удар</small>
        </button>
        <button class={`qopt ${coachOn() ? 'active' : ''}`} onClick={() => setCoach(!coachOn())}>
          <b>🎓 Обучение: {coachOn() ? 'включено' : 'выключено'}</b>
          <small>при первой встрече с событием игра остановится и объяснит, что нажать</small>
        </button>
        <button class="qopt" onClick={() => { restartCoach(); settingsOpen.value = false; flash('Обучение начнётся заново'); }}>
          <b>↺ Показать обучение заново</b>
          <small>все подсказки появятся ещё раз</small>
        </button>
      </>}
      <div class="muted">Плотность машин и огней города применяется полностью после перезагрузки страницы.</div>
    </div>
  );
}

function StatsPanel() {
  const h = hud.value;
  if (!statsOpen.value || !h) return null;
  const s = h.stats;
  const z = h.summary.zones;
  return (
    <div class="panel stats">
      <div class="card-head">
        <b>📊 Город</b>
        <button class="close" onClick={() => (statsOpen.value = false)}>×</button>
      </div>
      <div class="stats-demand" title="Спрос на зоны: выше черты - зона строится, ниже - пустеет">
        <span class="muted">Спрос</span>
        <Demand />
      </div>
      <table>
        <tr><th>Зона</th><th>участки</th><th>ур.1</th><th>ур.2</th><th>ур.3</th><th>стройка</th></tr>
        {ZONE_ROWS.map(([k, label]) => (
          <tr><td>{label}</td>{z[k].map((n) => <td>{fmt(n)}</td>)}</tr>
        ))}
      </table>
      <div class="kv"><span>Жители</span><b>{fmt(s.population)}</b></div>
      {h.civic && <div class="kv"><span>Без жилья</span><b>{fmt(h.civic.unhoused)}</b></div>}
      <div class="kv"><span>Рабочие места</span><b>{fmt(s.jobs)}</b></div>
      <div class="kv"><span>Довольство</span><b>{s.happiness}%</b></div>
      <div class="kv"><span>Безработица</span><b>{s.unemployment}%</b></div>
      <div class="kv"><span>Жильё со школой и лазаретом</span><b>{s.serviced}%</b></div>
      <div class="kv"><span>Жильё в загрязнении</span><b>{s.polluted}%</b></div>
      <div class="kv"><span>Ток: занято / мощность</span><b>{fmt(s.powerUsed)} / {fmt(s.powerCap)}</b></div>
      <div class="kv"><span>Вода: занято / мощность</span><b>{fmt(s.waterUsed)} / {fmt(s.waterCap)}</b></div>
      <div class="kv"><span>Еда: в день</span><b>{signed(s.foodProd - s.foodUse)} ({fmt(h.food)} на складе)</b></div>
      <div class="kv"><span>Доход / расход в день</span><b>{fmt(s.incomeDay)} / {fmt(s.upkeepDay)} ¢</b></div>
      <div class="kv"><span>Здания / в стройке</span><b>{h.summary.buildings} / {h.summary.buildingSites}</b></div>
      <div class="kv"><span>Дороги, клеток</span><b>{fmt(h.summary.roads)}</b></div>
    </div>
  );
}

function ResearchPanel({ actions }: { actions: HudActions }) {
  const h = hud.value;
  if (!researchOpen.value || !h) return null;
  const { done, current, progress } = h.research;
  const r = h.resources;
  // Прогрессия открывается постепенно: видно изученное, текущее и следующий шаг -
  // все предыдущие изучены, а для исследования трофея он уже добыт хоть раз
  const visible = TECHS.filter((tech) => done.includes(tech.id) || current === tech.id || (
    tech.requires.every((x) => done.includes(x))
    && (Object.keys(tech.items) as (keyof typeof r)[]).every((k) => r[k] > 0)
  ));
  const hidden = TECHS.length - visible.length;
  return (
    <div class="panel research">
      <div class="card-head">
        <b>Исследования XCOM</b>
        <span class="muted">учёные: {h.stats.researchPerDay} очк./день</span>
        <button class="close" onClick={() => (researchOpen.value = false)}>×</button>
      </div>
      {h.stats.researchPerDay === 0 && <div class="warn">Нет работающей лаборатории: постройте её во вкладке XCOM и подведите ток.</div>}
      <div class="tech-list">
        {visible.map((tech) => {
          const isDone = done.includes(tech.id);
          const isCur = current === tech.id;
          const reqOk = tech.requires.every((x) => done.includes(x));
          const items = Object.entries(tech.items) as [keyof typeof r, number][];
          const itemsOk = items.every(([k, v]) => r[k] >= v);
          const labOk = (h.stats.labTier ?? 0) >= (tech.lab ?? 1);
          const moneyOk = h.money >= (tech.price ?? 0);
          const state = isDone ? 'done' : isCur ? 'current' : reqOk ? 'open' : 'locked';
          const days = h.stats.researchPerDay ? Math.ceil((tech.cost - (isCur ? progress : 0)) / h.stats.researchPerDay) : null;
          return (
            <div class={`tech ${state}`}>
              <div class="tech-head">
                <b>{techName(tech.id)}</b>
                <span class="muted">{isDone ? 'изучено' : isCur ? `${Math.floor((progress * 100) / tech.cost)}%` : `${tech.cost} очк.${days ? ` · ~${days} дн.` : ''}`}</span>
              </div>
              <div class="tech-desc">{techDesc(tech.id).slice(0, 220)}{techDesc(tech.id).length > 220 ? '…' : ''}</div>
              {!isDone && !reqOk && <div class="muted">Сначала: {tech.requires.filter((x) => !done.includes(x)).map(techName).join(', ')}</div>}
              {!isDone && !labOk && <div class="warn">Нужна лаборатория яруса {tech.lab}</div>}
              {!isDone && (tech.price > 0 || items.length > 0) && (
                <div class={itemsOk && moneyOk ? 'muted' : 'warn'}>
                  Цена: {fmt(tech.price)} ¢{items.length ? ` · ${costText(tech.items)}` : ''}
                </div>
              )}
              {state === 'open' && (
                <button disabled={!!current || !itemsOk || !labOk || !moneyOk} onClick={() => actions.research(tech.id)}>
                  {current ? 'Учёные заняты' : !labOk ? `Нужна лаб. ярус ${tech.lab}` : !moneyOk ? 'Не хватает денег' : `Начать · ${fmt(tech.price)} ¢`}
                </button>
              )}
            </div>
          );
        })}
        {hidden > 0 && <div class="muted">Ещё исследований: {hidden}. Откроются по мере изучения и добычи трофеев пришельцев.</div>}
      </div>
    </div>
  );
}

// Все точки входа используют одно состояние окон города.
function toggleCityPanel(panel: typeof researchOpen) {
  const open = !panel.value;
  if (open) openCityPanel(panel);
  else {
    closeCityPanels();
    drawer.value = null;
    card.value = null;
  }
  menuOpen.value = false;
  layersOpen.value = false;
}
function toggleResearch() { toggleCityPanel(researchOpen); }
function toggleSquad() { toggleCityPanel(squadOpen); }
function toggleBunker() { toggleCityPanel(bunkerOpen); }
function toggleTransit() { toggleCityPanel(transitOpen); }
function toggleTopPanel(panel: 'stats' | 'settings' | 'budget') {
  toggleCityPanel(panel === 'stats' ? statsOpen : panel === 'settings' ? settingsOpen : budgetOpen);
}

const hoursText = (h: number) => (h < 1 ? 'меньше часа' : h < 48 ? `~${h} ч` : `~${Math.round(h / 24)} дн.`);

/** Почему улучшение бункера сейчас не купить; null - можно. */
function upgradeWhy(id: string, h: HudState): string | null {
  const u = WASTELAND.upgrades.find((x) => x.id === id)!;
  const b = h.bunker!;
  if (b.upgrades.includes(id)) return 'готово';
  if (b.work) return b.work.id === id ? `строится, ещё ${b.work.days} дн.` : 'идёт другое улучшение';
  if (u.after && !b.upgrades.includes(u.after)) return `сначала: ${UPGRADE_TEXT[u.after].name}`;
  if (u.tech && !h.research.done.includes(u.tech)) return `нужно исследование: ${techName(u.tech)}`;
  return shortageOf(u.cost, h);
}

function shortageOf(cost: Cost, h: HudState): string | null {
  const miss = (Object.entries(cost) as [string, number][]).filter(([k, v]) => (k === 'money' ? h.money : h.resources[k as keyof HudState['resources']]) < v);
  return miss.length ? `не хватает: ${miss.map(([k]) => (k === 'money' ? 'денег' : RES_LABEL[k])).join(', ')}` : null;
}

/** Бункер: казарма, улучшения, броневик и экспедиции в пустошь. */
function BunkerPanel({ actions }: { actions: HudActions }) {
  const h = hud.value;
  if (!bunkerOpen.value || !h?.bunker) return null;
  const b = h.bunker;
  const E = WASTELAND.expedition;
  const scouting = h.research.done.includes(E.tech);
  const free = h.squad.filter((x) => x.days === 0 && !x.away).length;
  return (
    <div class="panel roster bunker">
      <div class="card-head">
        <b>🛡 Бункер</b>
        <span class="muted">казарма {h.squad.length}/{b.roster}</span>
        <button onClick={actions.focusBunker} title="Показать бункер на карте">Показать</button>
        <button class="close" onClick={() => (bunkerOpen.value = false)}>×</button>
      </div>
      <div class="muted">Здесь живёт отряд. Отсюда выезжает броневик к месту боя и уходят экспедиции в пустошь.</div>
      {h.convoy && <div class="warn">🚙 Броневик {h.convoy.phase === 'out' ? 'едет к цели' : 'возвращается'}: {hoursText(h.convoy.hours)}</div>}
      <div class="sub">Улучшения</div>
      <div class="upgrades">
        {WASTELAND.upgrades.map((u) => {
          const txt = UPGRADE_TEXT[u.id];
          const done = b.upgrades.includes(u.id);
          const why = upgradeWhy(u.id, h);
          return (
            <div class={`upgrade ${done ? 'done' : ''}`}>
              <div class="tech-head"><b>{txt.icon} {txt.name}</b><span class="muted">{done ? 'готово' : `${costText(u.cost)} · ${u.days} дн. · +${u.upkeep} ¢/день`}</span></div>
              <div class="tech-desc">{txt.what}</div>
              {!done && <button disabled={!!why} onClick={() => actions.upgradeBunker(u.id)}>{why ?? 'Построить'}</button>}
            </div>
          );
        })}
      </div>
      <MilitaryPanel actions={actions} />
      <div class="sub">Разведка пустоши</div>
      {!scouting ? (
        <div class="muted">Откроется после исследования "{techName(E.tech)}" в лаборатории.</div>
      ) : (
        <>
          <div class="muted">Бойцы идут от бункера к выбранной точке, открывают полосу тумана и круг у цели, находят залежи, тайники, архивы и выживших. Пока они в пути, на штурм их нет; могут вернуться ранеными.</div>
          <div class="row">
            <span>Бойцов:</span>
            {[1, 2].map((n) => <button class={scoutCount.value === n ? 'active' : ''} onClick={() => (scoutCount.value = n)}>{n}</button>)}
            <button disabled={free < scoutCount.value} onClick={actions.pickExpedition} title="Выбери точку на карте - покажу путь и цену">{free < scoutCount.value ? 'Нет свободных бойцов' : '🎒 Выбрать цель на карте'}</button>
          </div>
          {h.expeditions.map((e) => <div class="muted">🎒 {e.soldiers} бойц. · {e.phase === 'out' ? 'идут к цели' : 'возвращаются'} · {hoursText(e.hours)}</div>)}
        </>
      )}
      {h.archives > 0 && <div class="muted">📜 Довоенных архивов: {h.archives} - следующее исследование начнётся с половины</div>}
    </div>
  );
}

/** Состояние бойца строкой: в строю, лечение или тяжёлое ранение со сроком. Без рода - в отряде и мужчины, и женщины. */
function healText(x: SquadMember): string {
  if (x.away === 'convoy') return x.days ? `в броневике · лечение ещё ${x.days} дн.` : 'в броневике';
  if (x.away === 'expedition') return 'в экспедиции';
  if (x.days === 0) return 'в строю';
  return `${x.down ? 'тяжёлое ранение' : 'лечение'} · ещё ${x.days} дн.`;
}

/** Через сколько дней здоровых станет достаточно для вызова; 0 - уже хватает. */
function daysUntilSquad(squad: SquadMember[]): number {
  const waits = squad.map((x) => x.days).sort((a, b) => a - b);
  return waits[SQUAD.minSquad - 1] ?? Infinity;
}

/** Увольнение - по второму нажатию в течение 3 секунд. */
const confirmDismiss = signal(0);
let dismissTimer = 0;
function askDismiss(actions: HudActions, id: number) {
  clearTimeout(dismissTimer);
  if (confirmDismiss.value === id) {
    confirmDismiss.value = 0;
    actions.dismiss(id);
    return;
  }
  confirmDismiss.value = id;
  dismissTimer = window.setTimeout(() => (confirmDismiss.value = 0), 3000);
}

function SquadPanel({ actions }: { actions: HudActions }) {
  const h = hud.value;
  if (!squadOpen.value || !h) return null;
  const ready = h.squad.filter((x) => x.days === 0 && !x.away).length;
  const spare = Math.max(0, h.squad.length - SQUAD.size);
  const cap = h.bunker?.roster ?? SQUAD.maxRoster;
  const full = h.squad.length >= cap;
  const broke = h.money < SQUAD.hireCost;
  return (
    <div class="panel roster">
      <div class="card-head">
        <b>🪖 Отряд XCOM</b>
        <span class="muted">готовы {ready} из {h.squad.length}</span>
        <button class="close" onClick={() => (squadOpen.value = false)}>×</button>
      </div>
      <div class="muted">На выезд идут до {SQUAD.size} здоровых бойцов, нужно хотя бы {SQUAD.minSquad}. Специализация и экипировка каждого бойца влияют на меткость, урон и защиту. Смена комплекта оплачивается заново.</div>
      <div class="sub">План следующей операции</div>
      <div class="tactic-picker">
        {(Object.keys(TACTICS.stances) as SquadStance[]).map((stance) => (
          <button class={h.squadStance === stance ? 'active' : ''}
            disabled={!!h.convoy || !!h.fight}
            title={TACTICS.stances[stance].description}
            onClick={() => actions.setSquadStance(stance)}>{TACTICS.stances[stance].name}</button>
        ))}
      </div>
      <div class="muted">{TACTICS.stances[h.squadStance].description}. Приказ фиксируется при выезде отряда.</div>
      {h.stats.healRate > 1
        ? <div class="muted">🏥 Лазарет работает: лечение в {h.stats.healRate} раза быстрее</div>
        : <div class="warn">Нет работающего лазарета - раненые лечатся медленно. Построй его во вкладке "Услуги" и подведи ток.</div>}
      <div class="roster-list">
        {h.squad.map((x) => (
          <div class={`soldier ${x.days ? 'hurt' : ''}`}>
            <div class="soldier-head">
              <b>{x.personal ? '★ ' : ''}{x.name}</b>
              <span class="rank" title={`Опыт ${x.xp}. Звание прибавляет меткости и умения не подставляться под выстрелы`}>{'▲'.repeat(x.rank)}{x.rank ? ' ' : ''}{SQUAD.ranks[x.rank].name}</span>
              <span class={x.days ? 'warn' : 'muted'}>{healText(x)}</span>
              {!x.personal && (
                <button class={`close ${confirmDismiss.value === x.id ? 'danger' : ''}`} onClick={() => askDismiss(actions, x.id)} title="Уволить бойца (нажми ещё раз для подтверждения)">
                  {confirmDismiss.value === x.id ? 'Уволить?' : '×'}
                </button>
              )}
            </div>
            <div class="hpbar ok"><div style={{ width: `${(x.hp * 100) / x.maxHp}%` }} /></div>
            <div class="soldier-loadout">
              <label>Роль
                <select value={x.role} disabled={!!x.away || !!h.convoy || !!h.fight}
                  onChange={(e) => actions.setSoldierRole(x.id, e.currentTarget.value as SoldierRole)}>
                  {(Object.keys(TACTICS.roles) as SoldierRole[]).map((role) => (
                    <option value={role} title={TACTICS.roles[role].description}>{TACTICS.roles[role].name}</option>
                  ))}
                </select>
              </label>
              <label>Комплект
                <select value={x.kit} disabled={!!x.away || !!h.convoy || !!h.fight}
                  onChange={(e) => actions.equipSoldier(x.id, e.currentTarget.value as SoldierKit)}>
                  {(Object.keys(TACTICS.kits) as SoldierKit[]).map((kit) => {
                    const def = TACTICS.kits[kit];
                    const locked = 'requires' in def && def.requires && !h.research.done.includes(def.requires);
                    const stocked = kit !== 'standard' && (h.military?.stock[kit] ?? 0) > 0;
                    const price: Cost = stocked ? {} : def.cost;
                    const cost = costText(price);
                    return <option value={kit} disabled={!!locked || (kit !== x.kit && !!shortageOf(price, h))}>
                      {def.name}{kit === x.kit ? ' ✓' : locked ? ' 🔒' : stocked ? ' · со склада' : cost ? ` · ${cost}` : ''}
                    </option>;
                  })}
                </select>
              </label>
            </div>
          </div>
        ))}
      </div>
      {spare > 0 && <div class="muted">Зарплата запасных: {spare * SQUAD.salary} ¢/день</div>}
      <button disabled={full || broke} onClick={actions.hire} title={`Запасной боец заменит раненых. Зарплата ${SQUAD.salary} ¢/день за каждого сверх ${SQUAD.size}`}>
        {full ? `В казарме нет мест: ${cap} бойцов${h.bunker ? ' - улучши казарму в бункере' : ''}` : broke ? 'Не хватает денег на наём' : `Нанять бойца · ${fmt(SQUAD.hireCost)} ¢ + ${SQUAD.salary} ¢/день`}
      </button>
    </div>
  );
}

const PHASE: Record<string, string> = { approach: 'приближается', attack: 'атакует город', leave: 'уходит' };

function RaidPanel({ actions }: { actions: HudActions }) {
  const h = hud.value;
  if (!h) return null;
  const raid = h.raid;
  const crash = h.crash;
  const convoy = h.convoy;
  const band = h.band;
  const fight = h.fight;
  if (!raid && !crash && !convoy && !band) return null;
  const ready = h.squad.filter((x) => x.days === 0 && !x.away).length;
  const wait = daysUntilSquad(h.squad);
  const left = crash ? Math.max(0, crash.expiresDay - h.day) : 0;
  return (
    <div class="raid-stack">
      {raid && raid.detected && (
        <div class="panel raid">
          <b>⚠ НЛО: {t(UFO_BY_ID[raid.ufo]?.nameKey ?? raid.ufo)}</b>
          <span class="muted">{raid.operation ? `${INVASION_LABELS[raid.operation]} · ` : ''}{PHASE[raid.phase]}{raid.militaryAA ? ' · усиленный боезапас ПВО' : ''}</span>
          <div class="hpbar"><div style={{ width: `${Math.max(0, (raid.hp * 100) / raid.maxHp)}%` }} /></div>
        </div>
      )}
      {fight && <FightPanel actions={actions} />}
      {convoy && !fight && (convoy.target === 'nest' || convoy.phase === 'back' || (convoy.target === 'crash' ? !crash : !band)) && (
        <div class="panel crash">
          <b>🚙 {convoy.phase === 'out' ? (convoy.target === 'nest' ? 'Отряд едет к гнезду' : 'Отряд в пути') : 'Броневик возвращается в бункер'}</b>
          <span class="muted">{hoursText(convoy.hours)}{convoy.phase === 'back' ? ' · бойцы пока не в бункере' : ''}</span>
        </div>
      )}
      {crash && (
        <div class={`panel crash ${crash.landed ? 'landing' : ''}`}>
          <b>{crash.landed ? '⚠ Десант' : crash.opening ? 'НЛО найдено' : 'НЛО сбито'}: {t(UFO_BY_ID[crash.ufo]?.nameKey ?? crash.ufo)}</b>
          <span class={crash.landed ? 'warn' : 'muted'}>{crash.landed ? `Пришельцы громят дома вокруг тарелки! Уйдут через ${left} дн.` : `Пришельцы уйдут через ${left} дн.`}</span>
          {convoy && convoy.phase === 'out' && convoy.target === 'crash' && <span class="warn">🚙 Броневик в пути: {hoursText(convoy.hours)}</span>}
          {convoy || fight ? null : ready >= SQUAD.minSquad
            ? <span class="muted">Поедут бойцов: {Math.min(ready, SQUAD.size)}{ready < h.squad.length ? ` · лечатся: ${h.squad.length - ready}` : ''}<OddsText odds={h.odds.crash} /></span>
            : <span class="warn">Здоровых бойцов {ready}, нужно {SQUAD.minSquad}. Хватит через {wait} дн.{wait > left ? ' - пришельцы уйдут раньше' : ''}</span>}
          <div class="row">
            <button disabled={ready < SQUAD.minSquad || !!convoy || !!fight} onClick={actions.assault} title={ready < SQUAD.minSquad ? 'Мало здоровых бойцов в бункере: дождись выздоровления, возвращения экспедиции или найми бойца' : CALL_HINT(h.garage)}>
              {convoy || fight ? 'Отряд занят' : `${h.garage ? 'Выслать броневик' : 'Вызвать отряд'} · ${PRICES.assault} ¢`}
            </button>
            <button onClick={actions.focusCrash}>Показать</button>
          </div>
        </div>
      )}
      {band && band.arrived && (fight?.target !== 'band') && (
        <div class={`panel crash ${band.terror ? '' : 'landing'}`}>
          <b>👹 {band.kind === 'aliens' ? 'Пришельцы' : 'Мутанты'} в городе: {band.count}</b>
          <span class={band.terror ? 'muted' : 'warn'}>
            {band.terror ? `Отряд разбит. Дома больше не ломают, но горожане в страхе. Уйдут через ${band.days} дн.` : `Громят дома, жители разбегаются! Уйдут через ${band.days} дн.`}
          </span>
          {convoy && convoy.phase === 'out' && convoy.target === 'band' && <span class="warn">🚙 Броневик в пути: {hoursText(convoy.hours)}</span>}
          {convoy || fight ? null : ready >= SQUAD.minSquad
            ? <span class="muted">Поедут бойцов: {Math.min(ready, SQUAD.size)}<OddsText odds={h.odds.band} /></span>
            : <span class="warn">Здоровых бойцов {ready}, нужно {SQUAD.minSquad}. Хватит через {wait} дн.</span>}
          <div class="row">
            <button disabled={ready < SQUAD.minSquad || !!convoy || !!fight} onClick={actions.assaultBand} title={ready < SQUAD.minSquad ? 'Мало здоровых бойцов в бункере: дождись выздоровления, возвращения экспедиции или найми бойца' : CALL_HINT(h.garage)}>
              {convoy || fight ? 'Отряд занят' : `${h.garage ? 'Выслать броневик' : 'Вызвать отряд'} · ${PRICES.assault} ¢`}
            </button>
            <button onClick={actions.focusBand}>Показать</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Подсказка кнопки вызова отряда. */
const CALL_HINT = (garage: boolean) => garage
  ? 'Как вызов пожарных: броневик выезжает из бункера по дорогам, машины ему уступают, но в пробках он всё равно медленнее. Бой начнётся, когда он доедет, и пойдёт сам'
  : 'Как вызов пожарных: отряд прибывает и сразу вступает в бой, бой идёт сам';

/** Шанс победы словами и числом: по прикидке на здоровых бойцах в бункере. */
function OddsText({ odds }: { odds: { win: number; wounded: number } | null }) {
  if (!odds) return null;
  const word = odds.win >= 90 ? 'высокий' : odds.win >= 60 ? 'хороший' : odds.win >= 35 ? 'так себе' : 'низкий';
  return <> · шанс победы {word} (~{odds.win}%), вернутся ранеными ~{odds.wounded.toFixed(1).replace('.0', '')}</>;
}

const FIGHT_TITLE = { crash: 'Бой у тарелки', nest: 'Бой у гнезда', band: 'Бой с бандой' } as const;

/** Идущий автобой: кто ещё держится с обеих сторон. */
function FightPanel({ actions }: { actions: HudActions }) {
  const f = hud.value?.fight;
  if (!f) return null;
  const up = (list: { hp: number }[]) => list.filter((x) => x.hp > 0).length;
  return (
    <div class="panel crash fight">
      <b>⚔ {FIGHT_TITLE[f.target]}</b>
      <span class="muted">Тактика: {TACTICS.stances[f.stance].name} · бойцы {up(f.squad)}/{f.squad.length} · враги {up(f.enemies)}/{f.enemies.length}</span>
      <div class="fight-sides">
        <div>{f.squad.map((x) => <div class="hpbar ok" title={`${x.name}: ${x.hp}/${x.maxHp}`}><div style={{ width: `${(x.hp * 100) / x.maxHp}%` }} /></div>)}</div>
        <div>{f.enemies.map((x) => <div class="hpbar" title={`${x.name}: ${x.hp}/${x.maxHp}`}><div style={{ width: `${(x.hp * 100) / x.maxHp}%` }} /></div>)}</div>
      </div>
      <div class="fight-orders">
        <div class="muted">Приказ: сосредоточить огонь (+{TACTICS.focusAimBonus} к меткости)</div>
        <div class="tactic-picker">
          {f.enemies.map((enemy, i) => (
            <button disabled={enemy.hp <= 0} class={f.focusTarget === i ? 'active' : ''}
              title={`${enemy.name}: ${enemy.hp}/${enemy.maxHp} здоровья`}
              onClick={() => actions.focusFire(i)}>{enemy.name} {i + 1}</button>
          ))}
          {f.focusTarget !== null && <button onClick={() => actions.focusFire(-1)}>Свободный огонь</button>}
        </div>
      </div>
      <div class="row">
        <button onClick={actions.focusBand}>Показать бой</button>
        <button class="danger" onClick={actions.retreatSquad}
          title="Отряд возвращается без трофеев и опыта, сохраняя полученные ранения. Противник останется на месте.">Отступить</button>
      </div>
    </div>
  );
}

function Card({ actions }: { actions: HudActions }) {
  const c = card.value;
  if (!c) return null;
  return (
    <div class="panel card">
      <div class="card-head">
        <b>{c.title}</b>
        <button class="close" onClick={() => (card.value = null)}>×</button>
      </div>
      {c.progress !== undefined && <div class="hpbar ok build"><div style={{ width: `${c.progress}%` }} /></div>}
      {c.lines.map((l) => <div class="card-line">{l}</div>)}
      {c.nest !== undefined && <button class="demolish" onClick={() => actions.assaultSite(c.nest!)} title="Броневик отвезёт отряд к гнезду: бой с охраной, в награду - трофеи">👾 Штурм гнезда · {PRICES.assault} ¢</button>}
      {c.recoveryUpgrade && <button disabled={(hud.value?.money ?? 0) < c.recoveryUpgrade.price}
        title="Усилить коммунальную бригаду; скорость разборки завалов увеличится"
        onClick={() => actions.upgradeRecoveryOffice(c.recoveryUpgrade!.x, c.recoveryUpgrade!.y)}>
        🚧 Улучшить службу · {c.recoveryUpgrade.price} ¢
      </button>}
      {c.serviceUpgrade && <button disabled={(hud.value?.money ?? 0) < c.serviceUpgrade.price}
        title="Расширить зону обслуживания за деньги; ежедневное содержание увеличится"
        onClick={() => actions.upgradeService(c.serviceUpgrade!.x, c.serviceUpgrade!.y)}>
        🏫 Улучшить {c.serviceUpgrade.name} · {c.serviceUpgrade.price} ¢
      </button>}
      {c.demolish && <button class="demolish" onClick={() => actions.demolish(c.x, c.y)}>🚧 {c.demolish}</button>}
    </div>
  );
}

/** Текст укрытия бойца: 80 - присед удвоил полное укрытие. */
const COVER_TEXT: Record<number, string> = { 0: 'нет - фланг', 20: 'половинное', 40: 'полное', 80: 'полное + присед' };

/** Почему действие бойца недоступно; null - кнопка активна. Условия повторяют проверки симуляции. */
function reloadWhy(u: CombatUnit | undefined, phase: CombatState['phase']): string | null {
  if (phase !== 'turn') return 'Сейчас не ваш ход';
  if (!u || u.hp <= 0) return 'Выбери бойца';
  if (u.overwatch || u.hunkered) return 'Сейчас нельзя';
  if (u.mag === 0) return 'Оружие без магазина';
  if (u.ammo >= u.mag) return 'Магазин полон';
  if (u.ap < 1) return 'Не хватает очков действия';
  return null;
}

function overwatchWhy(u: CombatUnit | undefined, phase: CombatState['phase']): string | null {
  if (phase !== 'turn') return 'Сейчас не ваш ход';
  if (!u || u.hp <= 0) return 'Выбери бойца';
  if (u.overwatch) return 'Уже на наблюдении';
  if (u.hunkered) return 'Присел в укрытии';
  if (u.mag > 0 && u.ammo === 0) return 'Нет патронов';
  if (u.ap < 1) return 'Не хватает очков действия';
  return null;
}

function hunkerWhy(u: CombatUnit | undefined, phase: CombatState['phase']): string | null {
  if (phase !== 'turn') return 'Сейчас не ваш ход';
  if (!u || u.hp <= 0) return 'Выбери бойца';
  if (u.overwatch) return 'Уже на наблюдении';
  if (u.hunkered) return 'Уже присел';
  if (u.ap < 1) return 'Не хватает очков действия';
  if (!u.adjacentCover) return 'Рядом нет укрытия';
  return null;
}

function CombatHud({ actions }: { actions: HudActions }) {
  const c = combat.value!;
  const squad = c.units.filter((u) => u.side === 'xcom');
  const sel = squad.find((u) => u.id === selectedUnit.value);
  const aliveAliens = c.units.filter((u) => u.side === 'alien' && u.hp > 0).length;
  const resultTitle = { win: 'Победа', lose: 'Отряд эвакуирован', retreat: 'Отступление' }[c.result ?? 'win'];
  const down = squad.filter((u) => u.hp <= 0).length;
  const wounded = squad.filter((u) => u.hp > 0 && u.hp < u.maxHp).length;
  const noReload = reloadWhy(sel, c.phase);
  const noWatch = overwatchWhy(sel, c.phase);
  const noDuck = hunkerWhy(sel, c.phase);
  return (
    <>
      <div class={`panel phase ${c.phase}`}>
        <span>❚❚ Город на паузе</span>
        <span class="tag">{c.phase === 'explore' ? 'Разведка: пришельцы не замечены' : c.phase === 'turn' ? `Ход ${c.turn} · ваш ход` : 'Бой окончен'}</span>
        <span class="muted">НЛО: {t(UFO_BY_ID[c.ufo]?.nameKey ?? c.ufo)} · замечено пришельцев: {c.aliensSeen}{c.phase !== 'explore' ? ` · осталось: ${aliveAliens}` : ''}</span>
      </div>
      <div class="squad">
        {squad.map((u) => (
          <div class={`panel ${u.id === selectedUnit.value ? 'selected' : ''} ${u.hp <= 0 ? 'dead' : ''}`} onClick={() => u.hp > 0 && actions.selectUnit(u.id)}>
            <div class="who"><span>{u.personal ? '★ ' : ''}{u.name.replace(' (вы)', '')}</span><span class="ap">{c.phase === 'turn' && u.hp > 0 ? '●'.repeat(u.ap) + '○'.repeat(2 - u.ap) : ''}</span></div>
            {u.hp > 0
              ? <div class="hpbar ok"><div style={{ width: `${(u.hp * 100) / u.maxHp}%` }} /></div>
              : <small class="down" title="Выбывает до конца боя, после боя - лечение">✚ тяжёлое ранение</small>}
          </div>
        ))}
      </div>
      <div class="combat-log">{c.log.map((l) => <div>{l}</div>)}</div>
      {c.phase !== 'result' && (
        <div class="panel combat-bar">
          {sel ? (
            <div class="gear">
              <b>{sel.personal ? '★ ' : ''}{sel.name}</b>
              <span class="muted">{t(SQUAD.soldier.weaponKey)} · {t(SQUAD.soldier.armorKey)} · патроны {sel.mag > 0 ? `${sel.ammo}/${sel.mag}` : '∞'} · здоровье {sel.hp}/{sel.maxHp}</span>
              <span class="muted">укрытие: {COVER_TEXT[sel.cover]}{sel.overwatch ? ' · наблюдение' : ''}{sel.hunkered ? ' · присел' : ''}</span>
            </div>
          ) : <div class="gear muted">Выбери бойца</div>}
          <span class="sep" />
          <div class="tac-act">
            <button disabled={!!noReload} onClick={actions.reload} title={noReload ?? 'R - перезарядка: полный магазин за 1 очко'}>🔄 Перезарядка{noReload && <small>{noReload}</small>}</button>
            <button class={sel?.overwatch ? 'active' : ''} disabled={!!noWatch} onClick={actions.overwatch} title={noWatch ?? 'O - наблюдение: выстрел по врагу, вошедшему в сектор'}>👁 Наблюдение{noWatch && <small>{noWatch}</small>}</button>
            <button class={sel?.hunkered ? 'active' : ''} disabled={!!noDuck} onClick={actions.hunker} title={noDuck ?? 'C - присед: усилить укрытие, забирает оставшиеся очки'}>🛡 Присед{noDuck && <small>{noDuck}</small>}</button>
          </div>
          <span class="sep" />
          <span class="muted">{c.phase === 'explore' ? 'ЛКМ - идти (реальное время)' : 'ЛКМ по клетке - ход (голубые 1 очко, жёлтые - рывок) · ЛКМ по пришельцу - выстрел · Tab - следующий · R, O, C - перезарядка, наблюдение, присед'}</span>
          {c.phase === 'turn' && <button onClick={actions.endTurn} title="Enter">Конец хода</button>}
          <button onClick={actions.retreat}>Отступить</button>
        </div>
      )}
      {c.phase === 'result' && (
        <div class={`panel result ${c.result}`}>
          <b>{resultTitle}</b>
          <span>{c.result === 'win' ? 'Трофеи с тарелки отправлены на склад.' : 'Место крушения осталось за пришельцами.'}</span>
          {(wounded > 0 || down > 0) && <span class="warn">Ранены: {wounded}, тяжело: {down}. Они пропустят следующие вылеты, пока не вылечатся - сроки в панели "Отряд".</span>}
          <button onClick={actions.finishMission}>Вернуться в город</button>
        </div>
      )}
    </>
  );
}

// Всплывающие подсказки: title любого элемента показывается сразу и в стиле игры
const tip = signal<{ text: string; x: number; y: number; bottom: number } | null>(null);
let tipEl: Element | null = null;
function showTip(el: Element) {
  // Свой title переносится в data-tip, чтобы не всплывала ещё и системная подсказка
  const title = el.getAttribute('title');
  if (title) {
    el.setAttribute('data-tip', title);
    el.removeAttribute('title');
  }
  tipEl = el;
  const r = el.getBoundingClientRect();
  tip.value = { text: el.getAttribute('data-tip') ?? '', x: r.left + r.width / 2, y: r.top, bottom: r.bottom };
}
document.addEventListener('pointerover', (e) => {
  const el = (e.target as Element).closest?.('[title], [data-tip]');
  if (!el) return void (tip.value = null);
  showTip(el);
});
document.addEventListener('pointerout', (e) => {
  if (tipEl && !tipEl.contains(e.relatedTarget as Node)) {
    tipEl = null;
    tip.value = null;
  }
});
// На тач-устройствах hover нет: подсказка по тапу, скрытие - тапом мимо
document.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'touch') return;
  const el = (e.target as Element).closest?.('[title], [data-tip]');
  if (el) showTip(el);
  else {
    tipEl = null;
    tip.value = null;
  }
});

function Tip() {
  const t = tip.value;
  // Пока открыто выпадающее меню, подсказки не показываем - они перекрывают пункты
  if (!t || !t.text || menuOpen.value || layersOpen.value) return null;
  // Над элементом, а у верхнего края экрана - под ним
  const below = t.y < 80;
  return <div class={`tip ${below ? 'below' : ''}`} style={{ left: `${Math.min(window.innerWidth - 150, Math.max(150, t.x))}px`, top: `${below ? t.bottom + 8 : t.y - 8}px` }}>{t.text}</div>;
}

/** Нижний край верхней шапки: уведомления стартуют под ней, даже когда шапка переносится на вторую строку. */
const topbarBottom = signal(72);
(function watchTopbar() {
  const el = document.querySelector('.panel.top');
  if (!el) { requestAnimationFrame(watchTopbar); return; }
  const measure = () => {
    if (el.isConnected) topbarBottom.value = el.getBoundingClientRect().bottom;
  };
  measure();
  const seen = new ResizeObserver(() => {
    measure();
    // После боя панель создаётся заново - следим уже за новой
    if (!el.isConnected) { seen.disconnect(); watchTopbar(); }
  });
  seen.observe(el);
})();

/** Окна занимают только пространство между шапкой и панелью строительства. */
const toolbarHeight = signal(110);
(function watchToolbar() {
  const el = document.querySelector('.toolbar');
  if (!el) { requestAnimationFrame(watchToolbar); return; }
  const measure = () => {
    if (el.isConnected) toolbarHeight.value = el.getBoundingClientRect().height;
  };
  measure();
  const seen = new ResizeObserver(() => {
    measure();
    // После боя панель создаётся заново - следим уже за новой
    if (!el.isConnected) { seen.disconnect(); watchToolbar(); }
  });
  seen.observe(el);
})();

function Notes() {
  return (
    <div class="notes" style={{ top: `${topbarBottom.value + 8}px` }}>
      {notes.value.map((n) => (
        <div key={n.id} role={n.kind === 'alert' ? 'alert' : 'status'} class={`note ${n.kind === 'alert' ? 'alert' : ''} ${n.kind === 'alert' && (n.text.startsWith('⚠') || n.text.includes('ФЛАГМАН')) ? 'battle-alert' : ''}`}>{n.text}</div>
      ))}
    </div>
  );
}

export function Hud({ actions }: { actions: HudActions }) {
  return (
    <>
      <HudBody actions={actions} />
      {hud.value?.colony && <Coach setSpeed={actions.setSpeed} openMap={openLandMap} />}
      <Tip />
    </>
  );
}

function HudBody({ actions }: { actions: HudActions }) {
  if (combat.value) {
    return (
      <>
        <CombatHud actions={actions} />
        <Notes />
        <div class="hover right">{hoverInfo.value}</div>
      </>
    );
  }
  if (hud.value?.colony?.battle) return <><BattleHud colony={actions.colony} setSpeed={actions.setSpeed} /><Notes /></>;
  const cityPanelOpen = cityPanels.some((panel) => panel.value);
  return (
    <>
      <div class="topstack" style={{ top: `${topbarBottom.value + 8}px`, bottom: `${toolbarHeight.value + 8}px` }}>
        <TopBar actions={actions} />
        {!cityPanelOpen && !drawer.value && <CampaignPanel actions={actions} />}
        {!cityPanelOpen && <ColonyPanel actions={actions} />}
        {!cityPanelOpen && !drawer.value && <div class="hover">{hoverInfo.value}</div>}
      </div>
      {cityPanelOpen && <div class="city-overlay" onPointerDown={(e) => {
        if (e.target === e.currentTarget) closeCityPanels();
      }}>
        <section class="city-dialog" role="dialog" aria-modal="true" aria-label="Окно города">
          <div class="city-windows">
            <StatsPanel />
            <SettingsPanel actions={actions} />
            {!hud.value?.civic && !hud.value?.colony && <>
              <ResearchPanel actions={actions} />
              <SquadPanel actions={actions} />
              <BunkerPanel actions={actions} />
            </>}
            <BudgetPanel actions={actions} />
            <TransitPanel actions={actions} />
          </div>
        </section>
      </div>}
      {!cityPanelOpen && <Notes />}
      {!hud.value?.civic && <RaidPanel actions={actions} />}
      {!cityPanelOpen && !commandOpen.value && <Card actions={actions} />}
      {hud.value?.colony ? <ColonyOver actions={actions} /> : <CampaignGameOver actions={actions} />}
      {!cityPanelOpen && <ColonyOffer actions={actions} />}
      {!cityPanelOpen && <ColonyEvent actions={actions} />}
      <CommandCenter actions={actions} />
      <Toolbar actions={actions} />

    </>
  );
}
