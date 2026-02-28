---
phase: 04-floating-text-polish
verified: 2026-02-28T03:00:00Z
status: passed
score: 10/10 must-haves verified
re_verification: false
---

# Phase 4: Floating Text + Combat Polish — Verification Report

**Phase Goal:** Deliver POL-01 (upgrade card slide-in from bottom with bounce) and POL-02 (floating damage numbers on kill/crit events only, pooled, not on every hit)
**Verified:** 2026-02-28T03:00:00Z
**Status:** PASSED
**Re-verification:** No — initial verification

---

## Goal Achievement

### Observable Truths

| #  | Truth                                                                                              | Status     | Evidence                                                                                                    |
|----|----------------------------------------------------------------------------------------------------|------------|-------------------------------------------------------------------------------------------------------------|
| 1  | Floating damage numbers appear when an enemy is killed (white/yellow/gold by type)                 | VERIFIED   | `GameSceneCollisions.js:100-104` — kill branch calls `floatingText.spawn()` always                         |
| 2  | Non-kill non-critical hits produce NO floating number at all                                        | VERIFIED   | `GameSceneCollisions.js:125` — non-kill branch guarded by `isCrit` only; no fallback spawn                 |
| 3  | Non-kill critical hits show a yellow number                                                         | VERIFIED   | `GameSceneCollisions.js:125-126` — `spawn(x, y, ..., 'crit')` in non-kill branch when `isCrit`             |
| 4  | Crit kills show yellow, elite kills show gold (type logic correct)                                  | VERIFIED   | `GameSceneCollisions.js:102` — `isElite ? 'elite' : (isCrit ? 'crit' : 'kill')` before `killEnemy()`      |
| 5  | Max 8 damage numbers simultaneous — pool silently discards when full                                | VERIFIED   | `FloatingTextManager.js:46-47` — `find(!inUse)` returns undefined, function returns immediately             |
| 6  | Numbers rise and fade over ~600ms (y-80, alpha 0, scaleX/Y 0.7)                                    | VERIFIED   | `FloatingTextManager.js:75-88` — rise+fade tween duration 600ms, Linear ease                               |
| 7  | Crit numbers show scale-punch (1.5 → 1.0 over 80ms) before rise+fade                              | VERIFIED   | `FloatingTextManager.js:91-99` — punch tween chains into `riseFade` via `onComplete` (not simultaneous)    |
| 8  | Level-up cards slide in from screen bottom with staggered Back.easeOut bounce                      | VERIFIED   | `UpgradeCardUI.js:117` — container spawns at `(x, GAME.HEIGHT + CARD_H / 2)`; tween at line 240            |
| 9  | Unselected cards slide back down off-screen on selection                                            | VERIFIED   | `UpgradeCardUI.js:322-327` — exit tween `y: GAME.HEIGHT + CARD_H / 2`, `Quad.easeIn`, 200ms               |
| 10 | Muzzle flash appears at barrel tip (30px along velocity), directional, 8-frame animated            | VERIFIED   | `WeaponManager.js:221-250` — normalized vx/vy, 30px offset, `setRotation(angle)`, 8-frame delayedCall chain|

**Score:** 10/10 truths verified

---

### Required Artifacts

#### Plan 04-00 — Smoke Test Scaffold

| Artifact                          | Provides                                              | Status     | Details                                                          |
|-----------------------------------|-------------------------------------------------------|------------|------------------------------------------------------------------|
| `tests/smoke/game-loads.test.js`  | Puppeteer smoke test: canvas check, JS error capture  | VERIFIED   | Exists, 36 lines, valid ES module with `page.goto`, exits 0/1   |

#### Plan 04-01 — FloatingTextManager

| Artifact                            | Provides                                                     | Status     | Details                                                                                      |
|-------------------------------------|--------------------------------------------------------------|------------|----------------------------------------------------------------------------------------------|
| `src/ui/FloatingTextManager.js`     | Pool of 8 Text objects, `spawn(x,y,value,type)`, `reset()`  | VERIFIED   | 115 lines; constructor pre-allocates 8; spawn() with type branching; reset() clears all slots |
| `src/scenes/GameScene.js`           | `this.floatingText` instantiated in create(), reset() on shutdown | VERIFIED | Line 27: import; line 86: `new FloatingTextManager(this)`; line 423: `floatingText.reset()` |
| `src/scenes/GameSceneCollisions.js` | Kill/crit events routed through pool; inline add.text removed | VERIFIED  | Lines 100-126: spawn at kill site (always) and non-kill crit site (isCrit guard); no `add.text` damage block remaining |

#### Plan 04-02 — Card Animation + Muzzle Flash

| Artifact                        | Provides                                                              | Status     | Details                                                                       |
|---------------------------------|-----------------------------------------------------------------------|------------|-------------------------------------------------------------------------------|
| `src/ui/UpgradeCardUI.js`       | Bottom-up slide entrance with Back.easeOut, slide-down exit           | VERIFIED   | Line 117: `GAME.HEIGHT + CARD_H / 2` spawn; line 240: y-tween Back.easeOut; line 324: exit tween Quad.easeIn |
| `src/scenes/PreloadScene.js`    | Shot_001-008 loaded as cp_shot_1..8                                   | VERIFIED   | Lines 129-132: loop `i=1..8`, `padStart(3,'0')`, loads from Boss_01/Effects_Sprites/  |
| `src/systems/WeaponManager.js`  | spawnMuzzleFlash receives vx/vy, computes barrel tip, 8-frame sequence| VERIFIED   | Line 136: call site passes `vx, vy`; lines 221-250: full rewrite with barrel-tip offset, rotation, delayedCall chain |

---

### Key Link Verification

