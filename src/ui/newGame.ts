import { signal } from '@preact/signals';
import type { Difficulty, GameKind } from '../engine/types';
import { GameModel } from '../game/model';
import { engine } from '../worker/client';
import { getStorage, navigate, settings, showToast } from './state';

export const generating = signal<{ kind: GameKind; difficulty: Difficulty; attempt: number } | null>(null);

/** Vygeneruje hádanku ve workeru, založí hru, uloží ji a otevře. */
export async function startNewGame(kind: GameKind, difficulty: Difficulty, replace = false): Promise<void> {
  if (generating.value) return;
  generating.value = { kind, difficulty, attempt: 0 };
  try {
    const puzzle = await engine.generate(kind, difficulty, (attempt) => {
      if (generating.value) generating.value = { ...generating.value, attempt };
    });
    const model = GameModel.create(puzzle);
    if (settings.value.autoNotes) {
      model.fillAllNotes();
      model.history = [];
      model.historyIndex = 0;
    }
    await getStorage().saveGame(model.toSaved());
    navigate(`hra/${model.id}`, replace);
  } catch (e) {
    console.error(e);
    showToast('Hádanku se nepodařilo vytvořit. Zkus to prosím znovu.');
  } finally {
    generating.value = null;
  }
}
