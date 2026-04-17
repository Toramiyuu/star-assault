# External Integrations

**Analysis Date:** 2026-04-17

## APIs & External Services

**Asset Generation (development-time only — not called from the shipped game):**

- **Ludo AI** — AI image & sprite animation
  - Endpoint: `https://mcp.ludo.ai/mcp` (JSON-RPC 2.0 over HTTP)
  - Auth: `Authentication: ApiKey <key>` header (key hardcoded in `CLAUDE.md` and `.mcp.json`)
  - Tools used: `createImage` (image_type `sprite-vfx`), `animateSprite` (16-frame 4×4 spritesheets)
  - Invocation: `curl` from Bash per instructions in `CLAUDE.md` — MCP tools `mcp__ludo__*` explicitly forbidden
  - OpenAPI reference committed at `swagger-ludo.json`
  - Payload samples: `tmp-ludo-gate-payload.json`, `tmp-ludo-gate-anim-payload.json`
  - Generated assets land in `assets/ludo/`, `assets/sprites/`, `assets/vfx/`, etc.

- **ElevenLabs** — text-to-speech and sound generation
  - Endpoints used:
    - `https://api.elevenlabs.io/v1/sound-generation` (SFX) — `scripts/generate-sfx.js:28`, `scripts/generate-sfx-phase5.js:275`, `scripts/generate-sfx-phase14.js:94`, `scripts/generate-sfx-ux.js:59`
    - `https://api.elevenlabs.io/v1/text-to-speech/{voiceId}` (voice lines) — `scripts/generate-sfx-phase5.js:304`, `scripts/fix-missing-voice.js:52`
    - `https://api.elevenlabs.io/v1/music` (music stems) — `scripts/generate-sfx.js:49`
  - Auth: `xi-api-key` header, value from `ELEVENLABS_API_KEY` env var (referenced in `scripts/generate-sfx-phase5.js:16`)
  - Output: MP3 files written into `assets/sfx/`, `assets/audio/`

**Runtime (browser) external calls:**
- None. The shipped bundle makes no network requests to third-party services. All AI-generated content is baked into `assets/` at build time.

## Data Storage

**Databases:**
- None. The game is fully client-side.

**Browser persistence:**
- `localStorage` used for run state, settings, and progression (see `src/systems/` managers — e.g., `RunStatLogger.js`, `DropUnlockManager.js`, `ShipEvolutionManager.js`). No backend sync.
- `game-state/` directory at project root holds committed run snapshots used by development tooling.

**File Storage:**
- Local filesystem only — static assets bundled into `dist/assets/` via `vite-plugin-static-copy` (`vite.config.js:9-13`).

**Caching:**
- Browser HTTP cache for static assets. No service worker / no runtime cache layer.

## Authentication & Identity

**Auth Provider:**
- None. No user accounts, login, or identity system in the game.

**API key handling:**
- Ludo API key: hardcoded in `CLAUDE.md` and `.mcp.json` (committed — treat as rotatable development key, not a secret)
- ElevenLabs API key: read from `.env` via `process.env.ELEVENLABS_API_KEY` in Node scripts (never shipped to browser)

## Monitoring & Observability

**Error Tracking:**
- None (no Sentry, Rollbar, Bugsnag, etc.)

**Logs:**
- Custom `DebugLogger` system (`src/systems/DebugLogger.js`) — captures startup errors, perf metrics, gameplay events in-browser
- Dev-only log sink: `vite-plugin-game-log.js` exposes `POST /api/log-dump` on the Vite dev server; game POSTs metrics JSON which is written to `logs/session-<timestamp>-<trigger>.json` (5 most recent retained, plus `logs/latest.json` alias)
- `src/systems/PerfMonitor.js` — in-game FPS/perf instrumentation surfaced through DebugLogger
- `src/systems/RunStatLogger.js` — per-run gameplay statistics

**Analytics:**
- None (no PostHog, Amplitude, GA, Mixpanel)

## CI/CD & Deployment

**Hosting:**
- Not configured in-repo. No `netlify.toml`, `vercel.json`, or similar deployment manifest committed. `dist/` is a static-hosting-ready artifact.

**CI Pipeline:**
- None committed (no `.github/workflows/`, `.gitlab-ci.yml`, `.circleci/`). All tests and audits run locally via Node scripts.

**Build output:**
- `npm run build` → `dist/` (index.html + `_js/` bundle + copied `assets/`)
- `npm run preview` → local preview server for `dist/`

## Environment Configuration

**Required env vars (build/tooling only):**
- `ELEVENLABS_API_KEY` — for `scripts/generate-sfx*.js` and `scripts/fix-missing-voice.js`. Not required to build or run the game itself.

**Runtime env vars (browser bundle):**
- None. The shipped game has no env-dependent behavior.

**Secrets location:**
- `.env` (gitignored; contents not inspected)
- Ludo API key is committed in plaintext in `CLAUDE.md` and `.mcp.json` — rotate if repo visibility changes.

## MCP Servers (Development Tooling)

Declared in `.mcp.json` at project root:

- **`ludo`** (HTTP) — `https://mcp.ludo.ai/mcp` with `Authentication: ApiKey <key>` header. Per `CLAUDE.md`, assistants must invoke Ludo via `curl`, not the `mcp__ludo__*` tools.
- **`godot-mcp`** (stdio) — `node F:/Game-Development/godot-mcp/build/index.js`, env `GODOT_PATH=F:/Game-Development/Godot_v4.6.1-stable_win64.exe`. Legacy / cross-project tooling; not used by Star Assault runtime.
- **`godot-editor-mcp`** (stdio) — `node F:/Game-Development/ee0pdt-godot-mcp/server/dist/index.js`, env `MCP_TRANSPORT=stdio`. Also Godot-specific, not Star Assault runtime.

## Webhooks & Callbacks

**Incoming:**
- `POST /api/log-dump` — Vite dev-server middleware only (see `vite-plugin-game-log.js`). Accepts JSON from the running game, writes to `logs/`. Not exposed in production.
- `OPTIONS /api/log-dump` — CORS preflight handler (allows any origin during dev).

**Outgoing:**
- None from the runtime game. Build/tooling scripts fetch from Ludo AI and ElevenLabs as described above.

## Asset Pipeline

1. **Generate** — Node scripts in `scripts/` call Ludo AI (via `curl`) and ElevenLabs (via `fetch`) to produce sprites, VFX, SFX, and voice lines.
2. **Post-process** — `sharp` ^0.34.5 slices spritesheets, trims alpha, generates upgrade/drop icons (`scripts/generate-upgrade-icons.js`, `scripts/generate-drop-icons.js`, `scripts/apply-radio-filter.js`).
3. **Stage** — outputs land under `assets/` (sprites, audio, backgrounds, portraits, nanobots, ships, vfx, etc.).
4. **Bundle** — `vite build` + `vite-plugin-static-copy` copies the entire `assets/` tree into `dist/assets/` alongside the JS bundle in `dist/_js/`.
5. **Load** — `src/scenes/PreloadScene.js` registers all textures/audio with Phaser's loader before the `MenuScene` starts.

---

*Integration audit: 2026-04-17*
