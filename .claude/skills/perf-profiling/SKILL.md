---
name: perf-profiling
description: Performance profiling and optimization audit for Star Assault (Phaser 3 top-down shooter, Vite build). Use when the user reports or asks about performance, FPS, frame rate, lag, stutter, jank, slowdown, frame drops, hitches, draw calls, texture memory, GPU cost, GC pressure, pooling, object pools, bullet pools, physics bodies, update loop cost, texture generation cost, startup/boot slowness, countdown lag, warmup, RAF batching, profiling, or optimization. Triggers: "game is slow", "low FPS", "drops frames", "stutters", "optimize", "why is it lagging", "profile this", "perf check".
---

# Star Assault Performance Profiling

Audit runtime performance of the Phaser 3 game, measure the right signals, and produce a prioritized remediation report. This skill is tuned to the actual architecture in `src/` — do not apply generic Phaser advice without grounding it in the files listed below.

## 1. When to Use

Use this skill when the user:
- Reports visible stutter, frame drops, or startup lag (especially during countdown or first ~10s of a run).
- Suspects a new manager/feature regressed performance.
- Wants a proactive audit before shipping a new system (weapon, hazard, boss, visual FX).
- Asks to compare before/after numbers for an optimization.
- Wants to raise the `MAX_ENEMIES_ALIVE = 150` cap or increase spawn multiplier beyond 4x.

Do NOT use for: gameplay balance, input responsiveness unrelated to frame rate, or asset-file-size audits (those are build-size concerns, not runtime perf).

## 2. What to Measure

Collect these signals in order — cheap first, expensive last.

| Signal | Source | How to read |
|--------|--------|-------------|
| **FPS (rolling)** | `scene.game.loop.actualFps` | Already sampled in `src/systems/PerfMonitor.js` (60-frame rolling avg). Press `P` in dev mode to show overlay. Warn < 50, critical < 30. |
| **Enemies alive** | `scene.enemies.getLength()` | Cap is 150 (`WaveManager.MAX_ENEMIES_ALIVE`). O(n^2) separation is the bottleneck at the cap. |
| **Bullets alive** | `scene.playerBullets.getLength() + scene.enemyBullets.getLength() + scene.weaponManager.weaponBullets.getLength()` | Pool sizes: player 100, enemy 80, weapon 80. |
| **Active PointLights** | `scene.lightManager.activeCount` | Light spam from explosions is a common jank source. |
| **Active particle emitters** | `scene.particles._activeParticleCount` | ParticleManager has a per-frame budget — verify it holds. |
| **Draw calls / batches** | `scene.game.renderer.drawCount` (WebGL) or via Chrome DevTools Performance tab | Phaser 3 WebGL batches sprites sharing a texture. Mixed `Graphics` + sprite calls break batches. |
| **Display list size** | `scene.children.length` | Rapid growth across a run = leaked objects. |
| **Physics bodies** | `scene.physics.world.bodies.size` | Should track enemies + bullets + player + pickups; anomalies mean leaked bodies. |
| **Texture count / memory** | `Object.keys(scene.textures.list).length` plus per-texture width*height*4 bytes | Each runtime `generateTexture()` call costs a backing canvas. See Known Hotspots. |
| **GC pressure** | Chrome DevTools Memory → Allocation sampling | Spikes correlate with per-frame object churn (new Vector2 in hot path, new arrays in update). |
| **Tween count** | `scene.tweens.getTweens().length` | Arena debris and glow effects create yoyo/repeat=-1 tweens — verify they are killed on cleanup. |

## 3. Audit Checklist

Walk this checklist for the system under investigation. Mark each item PASS / FAIL / NA with a file:line reference.

### A. Object Pooling
- [ ] Bullets go through a pool with `maxSize` set. Player pool created in `GameScene.create()`; weapon pool created in `WeaponManager.init()` (`src/systems/WeaponManager.js:89`, `maxSize: 80`). Enemy bullets pool created similarly.
- [ ] Enemy spawns reuse dead group children (check `WaveManager.spawnEnemy` for `getFirstDead` or equivalent).
- [ ] PowerUps, drops, and debris reuse pooled sprites — scan `PowerUpManager`, `GroundDropManager`, `DebrisManager` for `scene.add.sprite` inside any per-frame or per-spawn path (should be pool alloc instead).
- [ ] New subsystems introduced since last audit follow the same pattern.

### B. Texture Generation
- [ ] All runtime `scene.textures.addCanvas` / `generateTexture` / `createCanvas` calls are queued through `src/utils/runtimeAssetWarmup.js` (RAF-batched) or `GameScene._deferredTextureInits` (one-per-frame RAF loop at `src/scenes/GameScene.js:237-242`).
- [ ] `PreloadScene._processUpgradeIcons` is NOT also running synchronously (known duplicate path — see `src/scenes/PreloadScene.js:814-846` and CONCERNS.md: "Duplicate Icon Processing Paths").
- [ ] `WarpRiftManager.createTextures` and `SpaceStructureManager.createTextures` are appended to `_deferredTextureInits` BEFORE the RAF loop starts (see fragile ordering in `GameScene.js:228-295`).
- [ ] Any new manager texture generation is added to `_deferredTextureInits` — otherwise first use blocks the frame.

