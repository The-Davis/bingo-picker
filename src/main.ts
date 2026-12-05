import './styles.css';
import {
  applyManualSeed,
  BINGO_LETTERS,
  createNewGame,
  drawNextBall,
  formatBallLabel,
  getCalledCount,
  getEnabledLetterCount,
  getTotalPoolCount,
  LETTER_RANGES,
  moveCurrentToHistory,
  resetGameForBingo,
  syncRemainingWithEnabledLetters,
  type BingoBall,
  type BingoLetter,
  type GameState,
} from './engine/bingo';
import { generateRandomSeed } from './engine/rng';
import {
  clearPersistedState,
  createDefaultSettings,
  loadPersistedState,
  savePersistedState,
  type AppSettings,
  type HistoryViewMode,
} from './engine/storage';
import { SoundEngine } from './audio/soundEngine';
import { CelebrationCanvas } from './visuals/celebrationCanvas';

const LETTER_PALETTE: Record<BingoLetter, { primary: string; accent: string }> = {
  B: { primary: '#1D5FD1', accent: '#60A5FA' },
  I: { primary: '#D62839', accent: '#F87171' },
  N: { primary: '#15803D', accent: '#4ADE80' },
  G: { primary: '#D97706', accent: '#FBBF24' },
  O: { primary: '#7C3AED', accent: '#A78BFA' },
};

const PICK_ANIMATION_DURATION_MS = 1320;
const BINGO_AUTO_DISMISS_MS = 3800;

class BingoPickerApp {
  private settings: AppSettings;
  private game: GameState;
  private sound: SoundEngine;
  private canvas: CelebrationCanvas;

  private isPicking = false;
  private pickIntervalId: number | null = null;
  private pickTimeoutId: number | null = null;
  private bingoDismissTimerId: number | null = null;
  private toastTimerId: number | null = null;
  private newlyArchivedId: string | null = null;

  // DOM References
  private progressCounterEl: HTMLElement;
  private statusBannerEl: HTMLElement;
  private ballHaloEl: HTMLElement;
  private orbitCageEl: HTMLElement;
  private currentBallEl: HTMLElement;
  private ballLetterEl: HTMLElement;
  private ballNumberEl: HTMLElement;
  private pickBtnEl: HTMLButtonElement;
  private pickBtnLabelEl: HTMLElement;
  private bingoBtnEl: HTMLButtonElement;
  private historyCountEl: HTMLElement;
  private historyListEl: HTMLElement;
  private viewRecentBtnEl: HTMLButtonElement;
  private viewBoardBtnEl: HTMLButtonElement;

  private optionsToggleBtnEl: HTMLButtonElement;
  private optionsPanelEl: HTMLElement;
  private optionsCloseBtnEl: HTMLButtonElement;
  private brandLetterEls: Map<BingoLetter, HTMLElement> = new Map();
  private orbitLetterEls: Map<BingoLetter, HTMLElement> = new Map();
  private letterToggleBtns: Map<BingoLetter, HTMLButtonElement> = new Map();
  private toggleAnimationsEl: HTMLInputElement;
  private toggleSoundEl: HTMLInputElement;
  private seedFormEl: HTMLFormElement;
  private seedInputEl: HTMLInputElement;
  private randomSeedBtnEl: HTMLButtonElement;
  private resetStorageBtnEl: HTMLButtonElement;

  private bingoOverlayEl: HTMLElement;
  private bingoDismissBtnEl: HTMLButtonElement;
  private toastEl: HTMLElement;

