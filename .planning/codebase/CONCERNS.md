# Codebase Concerns

**Analysis Date:** 2026-04-17

## Oversized Files (Refactor Candidates)

Global rule of thumb: production files > 500 lines deserve scrutiny; > 1000 lines is a structural smell. The following 20+ source files exceed 500 lines, and 9 exceed 1000:

**Critical size (>1500 lines):**
- `src/entities/Boss.js` — 2,395 lines. AreaBoss class mixing movement, multi-phase attack choreography, dialogue triggers, sweep visuals, bullet spawning, sprite lifecycle. Prime candidate for splitting along the same axis as AAXBoss* helpers.
- `src/scenes/GameScene.js` — 1,998 lines. Scene already delegates collisions (`GameSceneCollisions.js`), player (`GameScenePlayer.js`), dev tools (`GameSceneDevTools.js`), but retains `create()`/`update()` plus dozens of manager wirings and deferred texture scheduling (lines 220–300+).
- `src/entities/FiggyKunBoss.js` — 1,891 lines. Massive single-class boss with inline arena cleanup logic (lines 1820–1889) that mutates BossManager internals — tight coupling.
- `src/scenes/PreloadScene.js` — 1,603 lines. Mixes asset loading, procedural texture generation (`_generateDropTextures`, `_processUpgradeIcons`, particle gen), animation registration. Icon processing happens synchronously in `create()` on line 814 — has been superseded by `src/utils/runtimeAssetWarmup.js` but both codepaths still exist.

**Heavy size (1000–1500):**
- `src/systems/WaveManager.js` — 1,471
- `src/systems/BlackboxManager.js` — 1,287
- `src/systems/SpaceStructureManager.js` — 1,129
- `src/systems/BeaconManager.js` — 1,103
- `src/systems/UpgradeManager.js` — 1,073
- `src/systems/BossManager.js` — 1,054

**Fix approach:** Split along responsibility axes already modeled by AAX (`AAXBoss.js`, `AAXBossAttacks.js`, `AAXBossEffects.js`, `AAXBossHornMode.js`, `AAXBossHUD.js`). Extract FiggyKun arena setup/teardown into `ArenaManager.js`/`BossArenaManager.js` (those files already exist — consolidation not completed).

## Tech Debt

### Duplicate Icon Processing Paths
- Issue: Upgrade icons are processed twice — once synchronously in `src/scenes/PreloadScene.js:814` (`_processUpgradeIcons`, 40 IDs in a tight loop) and again in batches of 8 via `requestAnimationFrame` in `src/utils/runtimeAssetWarmup.js:34` (`processUpgradeIconBatch`).
- Files: `src/scenes/PreloadScene.js:814-846`, `src/utils/runtimeAssetWarmup.js:1-60`
- Impact: Wasted CPU at boot (40 canvas operations run in a blocking loop before the deferred batches execute the same work); inconsistent behavior if `create()` partially fails.
- Fix approach: Remove `_processUpgradeIcons` from `PreloadScene.create()` and delegate entirely to `warmRuntimeAssets()` on scene start.

### Deferred Texture Init Ordering is Fragile
- Issue: `GameScene.js:228-242` builds `_deferredTextureInits` array, then `WarpRiftManager.createTextures` and `SpaceStructureManager.createTextures` are appended to it on lines 266 and 293 — AFTER the `requestAnimationFrame(runNextTexInit)` loop has already started at line 242.
- Files: `src/scenes/GameScene.js:228-295`
- Impact: Race condition — if the loop consumes early entries before the later `.push()` calls execute (unlikely but possible on slow machines), appended tasks still run; but any code relying on these textures existing before `create()` returns is undefined behavior.
- Fix approach: Build the full task array first, then start the RAF loop in a single place.

