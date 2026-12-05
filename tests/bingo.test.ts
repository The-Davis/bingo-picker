import { describe, expect, it } from 'vitest';
import {
  applyManualSeed,
  createDeckForLetters,
  createFullDeck,
  createNewGame,
  getCalledCount,
  getTotalPoolCount,
  pickNextBall,
  resetGameForBingo,
  syncRemainingWithEnabledLetters,
  TOTAL_BALLS,
  type EnabledLetters,
} from '../src/engine/bingo';
import {
  clearPersistedState,
  DEFAULT_SETTINGS,
  loadPersistedState,
  savePersistedState,
  STORAGE_KEY,
} from '../src/engine/storage';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

describe('Bingo deck and ranges', () => {
  it('generates 75 balls sequentially across B, I, N, G, O with 15 numbers per letter', () => {
    const deck = createFullDeck();
    expect(deck).toHaveLength(75);

    const expectedRanges = [
      { letter: 'B', start: 1, end: 15 },
      { letter: 'I', start: 16, end: 30 },
      { letter: 'N', start: 31, end: 45 },
      { letter: 'G', start: 46, end: 60 },
      { letter: 'O', start: 61, end: 75 },
    ] as const;

    let idx = 0;
    for (const range of expectedRanges) {
      for (let n = range.start; n <= range.end; n++) {
        expect(deck[idx]).toEqual({
          id: `${range.letter}${n}`,
          letter: range.letter,
          number: n,
        });
        idx++;
      }
    }
  });
});

describe('Seeded picking and game lifecycle', () => {
  it('produces identical sequences for the same manual seed', () => {
    let gameA = createNewGame('sunday-bingo');
    let gameB = createNewGame('sunday-bingo');

    const picksA: string[] = [];
    const picksB: string[] = [];

    for (let i = 0; i < 15; i++) {
      const resA = pickNextBall(gameA);
      const resB = pickNextBall(gameB);
      gameA = resA.state;
      gameB = resB.state;
      picksA.push(resA.picked!.id);
      picksB.push(resB.picked!.id);
    }

    expect(picksA).toEqual(picksB);
  });

  it('moves previous pick into history on next pick and never repeats any ball', () => {
    let game = createNewGame('unique-test-seed');
    const seen = new Set<string>();

    const first = pickNextBall(game);
    game = first.state;
    expect(first.picked).not.toBeNull();
    expect(game.currentPick?.id).toBe(first.picked!.id);
    expect(game.history).toHaveLength(0);
    seen.add(first.picked!.id);

    const second = pickNextBall(game);
    game = second.state;
    expect(second.picked).not.toBeNull();
    expect(game.currentPick?.id).toBe(second.picked!.id);
    expect(game.history.map((b) => b.id)).toEqual([first.picked!.id]);
    seen.add(second.picked!.id);

    // Exhaust remaining 73 balls
    for (let i = 2; i < TOTAL_BALLS; i++) {
      const res = pickNextBall(game);
      game = res.state;
      expect(res.picked).not.toBeNull();
      expect(seen.has(res.picked!.id)).toBe(false);
      seen.add(res.picked!.id);
    }

    expect(seen.size).toBe(75);
    expect(game.remaining).toHaveLength(0);
    expect(game.history).toHaveLength(74);
    expect(getCalledCount(game)).toBe(75);

    // Picking past 75 yields null without corrupting state
    const overflow = pickNextBall(game);
    expect(overflow.picked).toBeNull();
    expect(overflow.state).toEqual(game);
  });

  it('resets history, restores all 75 balls, and rotates the seed on BINGO!', () => {
    let game = createNewGame('initial-seed-123');
    const firstOrder = game.remaining.map((b) => b.id);

    for (let i = 0; i < 10; i++) {
      game = pickNextBall(game).state;
    }
    expect(game.history).toHaveLength(9);
    expect(game.currentPick).not.toBeNull();
    expect(game.remaining).toHaveLength(65);

    const reset = resetGameForBingo(game);
    expect(reset.history).toHaveLength(0);
    expect(reset.currentPick).toBeNull();
    expect(reset.remaining).toHaveLength(75);
    expect(reset.seed).not.toBe('initial-seed-123');
    expect(reset.remaining.map((b) => b.id)).not.toEqual(firstOrder);
  });

  it('applies a manual seed cleanly both before and during a game', () => {
    const fresh = createNewGame('seed-a');
    const reseededFresh = applyManualSeed(fresh, 'seed-b');
    expect(reseededFresh.seed).toBe('seed-b');
    expect(reseededFresh.remaining.map((b) => b.id)).toEqual(
      createNewGame('seed-b').remaining.map((b) => b.id),
    );

    const midGame = pickNextBall(pickNextBall(fresh).state).state;
    const reseededMid = applyManualSeed(midGame, 'mid-seed');
    expect(reseededMid.seed).toBe('mid-seed');
    expect(reseededMid.currentPick).toEqual(midGame.currentPick);
    expect(reseededMid.history).toEqual(midGame.history);
    expect(reseededMid.remaining).toHaveLength(73);
  });
});