### C. Update Loop Hot Paths
- [ ] No `Math.sqrt` in hot enemy/bullet loops where `distSq` comparison suffices.
- [ ] No per-frame allocations (arrays, objects, Vector2) in `WaveManager.update`, `WaveManager.updateEnemy`, `WeaponManager.update`, or weapon subsystems' `update()`.
- [ ] `WaveManager.applySeparationForces` (`src/systems/WaveManager.js:162-200`) — O(n^2) with early distSq cutoff. Still ~11k pair checks at 150 enemies. If this is the bottleneck, propose a cell-grid broadphase (cell size = SEP_RADIUS).
- [ ] `GameScene.update` per-frame cost (`src/scenes/GameScene.js`, update starts ~line 1300+): boss world-suspension check skips unnecessary manager updates — verify each new manager respects `suspendWorldSystems`.
- [ ] Shader update blocks (`_gravityLensShader`, `_shieldBubbleShader`) are guarded and do not run every frame when off-screen or inactive.

### D. Draw Order / Batching
- [ ] No new `scene.add.graphics()` in visual systems — migration to Ludo sprites is in flight (CONCERNS.md: "Ludo Sprite / Graphics API Conflicts"). Check `BossManager.js:613`, `PreloadScene.js` for existing Graphics usage before adding more.
- [ ] Depth values are grouped so same-texture sprites can batch (mixed depths between two sprites from the same atlas breaks the batch).
- [ ] Parallax layers use the single `TileSprite` approach in `ParallaxBackground` — not per-region chunks.
- [ ] FiGGY-KUN arena uses the single `_arenaBgTile` TileSprite — no regression to per-tile grids.

### E. Tween Churn
- [ ] All long-lived tweens (`yoyo: true` or `repeat: -1`) are tracked in an array and killed on system destroy.
- [ ] FiGGY-KUN arena debris tweens (`BossManager.js:582-605`) are killed on arena teardown — re-entering arena must not accumulate idle tweens.
- [ ] UI tweens on cards/HUD are killed on scene shutdown.

### F. Event Listener / Timer Leaks
- [ ] Every manager's `destroy()` removes scene event listeners it registered (`scene.events.off`).
- [ ] DOM listeners on `window` registered from inside a scene are removed on shutdown.
- [ ] Phaser timers (`scene.time.delayedCall`, `addEvent`) are cancelled on destroy.

## 4. Files to Inspect

Concrete paths to jump into for each concern:

- **FPS / monitoring overlay:** `src/systems/PerfMonitor.js` (entire file).
- **Bullet pool config:** `src/systems/WeaponManager.js:89` (weapon pool). `src/scenes/GameScene.js` create block (~line 84+) for `playerBullets` / `enemyBullets` group creation.
- **Enemy separation (O(n^2)):** `src/systems/WaveManager.js:162-200`, enemy cap at `:727`.
- **Runtime texture generation / warmup batching:** `src/utils/runtimeAssetWarmup.js` (RAF 8-per-frame icon batches), `src/scenes/GameScene.js:228-295` (`_deferredTextureInits` + RAF loop), `src/scenes/PreloadScene.js:814-846` (legacy synchronous path — should be removed).
- **Deferred startup loads (5s→12s, 4s→6s schedule):** `src/scenes/GameScene.js:448` (`_queueNonCriticalStartupWork`), `:604` (`_startDeferredLoads`).
- **WarpRiftManager deferred texgen:** `src/systems/WarpRiftManager.js` `createTextures` (queued from `GameScene.js:266`).
- **Upgrade icon runtime batching:** `src/utils/runtimeAssetWarmup.js:34` `processUpgradeIconBatch`.
- **Arena TileSprite refactor reference:** `BossManager._startFiggyFightFromGate` / `_arenaBgTile` in `src/systems/BossManager.js` (~line 582-605 for debris tweens; arena setup 448-688).
- **Parallax TileSprite:** `src/systems/ParallaxBackground.js`.
- **Light / particle budgets:** `src/systems/LightManager.js`, `src/systems/ParticleManager.js`.

## 5. Known Hotspots (History)

Anchor every finding against this list — if the proposed fix touches one of these areas, cross-check it against the prior work.

1. **Runtime upgrade-icon warmup batching** — 50+ icons with circle-clip (`ctx.arc + clip + drawImage`) caused countdown jank. Fix: batched 8/frame via `requestAnimationFrame` in `src/utils/runtimeAssetWarmup.js`. Duplicate synchronous path in `PreloadScene.js:814` still exists and should be deleted.
2. **Deferred spritesheet loads** — pushed from 5s → 12s; warmup from 4s → 6s. See `_queueNonCriticalStartupWork` / `_startDeferredLoads` in `GameScene.js`. If countdown-era FPS dips return, check whether a new load was scheduled too early.
3. **WarpRiftManager deferred texture generation** — moved out of boot-time path into `_deferredTextureInits`. Appended AFTER the RAF loop starts (fragile — see CONCERNS "Deferred Texture Init Ordering").
4. **Arena background TileSprite refactor** — replaced per-tile grid with a single `TileSprite` (`boss_arena_figgykun_bg`). One draw call instead of many. Do not regress.
5. **Startup FPS lag during 3-2-1-GO countdown** — root cause was synchronous canvas ops and eager manager texture generation. Countdown is the most-watched window; any new work queued earlier than 6s post-countdown is suspect.
6. **FPS death spiral** — enemy cap lowered 250 → 150 and spawn multiplier capped at 4x (`WaveManager.js:727`, commit `18e83a9`). Raising either requires first fixing the O(n^2) separation.

