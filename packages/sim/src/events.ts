// События рейса: в середине рейса на базе что-то случается, и игрок выбирает один из двух ответов.
// Последствия показаны заранее; у рискованного ответа виден шанс. Пока ответа нет, время стоит.

import { COLONY, EVENT_BY_ID, EVENTS, type EventFx } from '@avi/data';
import type { ColonyState } from './colony';
import { nextInt } from './rng';
import { addSquad } from './squads';
import type { World } from './world';

/** Подходит ли событие сейчас: удар объявлен, людей достаточно, рейс не слишком ранний. */
function fits(w: World, c: ColonyState, id: string): boolean {
  const e = EVENT_BY_ID[id];
  if (c.flight < (e.from ?? 2) || c.seen.includes(id)) return false;
  // Время стоит, пока нет ответа: хотя бы один должен быть по карману
  if (!e.options.some((_, i) => canAnswer(w, i, id))) return false;
  if (e.need === 'people') return w.stats.population >= 100;
  if (e.need === 'strike') return c.plan?.kind === 'strike';
  return e.need !== 'plan' || !!c.plan;
}

/** День рейса, в который приходит событие. */
export function eventDay(w: World) {
  const c = w.colony!;
  if (c.flight < 2 || c.event || (w.day - 1) % COLONY.daysPerFlight !== COLONY.events.day) return;
  const pool = EVENTS.filter((e) => fits(w, c, e.id));
  if (!pool.length) return;
  c.event = pool[nextInt(w.rng, pool.length)].id;
  // Недавние истории не повторяются
  c.seen = [...c.seen, c.event].slice(-COLONY.events.memory);
  w.revision++;
}

/** Хватает ли запасов на ответ, даже если риск не удастся. Ответ без трат доступен и в долгу. */
export function canAnswer(w: World, choice: number, id = w.colony?.event ?? ''): boolean {
  const o = EVENT_BY_ID[id]?.options[choice];
  const afford = (have: number, change = 0) => change >= 0 || have + change >= 0;
  return !!o && [o.fx, o.lose ?? {}].every((fx) => afford(w.money, fx.money) && afford(w.resources.metal, fx.metal) && afford(w.food, fx.food));
}

export function answerEvent(w: World, choice: number): boolean {
  const c = w.colony!, e = EVENT_BY_ID[c.event ?? ''], o = e?.options[choice];
  if (!o || !canAnswer(w, choice)) return false;
  const won = o.chance === undefined || nextInt(w.rng, 100) < o.chance;
  const fx = won ? o.fx : o.lose ?? {};
  w.money += (fx.money ?? 0) + Math.min(2000, (fx.perResident ?? 0) * w.stats.population);
  w.resources.metal += fx.metal ?? 0;
  w.food += fx.food ?? 0;
  c.data += fx.data ?? 0;
  c.orders += fx.orders ?? 0;
  c.debtDay += fx.debtDay ?? 0;
  // Настроение события - та же память, что у тёмной ночи: тает по дням
  c.gloom -= fx.mood ?? 0;
  if (fx.squad) addSquad(w, fx.squad);
  // Карта ложится наверх колоды и приходит со следующим грузом
  if (fx.card) c.draw.push({ uid: c.nextUid++, id: fx.card });
  if (c.plan?.kind === 'strike') {
    c.plan.power = Math.max(1, c.plan.power + (fx.power ?? 0));
    c.shield += fx.shield ?? 0;
  }
  if (fx.cancel) { c.plan = null; c.shield = 0; c.mobilized = 0; }
  c.event = null;
  w.events.push({ type: 'eventResult', text: `${o.chance === undefined ? e.name : won ? 'Удача' : 'Не повезло'}: ${fxText(fx)}`, good: won });
  return true;
}

const signed = (n: number) => `${n > 0 ? '+' : '-'}${Math.abs(n).toLocaleString('ru-RU')}`;
/** Последствия словами: один источник и для кнопок, и для итога. */
export function fxText(fx: EventFx, cardName = (id: string) => id): string {
  const out: string[] = [];
  if (fx.money) out.push(`${signed(fx.money)} ¢`);
  if (fx.perResident) out.push(`+${fx.perResident} ¢ за каждого жителя`);
  if (fx.metal) out.push(`${signed(fx.metal)} металла`);
  if (fx.food) out.push(`${signed(fx.food)} еды`);
  if (fx.data) out.push(`${signed(fx.data)} к данным`);
  if (fx.squad) out.push(`новый отряд силой ${fx.squad}`);
  if (fx.orders) out.push(`+${fx.orders} приказ в этом рейсе`);
  if (fx.mood) out.push(`довольство ${signed(fx.mood)} на несколько дней`);
  if (fx.power) out.push(`объявленный удар ${fx.power < 0 ? 'слабее' : 'сильнее'} на ${Math.abs(fx.power)}`);
  if (fx.shield) out.push(`+${fx.shield} к защите от удара`);
  if (fx.cancel) out.push('ход пришельцев отменён');
  if (fx.card) out.push(`карта "${cardName(fx.card)}" в следующем грузе`);
  if (fx.debtDay) out.push(`-${fx.debtDay} ¢ каждый день до конца партии`);
  return out.join(', ') || 'ничего не случилось';
}
