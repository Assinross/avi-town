// Панель ночного боя: сила удара против защиты, цена темноты и чей квартал под прицелом.
import { COLONY } from '@avi/data';
import type { ColonyCommand } from '@avi/sim';
import { coachOn } from './Coach';
import { hud } from './store';

const fmt = (n: number) => n.toLocaleString('ru-RU');

export function BattleHud({ colony, setSpeed }: { colony: (cmd: ColonyCommand) => boolean; setSpeed: (n: number) => void }) {
  const v = hud.value?.colony;
  const b = v?.battle;
  if (!v || !b) return null;
  const paused = hud.value!.speed === 0;
  const holds = b.defense >= b.power;
  const shield = v.hand.find((c) => c.id === 'shield');
  // Шкала идёт до большего из двух чисел: видно и нехватку, и запас
  const top = Math.max(b.power, b.defense + 1);
  if (b.phase === 'ready') {
    return (
      <div class="offer-wrap battle-ready night">
        <div class="panel offer">
          <h2>🌙 Ночной удар по {b.code}</h2>
          <p>Сила удара <b>{b.power}</b>, твоя защита <b>{b.defense}</b>. {holds ? 'Защита выдержит и без тебя.' : b.power - b.defense > COLONY.battle.maxBonus ? `Ток города даст не больше +${COLONY.battle.maxBonus}: понадобится ещё и защита за деньги.` : `Без твоей помощи не выдержит: ток города может дать до +${COLONY.battle.maxBonus}.`}</p>
          {coachOn() ? <p>Выбери: вести бой самому - подскажу каждый шаг по ходу, или оставить всё как есть и сразу узнать итог.</p> : <ul>
            <li>Нажми на жёлтый квартал, чтобы погасить его: синяя линия дойдёт по дороге до купола и поднимет защиту.</li>
            <li>Пришельцы бьют по самому яркому кварталу. Мигает красным - успей погасить, и они промахнутся.</li>
            <li>Не гаси всё сразу: тогда они ударят по куполу. Оставь приманку.</li>
            <li>Темнота стоит денег и довольства. Хватило защиты - включай свет.</li>
          </ul>}
          <div class="row">
            <button class={holds ? '' : 'active'} onClick={() => colony({ type: 'battleStart' })}>Вести бой · 40 секунд</button>
            <button class={holds ? 'active' : ''} onClick={() => colony({ type: 'battleAuto' })}>{holds ? 'Отбить без меня' : 'Принять удар'}</button>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div class={`panel battle-hud night ${holds ? 'ok' : 'bad'}`}>
      <div class="battle-line"><b>🌙 {b.code}</b><span>Удар через <b>{b.left} с</b></span></div>
      <div class="battle-bar" title="Отметка - сила удара">
        <span style={{ width: `${Math.min(100, (b.exact / top) * 100)}%` }} />
        <i style={{ left: `${Math.min(99, (b.power / top) * 100)}%` }} />
      </div>
      <div class="battle-line"><span>Защита <b>{b.defense}</b> из нужных <b>{b.power}</b>{b.charge > 0 && ` · ток +${b.charge.toFixed(1).replace('.', ',')}`}</span><span>{!holds ? 'Гаси кварталы' : b.aim === 'lit' ? 'Выдержит - спасай дома' : b.dark ? 'Выдержит - включай свет' : 'Выдержит'}</span></div>
      <div class="battle-line muted"><span>Темнота: -{fmt(b.money)} ¢, довольство -{b.gloom}</span><span>Погашено {b.dark} из {b.blocks}</span></div>
      {b.aim && <div class="battle-aim">{b.aim === 'dome' ? '🎯 Целятся в купол: всё погашено. Зажги приманку к следующему выстрелу' : b.aim === 'safe' ? '🎯 Квартал погашен - промахнутся' : '🎯 Целятся в яркий квартал - погаси красный'}</div>}
      <div class="row">
        <button class={paused ? 'active' : ''} onClick={() => setSpeed(paused ? 1 : 0)}>{paused ? '▶ Продолжить' : '❚❚ Пауза'}</button>
        {shield && <button disabled={!shield.affordable} onClick={() => colony({ type: 'playCard', uid: shield.uid })}>{shield.icon} {shield.name} · {fmt(shield.money)} ¢</button>}
        {v.canMobilize && <button onClick={() => colony({ type: 'mobilize' })}>+1 к защите · {fmt(v.mobilizeCost)} ¢</button>}
      </div>
    </div>
  );
}