  constructor() {
    const loaded = loadPersistedState();
    this.settings = loaded.settings;
    this.game = loaded.game;

    // Persist initial state on first run so the initial seed is immediately saved
    if (!loaded.restored) {
      savePersistedState(this.settings, this.game);
    }

    this.sound = new SoundEngine();
    this.sound.setEnabled(this.settings.soundEnabled);

    const canvasEl = this.mustGet<HTMLCanvasElement>('celebration-canvas');
    this.canvas = new CelebrationCanvas(canvasEl);

    this.progressCounterEl = this.mustGet('progress-counter');
    this.statusBannerEl = this.mustGet('status-banner');
    this.ballHaloEl = this.mustGet('ball-halo');
    this.orbitCageEl = this.mustGet('orbit-cage');
    this.currentBallEl = this.mustGet('current-ball');
    this.ballLetterEl = this.mustGet('ball-letter');
    this.ballNumberEl = this.mustGet('ball-number');
    this.pickBtnEl = this.mustGet<HTMLButtonElement>('pick-btn');
    this.pickBtnLabelEl = this.mustGet('pick-btn-label');
    this.bingoBtnEl = this.mustGet<HTMLButtonElement>('bingo-btn');
    this.historyCountEl = this.mustGet('history-count');
    this.historyListEl = this.mustGet('history-list');
    this.viewRecentBtnEl = this.mustGet<HTMLButtonElement>('view-recent-btn');
    this.viewBoardBtnEl = this.mustGet<HTMLButtonElement>('view-board-btn');

    this.optionsToggleBtnEl = this.mustGet<HTMLButtonElement>('options-toggle-btn');
    this.optionsPanelEl = this.mustGet('options-panel');
    this.optionsCloseBtnEl = this.mustGet<HTMLButtonElement>('options-close-btn');

    for (const letter of BINGO_LETTERS) {
      const brandEl = document.querySelector<HTMLElement>(`[data-brand-letter="${letter}"]`);
      if (brandEl) this.brandLetterEls.set(letter, brandEl);

      const orbitEl = document.querySelector<HTMLElement>(`[data-orbit-letter="${letter}"]`);
      if (orbitEl) this.orbitLetterEls.set(letter, orbitEl);

      const toggleBtn = document.querySelector<HTMLButtonElement>(`[data-letter-toggle="${letter}"]`);
      if (toggleBtn) this.letterToggleBtns.set(letter, toggleBtn);
    }

    this.toggleAnimationsEl = this.mustGet<HTMLInputElement>('toggle-animations');
    this.toggleSoundEl = this.mustGet<HTMLInputElement>('toggle-sound');
    this.seedFormEl = this.mustGet<HTMLFormElement>('seed-form');
    this.seedInputEl = this.mustGet<HTMLInputElement>('seed-input');
    this.randomSeedBtnEl = this.mustGet<HTMLButtonElement>('random-seed-btn');
    this.resetStorageBtnEl = this.mustGet<HTMLButtonElement>('reset-storage-btn');

    this.bingoOverlayEl = this.mustGet('bingo-celebration');
    this.bingoDismissBtnEl = this.mustGet<HTMLButtonElement>('bingo-dismiss-btn');
    this.toastEl = this.mustGet('toast');

    this.bindEvents();
    this.syncBodyAnimationClass();
    this.renderAll();
  }

  private mustGet<T extends HTMLElement = HTMLElement>(id: string): T {
    const el = document.getElementById(id);
    if (!el) {
      throw new Error(`Missing required DOM element: #${id}`);
    }
    return el as T;
  }

  private bindEvents(): void {
    this.pickBtnEl.addEventListener('click', () => this.handlePickClick());
    this.bingoBtnEl.addEventListener('click', () => this.handleBingoClick());
    this.bingoDismissBtnEl.addEventListener('click', () => this.hideBingoOverlay());

    this.bingoOverlayEl.addEventListener('click', (event) => {
      if (event.target === this.bingoOverlayEl) {
        this.hideBingoOverlay();
      }
    });

    // History view mode toggle
    this.viewRecentBtnEl.addEventListener('click', () => this.setHistoryView('recent'));
    this.viewBoardBtnEl.addEventListener('click', () => this.setHistoryView('board'));

    // Options panel open/close
    this.optionsToggleBtnEl.addEventListener('click', (event) => {
      event.stopPropagation();
      this.toggleOptionsPanel();
    });
    this.optionsCloseBtnEl.addEventListener('click', () => this.closeOptionsPanel());

    document.addEventListener('click', (event) => {
      if (
        !this.optionsPanelEl.hidden &&
        !this.optionsPanelEl.contains(event.target as Node) &&
        !this.optionsToggleBtnEl.contains(event.target as Node)
      ) {
        this.closeOptionsPanel();
      }
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        if (!this.bingoOverlayEl.hidden) {
          this.hideBingoOverlay();
        } else if (!this.optionsPanelEl.hidden) {
          this.closeOptionsPanel();
        }
      }
    });

    // Active letter toggles
    for (const letter of BINGO_LETTERS) {
      const btn = this.letterToggleBtns.get(letter);
      if (btn) {
        btn.addEventListener('click', () => this.handleLetterToggle(letter));
      }
    }

    // Settings controls
    this.toggleAnimationsEl.addEventListener('change', () => {
      this.settings.animationsEnabled = this.toggleAnimationsEl.checked;
      this.syncBodyAnimationClass();
      if (!this.settings.animationsEnabled) {
        this.canvas.clear();
      }
      this.persist();
      this.showToast(
        this.settings.animationsEnabled ? 'Animations turned on' : 'Animations turned off',
      );
    });