## 6. Measurement Procedure

### Step 1: Reproduce
1. `npm run dev` (Vite on port 5181 — auto-opens browser).
2. Enter dev mode (see `GameSceneDevTools.js` for key bindings) and press `P` to toggle the PerfMonitor overlay.
3. Reproduce the reported scenario (specific wave, boss fight, hazard combination).

### Step 2: Collect Baseline
- Record FPS at rest, mid-combat, at 100+ enemies, and during boss phase transitions.
- Note enemy count, bullet count, active lights, particle count at each sample.
- If investigating startup: record FPS during the 3-2-1-GO countdown and the first 15 seconds.

### Step 3: Chrome DevTools Performance Tab
1. Open DevTools → Performance.
2. Start recording, reproduce scenario for 5–10 seconds, stop.
3. Look at:
   - **Main thread flame graph** — long tasks (> 16ms) show frames that missed 60fps. Expand the Phaser scene update call to find the offending manager/function.
   - **GPU row** — high values indicate fill-rate / draw-call cost, not JS cost.
   - **Summary → Scripting vs Rendering vs Painting vs GPU** — tells you which bucket is saturated.
4. Also check the **Memory** timeline for GC sawtooth — steep drops = allocation churn.

### Step 4: Add Targeted Instrumentation (temporary)
For a specific hypothesis, wrap suspect code:
```js
const t0 = performance.now();
// ... suspect block ...
const dt = performance.now() - t0;
if (dt > 2) console.warn(`[perf] block took ${dt.toFixed(2)}ms`);
```
Or use `performance.mark` / `performance.measure` pairs and view them in the DevTools Performance timeline's User Timing row. Remove all instrumentation before finishing the audit.

### Step 5: DebugLogger Perf Log
`PerfMonitor._logPerf()` writes to `DebugLogger` every 10s when FPS drops below 50/30 thresholds. The Vite dev plugin `vite-plugin-game-log.js` dumps DebugLogger to `logs/latest.json` via `POST /api/log-dump`. Use this for post-run analysis.

### Step 6: Compare
- Apply one change at a time.
- Re-run the exact same reproduction steps.
- Record new FPS / bullets / enemies / draw-call numbers in the report.

## 7. Output Format

Produce a markdown report with these sections. Every finding must reference a concrete file:line.

```markdown
# Performance Audit — <scenario>
**Date:** YYYY-MM-DD
**Build:** <git short-sha>
**Reproduction:** <steps>

## Measurements

| Sample | FPS (avg) | Enemies | Bullets | Lights | Particles | Draw calls | Tweens |
|--------|-----------|---------|---------|--------|-----------|------------|--------|
| Rest   |           |         |         |        |           |            |        |
| Combat |           |         |         |        |           |            |        |
| Boss   |           |         |         |        |           |            |        |
| Startup (countdown) | |    |         |        |           |            |        |

## Hotspots Found

### H1. <Short title>
- **File:** `src/path/file.js:LINE`
- **Evidence:** <DevTools screenshot note, timing numbers, or metric>
- **Cause:** <root cause, not symptom>
- **Category:** pooling | texgen | update-loop | draw-call | tween | leak

### H2. ...

## Fix Priority

| # | Fix | Impact | Effort | Risk |
|---|-----|--------|--------|------|
| 1 | <High-impact, low-effort first> | High | S | Low |
| 2 | ... | | | |

## Suggested Remediations

### R1. <Title> (addresses H1)
<Concrete code-level change, file path, and the measurement that will confirm the fix.>

## Regression Guard
<What to re-run after the fix — specific scenario + target numbers.>
```

## Rules of Thumb (Star Assault specific)

- Target: 60 FPS at 150 enemies + 100+ bullets + 1 boss on a mid-tier laptop.
- Countdown FPS must stay above 55 — this is the most visible window to the player.
- Any new texture generation must be RAF-batched through `runtimeAssetWarmup.js` or `_deferredTextureInits` — never synchronous in `create()`.
- Any new long-running tween (`repeat: -1`) must be tracked and killed in the owning manager's `destroy()`.
- Before proposing to raise `MAX_ENEMIES_ALIVE` or spawn multiplier, first replace O(n^2) separation with spatial hashing — otherwise frame rate will regress.
- Before adding a new `scene.add.graphics()` call, check whether a Ludo sprite already exists for the same visual (migration is in flight — see CONCERNS).
- Prove every claim: run the scenario, record the number, attach it to the finding. Never mark "fixed" without a post-fix measurement.
