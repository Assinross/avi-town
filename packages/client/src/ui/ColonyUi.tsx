// Экран борьбы за землю: карта участков и приказ рейса, груз на выбор, рука, законы, итог партии.
import { signal } from '@preact/signals';
import { CARD_BY_ID, COLONY } from '@avi/data';
import { advice, type AdviceGo } from './advice';
import type { ColonyCommand } from '@avi/sim';
import { card as tileCard, drawer, flightLeft, hud, tool } from './store';
import type { CardView, ColonyView, SectorView } from './colonyView';

export interface ColonyActions {
  colony: (cmd: ColonyCommand) => boolean;
  focusSector: (index: number) => void;
  newGame: () => void;
  setSpeed: (speed: number) => void;
}

const fmt = (n: number) => n.toLocaleString('ru-RU');
const KIND_NAME: Record<CardView['kind'], string> = { building: 'Здание', order: 'Приказ', policy: 'Закон' };
/** Выбранный участок на карте и открытая карта в руке. */
const picked = signal<number | null>(null);
const opened = signal<number | null>(null);
/** Карта участков свёрнута до счёта и хода пришельцев: на телефоне она закрывает город. */
const folded = signal(window.innerWidth <= 700);
/** Груз свёрнут, чтобы посмотреть на карту города. */
const offerHidden = signal(false);

function Price({ c }: { c: CardView }) {
  if (!c.money && !c.metal) return <span class="cprice free">бесплатно</span>;
  return <span class={`cprice ${c.affordable ? '' : 'neg'}`}>{c.money ? `${fmt(c.money)} ¢` : ''}{c.metal ? ` ⛏${c.metal}` : ''}</span>;
}

function CardFace({ c }: { c: CardView }) {
  return (
    <>
      <span class="ckind">{KIND_NAME[c.kind]}{c.plus ? ' · улучшена' : ''}</span>
      <span class="cicon">{c.icon}</span>
      <b>{c.name}{c.plus ? '+' : ''}</b>
      <span class="ctext">{c.text}</span>
      <Price c={c} />
    </>
  );
}

/** Отсчёт до груза: челнок летит к порту, полоса тает. */
function FlightBar({ v }: { v: ColonyView }) {
  const left = flightLeft.value;
  if (v.flight >= COLONY.flights) return <div class="flight-text">🏁 Финал через {v.days} дн.</div>;
  return (
    <div class={`flight ${left < 0.2 ? 'soon' : ''}`} title={`Новый груз через ${v.days} дн.`}>
      <div class="flight-track"><span style={{ width: `${left * 100}%` }} /><i style={{ left: `${left * 100}%` }}>🚀</i></div>
      <div class="flight-text"><span>📦 Новый груз</span><b>{v.offer ? 'прилетел' : `${v.days} дн.`}</b></div>
    </div>
  );
}

/** Куда ведёт кнопка совета. */
const ADVICE_GO: Record<AdviceGo, { label: string; go: (actions: ColonyActions) => void }> = {
  zones: { label: 'Открыть зоны', go: () => { drawer.value = 'zones'; } },
  infra: { label: 'Ток и вода', go: () => { drawer.value = 'infra'; } },
  map: { label: 'К карте участков', go: () => { folded.value = false; } },
  start: { label: '▶ Пуск', go: (actions) => actions.setSpeed(1) },
};

function Advice({ v, actions }: { v: ColonyView; actions: ColonyActions }) {
  if (v.offer) return null;
  const a = advice(v, hud.value!);
  // Карта участков и так на виду - кнопка нужна, только когда панель свёрнута
  const go = a.go && (a.go !== 'map' || folded.value) ? ADVICE_GO[a.go] : null;
  return <div class="advice"><span>💡 {a.text}</span>{go && <button onClick={() => go.go(actions)}>{go.label}</button>}</div>;
}

