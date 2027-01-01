// Обучение: при первой встрече с событием останавливает время, обводит нужное место и говорит,
// что нажать. Пройденные уроки помнит браузер, выключается в настройках.
import { signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { cityPanels, drawer, hud, selectedSquad, tool } from './store';
import { LESSONS, type Lesson, type LessonCtx } from './lessons';

const KEY = 'avi-town.coach';
interface Saved { off: boolean; seen: string[] }
function load(): Saved {
  try { return { off: false, seen: [], ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return { off: false, seen: [] }; }
}
const saved = signal<Saved>(load());
function keep(next: Saved) {
  saved.value = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* хранилище выключено */ }
}
export const coachOn = () => !saved.value.off;
export const setCoach = (on: boolean) => keep({ ...saved.value, off: !on });
export const restartCoach = () => keep({ off: false, seen: [] });

/** Место на экране, куда показывает урок о карте; считает main.tsx каждый кадр. */
export const coachSpot = signal<{ x: number; y: number } | null>(null);

const touch = matchMedia('(pointer: coarse)').matches;
const GAP = 14;

export function Coach({ setSpeed, openMap }: { setSpeed: (n: number) => void; openMap: () => void }) {
  const h = hud.value, v = h?.colony;
  const [shown, setShown] = useState<string | null>(null);
  /** Скорость до урока: её вернём, когда уроки закончатся. */
  const before = useRef<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);

  const ctx: LessonCtx | null = h && v && !h.over ? { v, h, touch, selected: selectedSquad.value !== null, zoning: tool.value.startsWith('zone') } : null;
  const fresh = (l: Lesson) => !saved.value.seen.includes(l.id);
  // Открытое окно или меню стройки урок не перебивает
  const busy = drawer.value !== null || cityPanels.some((p) => p.value);
  const current = LESSONS.find((l) => l.id === shown);
  // Игрок взял инструмент - сначала урок о нём, прерванный вернётся следом
  const tooled = ctx && !busy ? LESSONS.find((l) => l.id === 'zone' && fresh(l) && l.when(ctx)) : undefined;
  const lesson = !ctx || saved.value.off ? undefined
    : tooled ? tooled
    // Урок с делом ждёт, пока оно возможно: прилетел груз или начался бой - покажем позже
    : current && fresh(current) && (!current.done || current.done(ctx) || current.when(ctx)) ? current
      : busy ? undefined : LESSONS.find((l) => fresh(l) && l.when(ctx));
  const id = lesson?.id ?? null;
  const pass = () => { if (lesson) keep({ ...saved.value, seen: [...saved.value.seen, lesson.id] }); };
  const over = !!lesson && !!ctx && (lesson.done ? lesson.done(ctx) : !lesson.when(ctx));

  useEffect(() => { if (over) pass(); }, [over, id]);
  useEffect(() => {
    setShown(id);
    if (id) {
      before.current ??= hud.value!.speed;
      setSpeed(0);
      if (lesson!.map) openMap();
    } else if (before.current !== null) {
      // Игрок сам успел пустить время - его выбор важнее
      if (hud.value && hud.value.speed === 0 && before.current) setSpeed(before.current);
      before.current = null;
    }
  }, [id]);

  // Рамка и карточка следуют за целью: панели двигаются, камера тоже
  useLayoutEffect(() => {
    if (!lesson) return;
    let raf = 0;
    const place = () => {
      raf = requestAnimationFrame(place);
      const card = box.current, mark = ring.current;
      if (!card || !mark) return;
      const W = window.innerWidth, H = window.innerHeight, w = card.offsetWidth, hh = card.offsetHeight;
      const spot = lesson.spot ? coachSpot.value : null;
      const el = (lesson.next && document.querySelector(lesson.next)) || (lesson.target ? document.querySelector(lesson.target) : null);
      const r = spot ? new DOMRect(spot.x - 46, spot.y - 46, 92, 92) : el?.getBoundingClientRect();
      const seen = !!r && r.width > 0;
      mark.style.display = seen ? 'block' : 'none';
      let x = (W - w) / 2, y = (H - hh) / 2;
      if (seen) {
        Object.assign(mark.style, { left: `${r.left - 5}px`, top: `${r.top - 5}px`, width: `${r.width + 10}px`, height: `${r.height + 10}px` });
        const midX = Math.min(W - w - 8, Math.max(8, r.left + r.width / 2 - w / 2)), midY = Math.min(H - hh - 8, Math.max(8, r.top + r.height / 2 - hh / 2));
        if (r.right + GAP + w < W) { x = r.right + GAP; y = midY; }
        else if (r.left - GAP - w > 0) { x = r.left - GAP - w; y = midY; }
        else if (r.bottom + GAP + hh < H) { x = midX; y = r.bottom + GAP; }
        else if (r.top - GAP - hh > 0) { x = midX; y = r.top - GAP - hh; }
        // Рядом места нет: к тому краю экрана, где карточка меньше закроет цель
        else { x = midX; y = 8 + hh - r.top < r.bottom - (H - hh - 8) ? 8 : H - hh - 8; }
      }
      card.style.left = `${x}px`;
      card.style.top = `${y}px`;
    };
    place();
    return () => cancelAnimationFrame(raf);
  }, [id]);

  if (!lesson || !ctx || over) return null;
  const t = lesson.text(ctx);
  return (
    <div class={`coach-layer ${v!.battle ? 'night' : ''}`}>
      <div ref={ring} class={`coach-ring ${lesson.spot ? 'spot' : ''}`} />
      <div ref={box} class={`panel coach ${lesson.done ? 'todo' : ''}`} role="dialog" aria-label={t.title}>
        <b>🎓 {t.title}</b>
        <span>{t.what}</span>
        {t.now && <div class="coach-now"><b>Что нажать сейчас</b><ol>{t.now.map((x) => <li>{x}</li>)}</ol></div>}
        {t.later && <span class="muted"><b>На будущее:</b> {t.later}</span>}
        <div class="row">
          <button class={lesson.done ? '' : 'active'} onClick={pass}>{lesson.done ? 'Пропустить шаг' : 'Понятно'}</button>
          <button class="coach-off" onClick={() => setCoach(false)} title="Включить снова можно в настройках">Выключить обучение</button>
        </div>
      </div>
    </div>
  );
}