| From                              | To                                 | Via                                                             | Status   | Details                                                          |
|-----------------------------------|------------------------------------|-----------------------------------------------------------------|----------|------------------------------------------------------------------|
| `tests/smoke/game-loads.test.js`  | `http://localhost:5173`            | `page.goto()` puppeteer call                                    | WIRED    | Line 17: `await page.goto(DEV_URL, ...)` — requires dev server   |
| `src/scenes/GameScene.js`         | `src/ui/FloatingTextManager.js`    | `import + new FloatingTextManager(this)` at scene create        | WIRED    | Line 27: import present; line 86: instantiated as `this.floatingText` |
| `src/scenes/GameSceneCollisions.js` | `this.floatingText` (GameScene)  | `scene.floatingText.spawn()` at kill site and non-kill crit site| WIRED    | Lines 100-103 (kill branch) and 125-126 (non-kill crit branch)   |
| `WeaponManager.js spawnBullet()`  | `spawnMuzzleFlash()`               | `spawnMuzzleFlash(this.scene, x, y, vx, vy)` with velocity args | WIRED    | Line 136: passes vx, vy to function at line 221                  |
| `src/ui/UpgradeCardUI.js _createCard()` | card spawn position          | Container spawns at `y = GAME.HEIGHT + CARD_H / 2`, tweens to finalY | WIRED | Line 117 + line 240 confirmed                                  |

---

### Requirements Coverage

| Requirement | Source Plan | Description                                                              | Status     | Evidence                                                                 |
|-------------|-------------|--------------------------------------------------------------------------|------------|--------------------------------------------------------------------------|
| POL-01      | 04-02-PLAN  | Cards slide in from screen bottom with bounce easing animation           | SATISFIED  | UpgradeCardUI.js:117 (spawn at bottom), 240 (Back.easeOut y-tween), 324 (Quad.easeIn exit) |
| POL-02      | 04-01-PLAN  | Damage numbers on kill/crit events only, pooled, not on every laser tick | SATISFIED  | FloatingTextManager.js pool of 8; GameSceneCollisions.js:98-127 strict spawn rules |

**Orphaned requirements check:** REQUIREMENTS.md assigns only POL-01 and POL-02 to Phase 4. No orphaned requirements found.

---

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| None | — | — | — | No anti-patterns detected |

Scan performed on all phase-modified files: `FloatingTextManager.js`, `GameScene.js`, `GameSceneCollisions.js`, `UpgradeCardUI.js`, `PreloadScene.js`, `WeaponManager.js`, `tests/smoke/game-loads.test.js`.

No TODO/FIXME/placeholder comments found. No empty implementations (`return null`, `return {}`, `return []`). No unbounded `add.text()` calls remain in the collision handler. Pool `onComplete` callbacks correctly mark `inUse = false`.

---

### Human Verification Required

The following behaviors are correct at the code level but require human observation to confirm visual quality:

#### 1. Card Bounce Feel

**Test:** Run `npm run dev`, press U (force level-up).
**Expected:** Cards rise from below screen — first card, then second ~80ms later, third ~80ms after. Each card slightly overshoots its target Y (~10px) and settles back with a spring feel. On card selection, the two unselected cards slide back down off screen smoothly.
**Why human:** Back.easeOut overshoot amount and perceived stagger rhythm cannot be validated by static code inspection.

#### 2. Damage Number Visibility

**Test:** Play a wave. Hit enemies without killing them (normal non-crit hits). Kill enemies.
**Expected:** No number appears on non-kill non-crit hits. A white number rises and fades on each kill. A larger yellow number appears with a brief punch on crit events.
**Why human:** Animation timing and visual clarity in-game cannot be verified programmatically.

#### 3. Muzzle Flash Position

**Test:** Fire main gun. Observe flash position relative to ship.
**Expected:** Flash appears ~30px ahead of bullet spawn position, not at ship center. Flash rotates to face upward (bullet travel direction).
**Why human:** Pixel-accurate position validation requires visual inspection; asset paths confirmed correct but rendered position depends on the 30px offset feeling appropriate for the ship art scale.

#### 4. Pool Cap Behavior

**Test:** Press K (dev key: kill all enemies) when many enemies are alive.
**Expected:** At most 8 damage numbers appear simultaneously. No console errors. No number spawned beyond the pool cap.
**Why human:** Requires in-game scenario that triggers >8 simultaneous kill events.

---

### Summary

All 10 observable truths verified against the codebase. Both requirements (POL-01, POL-02) are fully implemented and wired.

**POL-02:** FloatingTextManager provides a pool of exactly 8 pre-allocated Phaser Text objects. The spawn rules in `GameSceneCollisions.js` are strict: kills always trigger a number (type-colored), non-kill crits trigger a yellow number, non-kill non-crits trigger nothing. The old unbounded `scene.add.text()` inline damage block has been completely removed. The `reset()` method is called on scene shutdown.

**POL-01:** UpgradeCardUI spawns card containers at `(x, GAME.HEIGHT + CARD_H / 2)` — off-screen bottom — and tweens Y to the final stacked position with 250ms duration, 80ms stagger, and `Back.easeOut` for the overshoot bounce. Unselected cards on selection exit via `y: GAME.HEIGHT + CARD_H / 2` with `Quad.easeIn` so they fully leave the viewport.

**Muzzle flash bonus fix:** WeaponManager's `spawnMuzzleFlash` was rewritten to accept velocity, compute a barrel-tip offset, rotate the sprite to the travel angle, and cycle through 8 Shot sprite frames over 80ms. The Shot_001-008 assets exist on disk and are loaded by PreloadScene.

No stubs, no orphaned code, no missing wiring found.

---

_Verified: 2026-02-28T03:00:00Z_
_Verifier: Claude (gsd-verifier)_