function PlanLine({ v, actions }: { v: ColonyView; actions: ColonyActions }) {
  const p = v.plan;
  if (!p) return <div class="plan calm">👾 Пришельцы пока ничего не готовят</div>;
  const target = v.sectors[p.target];
  if (p.kind === 'expand') {
    return <button class="plan" onClick={() => { picked.value = p.target; actions.focusSector(p.target); }}>
      <span>👾 Через {v.days} дн. займут <b>{p.code}</b>. Займи раньше - и они потеряют ход</span>
    </button>;
  }
  const holds = target.defense >= p.power;
  return (
    <div class={`plan ${holds ? 'ok' : 'bad'}`}>
      <button onClick={() => { picked.value = p.target; actions.focusSector(p.target); }}>
        <span>⚠ Через {v.days} дн. удар по <b>{p.code}</b>: сила <b>{p.power}</b>, защита <b>{target.defense}</b> - {holds ? 'выдержит' : 'не выдержит'}</span>
      </button>
      {!holds && target.idle.map((x) => <span class="warn">{x}</span>)}
      {!holds && v.mobilized < COLONY.mobilize.max && (
        <button onClick={() => actions.colony({ type: 'mobilize' })} title="Защита цели +1 на этот удар. Каждое следующее очко дороже">+1 к защите · {fmt(v.mobilizeCost)} ¢</button>
      )}
    </div>
  );
}

function SectorInfo({ s, v, actions }: { s: SectorView; v: ColonyView; actions: ColonyActions }) {
  const def = COLONY.sectors[s.kind];
  const h = hud.value!;
  const why = v.offer ? 'Сначала разбери груз' : !s.reachable ? 'Не граничит с твоей землёй' : v.orders < 1 ? 'Приказ этого рейса уже отдан' : null;
  const squadWhy = v.squad < s.garrison ? `Отряд ${v.squad}, гарнизон ${s.garrison}` : null;
  const price = s.owner === 'none' ? v.claimCost : COLONY.assault.money;
  const poor = h.money < price ? 'Не хватает денег' : null;
  return (
    <div class="sinfo">
      <b>{s.code} · {def.icon} {def.name}</b>
      <span class="muted">{def.bonus}</span>
      {s.owner === 'human' && <>
        <span>Защита {s.defense}: {s.parts.map(([n, x]) => `${n} ${x}`).join(', ')}</span>
        {s.idle.map((x) => <span class="warn">{x}</span>)}
        <span>Прочность {'■'.repeat(s.hp)}{'□'.repeat(Math.max(0, s.maxHp - s.hp))}</span>
      </>}
      {s.owner !== 'human' && def.cards.length > 0 && <span class="muted">Добавит в колоду: {def.cards.map((id) => CARD_NAMES[id]).join(', ')}</span>}
      {s.owner === 'none' && <button disabled={!!(why ?? poor)} onClick={() => actions.colony({ type: 'claimSector', sector: s.index })}>🚩 Занять · {fmt(price)} ¢</button>}
      {s.owner === 'alien' && <button disabled={!!(why ?? squadWhy ?? poor)} onClick={() => actions.colony({ type: 'assaultSector', sector: s.index })}>⚔ Штурм · {fmt(price)} ¢, отряд -{COLONY.assault.squadLoss}</button>}
      {s.owner !== 'human' && (why ?? (s.owner === 'alien' ? squadWhy : null) ?? poor) && <span class="warn">{why ?? (s.owner === 'alien' ? squadWhy : null) ?? poor}</span>}
    </div>
  );
}

const CARD_NAMES: Record<string, string> = Object.fromEntries(Object.values(CARD_BY_ID).map((c) => [c.id, c.name]));

