// Итог партии на Луне: очки, звёзды, рекорд и один совет на следующую попытку.
import { COLONY } from '@avi/data';
import type { ColonyView } from './colonyView';

const KEY = 'avi-town.colony.best';

/** Очки складываются из того, за что игра хвалит: земля, люди, отбитые удары, быстрая победа. */
export function scoreOf(v: ColonyView, people: number, win: boolean): number {
  const t = v.tally;
  const speed = win ? (COLONY.flights - v.flight) * 60 : 0;
  return Math.max(0, Math.round(v.mine * 100 + people / 2 + t.repelled * 50 + t.stormed * 80 - t.lost * 40 + speed + (win ? 500 : 0)));
}

/** Звёзды победы: за саму победу, за партию без потерь и за скорость. */
export function starsOf(v: ColonyView, win: boolean): { got: boolean; text: string }[] {
  const fast = COLONY.flights - 4;
  return [
    { got: win, text: 'победа' },
    { got: win && v.tally.lost === 0, text: 'ни одного потерянного участка' },
    { got: win && v.flight <= fast, text: `не позже ${fast}-го рейса` },
  ];
}

/** Записать результат; true - это лучший результат. */
export function saveBest(score: number): boolean {
  try {
    const best = Number(localStorage.getItem(KEY) ?? 0);
    if (score > best) localStorage.setItem(KEY, String(score));
    return score > 0 && score >= best;
  } catch { return false; }
}
export const bestScore = () => { try { return Number(localStorage.getItem(KEY) ?? 0); } catch { return 0; } };

/** Что попробовать в следующий раз: самая заметная слабость этой партии. */
export function nextTime(v: ColonyView, over: string): string {
  if (over === 'bankrupt') return 'Сначала жильё и торговля, потом новая земля: каждый участок стоит денег каждый день.';
  if (v.tally.lost >= 2) return 'Ставь зенитные батареи на границе заранее: они защищают участок постоянно, а отряд успеет туда, где не хватает.';
  if (v.tally.stormed === 0) return 'Попробуй штурм: два отряда рядом с зелёным участком забирают его у пришельцев, и счёт меняется сразу на два.';
  if (v.tally.played < 5) return 'Разыгрывай больше карт: законы работают до конца партии, чем раньше принял - тем больше пользы.';
  return 'Занимай участки со звездой первыми: они идут в счёт за два.';
}