    this.toggleSoundEl.addEventListener('change', () => {
      this.settings.soundEnabled = this.toggleSoundEl.checked;
      this.sound.setEnabled(this.settings.soundEnabled);
      this.persist();
      this.showToast(this.settings.soundEnabled ? 'Sounds turned on' : 'Sounds muted');
    });

    this.randomSeedBtnEl.addEventListener('click', () => {
      this.seedInputEl.value = generateRandomSeed(this.game.seed);
      this.seedInputEl.focus();
    });

    this.seedFormEl.addEventListener('submit', (event) => {
      event.preventDefault();
      this.handleApplySeed();
    });

    this.resetStorageBtnEl.addEventListener('click', () => this.handleResetStorage());
  }

  private persist(): void {
    savePersistedState(this.settings, this.game);
  }

  private syncBodyAnimationClass(): void {
    document.body.classList.toggle('no-animations', !this.settings.animationsEnabled);
  }

  private toggleOptionsPanel(): void {
    const willOpen = this.optionsPanelEl.hidden;
    this.optionsPanelEl.hidden = !willOpen;
    this.optionsToggleBtnEl.setAttribute('aria-expanded', String(willOpen));
    if (willOpen) {
      this.seedInputEl.value = this.game.seed;
    }
  }

  private closeOptionsPanel(): void {
    this.optionsPanelEl.hidden = true;
    this.optionsToggleBtnEl.setAttribute('aria-expanded', 'false');
  }

  private setHistoryView(mode: HistoryViewMode): void {
    if (this.settings.historyView === mode) return;
    this.settings.historyView = mode;
    this.persist();
    this.renderHistory();
  }

  private clearActivePickTimers(): void {
    if (this.pickIntervalId !== null) {
      window.clearInterval(this.pickIntervalId);
      this.pickIntervalId = null;
    }
    if (this.pickTimeoutId !== null) {
      window.clearTimeout(this.pickTimeoutId);
      this.pickTimeoutId = null;
    }
    this.isPicking = false;
  }

  private handleLetterToggle(letter: BingoLetter): void {
    const nextEnabled = !this.settings.enabledLetters[letter];
    this.settings.enabledLetters = {
      ...this.settings.enabledLetters,
      [letter]: nextEnabled,
    };

    if (this.isPicking) {
      this.clearActivePickTimers();
      this.orbitCageEl.classList.remove('cage-spinning');
      this.currentBallEl.classList.remove('anim-picking');
    }

    this.game = syncRemainingWithEnabledLetters(this.game, this.settings.enabledLetters);
    this.persist();
    this.renderAll();

    const range = LETTER_RANGES[letter];
    this.showToast(
      nextEnabled
        ? `${letter} (${range.start}–${range.end}) enabled`
        : `${letter} (${range.start}–${range.end}) disabled`,
    );
  }

  private handlePickClick(): void {
    if (this.isPicking || this.game.remaining.length === 0) {
      return;
    }

    this.closeOptionsPanel();
    this.hideBingoOverlay();

    // Requirement 8: When Pick is pressed again, move the previous ball to Historical Picks
    const previousBall = this.game.currentPick;
    if (previousBall) {
      this.newlyArchivedId = previousBall.id;
      this.game = moveCurrentToHistory(this.game);
      this.persist();
      this.renderHistory();
    } else {
      this.newlyArchivedId = null;
    }

    if (!this.settings.animationsEnabled) {
      this.completeDraw(false);
      return;
    }

    // Requirement 5: Play brief picking animation simulating a tumbling bingo cage
    this.isPicking = true;
    this.pickBtnEl.disabled = true;
    this.pickBtnLabelEl.textContent = 'Picking...';

    this.statusBannerEl.textContent = 'Mixing the Balls...';
    this.statusBannerEl.className = 'status-banner status-picking';

    this.ballHaloEl.classList.remove('halo-active');
    this.orbitCageEl.classList.add('cage-spinning');
    this.currentBallEl.classList.remove('anim-reveal', 'ball-idle');
    this.currentBallEl.classList.add('anim-picking');

    const previewPool = this.game.remaining;
    let tick = 0;

    const showPreviewBall = () => {
      const sample = previewPool[Math.floor(Math.random() * previewPool.length)];
      if (sample) {
        this.applyBallVisual(sample);
      }
      this.sound.playTumbleTick(tick);
      tick++;
    };

    showPreviewBall();
    this.pickIntervalId = window.setInterval(showPreviewBall, 95);

    this.pickTimeoutId = window.setTimeout(() => {
      this.clearActivePickTimers();
      this.orbitCageEl.classList.remove('cage-spinning');
      this.currentBallEl.classList.remove('anim-picking');
      this.completeDraw(true);
    }, PICK_ANIMATION_DURATION_MS);
  }

  private completeDraw(withRevealAnimation: boolean): void {
    const { state: nextState, picked } = drawNextBall(this.game);
    this.game = nextState;
    this.persist();

    if (!picked) {
      this.renderAll();
      return;
    }

    // Render chosen ball large and centered
    this.applyBallVisual(picked);
    this.renderHeaderProgress();
    this.renderPickButton();

    // Requirement 6: Play second reveal animation & fun sound when picked
    this.sound.playBallPicked(picked.letter);

    this.statusBannerEl.textContent = `Ball Called: ${formatBallLabel(picked)}`;
    this.statusBannerEl.className = 'status-banner status-revealed';

    if (withRevealAnimation) {
      // Force reflow so reveal keyframe replays cleanly every pick
      this.currentBallEl.classList.remove('anim-reveal');
      void this.currentBallEl.offsetWidth;
      this.currentBallEl.classList.add('anim-reveal');

      const palette = LETTER_PALETTE[picked.letter];
      this.ballHaloEl.style.setProperty('--ball-accent', palette.accent);
      this.ballHaloEl.classList.add('halo-active');

      const rect = this.currentBallEl.getBoundingClientRect();
      this.canvas.triggerPickBurst(
        rect.left + rect.width / 2,
        rect.top + rect.height / 2,
        rect.width / 2,
        palette.primary,
        palette.accent,
      );
    } else {
      this.ballHaloEl.classList.remove('halo-active');
    }

    if (this.game.remaining.length === 0) {
      const total = getTotalPoolCount(this.game);
      this.statusBannerEl.textContent = `Final Ball: ${formatBallLabel(picked)} — All ${total} Called!`;
      this.statusBannerEl.className = 'status-banner status-complete';
    }
  }

  private handleBingoClick(): void {
    this.clearActivePickTimers();
    this.closeOptionsPanel();
    this.orbitCageEl.classList.remove('cage-spinning');
    this.currentBallEl.classList.remove('anim-picking', 'anim-reveal');
    this.ballHaloEl.classList.remove('halo-active');

    // Requirement 9: Celebratory animation, reset history, return enabled balls, reset random seed
    this.game = resetGameForBingo(this.game, this.settings.enabledLetters);
    this.newlyArchivedId = null;
    this.persist();
    this.renderAll();

    this.sound.playBingoFanfare();

    if (this.settings.animationsEnabled) {
      this.canvas.triggerBingoCelebration();
      this.bingoOverlayEl.classList.add('anim-celebrate');
    } else {
      this.bingoOverlayEl.classList.remove('anim-celebrate');
    }

    this.bingoOverlayEl.hidden = false;
    this.bingoDismissBtnEl.focus();

    if (this.bingoDismissTimerId !== null) {
      window.clearTimeout(this.bingoDismissTimerId);
    }
    this.bingoDismissTimerId = window.setTimeout(() => {
      this.hideBingoOverlay();
    }, BINGO_AUTO_DISMISS_MS);
  }

  private hideBingoOverlay(): void {
    if (this.bingoDismissTimerId !== null) {
      window.clearTimeout(this.bingoDismissTimerId);
      this.bingoDismissTimerId = null;
    }
    this.bingoOverlayEl.hidden = true;
    this.bingoOverlayEl.classList.remove('anim-celebrate');
  }

  private handleApplySeed(): void {
    const candidate = this.seedInputEl.value.trim();
    if (!candidate) {
      this.showToast('Please enter a seed value');
      this.seedInputEl.focus();
      return;
    }

    this.clearActivePickTimers();
    this.orbitCageEl.classList.remove('cage-spinning');
    this.currentBallEl.classList.remove('anim-picking');

    this.game = applyManualSeed(this.game, candidate, this.settings.enabledLetters);
    this.persist();
    this.renderAll();
    this.closeOptionsPanel();
    this.showToast(`Random seed set to "${this.game.seed}"`);
  }

  private handleResetStorage(): void {
    this.clearActivePickTimers();
    this.hideBingoOverlay();
    this.canvas.clear();
    clearPersistedState();

    this.settings = createDefaultSettings();
    this.game = createNewGame(undefined, undefined, this.settings.enabledLetters);
    this.newlyArchivedId = null;

    this.sound.setEnabled(this.settings.soundEnabled);
    this.syncBodyAnimationClass();
    this.persist();
    this.renderAll();
    this.closeOptionsPanel();
    this.showToast('Browser storage cleared & game reset');
  }

  private showToast(message: string): void {
    this.toastEl.textContent = message;
    this.toastEl.hidden = false;
    if (this.toastTimerId !== null) {
      window.clearTimeout(this.toastTimerId);
    }
    this.toastTimerId = window.setTimeout(() => {
      this.toastEl.hidden = true;
    }, 2800);
  }

  private applyBallVisual(ball: BingoBall): void {
    this.currentBallEl.classList.remove(
      'ball-idle',
      'ball-B',
      'ball-I',
      'ball-N',
      'ball-G',
      'ball-O',
    );
    this.currentBallEl.classList.add(`ball-${ball.letter}`);
    this.ballLetterEl.textContent = ball.letter;
    this.ballNumberEl.textContent = String(ball.number);
    this.ballNumberEl.classList.remove('ball-number-idle');

    // Classic bingo underline for single-digit 6 and 9 so they are unmistakable
    const needsUnderline = ball.number === 6 || ball.number === 9;
    this.ballNumberEl.classList.toggle('has-underline', needsUnderline);
  }

  private renderAll(): void {
    this.renderHeaderProgress();
    this.renderCurrentBall();
    this.renderPickButton();
    this.renderHistory();
    this.renderOptionsState();
  }

  private renderHeaderProgress(): void {
    const called = getCalledCount(this.game);
    const remaining = this.game.remaining.length;
    const total = getTotalPoolCount(this.game);
    this.progressCounterEl.textContent = `${called} of ${total} called • ${remaining} left`;

    for (const letter of BINGO_LETTERS) {
      const isEnabled = this.settings.enabledLetters[letter];
      const range = LETTER_RANGES[letter];

      const brandEl = this.brandLetterEls.get(letter);
      if (brandEl) {
        brandEl.classList.toggle('is-disabled', !isEnabled);
        brandEl.title = `${letter} (${range.start}–${range.end}) ${isEnabled ? 'enabled' : 'disabled'}`;
      }

      const orbitEl = this.orbitLetterEls.get(letter);
      if (orbitEl) {
        orbitEl.classList.toggle('is-disabled', !isEnabled);
      }
    }
  }

  private renderCurrentBall(): void {
    if (!this.game.currentPick) {
      const noLettersEnabled = getEnabledLetterCount(this.settings.enabledLetters) === 0;
      this.currentBallEl.classList.remove(
        'ball-B',
        'ball-I',
        'ball-N',
        'ball-G',
        'ball-O',
        'anim-reveal',
        'anim-picking',
      );
      this.currentBallEl.classList.add('ball-idle');
      this.ballLetterEl.textContent = 'BINGO';
      this.ballNumberEl.textContent = noLettersEnabled ? 'No Letters On' : 'Press Pick';
      this.ballNumberEl.classList.add('ball-number-idle');
      this.ballNumberEl.classList.remove('has-underline');
      this.ballHaloEl.classList.remove('halo-active');

      this.statusBannerEl.textContent = noLettersEnabled
        ? 'Enable at Least One Letter in Options'
        : 'Ready to Play';
      this.statusBannerEl.className = 'status-banner';
      return;
    }

    this.applyBallVisual(this.game.currentPick);
    const palette = LETTER_PALETTE[this.game.currentPick.letter];
    this.ballHaloEl.style.setProperty('--ball-accent', palette.accent);

    if (this.game.remaining.length === 0) {
      const total = getTotalPoolCount(this.game);
      this.statusBannerEl.textContent = `Final Ball: ${formatBallLabel(this.game.currentPick)} — All ${total} Called!`;
      this.statusBannerEl.className = 'status-banner status-complete';
    } else {
      this.statusBannerEl.textContent = `Ball Called: ${formatBallLabel(this.game.currentPick)}`;
      this.statusBannerEl.className = 'status-banner status-revealed';
    }
  }

  private renderPickButton(): void {
    if (this.isPicking) {
      this.pickBtnEl.disabled = true;
      this.pickBtnLabelEl.textContent = 'Picking...';
      return;
    }

    if (this.game.remaining.length === 0) {
      const total = getTotalPoolCount(this.game);
      this.pickBtnEl.disabled = true;
      this.pickBtnLabelEl.textContent =
        total === 0 ? 'Enable a Letter in Options' : `All ${total} Balls Picked`;
      return;
    }

    this.pickBtnEl.disabled = false;
    this.pickBtnLabelEl.textContent =
      getCalledCount(this.game) === 0 ? 'Pick First Ball' : 'Pick Next Ball';
  }

  private renderOptionsState(): void {
    this.toggleAnimationsEl.checked = this.settings.animationsEnabled;
    this.toggleSoundEl.checked = this.settings.soundEnabled;
    this.seedInputEl.value = this.game.seed;

    for (const letter of BINGO_LETTERS) {
      const btn = this.letterToggleBtns.get(letter);
      if (btn) {
        const enabled = this.settings.enabledLetters[letter];
        btn.setAttribute('aria-pressed', String(enabled));
        btn.classList.toggle('is-disabled', !enabled);
      }
    }
  }

  private renderHistory(): void {
    const history = this.game.history;
    this.historyCountEl.textContent = String(history.length);

    const isRecent = this.settings.historyView === 'recent';
    this.viewRecentBtnEl.classList.toggle('active', isRecent);
    this.viewRecentBtnEl.setAttribute('aria-selected', String(isRecent));
    this.viewBoardBtnEl.classList.toggle('active', !isRecent);
    this.viewBoardBtnEl.setAttribute('aria-selected', String(!isRecent));

    this.historyListEl.innerHTML = '';

    if (history.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'history-empty';
      empty.innerHTML = '<p>Previous picks will appear here once you draw the next ball.</p>';
      this.historyListEl.appendChild(empty);
      return;
    }

    if (isRecent) {
      // Render newest archived pick first so players can immediately spot the last call
      const reversed = [...history].reverse();
      reversed.forEach((ball, index) => {
        const chip = document.createElement('div');
        chip.className = `history-chip chip-${ball.letter}`;
        if (index === 0) {
          chip.classList.add('chip-latest');
        }
        if (ball.id === this.newlyArchivedId && this.settings.animationsEnabled) {
          chip.classList.add('chip-enter');
        }

        const letterSpan = document.createElement('span');
        letterSpan.className = 'chip-letter';
        letterSpan.textContent = ball.letter;

        const numberSpan = document.createElement('span');
        numberSpan.textContent = String(ball.number);

        chip.append(letterSpan, numberSpan);

        if (index === 0) {
          const badge = document.createElement('span');
          badge.className = 'chip-badge';
          badge.textContent = 'Last';
          chip.appendChild(badge);
        }

        this.historyListEl.appendChild(chip);
      });
      return;
    }

    // "By Letter" grouped board view for easy BINGO card verification
    const board = document.createElement('div');
    board.className = 'history-board';

    for (const letter of BINGO_LETTERS) {
      const group = document.createElement('div');
      group.className = 'letter-group';

      const header = document.createElement('div');
      header.className = 'letter-group-header';

      const isEnabled = this.settings.enabledLetters[letter];
      const badge = document.createElement('span');
      badge.className = `letter-group-badge dot-${letter}${isEnabled ? '' : ' is-disabled'}`;
      badge.textContent = letter;

      const ballsForLetter = history
        .filter((b) => b.letter === letter)
        .sort((a, b) => a.number - b.number);

      const label = document.createElement('span');
      label.textContent = `${letter} (${ballsForLetter.length})`;

      header.append(badge, label);
      if (!isEnabled) {
        const offTag = document.createElement('span');
        offTag.className = 'letter-off-tag';
        offTag.textContent = 'Off';
        header.appendChild(offTag);
      }
      group.appendChild(header);

      const chipsWrap = document.createElement('div');
      chipsWrap.className = 'letter-group-chips';

      if (ballsForLetter.length === 0) {
        const none = document.createElement('span');
        none.className = 'letter-group-empty';
        none.textContent = 'None yet';
        chipsWrap.appendChild(none);
      } else {
        for (const ball of ballsForLetter) {
          const chip = document.createElement('span');
          chip.className = `history-chip chip-compact chip-${ball.letter}`;
          chip.textContent = `${ball.letter}${ball.number}`;
          chipsWrap.appendChild(chip);
        }
      }

      group.appendChild(chipsWrap);
      board.appendChild(group);
    }

    this.historyListEl.appendChild(board);
  }
}

new BingoPickerApp();