/** Левая панель: счёт, ход соперника, карта 4x4 и действие с выбранным участком. */
export function ColonyPanel({ actions }: { actions: ColonyActions }) {
  const v = hud.value?.colony;
  if (!v) return null;
  const sel = picked.value === null ? null : v.sectors[picked.value];
  return (
    <div class="panel colony">
      <div class="colony-head">
        <button class="fold" onClick={() => (folded.value = !folded.value)} title={folded.value ? 'Показать карту участков' : 'Свернуть карту участков'}>{folded.value ? '▸' : '▾'} Рейс {v.flight}/{COLONY.flights}</button>
        <span title={`${COLONY.winSectors} участков - победа сразу. После последнего рейса побеждает тот, у кого больше`}>🧑‍🚀 {v.mine} : {v.theirs} 👾</span>
        <span title="Сила отряда: нужна не меньше гарнизона для штурма">🪖 {v.squad}</span>
        <span title={`Данные: ${COLONY.upgradeData} - улучшить карту в руке, ${COLONY.rerollData} - новый набор груза`}>🧬 {v.data}</span>
      </div>
      <FlightBar v={v} />
      <PlanLine v={v} actions={actions} />
      <Advice v={v} actions={actions} />
      {!folded.value && <>
      <div class="sgrid">
        {v.sectors.map((s) => (
          <button key={s.index} class={`scell ${s.owner} ${v.orders && s.owner !== 'human' && s.reachable ? 'can' : ''} ${picked.value === s.index ? 'sel' : ''} ${v.plan?.target === s.index ? `aim ${v.plan.kind}` : ''} ${s.owner === 'human' && s.hp < s.maxHp ? 'hurt' : ''}`}
            title={`${s.code}: ${COLONY.sectors[s.kind].name}. ${COLONY.sectors[s.kind].bonus}`}
            onClick={() => { picked.value = picked.value === s.index ? null : s.index; actions.focusSector(s.index); }}>
            <span>{COLONY.sectors[s.kind].icon}</span>
            <small>{s.owner === 'human' ? `🛡️${s.defense}` : s.owner === 'alien' ? `⚔️${s.garrison}` : s.code}</small>
          </button>
        ))}
      </div>
      {sel ? <SectorInfo s={sel} v={v} actions={actions} />
        : <span class={v.orders ? 'order-left' : 'muted'}>{v.orders ? `Приказов: ${v.orders}. Нажми участок с пунктиром, он граничит с твоим: свободный можно занять, зелёный - взять штурмом` : `Приказ отдан. Новый рейс через ${v.days} дн.`}</span>}
      <span class="muted">Земля: +{fmt(v.landIncome)} ¢ в день, содержание {fmt(v.landUpkeep)} ¢</span>
      </>}
    </div>
  );
}

/** Рука и законы над панелью строительства. */
export function ColonyHand({ actions }: { actions: ColonyActions }) {
  const v = hud.value?.colony;
  if (!v || drawer.value || hud.value?.over) return null;
  const play = (c: CardView) => {
    if (c.kind === 'building') {
      tool.value = tool.value === `c:${c.uid}` ? 'inspect' : `c:${c.uid}`;
      tileCard.value = null;
      opened.value = null;
    } else if (actions.colony({ type: 'playCard', uid: c.uid })) opened.value = null;
  };
  const open = v.hand.find((c) => c.uid === opened.value);
  return (
    <div class="colony-hand">
      {v.offer && offerHidden.value && <button class="offer-back" onClick={() => (offerHidden.value = false)}>📦 Груз ждёт выбора - вернуться</button>}
      {open && (
        <div class="panel copen">
          <CardFace c={open} />
          <div class="row">
            <button class="active" disabled={!open.affordable || !!v.offer} onClick={() => play(open)}>{open.kind === 'building' ? 'Поставить на карту' : 'Разыграть'}</button>
            {open.twin && <button onClick={() => actions.colony({ type: 'mergeCard', uid: open.uid })} title="Две одинаковые карты станут одной улучшенной">Слить две в одну+</button>}
            {!open.plus && <button disabled={v.data < COLONY.upgradeData} onClick={() => actions.colony({ type: 'upgradeCard', uid: open.uid })} title="Дешевле на 40%, выгоды в полтора раза больше">Улучшить · {COLONY.upgradeData} 🧬</button>}
            <button onClick={() => { actions.colony({ type: 'discardCard', uid: open.uid }); opened.value = null; }} title="Карта уйдёт в колоду и ещё вернётся">Сбросить</button>
          </div>
        </div>
      )}
      <div class="hand-row">
        {v.hand.map((c) => (
          <button key={c.uid} class={`hcard ${c.kind} ${c.affordable ? '' : 'poor'} ${c.twin ? 'twin' : ''} ${tool.value === `c:${c.uid}` ? 'placing' : ''} ${opened.value === c.uid ? 'sel' : ''}`}
            onClick={() => { opened.value = opened.value === c.uid ? null : c.uid; }} title={c.text}>
            <span>{c.icon}</span><b>{c.name}{c.plus ? '+' : ''}</b><Price c={c} />
          </button>
        ))}
        {!v.hand.length && <span class="hand-empty">Рука пуста - карты прилетают с рейсами</span>}
        <span class="laws">
          <span class="law empty">Законы {v.policies.length}/{COLONY.policyLimit}</span>
          {v.policies.map((p) => <button key={p.uid} class="law" title={`${p.name}: ${p.text}. Нажми, чтобы отменить закон`} onClick={() => actions.colony({ type: 'dropPolicy', uid: p.uid })}>{p.icon} {p.name}{p.plus ? '+' : ''} ×</button>)}
        </span>
      </div>
    </div>
  );
}

