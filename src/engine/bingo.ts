import { generateRandomSeed, shuffleWithSeed } from './rng';

export type BingoLetter = 'B' | 'I' | 'N' | 'G' | 'O';

export type EnabledLetters = Record<BingoLetter, boolean>;

export interface BingoBall {
  id: string;
  letter: BingoLetter;
  number: number;
}

export interface GameState {
  seed: string;
  currentPick: BingoBall | null;
  history: BingoBall[];
  remaining: BingoBall[];
}

export const BINGO_LETTERS: readonly BingoLetter[] = ['B', 'I', 'N', 'G', 'O'] as const;

export const DEFAULT_ENABLED_LETTERS: EnabledLetters = {
  B: true,
  I: true,
  N: true,
  G: true,
  O: true,
};

export const NUMBERS_PER_LETTER = 15;
export const TOTAL_BALLS = BINGO_LETTERS.length * NUMBERS_PER_LETTER;

export const LETTER_RANGES: Record<BingoLetter, { start: number; end: number }> = {
  B: { start: 1, end: 15 },
  I: { start: 16, end: 30 },
  N: { start: 31, end: 45 },
  G: { start: 46, end: 60 },
  O: { start: 61, end: 75 },
};

/**
 * Generates the standard 75-ball bingo set:
 * B1-B15, I16-I30, N31-N45, G46-G60, O61-O75.
 */
export function createFullDeck(): BingoBall[] {
  return createDeckForLetters(DEFAULT_ENABLED_LETTERS);
}

/**
 * Generates sequential balls only for the enabled B-I-N-G-O letters.
 */
export function createDeckForLetters(enabledLetters: EnabledLetters): BingoBall[] {
  const deck: BingoBall[] = [];
  for (const letter of BINGO_LETTERS) {
    if (!enabledLetters[letter]) continue;
    const { start, end } = LETTER_RANGES[letter];
    for (let num = start; num <= end; num++) {
      deck.push({
        id: `${letter}${num}`,
        letter,
        number: num,
      });
    }
  }
  return deck;
}

export function formatBallLabel(ball: BingoBall): string {
  return `${ball.letter}-${ball.number}`;
}

export function createNewGame(
  seed?: string,
  previousSeed?: string,
  enabledLetters: EnabledLetters = DEFAULT_ENABLED_LETTERS,
): GameState {
  const normalizedSeed = seed && seed.trim().length > 0 ? seed.trim() : generateRandomSeed(previousSeed);
  const remaining = shuffleWithSeed(createDeckForLetters(enabledLetters), normalizedSeed);
  return {
    seed: normalizedSeed,
    currentPick: null,
    history: [],
    remaining,
  };
}

/**
 * Moves the currently displayed ball (if any) into the historical picks list.
 * Called as soon as the user presses the Pick button for the next draw.
 */
export function moveCurrentToHistory(state: GameState): GameState {
  if (!state.currentPick) {
    return state;
  }
  return {
    ...state,
    currentPick: null,
    history: [...state.history, state.currentPick],
  };
}

/**
 * Draws the next eligible ball from the seeded remaining pool.
 * Once picked, the ball is removed from `remaining` until the game resets.
 */
export function drawNextBall(state: GameState): { state: GameState; picked: BingoBall | null } {
  if (state.remaining.length === 0) {
    return { state, picked: null };
  }
  const [picked, ...rest] = state.remaining;
  return {
    picked,
    state: {
      ...state,
      currentPick: picked,
      remaining: rest,
    },
  };
}

/**
 * Atomic pick operation: moves any previous currentPick into history
 * and draws the next eligible ball.
 */
export function pickNextBall(state: GameState): {
  state: GameState;
  picked: BingoBall | null;
  movedToHistory: BingoBall | null;
} {
  if (state.remaining.length === 0) {
    return { state, picked: null, movedToHistory: null };
  }
  const movedToHistory = state.currentPick;
  const archived = moveCurrentToHistory(state);
  const { state: nextState, picked } = drawNextBall(archived);
  return { state: nextState, picked, movedToHistory };
}

/**
 * Applies a manually entered seed:
 * - If no balls have been picked yet, starts a fresh deck shuffled with the new seed.
 * - If mid-game, preserves picked balls and deterministically reshuffles the remaining eligible pool.
 */
export function applyManualSeed(
  state: GameState,
  rawSeed: string,
  enabledLetters: EnabledLetters = DEFAULT_ENABLED_LETTERS,
): GameState {
  const cleaned = rawSeed.trim();
  if (!cleaned) {
    return state;
  }
  if (!state.currentPick && state.history.length === 0) {
    return createNewGame(cleaned, undefined, enabledLetters);
  }
  // Sort remaining canonically before shuffling so the same seed + same remaining set always yields identical order
  const canonicalRemaining = [...state.remaining].sort((a, b) => a.number - b.number);
  return {
    ...state,
    seed: cleaned,
    remaining: shuffleWithSeed(canonicalRemaining, cleaned),
  };
}

/**
 * Synchronizes the remaining eligible pool when letters are toggled on or off:
 * - Before any pick, rebuilds and deterministically shuffles the enabled deck.
 * - Mid-game, preserves already-called balls; removing a letter filters it out of `remaining`,
 *   while adding a letter mixes its unpicked balls back into `remaining` using the active seed.
 */
export function syncRemainingWithEnabledLetters(
  state: GameState,
  enabledLetters: EnabledLetters,
): GameState {
  if (!state.currentPick && state.history.length === 0) {
    return createNewGame(state.seed, undefined, enabledLetters);
  }

  const calledIds = new Set<string>(state.history.map((b) => b.id));
  if (state.currentPick) {
    calledIds.add(state.currentPick.id);
  }

  const filteredRemaining = state.remaining.filter((b) => enabledLetters[b.letter]);
  const existingRemainingIds = new Set<string>(filteredRemaining.map((b) => b.id));

  const missingEnabledBalls = createDeckForLetters(enabledLetters).filter(
    (b) => !calledIds.has(b.id) && !existingRemainingIds.has(b.id),
  );

  if (missingEnabledBalls.length === 0) {
    return {
      ...state,
      remaining: filteredRemaining,
    };
  }

  const combinedCanonical = [...filteredRemaining, ...missingEnabledBalls].sort(
    (a, b) => a.number - b.number,
  );

  return {
    ...state,
    remaining: shuffleWithSeed(combinedCanonical, state.seed),
  };
}

/**
 * Resets the game when BINGO! is called:
 * clears history & current pick, returns all balls for the enabled letters to the eligible list,
 * and generates a brand-new random seed so the next game is not identical.
 */
export function resetGameForBingo(
  state: GameState,
  enabledLetters: EnabledLetters = DEFAULT_ENABLED_LETTERS,
): GameState {
  return createNewGame(undefined, state.seed, enabledLetters);
}

export function getCalledCount(state: GameState): number {
  return state.history.length + (state.currentPick ? 1 : 0);
}

export function getTotalPoolCount(state: GameState): number {
  return getCalledCount(state) + state.remaining.length;
}

export function getEnabledLetterCount(enabledLetters: EnabledLetters): number {
  return BINGO_LETTERS.filter((letter) => enabledLetters[letter]).length;
}