### Inline Arena Cleanup in Boss Entity
- Issue: `FiggyKunBoss.js:1820-1889` reaches into `BossManager` internals (`bm._arenaFill`, `bm._arenaBgTile`, `bm._arenaDebris`, `bm._hiddenEnemies`, `bm._hiddenWorldObjects`, `bm._figgyArena`, `bm._preBossPlayerX`) to tear down the arena state it didn't create.
- Files: `src/entities/FiggyKunBoss.js:1820-1889`, `src/systems/BossManager.js:513-688`
- Impact: Two-way coupling between boss entity and manager; any change to arena lifecycle requires edits in both files; inconsistent with other bosses (AAX, AreaBoss) that don't own this teardown.
- Fix approach: Move arena tear-down to `BossManager._teardownFiggyArena()` or the existing `BossArenaManager.js`; have FiggyKunBoss fire an event/callback.

### Arena/Boss System Class Proliferation
- Issue: Three overlapping files — `src/systems/ArenaManager.js`, `src/systems/BossArenaManager.js`, and the inline `_figgyArena`/`_spawnFiggyGate`/`_startFiggyFightFromGate` code in `src/systems/BossManager.js:448-688` — each with partial arena responsibilities.
- Files: `src/systems/ArenaManager.js`, `src/systems/BossArenaManager.js`, `src/systems/BossManager.js`
- Impact: Unclear where new arena features belong; dead code risk.
- Fix approach: Audit and collapse to one arena manager; delete the others or merge.

### Repeated Collision Overlap Blocks per Boss Type
- Issue: Nearly identical `physics.add.overlap` handlers for playerBullets → bossSprite and weaponBullets → bossSprite appear 4 times in `BossManager.js` (VoidWalker at 318-336, AreaBoss 376-422, FiggyKun 644-685).
- Files: `src/systems/BossManager.js:318-685`
- Impact: Fix-one-fix-all problems — e.g., the pierce-count-on-boss rule (only AreaBoss ignores pierce on boss hit — BossManager.js:355 allows pierce; FiggyKun at 678 explicitly denies it; inconsistent).
- Fix approach: Extract `_wireBossCollision(bossInstance, opts)` helper.

## Known Bugs / Recent Fix Hotspots

Git log of last 50 commits reveals files with repeated fixes (signal for fragility):

### Gravity Well System — 3 Fixes in Recent History
- `ae8ae74 fix: address movement speed, exhaust, pulse ring, and gravity well crash`
- `4157445 fix: gravity well exit boost zeroes velocity on completion, reduced max vel cap`
- `a9ac85c fix: gravity well locks player (velocity cap + skip pull during exit), shield glow fully removed at 0 HP`
- Files: `src/systems/GravityWellManager.js` (872 lines)
- Impact: Player-lock / crash risk on well completion; past fixes indicate state-machine around entry/exit is brittle.
- Fix approach: Audit state transitions for `idle → pulled → inside → exiting` and ensure velocity/acceleration reset + bound clamps at each edge.

### Player Movement / Drift / Boost — 4 Recent Fixes
- `bfede09 fix: resolve player movement conflicts and add debug logging`
- `5744821 fix: resolve remaining movement and visual issues`
- `0d61fb5 feat: improve drift and boost mechanics` (plus `673e3f0` same title)
- `d8d4eb4 feat: implement boost and drift mechanics`
- Files: `src/scenes/GameScenePlayer.js` (891 lines), `src/entities/Player.js`
- Impact: Multiple competing velocity writers (joystick, touch target, drift, boost, gravity well, shield surf, warp rift) — consolidation incomplete.
- Fix approach: Centralize velocity setters; establish priority chain.

### Minimap — Multiple Patches
- `6c41879 fix: minimap frame positioning — explicit origin(0.5) for center alignment`
- `5b11f07 fix: minimap overhaul — bright explored areas, dark fog, glowing player dot, thick border`
- `3764385 feat: add minimap shrine/chest dots`
- Files: `src/systems/MinimapManager.js` (659 lines), `src/systems/RadarManager.js` (666 lines — replacement?)
- Impact: Two minimap implementations coexist (`MinimapManager` and `RadarManager`); `GameScene.js:299` uses `RadarManager` but `MinimapManager.js` remains. Dead code or duplicate rendering possible.
- Fix approach: Confirm one is dead; delete it.

