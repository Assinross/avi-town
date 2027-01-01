import { shootModeArt } from '../render/cardArt';
import { cardArt } from './store';
import { render } from 'preact';
import type { GameMode } from '@avi/sim';

const MODES: { mode: GameMode; title: string; description: string }[] = [
  { mode: 'colony', title: 'Борьба за Луну', description: 'Партия на 30-40 минут. Занимай землю, выбирай карты с грузовых рейсов и удержи больше участков, чем пришельцы.' },
  { mode: 'peaceful', title: 'Без НЛО', description: 'Мирный город. Планируй кварталы, создавай рабочие места и следи за довольством.' },
];

export interface ModeChoice {
  mode: GameMode;
  /** true - начать с чистой карты, false - загрузить существующее сохранение. */
  newGame: boolean;
}

/** Снимок режима; место под него занято сразу, чтобы кнопки не прыгали. */
function ModeArt({ mode }: { mode: GameMode }) {
  const src = cardArt.value[`mode_${mode}`];
  return <div class="mode-art">{src && <img src={src} alt="" draggable={false} />}</div>;
}

export function pickMode(hasSave: (mode: GameMode) => boolean, starting: boolean): Promise<ModeChoice | null> {
  const dialog = document.createElement('dialog');
  dialog.className = starting ? 'mode-picker' : 'mode-picker over';
  dialog.setAttribute('aria-labelledby', 'mode-title');
  document.body.append(dialog);
  return new Promise((resolve) => {
    let replacement: (typeof MODES)[number] | null = null;
    const finish = (choice: ModeChoice | null) => {
      dialog.close();
      render(null, dialog);
      dialog.remove();
      resolve(choice);
    };
    const back = () => {
      const mode = replacement?.mode;
      replacement = null;
      renderPicker();
      dialog.querySelector<HTMLButtonElement>(`.mode-option.${mode} button`)?.focus();
    };
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      if (replacement) back();
      else if (!starting) finish(null);
    });
    const confirmNew = (option: (typeof MODES)[number]) => {
      replacement = option;
      renderPicker();
      dialog.querySelector<HTMLButtonElement>('.mode-back')?.focus();
    };
    const renderPicker = () => {
      const selected = replacement;
      render(
        <>
          <div class="mode-brand">Avi Town</div>
          <h1 id="mode-title">
            {selected ? `Начать новый город в режиме "${selected.title}"?` : starting ? 'Выбери режим и город' : 'Новая игра'}
          </h1>
          {selected ? (
            <>
              <p>{hasSave(selected.mode)
                ? 'Текущий город этого режима будет сохранён в резервной копии. Новый город начнётся с первого дня.'
                : 'Будет создан новый город с первого дня.'}</p>
              <div class="mode-confirm">
                <button class="mode-back" onClick={back}>Назад</button>
                <button class="main" onClick={() => finish({ mode: selected.mode, newGame: true })}>Начать новый город</button>
              </div>
            </>
          ) : (
            <>
              <div class="mode-options">
                {MODES.map((option) => {
                  const { mode, title, description } = option;
                  const saved = hasSave(mode);
                  return (
                    <div key={mode} class={`mode-option ${mode}`}>
                      <ModeArt mode={mode} />
                      <strong>{title}</strong>
                      <span>{description}</span>
                      {starting && saved ? (
                        <div class="mode-option-actions">
                          <button onClick={() => finish({ mode, newGame: false })}>Продолжить город</button>
                          <button class="second" onClick={() => confirmNew(option)}>Новый город</button>
                        </div>
                      ) : (
                        <button onClick={() => {
                          if (starting) finish({ mode, newGame: true });
                          else confirmNew(option);
                        }}>Начать новый город</button>
                      )}
                    </div>
                  );
                })}
              </div>
              {!starting && <button class="mode-cancel" onClick={() => finish(null)}>Отмена</button>}
            </>
          )}
        </>,
        dialog,
      );
    };
    renderPicker();
    dialog.showModal();
    requestAnimationFrame(shootModeArt);
  });
}
