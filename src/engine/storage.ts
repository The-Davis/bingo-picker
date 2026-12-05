import {
  BINGO_LETTERS,
  createDeckForLetters,
  createFullDeck,
  createNewGame,
  DEFAULT_ENABLED_LETTERS,
  type BingoBall,
  type EnabledLetters,
  type GameState,
} from './bingo';

export type HistoryViewMode = 'recent' | 'board';

export interface AppSettings {
  animationsEnabled: boolean;
  soundEnabled: boolean;
  historyView: HistoryViewMode;
  enabledLetters: EnabledLetters;
}

export interface PersistedPayload {
  version: 1;
  settings: AppSettings;
  game: GameState;
}

export const STORAGE_KEY = 'bingo-picker:state:v1';

export function createDefaultSettings(): AppSettings {
  return {
    animationsEnabled: true,
    soundEnabled: true,
    historyView: 'recent',
    enabledLetters: { ...DEFAULT_ENABLED_LETTERS },
  };
}

export const DEFAULT_SETTINGS: AppSettings = createDefaultSettings();

const VALID_BALL_MAP: ReadonlyMap<string, BingoBall> = new Map(
  createFullDeck().map((ball) => [ball.id, ball]),
);

function getDefaultStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Storage unavailable (private mode / blocked cookies)
  }
  return null;
}

function isValidBall(candidate: unknown): candidate is BingoBall {
  if (!candidate || typeof candidate !== 'object') return false;
  const obj = candidate as Record<string, unknown>;
  if (typeof obj.id !== 'string') return false;
  const ref = VALID_BALL_MAP.get(obj.id);
  return Boolean(ref && ref.letter === obj.letter && ref.number === obj.number);
}

function validateGameState(raw: unknown, enabledLetters: EnabledLetters): GameState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  if (typeof obj.seed !== 'string' || obj.seed.trim().length === 0) return null;
  if (!Array.isArray(obj.history) || !Array.isArray(obj.remaining)) return null;

  let currentPick: BingoBall | null = null;
  if (obj.currentPick !== null && obj.currentPick !== undefined) {
    if (!isValidBall(obj.currentPick)) return null;
    currentPick = VALID_BALL_MAP.get(obj.currentPick.id)!;
  }

  const seen = new Set<string>();
  if (currentPick) {
    seen.add(currentPick.id);
  }

  const history: BingoBall[] = [];
  for (const item of obj.history) {
    if (!isValidBall(item) || seen.has(item.id)) return null;
    seen.add(item.id);
    history.push(VALID_BALL_MAP.get(item.id)!);
  }

  const remaining: BingoBall[] = [];
  for (const item of obj.remaining) {
    if (!isValidBall(item) || seen.has(item.id)) return null;
    if (!enabledLetters[item.letter]) return null;
    seen.add(item.id);
    remaining.push(VALID_BALL_MAP.get(item.id)!);
  }

  // Every ball from enabled letters must appear exactly once across currentPick, history, or remaining
  const requiredEnabledDeck = createDeckForLetters(enabledLetters);
  for (const ball of requiredEnabledDeck) {
    if (!seen.has(ball.id)) return null;
  }

  return {
    seed: obj.seed.trim(),
    currentPick,
    history,
    remaining,
  };
}

function validateEnabledLetters(raw: unknown): EnabledLetters {
  const result: EnabledLetters = { ...DEFAULT_ENABLED_LETTERS };
  if (!raw || typeof raw !== 'object') return result;
  const obj = raw as Record<string, unknown>;
  for (const letter of BINGO_LETTERS) {
    if (typeof obj[letter] === 'boolean') {
      result[letter] = obj[letter];
    }
  }
  return result;
}

function validateSettings(raw: unknown): AppSettings {
  if (!raw || typeof raw !== 'object') return createDefaultSettings();
  const obj = raw as Record<string, unknown>;
  return {
    animationsEnabled:
      typeof obj.animationsEnabled === 'boolean'
        ? obj.animationsEnabled
        : DEFAULT_SETTINGS.animationsEnabled,
    soundEnabled:
      typeof obj.soundEnabled === 'boolean'
        ? obj.soundEnabled
        : DEFAULT_SETTINGS.soundEnabled,
    historyView:
      obj.historyView === 'recent' || obj.historyView === 'board'
        ? obj.historyView
        : DEFAULT_SETTINGS.historyView,
    enabledLetters: validateEnabledLetters(obj.enabledLetters),
  };
}

export function loadPersistedState(
  storage: Storage | null = getDefaultStorage(),
): { settings: AppSettings; game: GameState; restored: boolean } {
  if (!storage) {
    const settings = createDefaultSettings();
    return { settings, game: createNewGame(undefined, undefined, settings.enabledLetters), restored: false };
  }

  try {
    const rawText = storage.getItem(STORAGE_KEY);
    if (!rawText) {
      const settings = createDefaultSettings();
      return { settings, game: createNewGame(undefined, undefined, settings.enabledLetters), restored: false };
    }
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    if (!parsed || parsed.version !== 1) {
      const settings = createDefaultSettings();
      return { settings, game: createNewGame(undefined, undefined, settings.enabledLetters), restored: false };
    }
    const settings = validateSettings(parsed.settings);
    const game = validateGameState(parsed.game, settings.enabledLetters);
    if (!game) {
      return {
        settings,
        game: createNewGame(undefined, undefined, settings.enabledLetters),
        restored: false,
      };
    }
    return { settings, game, restored: true };
  } catch {
    const settings = createDefaultSettings();
    return { settings, game: createNewGame(undefined, undefined, settings.enabledLetters), restored: false };
  }
}

export function savePersistedState(
  settings: AppSettings,
  game: GameState,
  storage: Storage | null = getDefaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    const payload: PersistedPayload = {
      version: 1,
      settings,
      game,
    };
    storage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function clearPersistedState(storage: Storage | null = getDefaultStorage()): boolean {
  if (!storage) return false;
  try {
    storage.removeItem(STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}