### Ludo Sprite / Graphics API Conflicts
- `0fe97bc fix: remove Graphics API draws covering Ludo sprites, fix spritesheet frame dimensions`
- `7c29238 fix: background seams — use ADDITIVE blend for nebulae and tile layers`
- `08476dd fix: totem activation radius uses preFX glow instead of Graphics strokeCircle`
- `fce4ed2 feat: replace all remaining Graphics API visuals with Ludo animated sprites`
- Impact: Mixed rendering path (Graphics API + Ludo sprites) is being actively phased out but migration is incomplete — search for `scene.add.graphics` usage before adding new visuals.

### Shield Glow State
- `33def0f fix: shield glow properly tracks shield state, exhaust extended past glow radius`
- `cc236ac fix: shield glow tracks shield state`
- `a9ac85c fix: ... shield glow fully removed at 0 HP`
- Impact: Shield glow sync with player state has been patched at least 3 times. Root cause (likely multiple writers updating glow alpha) not yet eliminated.

### FPS Death Spiral Patch
- `18e83a9 fix: reduce enemy cap 250→150, cap spawn multiplier at 4x to prevent FPS death spiral`
- File: `src/systems/WaveManager.js:727` enforces `MAX_ENEMIES_ALIVE = 150`
- Impact: Hard cap prevents runaway spawn, but pairwise separation at 150 = ~11k distSq checks per frame (commented at `WaveManager.js:160`). On low-end devices this is the perf ceiling.
- Fix approach: Spatial hash / grid partition for separation; replace O(n²) with O(n·k).

## Performance Bottlenecks

### O(n²) Enemy Separation
- Problem: `applySeparationForces()` iterates all enemy pairs every frame.
- File: `src/systems/WaveManager.js:162-200`
- Cause: No spatial partitioning; relies on cheap distSq early-out but still visits all 11,175 pairs at 150 enemies.
- Improvement path: Cell-grid broadphase (cell size = SEP_RADIUS); update cells as enemies move.

### Synchronous Canvas Icon Processing
- Problem: `PreloadScene._processUpgradeIcons()` runs 40 canvas `arc`/`clip`/`drawImage` ops in a blocking loop during scene `create()`.
- File: `src/scenes/PreloadScene.js:814-846`
- Cause: Legacy pre-deferral code not removed when `runtimeAssetWarmup.js` was added.
- Improvement path: Delete the synchronous path; rely solely on the RAF-batched path.

### Deferred Texture Creation Hides Startup Jank
- Indicator: `src/scenes/GameScene.js:228-242` and `src/utils/runtimeAssetWarmup.js` both spread texture generation across frames via `requestAnimationFrame`. The need for this spreading indicates the raw generation cost is high.
- Managers affected: `DebrisManager`, `DroneManager`, `DistressManager`, `CompanionManager`, `BeaconManager`, `WarpRiftManager`, `SpaceStructureManager`.
- Impact: Gameplay may reference these textures before they're generated; current code guards with `scene.textures.exists(key)` but silent no-renders possible.
- Fix approach: Pre-bake textures at build time into an atlas; eliminate runtime `generateTexture()` calls.

### Tween-per-Debris in Arena
- Problem: `BossManager.js:597-604` creates a unique tween per debris sprite (6 tweens + yoyo+repeat=-1).
- File: `src/systems/BossManager.js:582-605`
- Impact: Low count so not catastrophic, but pattern repeats — arena boss fights accumulate idle tweens if arena is re-entered without full cleanup.
- Fix approach: Track tweens in an array; kill all on arena teardown.

## Fragile Areas

