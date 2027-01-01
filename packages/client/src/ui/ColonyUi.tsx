// Экран борьбы за землю: карта участков и приказ рейса, груз на выбор, рука, законы, итог партии.
import { signal } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import { CARD_BY_ID, COLONY } from '@avi/data';
import { landAt } from '@avi/sim';
import { shootEndArt } from '../render/cardArt';
import { bestScore, nextTime, saveBest, scoreOf, starsOf } from './finale';
import { iconInner } from './icons';
import { advice, type AdviceGo } from './advice';
import type { ColonyCommand } from '@avi/sim';
import { card as tileCard, cardArt, drawer, flash, flightLeft, hud, selectedSquad, tool } from './store';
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
const phone = () => window.innerWidth <= 700;
const folded = signal(phone());
export const openLandMap = () => { folded.value = false; };
/** Груз свёрнут, чтобы посмотреть на карту города. */
const offerHidden = signal(false);
/** Решил взять из груза две карты: данные спишутся вместе с первой. */
const twice = signal(false);

function Price({ c }: { c: CardView }) {
  if (!c.money && !c.metal) return <span class="cprice free">бесплатно</span>;
  return <span class={`cprice ${c.affordable ? '' : 'neg'}`}>{c.money ? `${fmt(c.money)} ¢` : ''}{c.metal ? <span class="metal"> ⛏{c.metal}</span> : ''}</span>;
}

/** Снимок карты; пока не готов - значок. */
function CardPic({ c, big }: { c: CardView; big?: boolean }) {
  const src = cardArt.value[c.id];
  return src ? <img class={`cart ${big ? 'big' : ''}`} src={src} alt="" draggable={false} /> : <span class={big ? 'cicon' : 'hicon'}>{c.icon}</span>;
}

