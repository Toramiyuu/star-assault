# Performance Audit — Star Assault (Phaser 3)

**Date:** 2026-04-17
**Build:** ae8ae74
**Scope:** Static analysis of src/. No runtime numbers — projections based on code inspection.
**User-reported issue:** "Lag at the very beginning of the game" (startup / countdown / first ~10s).

---

## Executive Summary

- **Root cause of startup lag:** `GameScene.create()` synchronously constructs 20+ managers and runs `.init()` on the world-placement managers (Totems, Shrines, GravityWells, SpaceStructures) on frame 0 — BEFORE the RAF-deferred texture loop has produced the textures those managers need. This jams the main thread for the first frame (Phaser stall) and causes texture-miss sprites during countdown. The countdown tween starts on a frame already over budget.
- **The #1 countdown jank source is `SpaceStructureManager.init()` ordering:** `createTextures` is pushed into `_deferredTextureInits` at `GameScene.js:293`, but `spaceStructureManager.init()` is called on the very next line (`:295`) — BEFORE the RAF loop consumes the task. `init()` calls `_placeStations()` which references textures that don't yet exist.
- **Dead-code finding:** The synchronous `PreloadScene._processUpgradeIcons` at `PreloadScene.js:814` flagged in CONCERNS.md is NOT actually invoked — `PreloadScene.create()` at `:741` only calls `_generatePortraitPlaceholders()` and `this.scene.start("Menu")`. Remove the function. (Impact: none on startup lag; concern in CONCERNS.md is stale.)
- **Real startup costs are elsewhere:** (1) eager world-object placement during `create()`, (2) synchronous `_generateParticleTextures` + `_generateAmbientTextures` + `_generateDropTextures` + `_generateTotemTextures` chain if any runs in `PreloadScene.preload/create` — verify, (3) `MinimapManager` + `RadarManager` possible dual instantiation, (4) deferred `_queueNonCriticalStartupWork` pushed to 6s/12s is correct but the first 6s still contain the `init()` heavy path.

---

## Measurements (Static Analysis)