### Boss Lifecycle & Arena Cleanup
- Files: `src/systems/BossManager.js:442-688` (setup), `src/entities/FiggyKunBoss.js:1820-1889` (teardown)
- Why fragile: 15+ pieces of state to restore on boss death (`_arenaFill`, `_arenaBgTile`, `_arenaBorder`, `_arenaDebris`, `_figgyArena`, `_hiddenEnemies`, `_hiddenWorldObjects`, `_preBossPlayerX/Y`, `scene.bg.visible`, `scene._freezeEnemies`, `controlsLocked`, camera follow, camera zoom). Distributed across two files. Any early return or player-death during arena skips restoration.
- Safe modification: Do not add new arena state without also adding teardown in `FiggyKunBoss.js:1831-1882` AND confirming AAX/AreaBoss defeat paths (`BossManager.js:828-852`, `987-1040`) don't need the same cleanup.
- Test coverage: No automated test of boss spawn → defeat → world-restore cycle.

### Bullet Pierce vs Boss Hit Rules
- Files: `src/scenes/GameSceneCollisions.js:91-113`, `src/systems/BossManager.js:355-360` (AreaBoss — allows pierce), `src/systems/BossManager.js:678-680` (FiggyKun — consumes bullet always)
- Why fragile: Rule "pierce is for multi-enemy, not boss re-hits" is only enforced in Figgy; AreaBoss retains pierce on boss, allowing multi-tick damage if the sprite overlap persists. `_hitBoss` flag prevents rehit within same frame but pierce decrement still happens.
- Safe modification: Unify rule — boss hits should always terminate bullet and never decrement pierce.

### VoidWalker Entering Flag
- Files: `src/systems/BossManager.js:323, 345`
- Why fragile: Bullet overlap guarded by `_activeAreaBoss._entering` — if the entering animation is interrupted (scene pause/resume) and flag doesn't clear, boss becomes unkillable.
- Safe modification: Add timeout-based auto-clear on `_entering`.

## Missing Critical Features

### No Automated Boss Lifecycle Tests
- Problem: Bosses are the system with the most historical bugs (12+ fix commits touching boss files) but there are no tests exercising spawn → damage → phase transitions → death → arena teardown → world restoration.
- Risk: Any change to boss, arena, or enemy-suspension code can silently break the post-boss state and is only caught by manual playthrough.
- Priority: High.

### No Texture-Atlas Build Step
- Problem: Runtime `generateTexture()` for drops, particles, totems, debris, drones. See `src/scenes/PreloadScene.js:848-1020`.
- Risk: First-run jank; memory waste (each key allocates a backing canvas).
- Priority: Medium.

## Test Coverage Gaps

- **Boss lifecycle:** no unit or integration tests for `BossManager`, `AreaBoss`, `FiggyKunBoss`, `AAXBoss`, `VoidWalkerBoss`.
- **Wave spawning caps:** `MAX_ENEMIES_ALIVE = 150` (`WaveManager.js:727`) not verified by test.
- **Pierce behavior:** `GameSceneCollisions.js:91-113` pierce decrement logic untested; divergent boss rules untested.
- **Arena teardown completeness:** no assertion that `_hiddenEnemies`/`_hiddenWorldObjects` are fully restored after boss_01 defeat.
- **Gravity well exit:** 3 fix commits, no regression tests.
- **Deferred texture readiness:** no guard that confirms required textures exist before a system activates.

## Dependencies / Rendering Migration Risk

- **Graphics API → Ludo sprites migration in-flight:** 5+ recent commits (`fce4ed2`, `0fe97bc`, `08476dd`, etc.) are part of a multi-step migration; some systems still draw with `scene.add.graphics()` (grep reveals usage in `BossManager.js:613`, `PreloadScene.js`).
- Risk: Mixed rendering causes depth/blend-mode bugs (see commit `0fe97bc` — Graphics covering Ludo sprites).
- Migration plan: Complete the sweep; add a lint rule or code-review checklist banning new `graphics()` calls in visual systems.

## Scaling Limits

- **Enemy cap:** 150 active enemies — `src/systems/WaveManager.js:727`. Beyond this, O(n²) separation becomes frame-dropping.
- **Spawn multiplier cap:** 4x — added in `18e83a9`. Prevents death spiral but means late-wave intensity plateaus.
- **Deferred texture inits:** hardcoded list in `GameScene.js:228-234`; adding a manager without appending to this list results in missing textures at runtime.

---

*Concerns audit: 2026-04-17*
