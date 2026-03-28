---
phase: 16-hud-audit-landscape-layout
verified: 2026-03-28T06:00:00Z
status: passed
score: 4/4 must-haves verified
re_verification: false
---

# Phase 16: HUD Audit + Landscape Layout Verification Report

**Phase Goal:** Every HUD element stays fixed on screen regardless of player position, and all UI is repositioned and sized for the 1920x1080 landscape layout
**Verified:** 2026-03-28
**Status:** passed
**Re-verification:** No — initial verification

---

## Goal Achievement

### Observable Truths (from ROADMAP success criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Walking player to all four world corners shows no HUD drift — health, XP, wave info, boss bar all stay pinned to screen | VERIFIED | `hud-no-drift.test.js` (135 lines) checks scrollFactor at top-left (100,100) and bottom-right (19100,10700); `setScrollFactor(0)` confirmed on 14 objects in UpgradeCardUI, 4 in AAXBossEffects, 2 in AAXBossHornMode, 1 in XPManager flash; GameScene joystick base/thumb also pinned |
| 2 | Touch input movement zone occupies the left third of the screen — thumb placement matches Survivor.io convention | VERIFIED | Joystick created at `GAME.WIDTH * 0.15` (288px) which is well within left third (< 640px = 1920/3); confirmed in `_createVirtualJoystick()` method |
| 3 | Virtual joystick appears on the left side for mobile touch — analog input moves the player proportionally | VERIFIED | `plugins.get('rexVirtualJoystick')` in GameScene.js; `forceX`/`forceY` normalization in GameScenePlayer.js via `Math.min(force / radius, 1)` for smooth analog movement; `isMobile` guard keeps desktop input unchanged |
| 4 | All HUD positioning uses percentage-based coordinates — no hardcoded 1080x1920 pixel values remain in UI files | VERIFIED | MenuScene (18 GAME.HEIGHT refs), ResultsScene (12), StarterSelectScene (15), EpilogueScene (5), UpgradeCardUI (3 + card height constants), PrologueScene (already percentage-based); zero `fillRect(0,0,1080` or `fillRect(0,0,1920` literals remain in XPManager/UpgradeCardUI/AAXBossEffects/AAXBossHornMode |

**Score:** 4/4 truths verified

---

## Required Artifacts

### Plan 01 Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `tests/smoke/hud-no-drift.test.js` | Automated HUD pinning test at world corners | VERIFIED | 135 lines (min 40). Checks depth>=99 scrollFactor, DOM #hud-top position:fixed, two world corners |
| `src/systems/XPManager.js` | Fixed ship evolve flash with GAME.WIDTH/HEIGHT + setScrollFactor(0) | VERIFIED | Line 230: `.setScrollFactor(0)` chained; line 232: `fillRect(0, 0, GAME.WIDTH, GAME.HEIGHT)` — no 1080/1920 literals remain |
| `src/ui/UpgradeCardUI.js` | Dark overlay with setScrollFactor(0) | VERIFIED | 14 `setScrollFactor(0)` calls confirmed; 3 `GAME.HEIGHT` references; card height reduced 580→400px |

### Plan 02 Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `src/scenes/MenuScene.js` | Landscape-repositioned menu with percentage-based Y coords | VERIFIED | 18 `GAME.HEIGHT *` or `/` expressions; background at `GAME.WIDTH/2, GAME.HEIGHT/2`; title at `GAME.HEIGHT * 0.12` through footer at `GAME.HEIGHT * 0.92` |
| `src/scenes/StarterSelectScene.js` | Landscape card layout fitting 1080px height | VERIFIED | `CARD_H = 420` (reduced from 620); background fill using GAME.WIDTH/GAME.HEIGHT; `topPad = (GAME.HEIGHT - totalContentH) / 2` for centering |
| `src/scenes/ResultsScene.js` | Landscape-centered results panel | VERIFIED | 12 `GAME.HEIGHT *` expressions; panel at `GAME.HEIGHT / 2`; all text at fractional positions |
| `src/ui/UpgradeCardUI.js` | Landscape-sized upgrade cards | VERIFIED | `CARD_H = 400` (reduced from 580); 3 `GAME.HEIGHT` refs + GAME.WIDTH |

### Plan 03 Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `tests/smoke/virtual-joystick-active.test.js` | VirtualJoystick instantiation verification | VERIFIED | 113 lines (min 30). Checks joystick object, base/thumb scrollFactor, left-third positioning |
| `src/scenes/GameScene.js` | VirtualJoystick creation for mobile with setScrollFactor(0) | VERIFIED | `plugins.get('rexVirtualJoystick')` in `_createVirtualJoystick()`; base/thumb circles each get `.setScrollFactor(0)` |
| `src/scenes/GameScenePlayer.js` | Joystick-driven movement replacing tap-to-move on mobile | VERIFIED | `forceX`/`forceY` normalization at lines 249-263; `isMobile && joystick` guard; desktop WASD/arrows preserved at lines 282-285 |

---

## Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `src/systems/XPManager.js` | `src/config/constants.js` | `GAME.WIDTH/HEIGHT` replacing hardcoded 1080/1920 | WIRED | `GAME.WIDTH, GAME.HEIGHT` found in `fillRect` call; zero raw 1080/1920 literals in file |
| `src/ui/UpgradeCardUI.js` | setScrollFactor(0) | overlay pinned to viewport | WIRED | 14 `setScrollFactor(0)` calls confirmed via bash count |
| `src/scenes/MenuScene.js` | `src/config/constants.js` | `GAME.HEIGHT * fraction` for all positioning | WIRED | 18 occurrences of `GAME.HEIGHT *` or `GAME.HEIGHT /` |
| `src/ui/UpgradeCardUI.js` | `src/config/constants.js` | Card dimensions scaled for landscape | WIRED | `CARD_H = 400` constant + 3 `GAME.HEIGHT` refs |
| `src/scenes/GameScene.js` | phaser3-rex-plugins | `this.plugins.get('rexVirtualJoystick')` | WIRED | Lines 255-257 confirm plugin fetch + null-guard |
| `src/scenes/GameScenePlayer.js` | `src/scenes/GameScene.js` | `scene.joystick.forceX/forceY` for analog movement | WIRED | Lines 249-263: `forceX`, `forceY`, `force` all read from `scene.joystick`; normalized movement applied |
| `src/scenes/GameScene.js` | setScrollFactor(0) | joystick base and thumb pinned to viewport | WIRED | Lines 267,270: base and thumb circles both chain `.setScrollFactor(0)` |

---

## Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|---------|
| LAND-03 | 16-01, 16-02 | All UI elements repositioned for landscape (percentage-based) | SATISFIED | setScrollFactor(0) on all depth>=99 objects; GAME.HEIGHT * fraction in 6 scene/UI files; no raw 1080/1920 literals remain in XPManager, UpgradeCardUI, AAXBossEffects, AAXBossHornMode |
| LAND-04 | 16-03 | Touch input adapted for landscape (left-third movement zone) | SATISFIED | Joystick at `GAME.WIDTH * 0.15` (288px < 640px left-third); tap-to-move disabled on mobile; desktop WASD/arrows unchanged |
| LAND-05 | 16-03 | Virtual joystick on left side for mobile movement | SATISFIED | rexVirtualJoystick instantiated on `device.input.touch` detection; analog forceX/forceY proportional movement; smoke test verifies at runtime |

All three requirement IDs declared across plans are accounted for. No orphaned requirements in REQUIREMENTS.md for Phase 16.

---

## Anti-Patterns Found

None detected.

Scanned: `XPManager.js`, `UpgradeCardUI.js`, `GameScene.js`, `GameScenePlayer.js`, `hud-no-drift.test.js`, `virtual-joystick-active.test.js`. No TODO/FIXME/placeholder/stub patterns found. No `return null` or `return {}` empty implementations. Comments referencing old dimensions (e.g., `// reduced from 620`) are informational, not stubs.

---

## Human Verification Required

### 1. Visual HUD position correctness in landscape

**Test:** Start the game via `npm run dev`, navigate to `http://localhost:5181`, play through menu into game, walk player to world corners
**Expected:** Health bar, XP bar, wave counter, and boss bar all remain at their fixed screen positions regardless of world location
**Why human:** Smoke test checks `scrollFactor === 0` (the mechanism), but cannot confirm the visual positions are aesthetically correct or that there are no hidden z-order issues

### 2. Mobile touch joystick feel

**Test:** Open game in Chrome DevTools with touch emulation (iPhone or Pixel), start a game, use the virtual joystick to move the player
**Expected:** Joystick appears in left third, player moves proportionally to stick deflection, weapon aims toward right-side touch/pointer
**Why human:** Smoke test verifies instantiation and scroll factor, but cannot verify the analog feel or thumb comfort in actual touch interaction

### 3. Upgrade card readability on landscape display

**Test:** Play into a level-up event (or press the 'L' debug key), verify three upgrade cards appear
**Expected:** Three cards fully visible without overflow, text readable, tap targets comfortable
**Why human:** Card height/font-size values were chosen programmatically (400px/420px); actual visual fit depends on asset dimensions and runtime rendering

---

## Commits Verified

All 6 phase commits confirmed in git log:
- `c5ce266` — test(16-01): add HUD-no-drift smoke test
- `75a5378` — feat(16-01): fix setScrollFactor(0) and hardcoded dimensions in gameplay UI
- `f507b2a` — feat(16-02): convert MenuScene, ResultsScene, and narrative scenes to landscape layout
- `4fc77bb` — feat(16-02): convert StarterSelectScene and UpgradeCardUI to landscape card layout
- `cc1cd6d` — test(16-03): add failing smoke test for VirtualJoystick in Game scene
- `666a40e` — feat(16-03): implement VirtualJoystick for mobile landscape touch input

---

## Summary

Phase 16 achieved its goal. All four ROADMAP success criteria are structurally satisfied:

1. **HUD no-drift** — Every display object at depth >= 99 has `setScrollFactor(0)` confirmed across XPManager, UpgradeCardUI (14 calls), AAXBossEffects (4 calls), AAXBossHornMode (2 calls), and GameScene joystick (2 calls). A dedicated smoke test teleports the player to world corners and asserts zero drifting objects.

2. **Left-third touch zone** — Joystick created at 15% of screen width (288px), inside the left-third boundary of 640px. Tap-to-move is disabled on mobile.

3. **Virtual joystick with analog movement** — rexVirtualJoystick plugin integration is fully wired through `forceX`/`forceY` normalization to proportional movement. Desktop input is fully preserved.

4. **Percentage-based positioning** — All six menu/UI files (MenuScene, StarterSelectScene, ResultsScene, EpilogueScene, PrologueScene, UpgradeCardUI) use `GAME.HEIGHT * fraction` for Y-positioning. No raw 1080/1920 dimension literals remain in gameplay UI files. Portrait-era comment strings updated to "1920x1080 landscape".

Three human verification items are flagged for visual/feel confirmation, none of which represent blocking concerns about structural correctness.

---

_Verified: 2026-03-28_
_Verifier: Claude (gsd-verifier)_
