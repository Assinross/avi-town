// Советник партии: одно самое нужное и выполнимое действие. Без разметки, чтобы проверять его прогонами.
import { BUILDING_BY_ID, COLONY } from '@avi/data';
import type { ColonyView } from './colonyView';
import type { CitySummary, HudState } from './store';

export type AdviceGo = 'zones' | 'infra' | 'map' | 'start';
export type AdviceCity = Pick<HudState, 'money' | 'speed' | 'stats'> & { summary: Pick<CitySummary, 'zones' | 'free'> };

/** Сколько оставлять в казне, когда занимаешь землю: на защиту и новые дома. */
const RESERVE = 800;
const fmt = (n: number) => n.toLocaleString('ru-RU');

/** Одно самое нужное действие прямо сейчас: игроку не надо помнить правила. */
export function advice(v: ColonyView, h: AdviceCity): { text: string; go?: AdviceGo } {
  const z = h.summary.zones, s = h.stats;
  const lots = (k: 'R' | 'C' | 'I' | 'A') => z[k].slice(0, 4).reduce((a, n) => a + n, 0);
  const strike = v.plan?.kind === 'strike' ? v.plan : null;
  const target = strike && v.sectors[strike.target];
  // Совет показываем, только если его можно выполнить: неподъёмный заслонил бы остальные
  if (strike && target && target.defense < strike.power) {
    const gap = strike.power - target.defense;
    const gun = v.hand.find((c) => c.id.startsWith('aa_') && c.affordable);
    // Свободный отряд - самая дешёвая защита, если успеет дойти
    const due = v.days - 1;
    const coming = v.squads.filter((x) => x.to?.sector === strike.target).reduce((a, x) => a + x.power, 0);
    const near = v.squads.filter((x) => x.reach[strike.target] <= due).sort((a, b) => b.power - a.power)[0];
    if (coming < gap && near) return { text: `Отправь отряд ${near.name} на ${strike.code}: +${near.power} к защите. Выбери отряд, затем участок`, go: 'map' };
    if (coming >= gap) return { text: `Отряд идёт на ${strike.code}: когда дойдёт, защиты хватит` };
    if (target.idle.some((x) => x.includes(': нет тока'))) return { text: `Батарея на ${strike.code} без тока: соедини её дорогой с реактором` };
    if (gun) return { text: `Поставь карту "${gun.name}" на ${strike.code}: не хватает ${gap} к защите` };
    if (v.canMobilize && h.money >= v.mobilizeCost && gap <= COLONY.mobilize.max - v.mobilized) return { text: `Участку ${strike.code} не хватает ${gap} к защите: добавь её за деньги кнопкой выше` };
  }
  if (h.money < 0) return { text: 'Ты в долгу. Не трать деньги, пока доход не закроет минус' };
  const price = (id: string) => BUILDING_BY_ID[id].cost.money ?? 0;
  if (s.powerCap > 0 && s.powerUsed > s.powerCap * 0.9 && h.money >= price('plant')) return { text: 'Ток на исходе: нужен ещё один реактор', go: 'infra' };
  if (s.waterCap > 0 && s.waterUsed > s.waterCap * 0.9 && h.money >= price('pump')) return { text: 'Вода на исходе: дома не растут. Нужна ещё одна ледовая станция', go: 'infra' };
  if (!lots('A')) return { text: 'Разметь фермы: жителям нужна еда. Улица к ним проложится сама', go: 'zones' };
  if (lots('C') + lots('I') === 0) return { text: 'Разметь торговлю или промзону: жителям нужна работа', go: 'zones' };
  const spare = h.summary.free;
  if (s.foodProd < s.foodUse && !spare.A) return { text: 'Еды меньше, чем едят: разметь ещё фермы', go: 'zones' };
  if (s.demand.I > 0 && spare.I < 3) return { text: 'Не хватает работы: разметь промзону подальше от жилья', go: 'zones' };
  if (s.demand.C > 0 && spare.C < 3) return { text: 'Не хватает магазинов: разметь торговлю рядом с жильём', go: 'zones' };
  if (s.demand.R > 0 && spare.R < 6) return { text: 'Люди хотят переехать: разметь ещё жильё, улица проложится сама', go: 'zones' };
  if (v.orders > 0) {
    const weak = v.sectors.find((x) => x.owner === 'alien' && x.reachable && !x.storming && x.garrison <= x.force.power);
    if (weak && h.money >= COLONY.assault.money) return { text: `Отряд сильнее гарнизона: возьми ${weak.code} штурмом`, go: 'map' };
    // Сначала опередить пришельцев, затем ценная земля
    const worth = (x: ColonyView['sectors'][number]) => (v.plan?.target === x.index ? 2 : 0) + (COLONY.sectors[x.kind].worth ?? 1);
    const free = v.sectors.filter((x) => x.owner === 'none' && x.reachable).sort((a, b) => worth(b) - worth(a))[0];
    if (free && h.money >= v.claimCost + RESERVE) {
      const why = v.plan?.target === free.index ? ': пришельцы потеряют ход' : COLONY.sectors[free.kind].worth ? ': он идёт в счёт за два' : '';
      return { text: `Отдай приказ рейса: займи ${free.code}${why}. Улица к нему проложится сама`, go: 'map' };
    }
  }
  const play = v.hand.find((c) => c.affordable && (c.kind === 'policy' ? v.policies.length < COLONY.policyLimit
    : c.kind === 'order' ? !['shield', 'decoy', 'loan'].includes(c.id) && !(c.id === 'scouts' && v.orders > 0) : false));
  if (play) return { text: `Разыграй карту "${play.name}" внизу: денег хватает` };
  // Земля важнее зданий: советуем строить, когда хватает и на следующий участок. Шахте нужна руда, место выбирает игрок
  const built = v.hand.find((c) => c.kind === 'building' && c.id !== 'mine' && c.affordable && h.money >= c.money + RESERVE + v.claimCost);
  if (built?.id.startsWith('aa_')) {
    // Батарея нужна там, где рядом пришельцы, а защиты меньше всего
    const edge = v.sectors.filter((x) => x.owner === 'human' && x.passes.some((p) => v.sectors.some((y) => y.code === p && y.owner === 'alien'))).sort((a, b) => a.defense - b.defense)[0];
    if (edge) return { text: `Поставь карту "${built.name}" на ${edge.code}: рядом пришельцы, а защиты там всего ${edge.defense}` };
  } else if (built) return { text: `Построй "${built.name}" из карты внизу: денег хватает, улица проложится сама` };
  const raw = v.hand.find((c) => !c.plus);
  if (raw && v.data >= COLONY.upgradeData + COLONY.extraData) return { text: `Данных накопилось ${v.data}: нажми карту "${raw.name}" внизу и улучши её - станет дешевле и сильнее` };
  if (h.speed === 0) return { text: 'Запусти время: город будет расти до следующего груза', go: 'start' };
  if (v.orders > 0 && v.sectors.some((x) => x.owner === 'none' && x.reachable)) return { text: `Копи на новый участок: нужно ${fmt(v.claimCost)} ¢ и ${fmt(RESERVE)} ¢ в запас на оборону` };
  return { text: 'Всё идёт по плану. Ускорь время до следующего груза' };
}
