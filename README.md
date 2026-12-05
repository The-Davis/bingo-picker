# Bingo Picker

An accessible, high-contrast browser-based Bingo Ball Picker designed to replace a physical bingo cage. Built specifically with large typography, vivid color-coded visuals, unmistakable motion cues, and warm low-to-mid frequency chimes for reduced-capacity adults and players with hearing difficulties.

## Features

- **Standard 75-Ball Bingo**: `B1–B15`, `I16–I30`, `N31–N45`, `G46–G60`, and `O61–O75`, color-coded by letter with classic underlines on `6` and `9`.
- **Single-Button Picking**: One large, high-contrast button starts the draw.
- **Two-Stage Animations & Sound**:
  1. Tumbling bingo-cage picking animation with gentle marimba ticks.
  2. Radiant ball-reveal pop burst, glowing halo, and cheerful harmonic chime.
- **Large Centered Display**: The active letter and number dominate the center of the screen for across-the-room legibility.
- **Historical Picks Panel**: Automatically archives the previous call whenever the next ball is picked, with both **Recent** and **By Letter** views.
- **BINGO! Celebration & Reset**: Launches full-screen confetti and a victory fanfare, clears history, returns all 75 balls to the eligible pool, and generates a fresh random seed.
- **Persistent Browser Storage**: Saves both settings and in-progress game state in `localStorage`.
- **Options Panel**: Toggle individual `B`, `I`, `N`, `G`, and `O` letters on/off for rule variations (updating the callable total and graying out disabled letters in the header), toggle animations, toggle sounds, set a manual random seed, or reset browser storage.

## Development

```bash
npm install
npm run dev
```

Run tests and production build:

```bash
npm test
npm run build
```

## GitHub Pages Deployment

The included workflow at [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) automatically tests, builds, and deploys `dist/` to GitHub Pages whenever changes are pushed to `main`, a GitHub Release is published, or the workflow is manually dispatched.

In your GitHub repository settings under **Settings → Pages**, ensure **Source** is set to **GitHub Actions**.
