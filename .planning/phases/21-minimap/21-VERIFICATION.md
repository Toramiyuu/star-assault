---
phase: 21-minimap
verified: 2026-03-28T08:30:24Z
status: human_needed
score: 4/5 must-haves verified
re_verification: false
human_verification:
  - test: "Visual minimap rendering during live gameplay"
    expected: "Minimap rectangle visible in bottom-right corner (160x90px, semi-transparent dark background with blue border), green player dot moves with player position, colored totem dots (green/yellow/grey by state), pulsing red boss dot when boss active, minimap does not drift or overlap other HUD elements"
    why_human: "The Task 2 checkpoint:human-verify in 21-02-PLAN.md was auto-approved (auto_advance mode) without a human observing the actual rendering. Visual correctness, correct positioning relative to other HUD elements, dot sizing, and color accuracy cannot be fully verified programmatically."
---

# Phase 21: Minimap Verification Report

**Phase Goal:** A small minimap in the bottom-right corner shows the player's position, all totem states, and the boss location relative to the world boundary — giving the player enough spatial awareness to make navigation decisions
**Verified:** 2026-03-28T08:30:24Z
**Status:** human_needed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths (from ROADMAP Success Criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | A minimap is visible in the bottom-right corner at all times during gameplay — does not obscure HUD elements | ? HUMAN_NEEDED | MinimapManager wired in create/update behind `gameStarted` guard. Graphics at depth 95, below HUD at 100+. Spatial non-overlap cannot be confirmed without visual check. |
| 2 | The player dot matches actual world position — moving to a world corner shows dot near corresponding minimap edge | ✓ VERIFIED | `_worldToMinimap` implements `mapX + (worldX / WORLD.WIDTH) * WIDTH`. Smoke test confirms center and corner positions. _worldToMinimap exists and is called in `_drawPlayer`. |
| 3 | Totem dots are color-coded by state — green ready, yellow activating, grey dormant — positions match world locations | ✓ VERIFIED (partial) | `TOTEM_MAP_COLORS` constant defined correctly in MinimapManager.js (lines 5-10). `_drawTotems` reads `scene.totemManager.totems` and maps colors. Smoke test confirms positions in bounds and totem count >= 8. Note: smoke test MAP-03 color checks are tautological (hardcoded values checked against themselves). |
| 4 | When a boss is active, a pulsing red dot appears at the boss's world position | ✓ VERIFIED | `_drawBoss` checks `boss?.active`, reads `boss.sprite ?? boss._activeAreaBoss?.sprite`, applies sine-wave pulse using `time * BOSS_PULSE_SPEED`. Smoke test covers active/inactive paths. |
| 5 | The world boundary rectangle is visible — player can see how much world remains unexplored | ✓ VERIFIED | `_drawWorldBounds` calls `strokeRect` on the minimap rect dimensions. MINIMAP.WIDTH=160, HEIGHT=90 matches WORLD 16:9 aspect ratio (1.7778). Smoke test confirms no errors during update. |

**Score:** 4/5 automated checks pass; SC-1 requires human visual confirmation

### Required Artifacts

| Artifact | Provided | Status | Details |
|----------|----------|--------|---------|
| `src/config/constants.js` | MINIMAP constants block | ✓ VERIFIED | Lines 89-104: `export const MINIMAP` with WIDTH=160, HEIGHT=90, MARGIN=16, DEPTH=95, all color/size values present. Commit 6075830. |
| `src/systems/MinimapManager.js` | MinimapManager class with all drawing logic | ✓ VERIFIED | 116 lines (min_lines=80 satisfied). Exports `MinimapManager`. Constructor creates Graphics with `setScrollFactor(0)` and `setDepth(95)`. All drawing methods present: `_drawBackground`, `_drawWorldBounds`, `_drawPlayer`, `_drawTotems`, `_drawBoss`. `_worldToMinimap` coordinate transform implemented. `destroy()` cleanup present. Commit 6075830. |
| `src/scenes/GameScene.js` | MinimapManager wiring in create() and update() | ✓ VERIFIED | Line 30: import. Line 153: instantiation after `totemManager.init()`. Line 932: `if (this.gameStarted && this.minimapManager) this.minimapManager.update(time, delta)`. Lines 777-780: destroy on shutdown. Commit ba9dc1d. |
| `tests/minimap-smoke.mjs` | Puppeteer smoke tests for MAP-01 through MAP-05 | ✓ VERIFIED | 492 lines (min_lines=80 satisfied). 19 individual checks covering all 5 MAP requirements. Uses `window.__GAME__`, accesses `scene.minimapManager`, teleports player, locks game state. Commit 8d24372. |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `src/systems/MinimapManager.js` | `src/config/constants.js` | imports GAME, WORLD, MINIMAP | ✓ WIRED | Line 1: `import { GAME, WORLD, MINIMAP } from '../config/constants.js'` |
| `src/systems/MinimapManager.js` | `scene.totemManager.totems` | reads totem array for positions and states | ✓ WIRED | Line 70: `const totems = this.scene.totemManager?.totems;` — optional chain guards against null |
| `src/systems/MinimapManager.js` | `scene.boss` | reads boss.active and sprite position | ✓ WIRED | Lines 83-87: `const boss = this.scene.boss; if (!boss?.active) return; const sprite = boss.sprite ?? boss._activeAreaBoss?.sprite;` |
| `src/scenes/GameScene.js` | `src/systems/MinimapManager.js` | instantiates in create(), calls update() in update loop | ✓ WIRED | Line 30: import. Line 153: create. Line 932: `if (this.gameStarted && this.minimapManager) this.minimapManager.update(time, delta)` |
| `tests/minimap-smoke.mjs` | `src/systems/MinimapManager.js` | page.evaluate accesses scene.minimapManager | ✓ WIRED | Smoke test waits for `scene.minimapManager != null` before running checks. Accesses `mm._worldToMinimap`, `mm.gfx`, `mm._mapX`, `mm._mapY` |
| `tests/minimap-smoke.mjs` | `window.__GAME__` | Puppeteer evaluates game state via exposed global | ✓ WIRED | `src/main.js:44`: `window.__GAME__ = game`. Smoke test uses `window.__GAME__.scene.scenes.find(s => s.scene.key === 'Game')` |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|---------|
| MAP-01 | 21-01-PLAN.md, 21-02-PLAN.md | Small minimap in bottom-right corner | ✓ SATISFIED | MinimapManager at anchor `(GAME.WIDTH - 160 - 16, GAME.HEIGHT - 90 - 16)`. Graphics depth 95, scrollFactor 0. Smoke test confirms anchor position, depth, scrollFactor. |
| MAP-02 | 21-01-PLAN.md, 21-02-PLAN.md | Player position always centered on minimap | ✓ SATISFIED | Proportional world-to-minimap mapping (not camera-centered). ROADMAP SC-2 clarifies intent: "dot near corresponding edge when player moves to corner." Implementation correct. Smoke test verifies center and corner positions. |
| MAP-03 | 21-01-PLAN.md, 21-02-PLAN.md | Totem locations shown as colored dots | ✓ SATISFIED | `TOTEM_MAP_COLORS` maps all 4 TotemState values to distinct colors. `_drawTotems` iterates all totems. Positions verified in bounds. Color lookup verified in source code (not testable via Puppeteer due to module privacy). |
| MAP-04 | 21-01-PLAN.md, 21-02-PLAN.md | Boss location shown when boss active | ✓ SATISFIED | `_drawBoss` guards on `boss?.active`, reads sprite from both boss patterns, applies pulsing alpha/radius. Smoke test verifies active/inactive code paths. |
| MAP-05 | 21-01-PLAN.md, 21-02-PLAN.md | World boundary indicators visible | ✓ SATISFIED | `_drawWorldBounds` calls `strokeRect` with minimap dimensions. Aspect ratio 160/90 = 1.7778 matches WORLD 19200/10800 = 1.7778. Smoke test confirms no errors. |

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `tests/minimap-smoke.mjs` | 330-342 | MAP-03 color check returns hardcoded values and checks them against themselves — tautological test | ⚠️ Warning | The test always passes regardless of actual MinimapManager color constants. Colors ARE correct in source (verified by code read), but this test cannot catch a future regression to color values. Not a blocker since the source implementation is verified. |

No anti-patterns found in `src/systems/MinimapManager.js` or `src/config/constants.js`.

### Human Verification Required

### 1. Visual Minimap Rendering

**Test:** Start the dev server (`npx vite --port 5181`), open http://localhost:5181/?dev=1 in a browser, select a ship and start gameplay.
**Expected:**
- A 160x90 minimap rectangle appears in the bottom-right corner with a semi-transparent dark background and blue border
- A small green dot represents the player position — it starts near center (player spawns at world center)
- Moving the player toward a world edge moves the green dot toward the corresponding minimap edge
- Colored dots appear at totem positions (green for READY state initially)
- The minimap does not drift when the camera moves, stays pinned to the screen corner
- The minimap does not visually overlap the wave timer, XP bar, or other HUD elements
- (If boss spawns) A pulsing red dot appears at the boss position
**Why human:** The `checkpoint:human-verify` task in 21-02-PLAN.md was auto-approved (auto_advance mode) without an actual human observer. Visual rendering quality, correct positioning relative to other HUD elements, color accuracy, and visual non-regression cannot be confirmed programmatically.

### Gaps Summary

No implementation gaps found. All artifacts exist, are substantive (not stubs), and are correctly wired into the game loop.

The sole outstanding item is the human visual verification that was skipped during automated execution. All automated checks (4/5 success criteria) pass via code inspection and smoke test analysis. The one remaining success criterion (SC-1: minimap visible and not obscuring HUD elements) requires eyeball confirmation.

The MAP-03 color test tautology is a test quality concern, not an implementation gap — the actual colors in `MinimapManager.js` are correct and match the plan specification.

---

_Verified: 2026-03-28T08:30:24Z_
_Verifier: Claude (gsd-verifier)_