function CardFace({ c }: { c: CardView }) {
  return (
    <>
      <span class="ckind">{KIND_NAME[c.kind]}{c.plus ? ' · улучшена' : ''}</span>
      <CardPic c={c} big />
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
  if (v.offer || v.event) return null;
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
  const why = v.offer ? 'Сначала разбери груз' : !s.reachable ? 'Нет прохода с твоей земли' : v.orders < 1 ? 'Приказ этого рейса уже отдан' : null;
  const squadWhy = s.storming ? 'Штурм уже идёт' : s.force.power < s.garrison ? `Сила отрядов ${s.force.power}, гарнизон ${s.garrison}. Новые отряды дают карты "Десантники"` : null;
  const helpers = v.squads.filter((x) => s.index in x.reach);
  const price = s.owner === 'none' ? v.claimCost : COLONY.assault.money;
  const poor = h.money < price ? 'Не хватает денег' : null;
  return (
    <div class="sinfo">
      <b>{s.code} · {def.icon} {def.name}</b>
      <span class="muted">{def.bonus}</span>
      <span class="muted">Проходы: {s.passes.join(', ')}{s.gorge ? ` · теснина, защита +${COLONY.defense.gorge}` : ''}</span>
      {s.owner === 'human' && <>
        <span>Защита {s.defense}: {s.parts.map(([n, x]) => `${n} ${x}`).join(', ')}</span>
        {s.idle.map((x) => <span class="warn">{x}</span>)}
        <span>Прочность {'■'.repeat(s.hp)}{'□'.repeat(Math.max(0, s.maxHp - s.hp))}</span>
      </>}
      {s.owner === 'alien' && !squadWhy && <span class="muted">Пойдут: {s.force.names.join(', ')}. Сила {s.force.power} против {s.garrison}, потеряют {COLONY.assault.squadLoss}</span>}
      {s.owner !== 'human' && def.cards.length > 0 && <span class="muted">Добавит в колоду: {def.cards.map((id) => CARD_NAMES[id]).join(', ')}</span>}
      {/* Действие прилипает к низу панели: его видно на любом экране */}
      {s.owner !== 'human' && <div class="act">
        {s.owner === 'none' && <button class="main" disabled={!!(why ?? poor)} onClick={() => { if (actions.colony({ type: 'claimSector', sector: s.index })) { picked.value = null; folded.value = phone(); } }}>🚩 Занять · {fmt(price)} ¢</button>}
        {s.owner === 'alien' && <button class="main" disabled={!!(why ?? squadWhy ?? poor)} onClick={() => actions.colony({ type: 'assaultSector', sector: s.index })}>⚔ Штурм · {fmt(price)} ¢</button>}
        {s.owner !== 'human' && (why ?? (s.owner === 'alien' ? squadWhy : null) ?? poor) && <span class="warn">{why ?? (s.owner === 'alien' ? squadWhy : null) ?? poor}</span>}
      </div>}
      {s.owner === 'human' && helpers.length > 0 && <div class="act">
        {helpers.map((x) => (
          <button onClick={() => { if (actions.colony({ type: 'moveSquad', squad: x.id, sector: s.index })) selectedSquad.value = null; }}>🪖 Привести {x.name} из {x.code} · +{x.power}, {days(x.reach[s.index])}</button>
        ))}
      </div>}
    </div>
  );
}

const days = (n: number) => `${n.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} дн.`;

/** Отправить выбранный отряд на участок; false - отряд не выбран или участок не свой. */
export function sendSquad(v: ColonyView, sector: number, order: (cmd: ColonyCommand) => boolean): boolean {
  const squad = v.squads.find((x) => x.id === selectedSquad.value);
  if (!squad || v.sectors[sector]?.owner !== 'human' || squad.sector === sector) return false;
  if (order({ type: 'moveSquad', squad: squad.id, sector })) {
    flash(`${squad.name} идёт на ${v.sectors[sector].code}`);
    selectedSquad.value = null;
  }
  return true;
}

/** Отряды: выбрал отряд, потом участок. */
function Squads({ v }: { v: ColonyView }) {
  const sel = v.squads.find((x) => x.id === selectedSquad.value);
  return (
    <div class="troops">
      <div class="troop-row">
        {v.squads.map((s) => (
          <button key={s.id} class={`troop ${s.id === sel?.id ? 'sel' : ''} ${s.to ? 'go' : ''}`} disabled={!!s.to}
            title={s.to ? `${s.name} в пути, будет через ${days(s.to.days)}` : `${s.name}: сила ${s.power}, даёт +${s.power} к защите участка ${s.code}`}
            onClick={() => (selectedSquad.value = s.id === sel?.id ? null : s.id)}>🪖 {s.name} {s.power} · {s.to ? `${s.to.assault ? '⚔' : '→'} ${s.to.code}` : s.code}</button>
        ))}
        {!v.squads.length && <span class="muted">Отрядов нет. Их дают карты "Десантники"</span>}
      </div>
      {sel && <span class="order-left">Нажми свой участок - {sel.name} пойдёт туда. На зелёный - откроется штурм</span>}
    </div>
  );
}

const CARD_NAMES: Record<string, string> = Object.fromEntries(Object.values(CARD_BY_ID).map((c) => [c.id, c.name]));

/** Контур каждого участка одной строкой для SVG; считается один раз на карту. */
let drawn: { land: string; paths: string[]; borders: string } | null = null;
function landPaths(land: string, size: number) {
  if (drawn?.land === land) return drawn;
  const paths: string[] = Array(16).fill('');
  for (let y = 0; y < size; y++) for (let x = 0; x < size;) {
    const s = landAt(land, y * size + x);
    let end = x + 1;
    while (end < size && landAt(land, y * size + end) === s) end++;
    // Запас 0.05 закрывает волосяные щели между строками
    if (s >= 0) paths[s] += `M${x} ${y}h${end - x}v1.05h${x - end}z`;
    x = end;
  }
  // Границы земель, между которыми нет гор: здесь открытый проход
  let borders = '';
  for (let i = 0; i < land.length; i++) {
    const x = i % size, y = Math.floor(i / size), s = landAt(land, i);
    const other = (n: number) => s >= 0 && landAt(land, n) >= 0 && landAt(land, n) !== s;
    if (x < size - 1 && other(i + 1)) borders += `M${x + 1} ${y}v1`;
    if (y < size - 1 && other(i + size)) borders += `M${x} ${y + 1}h1`;
  }
  drawn = { land, paths, borders };
  return drawn;
}

/** Карта участков: настоящая форма земли, между участками - горы и проходы. */
function LandMap({ v, actions }: { v: ColonyView; actions: ColonyActions }) {
  const { paths, borders } = landPaths(v.land, v.size);
  const pick = (i: number) => {
    if (sendSquad(v, i, actions.colony)) { picked.value = i; return; }
    picked.value = picked.value === i ? null : i;
    actions.focusSector(i);
  };
  const mid = (i: number) => `${(v.centers[i] % v.size) + 0.5},${Math.floor(v.centers[i] / v.size) + 0.5}`;
  const order = [...v.sectors].sort((a, b) => Number(picked.value === a.index) - Number(picked.value === b.index));
  return (
    <svg class="landmap" viewBox={`0 0 ${v.size} ${v.size}`}>
      {order.map((s) => {
        const def = COLONY.sectors[s.kind];
        return (
          <g key={s.index} role="button" tabIndex={0} aria-label={`${s.code}: ${def.name}`}
            class={`land ${s.owner} ${v.orders && s.owner !== 'human' && s.reachable ? 'can' : ''} ${picked.value === s.index ? 'sel' : ''} ${v.plan?.target === s.index ? `aim ${v.plan.kind}` : ''} ${s.owner === 'human' && s.hp < s.maxHp ? 'hurt' : ''}`}
            onClick={() => pick(s.index)} onKeyDown={(e) => { if (e.key === 'Enter') pick(s.index); }}>
            <title>{`${s.code}: ${def.name}. ${def.bonus}`}</title>
            <path d={paths[s.index]} />
          </g>
        );
      })}
      <path class="borders" d={borders} />
      {/* Подписи поверх всех участков, иначе соседний участок срезает край */}
      {v.sectors.map((s) => {
        const at = v.centers[s.index], x = Math.min(v.size - 7.5, Math.max(7.5, (at % v.size) + 0.5)), y = Math.floor(at / v.size) + 0.5;
        const def = COLONY.sectors[s.kind];
        const signs = [def.icon, ...(def.worth ? ['★'] : []), ...(v.squads.some((q) => q.sector === s.index && !q.to) ? ['🪖'] : [])];
        return (
          <g key={s.index} class={`mark ${s.owner} ${v.orders && s.owner === 'none' && s.reachable ? 'can' : ''}`}>
            {signs.map((sign, i) => (
              <g key={sign} class="sign" transform={`translate(${x - signs.length * 2.6 + i * 5.2} ${y - 5}) scale(0.21)`} dangerouslySetInnerHTML={{ __html: iconInner(sign) }} />
            ))}
            <text class="num" x={x} y={y + 4.6}>{s.owner === 'human' ? `${s.code} · ${s.defense}` : s.owner === 'alien' ? `${s.code} · ${s.garrison}` : s.code}</text>
          </g>
        );
      })}
      {v.plan && v.plan.route.length > 1 && <polyline class={`way ${v.plan.kind}`} points={v.plan.route.map(mid).join(' ')} />}
      {v.squads.map((s) => s.to && <polyline key={s.id} class="way ours" points={`${mid(s.sector)} ${mid(s.to.sector)}`} />)}
    </svg>
  );
}

/** Левая панель: счёт, ход соперника, карта участков и действие с выбранным участком. */
export function ColonyPanel({ actions }: { actions: ColonyActions }) {
  const v = hud.value?.colony;
  if (!v) return null;
  const sel = picked.value === null ? null : v.sectors[picked.value];
  // С инструментом в руке на телефоне нужна земля, а не панель
  const shut = folded.value || (phone() && tool.value !== 'inspect');
  return (
    <div class="panel colony">
      <div class="colony-head">
        <button class="fold" onClick={() => (folded.value = !folded.value)} title={folded.value ? 'Показать карту участков' : 'Свернуть карту участков'}>{folded.value ? '▸' : '▾'} Рейс {v.flight}/{COLONY.flights}</button>
        <span title={`Счёт земли: участок - 1, ценный со звездой - 2. ${COLONY.winScore} - победа сразу. После последнего рейса побеждает тот, у кого больше`}>🧑‍🚀 {v.mine} : {v.theirs} 👾</span>
        <span title="Общая сила отрядов. Для штурма нужна не меньше гарнизона">🪖 {v.squad}</span>
        <span title={`Данные: ${COLONY.upgradeData} - улучшить карту в руке, ${COLONY.rerollData} - новый набор груза, ${COLONY.extraData} - вторая карта из груза`}>🧬 {v.data}</span>
      </div>
      <FlightBar v={v} />
      <PlanLine v={v} actions={actions} />
      {!sel && <Advice v={v} actions={actions} />}
      {!shut && <>
      <LandMap v={v} actions={actions} />
      <Squads v={v} />
      {sel ? <SectorInfo s={sel} v={v} actions={actions} />
        : <span class={v.orders ? 'order-left' : 'muted'}>{v.orders ? `Приказов: ${v.orders}. Нажми светлый участок, к нему есть проход: свободный можно занять, зелёный - взять штурмом` : `Приказ отдан. Новый рейс через ${v.days} дн.`}</span>}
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
        <div class={`panel copen ${open.kind}`}>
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
            <CardPic c={c} /><b>{c.name}{c.plus ? '+' : ''}</b><Price c={c} />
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
  const two = twice.value && v.data >= COLONY.extraData && v.offer.length > 1 && v.hand.length < COLONY.handLimit - 1;
  return (
    <div class="offer-wrap">
      <div class="panel offer">
        <h2>📦 Рейс {v.flight} из {COLONY.flights}: {two ? 'возьми две карты' : v.offer.length < COLONY.offerSize ? 'возьми ещё одну карту' : 'возьми одну карту'}</h2>
        {v.flight === 1 && <p>Цель: набрать {COLONY.winScore} очков земли раньше пришельцев. Участок - очко, со звездой ★ - два.</p>}
        {v.report && v.report.flight === v.flight - 1 && v.report.lines.map((l) => <p class="news">{l}</p>)}
        <PlanLine v={v} actions={{ ...actions, focusSector: (i) => { offerHidden.value = true; actions.focusSector(i); } }} />
        <div class="offer-cards">
          {v.offer.map((c) => (
            <div key={c.uid} class={`ocard ${c.kind}`}>
              <CardFace c={c} />
              <button class="active" disabled={full} onClick={() => { if (actions.colony({ type: 'takeCard', uid: c.uid, extra: two })) twice.value = false; }}>Взять</button>
              <button class="scrap" onClick={() => actions.colony({ type: 'scrapCard', uid: c.uid })} title="Убрать эту карту из колоды навсегда и не брать ничего">Списать навсегда</button>
            </div>
          ))}
        </div>
        {full && <div class="swap">
          <p class="warn">В руке уже {COLONY.handLimit} карт. Нажми лишнюю, чтобы освободить место: она вернётся в колоду</p>
          <div class="row">{v.hand.map((c) => (
            <button key={c.uid} title={c.text} onClick={() => actions.colony({ type: 'discardCard', uid: c.uid })}><CardPic c={c} />{c.name}{c.plus ? '+' : ''}</button>
          ))}</div>
        </div>}
        <div class="row">
          {v.offer.length > 1 && v.hand.length < COLONY.handLimit - 1 && <button class={two ? 'on' : ''} aria-pressed={two} disabled={v.data < COLONY.extraData} onClick={() => (twice.value = !two)} title="Данные спишутся, когда возьмёшь первую карту">Взять две · {COLONY.extraData} 🧬</button>}
          <button disabled={v.data < COLONY.rerollData} onClick={() => actions.colony({ type: 'rerollOffer' })}>Другой груз · {COLONY.rerollData} 🧬 (есть {v.data})</button>
          <button onClick={() => (offerHidden.value = true)}>Посмотреть на карту</button>
          <button onClick={() => actions.colony({ type: 'skipOffer' })}>Ничего не брать</button>
          <span class="muted">В колоде {v.deck.draw}, в сбросе {v.deck.discard}</span>
        </div>
      </div>
    </div>
  );
}

/** Событие рейса: история и два ответа с видимыми последствиями. */
export function ColonyEvent({ actions }: { actions: ColonyActions }) {
  const h = hud.value, v = h?.colony, e = v?.event;
  if (!e || v.offer || h?.over) return null;
  const art = cardArt.value[e.art];
  return (
    <div class="offer-wrap">
      <div class="panel offer event">
        {art && <img class="cart big" src={art} alt="" draggable={false} />}
        <h2>{e.name}</h2>
        <p>{e.text}</p>
        <PlanLine v={v} actions={actions} />
        <div class="answers">
          {e.options.map((o, i) => (
            <button key={o.label} class="answer" disabled={!o.can} onClick={() => actions.colony({ type: 'answerEvent', choice: i })}>
              <b>{o.label}</b>
              {o.chance === null ? <span>{o.fx}</span> : <>
                <span class="good">{o.chance}%: {o.fx}</span>
                <span class="bad">{100 - o.chance}%: {o.lose}</span>
              </>}
              {!o.can && <small>Не хватает запасов</small>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Итог закрыт, чтобы рассмотреть город. */
const overHidden = signal(false);

export function ColonyOver({ actions }: { actions: ColonyActions }) {
  const h = hud.value, v = h?.colony, over = h?.over;
  const win = over === 'victory', score = v ? scoreOf(v, h.stats.population, win) : 0;
  const [record, setRecord] = useState(false);
  useEffect(() => {
    if (!over) { overHidden.value = false; return; }
    shootEndArt(win);
    setRecord(saveBest(score));
  }, [over]);
  if (!over || !v) return null;
  if (overHidden.value) return <button class="offer-back" onClick={() => (overHidden.value = false)}>Итог партии</button>;
  const art = cardArt.value[win ? 'end_win' : 'end_loss'];
  const facts: [string, string | number][] = [
    ['Земля', `${v.mine} : ${v.theirs}`], ['Жители', fmt(h.stats.population)], ['Рейсов', `${v.flight} из ${COLONY.flights}`],
    ['Отбито ударов', v.tally.repelled], ['Взято штурмом', v.tally.stormed], ['Потеряно участков', v.tally.lost],
  ];
  return (
    <div class="offer-wrap">
      <div class={`panel offer finale ${win ? 'win' : 'loss'}`}>
        <div class="finale-art">{art && <img src={art} alt="" draggable={false} />}</div>
        <h2>{win ? 'Луна наша!' : 'Луна потеряна'}</h2>
        <p>{over === 'bankrupt' ? `Долг больше ${fmt(COLONY.debt.limit)} ¢ держался ${COLONY.debt.weeks} недели. Земля закрыла проект.` : v.ending}</p>
        {win && <div class="stars">{starsOf(v, win).map((s) => <span key={s.text} class={s.got ? 'got' : ''}><i>★</i>{s.text}</span>)}</div>}
        <div class="score"><b>{fmt(score)}</b><span>{record && win ? 'очков - новый рекорд' : `очков, рекорд ${fmt(bestScore())}`}</span></div>
        <div class="facts">{facts.map(([k, x]) => <div key={k}><b>{x}</b><span>{k}</span></div>)}</div>
        <p class="next">💡 В следующий раз: {nextTime(v, over)}</p>
        <div class="row">
          <button class="main" onClick={() => { picked.value = null; opened.value = null; offerHidden.value = false; actions.newGame(); }}>Новая партия</button>
          <button onClick={() => (overHidden.value = true)}>Посмотреть на город</button>
        </div>
      </div>
    </div>
  );
}
