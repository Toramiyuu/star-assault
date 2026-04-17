# Technology Stack

**Analysis Date:** 2026-04-17

## Languages

**Primary:**
- JavaScript (ES Modules, ES2022+) — all game source in `src/`, configured as `"type": "module"` in `package.json`
- HTML5 — single entry point at `index.html` (boots Phaser via `<script type="module" src="/src/main.js">`)
- CSS3 — inlined in `index.html` for HUD overlay, orientation lock, ship evolution modal

**Secondary:**
- Node.js scripts — `scripts/*.{js,mjs,cjs}` for asset generation, balance calculations, smoke tests
- Python — `scripts/remove-bg.py` (one-off background removal utility)
- PowerShell — `generate_audio.ps1` (audio batch script)
- GLSL — embedded shader source in `src/shaders/NebulaShader.js`

## Runtime

**Environment:**
- Browser: modern evergreen (Chromium, Firefox, Safari) with WebGL2
- Node.js: 22 (pinned via `.nvmrc`)

**Package Manager:**
- npm (lockfile `package-lock.json` present, ~112 KB)
- No `bun.lockb`, `pnpm-lock.yaml`, or `yarn.lock`

## Frameworks

**Core:**
- Phaser 3.90.0 — game engine (rendering, physics, scenes, input, audio)
  - Physics: Arcade (gravity zero — top-down space shooter)
  - Scale mode: `FIT` + `CENTER_BOTH` at native 1920×1080
  - Renderer: `Phaser.AUTO` (prefers WebGL)

**Plugins (phaser3-rex-plugins 1.80.19):**
- `virtualjoystick-plugin` — mobile touch controls (`src/main.js:3`, `src/scenes/BootScene.js:2`)
- `shockwavepipeline-plugin` — boss shockwave post-FX (`src/main.js:5`)
- `outlinepipeline-plugin` — enemy outline highlights (`src/main.js:6`)
- `dropshadowpipeline-plugin` — drop-shadow pipeline (`src/main.js:7`)
- `dissolvepipeline-plugin` — dissolve transitions (`src/main.js:8`)

**Testing:**
- No unit test framework installed (no jest/vitest/mocha in deps)
- Smoke tests: plain Node `.mjs` scripts under `tests/` executed via `node` (e.g., `tests/boss-world-space-smoke.mjs`, `tests/minimap-smoke.mjs`, `tests/totem-smoke.mjs`, `tests/smoke/`)
- E2E/browser automation: `playwright ^1.58.2` and `puppeteer ^24.37.5` (devDependencies), driven by `scripts/*.mjs` such as `scripts/playthrough-audit.mjs`, `scripts/combat-test.mjs`, `scripts/test-flight.mjs`, `scripts/diag-test.mjs`

**Build/Dev:**
- Vite ^7.3.1 — dev server + production bundler (`vite.config.js`)
- `vite-plugin-static-copy` ^3.2.0 — copies `assets/` into `dist/` at build time
- `vite-plugin-game-log.js` — local plugin exposing `POST /api/log-dump` dev endpoint that writes game DebugLogger metrics to `logs/session-*.json` (keeps 5 most recent, also overwrites `logs/latest.json`)
- `sharp` ^0.34.5 — image processing for asset-generation scripts

## Key Dependencies

**Critical (production):**
- `phaser` 3.90.0 — hard runtime dependency; all scenes, entities, and systems extend Phaser classes
- `phaser3-rex-plugins` 1.80.19 — virtual joystick + 4 shader pipelines; removing breaks mobile input and Phase 24 visual FX

**Infrastructure (dev only):**
- `vite` ^7.3.1 — dev server on port 5181, HMR, ESM-native bundling; output to `dist/` with assets in `_js/`
- `playwright` / `puppeteer` — headless browser drivers for automated playthrough audits and screenshot capture
- `sharp` — sprite-sheet slicing, alpha cleanup, icon generation in `scripts/generate-*.js`

## Configuration

**Environment:**
- `.env` present in project root — contents not inspected. Based on script references, it holds `ELEVENLABS_API_KEY` consumed by `scripts/generate-sfx*.js` and `scripts/fix-missing-voice.js`. Ludo API key is currently hardcoded in `CLAUDE.md` and `.mcp.json` (not read from `.env`).
- No environment variables consumed by the browser bundle at runtime — the shipped game is fully static

**Build:**
- `vite.config.js` — `base: './'` (relative asset URLs for static hosting), `outDir: 'dist'`, `assetsDir: '_js'`, dev server port 5181 with `fs.strict: false` to serve untracked assets (portraits, nanobots, ship sprites)
- `index.html` at project root — Vite entry, defines HUD DOM overlay (`#hud-top`), orientation lock overlay (`#rotate-overlay`), and ship evolution modal (`#ship-evolution-overlay`)
- `.nvmrc` — Node 22
- No `tsconfig.json` (plain JS project), no ESLint/Prettier/Biome config

## Platform Requirements

**Development:**
- Node.js 22 + npm
- `npm install` then `npm run dev` → http://localhost:5181 (auto-opens browser)
- Scripts: `npm run dev` | `npm run build` | `npm run preview`

**Production:**
- Static hosting of `dist/` (any CDN — no server-side runtime required)
- Build output: `dist/index.html`, `dist/_js/` (bundled JS), `dist/assets/` (sprites, audio, video copied via `viteStaticCopy`)
- No deployment manifest committed (no `netlify.toml`, `vercel.json`, `Dockerfile`, or `.github/workflows/`)

---

*Stack analysis: 2026-04-17*