describe('Browser storage persistence', () => {
  it('saves, restores, and clears both settings and game state', () => {
    const storage = new MemoryStorage();
    let game = createNewGame('persist-seed');
    game = pickNextBall(game).state;
    game = pickNextBall(game).state;

    const customSettings = {
      animationsEnabled: false,
      soundEnabled: false,
      historyView: 'board' as const,
      enabledLetters: { B: true, I: true, N: true, G: true, O: true },
    };

    expect(savePersistedState(customSettings, game, storage)).toBe(true);

    const restored = loadPersistedState(storage);
    expect(restored.restored).toBe(true);
    expect(restored.settings).toEqual(customSettings);
    expect(restored.game).toEqual(game);

    clearPersistedState(storage);
    const afterClear = loadPersistedState(storage);
    expect(afterClear.restored).toBe(false);
    expect(afterClear.settings).toEqual(DEFAULT_SETTINGS);
    expect(afterClear.game.history).toHaveLength(0);
    expect(afterClear.game.remaining).toHaveLength(75);
  });

  it('gracefully falls back if saved storage data is corrupted', () => {
    const storage = new MemoryStorage();
    storage.setItem(STORAGE_KEY, '{"version":1,"game":{"seed":"x","history":[],"remaining":[]}}');

    const loaded = loadPersistedState(storage);
    expect(loaded.restored).toBe(false);
    expect(loaded.game.remaining).toHaveLength(75);
  });

  it('persists disabled letters and restores reduced pool cleanly', () => {
    const storage = new MemoryStorage();
    const enabledLetters: EnabledLetters = { B: true, I: false, N: false, G: false, O: true };
    let game = createNewGame('corners-seed', undefined, enabledLetters);
    game = pickNextBall(game).state;

    const settings = {
      animationsEnabled: true,
      soundEnabled: true,
      historyView: 'recent' as const,
      enabledLetters,
    };

    expect(savePersistedState(settings, game, storage)).toBe(true);
    const restored = loadPersistedState(storage);
    expect(restored.restored).toBe(true);
    expect(restored.settings.enabledLetters).toEqual(enabledLetters);
    expect(getTotalPoolCount(restored.game)).toBe(30);
    expect(restored.game.remaining).toHaveLength(29);
    expect(restored.game.remaining.every((b) => b.letter === 'B' || b.letter === 'O')).toBe(true);
  });
});

describe('Active letter variations (B, I, N, G, O toggles)', () => {
  it('generates only enabled letters and updates total pool count accordingly', () => {
    const noMiddle: EnabledLetters = { B: true, I: true, N: false, G: true, O: true };
    const deck = createDeckForLetters(noMiddle);
    expect(deck).toHaveLength(60);
    expect(deck.some((b) => b.letter === 'N')).toBe(false);

    const game = createNewGame('variation-seed', undefined, noMiddle);
    expect(getTotalPoolCount(game)).toBe(60);
    expect(game.remaining).toHaveLength(60);
  });

  it('syncs remaining balls when letters are toggled mid-game without duplicating called balls', () => {
    const allOn: EnabledLetters = { B: true, I: true, N: true, G: true, O: true };
    let game = createNewGame('midgame-toggle', undefined, allOn);
    for (let i = 0; i < 5; i++) {
      game = pickNextBall(game).state;
    }

    const disableN: EnabledLetters = { B: true, I: true, N: false, G: true, O: true };
    const afterDisable = syncRemainingWithEnabledLetters(game, disableN);
    expect(afterDisable.remaining.some((b) => b.letter === 'N')).toBe(false);
    expect(getCalledCount(afterDisable)).toBe(5);
    expect(getTotalPoolCount(afterDisable)).toBe(5 + afterDisable.remaining.length);

    // Re-enabling N returns only unpicked N balls and restores total pool to 75
    const afterReenable = syncRemainingWithEnabledLetters(afterDisable, allOn);
    expect(getTotalPoolCount(afterReenable)).toBe(75);
    const allIds = new Set([
      ...(afterReenable.currentPick ? [afterReenable.currentPick.id] : []),
      ...afterReenable.history.map((b) => b.id),
      ...afterReenable.remaining.map((b) => b.id),
    ]);
    expect(allIds.size).toBe(75);
  });

  it('preserves enabled letter variation across BINGO! reset', () => {
    const onlyBO: EnabledLetters = { B: true, I: false, N: false, G: false, O: true };
    let game = createNewGame('bo-seed', undefined, onlyBO);
    game = pickNextBall(game).state;
    game = pickNextBall(game).state;

    const reset = resetGameForBingo(game, onlyBO);
    expect(reset.history).toHaveLength(0);
    expect(reset.currentPick).toBeNull();
    expect(reset.remaining).toHaveLength(30);
    expect(reset.remaining.every((b) => b.letter === 'B' || b.letter === 'O')).toBe(true);
    expect(reset.seed).not.toBe('bo-seed');
  });
});