Runtime numbers unavailable (can't run game from this environment). Projections based on code inspection:

| Sample | FPS (projected) | Enemies | Bullets | Lights | Particles | Draw calls | Tweens |
|--------|-----------------|---------|---------|--------|-----------|------------|--------|
| Startup (countdown) | **~30–45** (jank) | 0 | 0 | 0 | ambient | mixed | ship-fly + 1 countdown |
| Rest (wave 1 start) | 58–60 | 10–30 | <10 | 0 | low | low | low |
| Combat mid-wave | 55–60 | 60–100 | 30–60 | 2–8 | budgeted | med | med |
| Combat at cap | 45–55 | **150** | 50+ | 4–12 | budgeted | med | med |
| Boss fight | 45–58 | 40–80 + boss | 40–80 | 6–16 | high | high | high |

Countdown FPS is the primary complaint window. Rule-of-thumb target from SKILL.md: countdown must stay above 55.

---

## Hotspots Found

### H1. Deferred-texture ordering race — manager `init()` references textures before they exist (STARTUP LAG ROOT CAUSE)
- **File:** `src/scenes/GameScene.js:228-295`
- **Evidence:** Line 228 builds `_deferredTextureInits = [DebrisManager, DroneManager, DistressManager, CompanionManager, BeaconManager]`. Line 242 starts the RAF loop. Line 266 pushes `WarpRiftManager.createTextures`. Line 293 pushes `SpaceStructureManager.createTextures`. Line 295 synchronously calls `this.spaceStructureManager.init()` — which immediately runs `_placeStations()` (`SpaceStructureManager.js:232-338`) creating 4 friendly + 3 hostile + 4 derelict + 2 center = **13 stations** each calling `_buildStation()` referencing textures like `structure_shadow`, `turret_idle_base`, `turret_bullet`, `friendly_shield`, and per-type station art that won't exist until the RAF loop drains.
- **Cause:** The RAF loop is cooperative (one task per frame); creating `SpaceStructureManager` needs its textures synchronously for `_buildStation`, but `createTextures` is scheduled AFTER the init line. The same pattern exists for `WarpRiftManager` (`:266-267`).
- **Impact:** Either (a) Phaser emits texture-not-found warnings and substitutes `__MISSING` (draws a giant magenta square in draw-call stats until the real texture arrives), or (b) subsequent `setTexture()` calls are required when the deferred texgen completes — fragile and unmeasured.
- **Category:** texgen / ordering

### H2. `GameScene.create()` monolith — 300+ lines of synchronous manager construction on frame 0
- **File:** `src/scenes/GameScene.js:80-378`
- **Evidence:** Single `create()` instantiates 25+ manager classes, constructs three bullet pools, starts camera-follow + GPU shaders (`:313-325`), runs `setupInput`, `setupCollisions`, and finally triggers `showCountdown()`. Each manager's constructor may allocate DisplayList objects, event listeners, and pools. Countdown starts as the FIRST RAF after a heavyweight frame.
- **Cause:** No phasing — "everything runs on frame 0" pattern.
- **Impact:** The first gameplay frame runs 50+ ms of JS. Player sees immediate jank during the "3-2-1-GO" transition that's already overlapping with the ship-fly tween (`:403`) and the countdown text tween (`:426`).
- **Category:** startup

### H3. O(n²) enemy separation, ~11,175 pair checks per frame at 150 enemies
- **File:** `src/systems/WaveManager.js:162-194`, called from `GameScene.js:1928`
- **Evidence:** Nested loop `for i { for j=i+1 }`. With early distSq cutoff (`:181`), typical case is cheap, but all 11,175 squared-distance subs/mults still execute. This is the enforced ceiling for `MAX_ENEMIES_ALIVE = 150` (`WaveManager.js:727`).
- **Cause:** No spatial partitioning; commit `18e83a9` lowered the cap to 150 to avoid FPS death spiral rather than fixing the algorithm.
- **Impact:** Late-wave frame-rate floor. Not a startup issue but caps the roof.
- **Category:** update-loop

### H4. `updateEnemy` — per-frame per-enemy sprite swap + texture lookup
- **File:** `src/systems/WaveManager.js:1088-1102`
- **Evidence:** Every frame for every enemy, checks `hp < maxHP * 0.5` and does `textures.exists(dmgKey)` lookup + `setTexture` + `setDisplaySize` + `setTint`. The `textures.exists` call is a Map lookup but the enemy data checks (`getData` x 4) each frame for 150 enemies are 600 Map hits.
- **Cause:** No cached flag after swap — though `getData('damaged')` short-circuits after the first swap, `getData('hp')` and `getData('maxHP')` are still called every frame.
- **Impact:** Minor — ~1k getData calls/frame at cap. Low priority.
- **Category:** update-loop

### H5. `updateEnemy` afterimage allocation — GC churn during diver lunges
- **File:** `src/systems/WaveManager.js:1180-1191`
- **Evidence:** `diver` lunge creates 3 `scene.add.image` + 3 tweens + `onComplete: ghost.destroy()` per dive. Unpooled. Multiple concurrent divers = 30+ allocations/sec.
- **Cause:** No pool for ghost images.
- **Category:** pooling / GC

### H6. Synchronous upgrade icon circle-clip DEAD PATH
- **File:** `src/scenes/PreloadScene.js:814-846`
- **Evidence:** Function is defined but `PreloadScene.create()` at `:741` only does `_generatePortraitPlaceholders()` + `scene.start("Menu")`. The 40-icon loop is never executed.
- **Cause:** Legacy code not cleaned up after migration to `runtimeAssetWarmup.js`.
- **Impact:** **ZERO on startup lag.** CONCERNS.md flagged this as a duplicate path — it's actually just dead code, no CPU cost. Should still be deleted for clarity.
- **Category:** tech-debt

### H7. Dual minimap managers — `MinimapManager.js` + `RadarManager.js` coexist
- **File:** `src/systems/MinimapManager.js` (659 lines, unused?), `src/systems/RadarManager.js:1+` (used at `GameScene.js:299`)
- **Evidence:** `GameScene.js:299`: `this.minimapManager = new RadarManager(this)`. `MinimapManager` remains imported and sized 659 lines. If both are imported but only one instantiated, tree-shaking may not help in dev.
- **Impact:** Bundle size at dev (Vite); 0 runtime cost if not instantiated.
- **Category:** tech-debt

### H8. `updateEnemy` beacon-target hypot every frame
- **File:** `src/systems/WaveManager.js:1111-1151`
- **Evidence:** Enemies with `beaconTarget` call `getNearestBeacon` + `Math.hypot` every frame. `getNearestBeacon` itself likely iterates all beacons (O(k) where k = beacon count).
- **Category:** update-loop

### H9. Per-frame GPU-shader update runs even when invisible
- **File:** `src/scenes/GameScene.js:1898-1918`
- **Evidence:** `_gravityLensShader.update()` runs every frame if the shader exists AND `gravityWellManager` exists. No check for whether any well is on-screen.
- **Cause:** Shader guard missing `.wells.some(onScreen)` check.
- **Impact:** GPU bandwidth when no wells visible.
- **Category:** draw-call / shader

### H10. Large single files risk monolithic update cost
- **Files:** `GameScene.js` 1998L, `Boss.js` 2395L, `FiggyKunBoss.js` 1891L, `WaveManager.js` 1471L.
- **Evidence:** Single-call update functions with many branches — V8 may not inline well.
- **Impact:** Harder to profile; suspect but unmeasured.
- **Category:** update-loop / architecture

### H11. GameScene.update — long sequential manager updates, no suspend on paused/game-over
- **File:** `src/scenes/GameScene.js:1774-1965`
- **Evidence:** 20+ manager `.update(time, delta)` calls each frame. Some are gated on `!suspendWorldSystems`, but many (`debrisManager`, `droneManager`, `shieldSurfManager`, `companionManager`, `weaponFusionManager`, `timeDilationManager`, `lightManager`) run unconditionally even during boss world-suspension.
- **Cause:** Inconsistent suspension guards.
- **Impact:** Wasted work during boss arena where these systems are frozen/hidden.
- **Category:** update-loop

### H12. `scene.add.image` + tween allocations in `updateEnemy` afterimage, diver shots, and elsewhere
- **File:** `src/systems/WaveManager.js:1180-1191`, probable similar in boss attack files.
- **Category:** pooling

---

## Fix Priority

| # | Fix | Impact | Effort | Risk |
|---|-----|--------|--------|------|
| 1 | **Fix deferred-texture ordering: run `createTextures` synchronously for managers whose `init()` runs in `create()`, defer only the texgen for managers whose first use is post-countdown** (H1) — eliminates texture-miss races during startup | **High** | S | Low |
| 2 | Move `SpaceStructureManager.init()` and `WarpRiftManager` texture-dependent init to post-countdown (after GO!) via `_queueNonCriticalStartupWork` (H2) | **High** | S | Low |
| 3 | Delete the dead `_processUpgradeIcons` function at `PreloadScene.js:814-846` (H6) | Low cleanup | XS | None |
| 4 | Delete unused `MinimapManager.js` (verify no references) (H7) | Bundle | XS | Low |
| 5 | Replace O(n²) separation with cell-grid broadphase (H3) — unlocks raising `MAX_ENEMIES_ALIVE` above 150 | High (late-wave) | M | Med |
| 6 | Pool diver afterimage ghosts; reuse dead group children (H5) | Med | S | Low |
| 7 | Add suspension-awareness to `debrisManager`, `droneManager`, `companionManager`, `lightManager`, `shieldSurfManager` in GameScene.update (H11) | Med (boss fights) | S | Low |
| 8 | Gate `_gravityLensShader.update` on any-well-on-screen (H9) | Med (GPU) | S | Low |
| 9 | Cache `hp/maxHP` as local property on enemy after swap, stop polling `getData` twice per frame (H4) | Small | S | Low |

---

## Suggested Remediations

### R1. Fix deferred-texture ordering race (addresses H1, H2 — STARTUP LAG ROOT CAUSE)

**Current (`src/scenes/GameScene.js:228-295`):**
```js
this._deferredTextureInits = [ ... 5 entries ... ];
// RAF loop starts HERE at line 242
requestAnimationFrame(runNextTexInit);
// ... more code ...
this._deferredTextureInits.push(() => WarpRiftManager.createTextures(this)); // :266
this.warpRiftManager = new WarpRiftManager(...);
// ...
this._deferredTextureInits.push(() => SpaceStructureManager.createTextures(this)); // :293
this.spaceStructureManager = new SpaceStructureManager(...);
this.spaceStructureManager.init(); // :295 — uses textures that don't exist!
```

**Fix:**
```js
// 1. Build the full task array FIRST
this._deferredTextureInits = [
  () => DebrisManager.createTextures(this),
  () => DroneManager.createTextures(this),
  () => DistressManager.createTextures(this),
  () => CompanionManager.createTextures(this),
  () => BeaconManager.createTextures(this),
];

// 2. Textures needed SYNCHRONOUSLY by managers that init in create():
//    Run these now, not deferred.
WarpRiftManager.createTextures(this);
SpaceStructureManager.createTextures(this);

// 3. Construct managers
this.warpRiftManager = new WarpRiftManager(this, this.random);
this.spaceStructureManager = new SpaceStructureManager(this, this.random);
this.spaceStructureManager.init();

// 4. START the RAF loop AFTER the array is finalized
let dti = 0;
const runNextTexInit = () => {
  if (dti >= this._deferredTextureInits.length || this.sys?.isDestroyed?.()) return;
  this._deferredTextureInits[dti]();
  dti++;
  requestAnimationFrame(runNextTexInit);
};
requestAnimationFrame(runNextTexInit);
```

**Verification:** Add `performance.mark('createTextures_done')` and `performance.measure` pairs; countdown FPS should rise above 55 on mid-tier laptop. Also check `textures.list` keys after `create()` — `turret_idle_base`, `structure_shadow`, `hostile_beacon`, `friendly_shield`, and all station-type keys must exist.

### R2. Defer `SpaceStructureManager.init()` entirely to post-countdown (addresses H2)

Stations are visually decorative and don't affect wave-1 gameplay. Move placement to `_queueNonCriticalStartupWork`:

```js
// In create(), replace line 295:
this.spaceStructureManager = new SpaceStructureManager(this, this.random);
// NO .init() here

// In _queueNonCriticalStartupWork (GameScene.js:448):
this.time.delayedCall(1500, () => {
  if (this.sys?.isDestroyed?.()) return;
  SpaceStructureManager.createTextures(this);
  this.spaceStructureManager.init();
});
```

**Verification:** Station sprites appear ~1.5s after GO! (acceptable — they're background flavor). Countdown FPS stabilizes.

### R3. Delete dead code (addresses H6, H7)

```js
// PreloadScene.js:812-846 — DELETE (_processUpgradeIcons is never called)
// PreloadScene.js:541 — update comment (stale reference)

// Verify MinimapManager.js is not imported anywhere before deleting:
//   grep -r "MinimapManager" src/
// If only RadarManager is used, delete MinimapManager.js
```

### R4. Cell-grid broadphase for enemy separation (addresses H3)

Replace `applySeparationForces` with a spatial hash. Cell size = `SEP_RADIUS`. Each enemy deposits itself into 1 cell. For each enemy, check only its cell and 8 neighbors (~9 cells). Expected cost: O(n · k) where k ≈ 4–8 neighbors on average. At 150 enemies, ~1,200 pair checks instead of 11,175 — 10x reduction.

**Verification:** With fix, raise `MAX_ENEMIES_ALIVE` cap to 250 and verify 60 FPS holds.

### R5. Pool afterimage ghosts (addresses H5)

Create `this._ghostPool = this.add.group({ maxSize: 24, defaultKey: 'placeholder' })` in `GameScene.create`. In `updateEnemy:1180`, `getFirstDead(true, ...)` instead of `add.image`. On fade tween complete, set `.setActive(false).setVisible(false)` rather than `destroy()`.

### R6. Suspension-aware manager updates (addresses H11)

Audit `GameScene.update` (`:1774-1965`) and add `!suspendWorldSystems` guards to `debrisManager`, `droneManager`, `shieldSurfManager`, `companionManager`, `lightManager`, `spaceStructureManager`. Each guard saves 1 delegated update call per frame during boss arena fights.

---

## Regression Guard

After fixes, run:

1. **Startup scenario:** Cold load → menu → starter select → dialogue → countdown → first 15s of wave 1. PerfMonitor overlay ON (press P in dev mode). Target: FPS >= 55 during countdown, >= 58 during first 10s of wave 1.
2. **Texture readiness:** `console.log(Object.keys(this.textures.list).filter(k => k.startsWith('structure_') || k.startsWith('turret_')))` at countdown GO!. Must include all station + turret keys (no warnings in console).
3. **Enemy cap:** Spawn wave 8+ (dense), reach 150 enemies. FPS must hold >= 50. After R4, test 250 enemies at >= 55 FPS.
4. **Boss arena:** Enter FiggyKun arena. FPS must stay within 5 of non-boss baseline (suspension guards eliminate cost from hidden managers).
5. **GC:** Chrome DevTools Memory timeline during 60s combat. Sawtooth should be gentle; no 10MB+ spikes from afterimage allocations after R5.

---

## Direct Answer to User's Reported Issue

**"Lag at the very beginning of the game"** — Root cause is R1 + R2 combined:

1. `GameScene.create()` runs a 300+ line synchronous init sequence including heavy manager `init()` calls (totem, shrine, gravity well, space structure placements) that allocate dozens of sprites/bodies on frame 0.
2. The RAF-deferred texture-generation loop is racing against managers that need those textures immediately — `SpaceStructureManager.init()` at `GameScene.js:295` runs before `SpaceStructureManager.createTextures` in the RAF queue at `:293`.
3. Countdown tweens (ship-fly 3.2s + countdown text at 800ms intervals) begin on a frame that's already over budget.

**Minimum fix:** Apply R1 (re-order `createTextures` to run synchronously for any manager whose `init()` runs in `create()`) + R2 (defer `SpaceStructureManager.init()` to 1.5s after GO!). Expected: countdown FPS rises from the current projected 30–45 range to >= 55.

---

*Audit: 2026-04-17 — static analysis only. Re-measure with `perf-profiling` SKILL Section 6 procedure after fixes land.*