/** Груз: главный выбор рейса. Время стоит, пока он не разобран. */
export function ColonyOffer({ actions }: { actions: ColonyActions }) {
  const h = hud.value;
  const v = h?.colony;
  if (!v?.offer || offerHidden.value || h?.over) return null;
  const full = v.hand.length >= COLONY.handLimit;
  return (
    <div class="offer-wrap">
      <div class="panel offer">
        <h2>📦 Рейс {v.flight} из {COLONY.flights}: возьми одну карту</h2>
        {v.flight === 1 && <p>Цель - занять больше земли, чем пришельцы. Каждый участок даёт бонус и добавляет в колоду свои карты. База уже стоит: дальше веди по подсказкам 💡 слева.</p>}
        {v.report && v.report.flight === v.flight - 1 && v.report.lines.map((l) => <p class="news">{l}</p>)}
        <PlanLine v={v} actions={{ ...actions, focusSector: (i) => { offerHidden.value = true; actions.focusSector(i); } }} />
        <div class="offer-cards">
          {v.offer.map((c) => (
            <div key={c.uid} class={`ocard ${c.kind}`}>
              <CardFace c={c} />
              <button class="active" disabled={full} onClick={() => actions.colony({ type: 'takeCard', uid: c.uid })}>Взять</button>
              <button class="scrap" onClick={() => actions.colony({ type: 'scrapCard', uid: c.uid })} title="Убрать эту карту из колоды навсегда и не брать ничего">Списать навсегда</button>
            </div>
          ))}
        </div>
        {full && <p class="warn">В руке уже {COLONY.handLimit} карт. Сбрось лишнюю внизу или спиши карту из груза</p>}
        <div class="row">
          <button disabled={v.data < COLONY.rerollData} onClick={() => actions.colony({ type: 'rerollOffer' })}>Другой груз · {COLONY.rerollData} 🧬 (есть {v.data})</button>
          <button onClick={() => (offerHidden.value = true)}>Посмотреть на карту</button>
          <button onClick={() => actions.colony({ type: 'skipOffer' })}>Ничего не брать</button>
          <span class="muted">В колоде {v.deck.draw}, в сбросе {v.deck.discard}</span>
        </div>
      </div>
    </div>
  );
}

export function ColonyOver({ actions }: { actions: ColonyActions }) {
  const h = hud.value;
  const v = h?.colony;
  if (!h?.over || !v) return null;
  const win = h.over === 'victory';
  return (
    <div class={`panel gameover ${win ? 'victory' : ''}`}>
      <b>{win ? 'Луна наша' : 'Луна потеряна'}</b>
      <div>{h.over === 'bankrupt' ? `Долг больше ${fmt(COLONY.debt.limit)} ¢ держался ${COLONY.debt.weeks} недели. Земля закрыла проект.` : v.ending}</div>
      <div class="after-action-report">
        <div><span>Рейсов</span><strong>{v.flight}</strong></div>
        <div><span>Земля</span><strong>{v.mine} : {v.theirs}</strong></div>
        <div><span>Жители</span><strong>{fmt(h.stats.population)}</strong></div>
        <div><span>Отбито ударов</span><strong>{v.tally.repelled}</strong></div>
        <div><span>Взято штурмом</span><strong>{v.tally.stormed}</strong></div>
        <div><span>Потеряно участков</span><strong>{v.tally.lost}</strong></div>
        <div><span>Разыграно карт</span><strong>{v.tally.played}</strong></div>
      </div>
      <button onClick={() => { picked.value = null; opened.value = null; offerHidden.value = false; actions.newGame(); }}>Новая партия</button>
    </div>
  );
}
