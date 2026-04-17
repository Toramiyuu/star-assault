# Architecture

**Analysis Date:** 2026-04-17

## Pattern Overview

**Overall:** Phaser 3 scene-graph game with a central **god scene** (`GameScene`) that owns a fleet of specialized **Manager** subsystems. Each manager encapsulates one gameplay subsystem and conforms to a lifecycle contract of `constructor(scene[, random]) → init()/update(time, delta) → destroy()`. Cross-system communication flows through either the scene's shared `events` emitter or direct references held on the scene instance (e.g. `scene.weaponManager`, `scene.boss`).

**Key Characteristics:**
- Single-scene gameplay: the live run is a long-lived `GameScene` (`src/scenes/GameScene.js`, 1998 lines) that composes 40+ managers.
- Manager-per-subsystem: each file in `src/systems/` owns a specific gameplay loop (waves, upgrades, bosses, hazards, warp rifts, drones, …) and plugs into the scene.
- Data-driven: combat content (enemies, waves, weapons, upgrades) lives in `src/config/*.js` as plain registries.
- Boss encapsulation: bosses are entities (`src/entities/*Boss.js`) orchestrated by `BossManager`. The FiGGY-KUN fight uses a **dedicated off-world arena** with world-system suspension; the other bosses use an on-world `BossArenaManager` zone.
- Deferred work: heavy textures and late-game assets are queued across frames via `_deferredTextureInits` and `_startDeferredLoads` to keep the initial frame smooth.
- Camera-relative logic: post Phase 22, most world cleanup uses `camera.worldView` rather than hardcoded `GAME.WIDTH/HEIGHT`.

## Layers

**Entry / Bootstrap Layer:**
- Purpose: create the Phaser `Game`, register rex plugins, expose `window.*` hooks for E2E/test harnesses.
- Location: `src/main.js`
- Contains: `Phaser.Game` config, plugin registration (`rexVirtualJoystick`, `rexShockwavePipeline`, `rexOutlinePipeline`, `rexDropShadowPipeline`, `rexDissolvePipeline`), HTML HUD bar positioning, `window.render_game_to_text`, `window.advanceTime`.
- Depends on: all top-level scenes, `DebugLogger`.
- Used by: `index.html` (as ES module).

**Scene Layer:**
- Purpose: Phaser scenes that gate lifecycle stages of the game.
- Location: `src/scenes/`, plus `src/narrative/PrologueScene.js` and `src/narrative/EpilogueScene.js`.
- Scene list (registered in `src/main.js`): `Boot → Preload → Menu → StarterSelect → Sandbox → Prologue → Game → Epilogue → Results`.
- `GameScene` is the gameplay god scene; `GameSceneCollisions.js`, `GameSceneDevTools.js`, `GameScenePlayer.js` are partial files — function-style modules imported and mutated into the scene instance.
- Depends on: `systems/*`, `entities/*`, `ui/*`, `config/*`.

**Entity Layer:**
- Purpose: long-lived game objects with behavior (player, enemies, bosses, pickups).
- Location: `src/entities/`
- Contents:
  - `Player.js` — texture factory helpers; the player sprite itself is produced by `createPlayer()` in `src/scenes/GameScenePlayer.js`.
  - `Enemy.js`, `EnemyBehaviors.js` — per-frame movement/attack patterns; driven by `WaveManager`.
  - `Boss.js` (`AreaBoss` — boss_02/boss_03), `AAXBoss.js` (+ `AAXBossAttacks.js`, `AAXBossEffects.js`, `AAXBossHornMode.js`, `AAXBossHUD.js`), `FiggyKunBoss.js`, `VoidWalkerBoss.js`.
  - `BulletPool.js`, `PowerUp.js`, `MerchantShip.js`.
- Depends on: `systems/*` (for side effects), `utils/CombatUtils.js`, `config/constants.js`.
- Used by: `src/systems/BossManager.js`, `src/systems/WaveManager.js`, `src/systems/WarpRiftManager.js`, collision setup.

**Systems (Manager) Layer:**
- Purpose: gameplay subsystems. Each is instantiated on `GameScene.create()` and stored on `this`.
- Location: `src/systems/` (+ `src/systems/hazards/` for hazard types).
- Lifecycle: `new Manager(scene, random?)` → optional `init()` → `update(time, delta)` called from `GameScene.update()` → `destroy()` called from `GameScene.shutdown()`.
- Grouped by concern:
  - **Core combat/flow:** `WaveManager`, `WeaponManager`, `UpgradeManager`, `XPManager`, `PlayerStats`, `ScoreManager`, `PowerUpManager`, `ComboCounter`, `PassiveCCManager` (retired but still instantiable).
  - **Bosses & arenas:** `BossManager`, `BossArenaManager`.
  - **World content & pacing:** `GroundDropManager`, `DropUnlockManager`, `TotemManager`, `ShrineManager`, `GravityWellManager`, `SpaceStructureManager`, `DebrisManager`, `BeaconManager`, `DistressManager`, `CompanionManager`, `BlackboxManager`, `WarpRiftManager`, `ShipEvolutionManager`, `HazardManager` (+ `hazards/AsteroidStorm`, `BlackHole`, `EMPPulse`, `SolarFlare`).
  - **Skill/build expansion:** `WeaponFusionManager`, `TimeDilationManager`, `ShieldSurfManager`, `DroneManager`.
  - **Presentation/FX:** `ParallaxBackground`, `TwinklingStars`, `Explosions`, `ParticleManager`, `CameraFXManager`, `LightManager`, `LightningRenderer`, `RaycastManager`.
  - **HUD & camera-space UI:** `HUD`, `RadarManager` (aka minimap), `EdgeIndicatorManager`, `PerfMonitor`.
  - **Audio & narrative:** `AudioManager`, `ProceduralMusic`, `VoiceManager`, `NarrativeManager`, `TauntSystem`.
  - **Infra:** `SeededRandom`, `DebugLogger`, `RunStatLogger`, `SceneTransitionManager`.
- Depends on: `config/*`, `utils/*`, Phaser.
- Used by: `GameScene` directly.

**UI Layer:**
- Purpose: overlay panels and HUD-level widgets (the in-game HUD lives in `src/systems/HUD.js`).
- Location: `src/ui/`
- Contents: `PauseMenu.js`, `DialogueOverlay.js`, `UpgradeCardUI.js` (owned by `UpgradeManager`), `ScrapyardPanel.js`, `SandboxPanel.js`, `FloatingTextManager.js`.

**Config (Data) Layer:**
- Purpose: static registries and tuning tables — pure data modules.
- Location: `src/config/`
- Contents: `constants.js` (`GAME`, `WORLD`, `PLAYER`, `ENEMIES`, `BOSS_ENCOUNTER`, `BOSS_ARENA`), `waves.js` (`ENEMY_TYPES`), `weapons.js` (`WEAPON_CONFIGS`), `upgrades.js` (`UPGRADES`, `RARITY_WEIGHTS`), `synergies.js`, `shipEvolution.js`, `story.js`, `passiveCCAbilities.js`, `sandboxContent.js`.

**Weapon Subsystems:**
- Purpose: each active player weapon is a class implementing the `WeaponSubsystem` contract (`src/weapons/WeaponSubsystem.js`): `onCreate()`, `update(time, delta)`, `setLevel(level)`, `onDestroy()`.
- Location: `src/weapons/`
- Registries in `src/systems/WeaponManager.js`:
  - `WEAPON_REGISTRY` — 10 W-series weapons: `W01_PulseRing`, `W06_TrackerBolts`, `W10_Railgun`, `W14_PlasmaWhip`, `W18_RicochetRound`, `W20_ArcDischarge`, `W23_OrbitalDrones`, `W28_NovaBomb`, `W32_FrostCross`, `W34_InfernoTrail`.
  - `LEGACY_WEAPON_CLASSES` — MAIN, B01–B04, B07, P01–P03, P08, R01, R02, R04 → `MainGun`, `SpreadCannon`, `RearGuard`, `PlasmaBurst`, `SeekerDrone`, `NebulaRounds`, `TwinLaser`, `OrbitalCannon`, `BlackHole`, `WarpStrike`, `EventHorizon`, `PhotonDevastator`, `BulletStorm`.
- `src/weapons/FusedWeapon.js` — blended weapon emitted by `WeaponFusionManager`.

## Data Flow

**Boot → Gameplay:**
1. `index.html` loads `src/main.js` as an ES module → constructs `Phaser.Game` with 9 scenes.
2. `BootScene` (`src/scenes/BootScene.js`) runs a VirtualJoystick smoke test then starts `Preload`.
3. `PreloadScene` (`src/scenes/PreloadScene.js`, 1603 lines) loads CraftPix sprite kit, Ludo VFX, boss sprites, audio, generates runtime textures, registers anims, then → `Menu`.
4. `MenuScene` → `StarterSelectScene` (player picks one of 40 starter weapons) → `GameScene.create(data)` with `{ starterWeaponId, seed, dev }`.
5. `GameScene.create()` instantiates every manager, plays a 3-2-1-GO countdown, then kicks `WaveManager.startNextWave()`.

**Per-Frame (`GameScene.update(time, delta)`):**
1. Early outs: `isGameOver` → return; `upgradePaused` → return.
2. `bg.update()` (parallax + TileSprite drift), `narrative?.update()`, `particles?.update()`, `weaponManager.updateBulletTrails()`.
3. If `cutscenePlaying`: zero player velocity, run the boss update only, redraw HP bars, return.
4. Player: `updatePlayerBars()`, `handleInput()`, `updateExhaust()`, `updateAimIndicator()`, `updatePlayerDamageState()`, `updateAimAngle()`.
5. `weaponManager.update(time, delta)` (skipped when `weaponsDisabled` — e.g. EMP hazard).
6. Compute `suspendWorldSystems = boss.shouldSuspendWorldSystems()` — true while a FiGGY-KUN arena exists. Also detect `gateActive = !!boss._figgyGate`.
7. If **not** suspended and **not** gate: `waveManager.update()`. Either way call `bg.setSuppressed(suspendWorldSystems)` + `spaceStructureManager.setSuppressed(suspendWorldSystems)`.
8. Suspension-gated managers: `totemManager`, `shrineManager`, `hazardManager`, `gravityWellManager`, `distressManager`, `beaconManager`, `warpRiftManager`, `blackboxManager`, `spaceStructureManager`.
9. Always-on managers: `boss`, `bossArena`, `debrisManager`, `droneManager`, `shieldSurfManager`, `companionManager`, `weaponFusionManager`, `timeDilationManager`, `lightManager`, `perfMonitor`, `minimapManager`, `edgeIndicators`.
10. GPU shader updates: `_gravityLensShader` (reads `gravityWellManager.wells`), `_shieldBubbleShader` (reads `shieldSurfManager` state + `facingAngle`).
11. `warpRiftManager.checkPlayerEntry()` can early-return the whole frame (legacy Phase 41 guard — rift encounter is now in-world, but the guard remains).
12. Per-enemy update: `enemies.getChildren().forEach(e => waveManager.updateEnemy(e, time, delta))`, then `waveManager.applySeparationForces(delta)`.
13. `updateShieldRecharge(delta)` + `updateHPRegen(delta)` + `groundDrops.update()`.
14. HUD sync: `drawEnemyHealthBars`, `hud.updateTimer/Kills/Credits`, `xpManager.update`, `hud.updateXPBar`, `_checkDiscoveryHints()`.

**State Management:**
- Run state is held on `GameScene` instance fields: `hp`, `score`, `credits`, `runElapsed`, `totalKills`, `playerMaxHP`, `playerShield`, `playerShieldCurrent`, `playerDamage`, `playerSpeed`, `playerBlastArea`, `killStreak`, flags like `isGameOver`, `gameStarted`, `controlsLocked`, `cutscenePlaying`, `godMode`, `upgradePaused`, `weaponsDisabled`, `_freezeEnemies`.
- Derived/owned state in managers: `xpManager.level/xp`, `waveManager.currentWave`, `upgradeManager.ownedUpgrades/weaponSlots/killSlots/controlSlots/assistSlots/passiveSlots`, `weaponManager.weapons` (`Map<id, WeaponSubsystem>`).
- `PlayerStats` (`src/systems/PlayerStats.js`) centralises stat mutation via `addFlat(key, amount)` / `removeFlat(key, amount)`; upgrades apply through this so sandbox panel can cleanly reverse them.
- `random` (`createSeededRandom(seed)` in `src/systems/SeededRandom.js`) is passed to anything that needs deterministic randomness: `WaveManager`, `PowerUpManager`, `UpgradeManager`, `XPManager`, `TotemManager`, `ShrineManager`, `GravityWellManager`, `DistressManager`, `BeaconManager`, `WarpRiftManager`, `HazardManager`, `SpaceStructureManager`.

**Event Flow:**
- Scene-level events (`scene.events.emit/on`):
  - `ability_unlocked` (payload: `'boost' | 'drift' | 'blink'`) — fired by upgrades; handled in `GameScene.setupInput()`.
  - `blackboxDecoded` — emitted by `BlackboxManager` decode station; handled in `GameScene.create()` to open reward UI.
  - `riftReturnSurvival` — fired on legacy rift return path (`_handleRiftReturn`).
- Global DOM:
  - `window.addEventListener('keydown'/'keyup')` for dev keys and pause (ESC/P); routed through `handleDevKey()` in `src/scenes/GameSceneDevTools.js`.
  - `window.__setGameHudVisible`, `window.__pauseGame`, `window.__toggleFullscreen`, `window.__SA_ACTIVE_GAME_SCENE`, `window.render_game_to_text`, `window.advanceTime` — test/integration hooks defined in `src/main.js` and `GameScene.create()`.
- Phaser built-ins: `this.input.on('pointerdown' | 'pointermove' | 'pointerup')` for touch targets and mobile joystick positioning; Phaser `physics.add.overlap` wires collisions (see `src/scenes/GameSceneCollisions.js` and manual overlaps added by `BossManager`).

## Key Abstractions

**Scene-as-Container:**
- Purpose: `GameScene` is the dependency-injection hub. Every manager takes `scene` and reads/writes `scene.*` fields directly.
- Examples: `src/scenes/GameScene.js` (create block ~line 84), `src/systems/BossManager.js` (reads `scene.playerBullets`, `scene.weaponManager.weaponBullets`, `scene.player`, `scene.hud`), every other manager.
- Pattern: no DI container — the shared scene instance IS the DI registry.

**Manager Lifecycle Contract:**
- Purpose: uniform `constructor → init?() → update(time, delta)? → destroy()?` contract.
- Examples: `src/systems/WeaponManager.js` (`init()` builds `weaponBullets` group and `aoeGraphics`), `src/systems/BossArenaManager.js` (`activate()`/`update()`/`dissolve()`/`destroy()`), `src/systems/WarpRiftManager.js`.
- Managers with static texture factories expose `static createTextures(scene)` (see `DebrisManager`, `DroneManager`, `DistressManager`, `CompanionManager`, `BeaconManager`, `WarpRiftManager`, `SpaceStructureManager`). These are queued into `scene._deferredTextureInits` and executed one-per-frame via `requestAnimationFrame`.

**WeaponSubsystem Contract:**
- Purpose: uniform plug-in for each player weapon.
- Location: `src/weapons/WeaponSubsystem.js` — base class with `onCreate()`, `update(time, delta)`, `setLevel(level)`, `onDestroy()`, `damageEnemiesInRadius(x, y, r, dmg)` helper.
- Subclasses: everything in `src/weapons/W*.js` + legacy (`MainGun`, `SpreadCannon`, …).
- Registry / activation: `WeaponManager.addWeapon(id, level)` in `src/systems/WeaponManager.js`.

**Data-Driven Content:**
- Purpose: enemies, weapons, upgrades, synergies are plain JS registries; managers iterate them.
- Examples: `ENEMY_TYPES` in `src/config/waves.js`, `WEAPON_CONFIGS` in `src/config/weapons.js`, `UPGRADES` + `RARITY_WEIGHTS` in `src/config/upgrades.js`, `SYNERGIES` in `src/config/synergies.js`.

**Boss as Entity + Manager:**
- Purpose: bosses are entity classes with their own update loop, orchestrated by `BossManager` which handles spawn, routing, collision wiring, defeat hooks.
- Pattern: `BossManager.spawnBoss(bossType, direction)` dispatches to one of four paths (`boss_01` → FiGGY-KUN gate, `void_walker` → `VoidWalkerBoss`, `boss_02`/`boss_03` → `AreaBoss` (`src/entities/Boss.js`), `boss_aax` → `AAXBoss` via `BossManager.spawn()`). Each path constructs the entity and wires `physics.add.overlap` against `scene.playerBullets` and `scene.weaponManager.weaponBullets`.

## Entry Points

**HTML Entry:**
- Location: `index.html`
- Triggers: browser load.
- Responsibilities: load `src/main.js` as ES module, host the HUD `<div id="hud-top">`.

**Phaser Bootstrap:**
- Location: `src/main.js`
- Triggers: HTML load.
- Responsibilities: construct `Phaser.Game`, register rex plugins, expose test hooks, scale/orientation handling, wire `DebugLogger`.

**Scene Entry:**
- Location: `src/scenes/BootScene.js` → `PreloadScene` → `MenuScene` → `StarterSelectScene` → `GameScene`.
- Triggers: previous scene calls `this.scene.start('NextKey', data)`.

**Run Entry (gameplay):**
- Location: `GameScene.create(data)` in `src/scenes/GameScene.js` (create block starts line 84).
- Triggers: `StarterSelectScene` calls `this.scene.start('Game', { starterWeaponId, seed })`.
- Responsibilities: instantiate 40+ managers, build bullet groups, setup input + collisions, start countdown, then `WaveManager.startNextWave()`.

## Boss Fight System

**Central dispatcher:** `src/systems/BossManager.js` (1054 lines).

**Four boss paths:**

| Boss Key | Entity File | Routed via | Arena Style |
|---|---|---|---|
| `boss_aax` (final) | `src/entities/AAXBoss.js` (+ `AAXBossAttacks.js`, `AAXBossEffects.js`, `AAXBossHornMode.js`, `AAXBossHUD.js`) | `BossManager.spawn()` | On-world + `BossArenaManager` zone + horn mode |
| `boss_01` FiGGY-KUN | `src/entities/FiggyKunBoss.js` (1891 lines) | `BossManager.spawnBoss()` → duel gate → `_startFiggyFightFromGate()` | **Off-world portal arena** (world-system suspension) |
| `boss_02` / `boss_03` | `src/entities/Boss.js` (`AreaBoss`) | `BossManager.spawnBoss()` | On-world with `BossArenaManager` zone |
| `void_walker` | `src/entities/VoidWalkerBoss.js` | `BossManager.spawnBoss()` via `WarpRiftManager` in-world encounter | Red zone circle + viewport overlay |

**FiGGY-KUN dedicated arena (`BossManager._startFiggyFightFromGate`):**
- Fixed arena at world coords `(2000, 2000)` with half-extents `(3000, 2000)` — a 6000×4000 px zone far from regular gameplay.
- Flow:
  1. Player approaches the duel gate sprite (`_spawnFiggyGate()` at the pre-boss player position); `BossManager.update()` detects proximity inside `_figgyGate.radius` (120 px).
  2. White camera flash; player is **teleported** to `(ARENA_CENTER_X, ARENA_CENTER_Y + 350)`.
  3. World cleanup — `_hiddenWorldObjects` accumulates space structures, totems, shrines, gravity wells within `hideRadius` and deactivates them. `_hiddenEnemies` does the same for active enemies. `scene._freezeEnemies = true`.
  4. `_arenaFill` rectangle (dark blue) at depth −1 covers the zone.
  5. `_arenaBgTile` is a **single `TileSprite`** using `boss_arena_figgykun_bg` — seamless tile, one draw call. This refactor replaces a prior per-tile grid approach.
  6. Floating debris sprites added at random positions, each with a slow drift tween.
  7. `_figgyArena` record stored: `{ cx, cy, halfW, halfH }` — read by `BossManager.update()` each frame to **soft-push + hard-clamp** the player inside the bounds.
  8. Visible border rectangle + corner markers drawn with `scene.add.graphics()`.
  9. `scene.bg.setVisible(false)` — parallax hidden.
  10. `FiggyKunBoss` instantiated; bullet overlaps wired for `playerBullets` and `weaponManager.weaponBullets` (both respect `_bossImmune`).
- **World suspension:** `BossManager.shouldSuspendWorldSystems()` returns `true` while `_figgyArena` exists. `GameScene.update()` reads this to skip ALL world managers (waves, hazards, rifts, totems, shrines, …) for the duration of the fight.

**FiGGY-KUN boss behaviour (`src/entities/FiggyKunBoss.js`):**
- 3 phases — "I Read The Manual" (1400→900 HP), "Competitive Mode" (900→400 HP), "Anxiety Mode" (400→0 HP with two shield drones that make the boss immune while alive).
- Uses an **orbit movement system** (`_orbitActive`, `_orbitAngle`, `_orbitRadius=800`, `_orbitSpeed=0.25 rad/s`) — boss circles around the player keeping a consistent gap, always facing them. Replaces earlier weave/swoop patterns.
- Hurt zones: core + 2 wings + lower hull (4 overlapping circles). `isPointInsideHurtZone(px, py, extraRadius)` used by AoE weapons.
- Manual tween/timer system (`_manualTween`, `_delay`, `_repeatEvent`, `_activeTweens`) bypasses Phaser 4 RC6 timer bugs. `_updateTweens(delta)` drains the queue each frame.
- Intro: fly-in from off-arena → `_playCutscene('intro')` via `NarrativeManager.onBossIntro()` → phase 1 starts.

**`BossArenaManager` (on-world arena — boss_02 / boss_03 / AAX):**
- Location: `src/systems/BossArenaManager.js` (204 lines).
- Rectangle 1800×1012 with gridlines, pulsing glow walls, perimeter mines (`BOSS_ARENA.MINE_COUNT`), arena boundary damage (`damagePlayer('arena_boundary')` throttled by `BOSS_ARENA.DAMAGE_COOLDOWN`).
- `activate(centerX, centerY)` tweens `progress` 0→1 (forms in with `Back.easeOut`); `dissolve()` tweens back to 0 (`Sine.easeIn`) and destroys the Graphics.
- Does **not** teleport the player or suspend world systems — the arena sits inside the normal world.

**Arena cleanup on boss defeat:**
- AAX: `BossManager.onAAXBossDefeated()` calls `bossArena.dissolve()`, `_zoomRestore()`, `_restoreWorldCamera()`, then `narrative.onAAXDefeat()` → `triggerVictory()`.
- Legacy `defeat()`: same pattern for one-off bosses.
- FiGGY-KUN: arena rectangle, TileSprite, debris, hidden objects restored, `_figgyArena` cleared → `shouldSuspendWorldSystems()` returns `false` → world managers resume next frame.

**Camera behavior:**
- `BossManager._zoomForBoss()` zooms camera to `BOSS_ENCOUNTER.ZOOM_LEVEL` (0.85×).
- `_lockArenaCamera(cx, cy)` marks `_arenaCameraLocked`; camera continues following the player (arena clamping keeps the player in view). Restoring calls `cameras.main.startFollow(player, true, 0.08, 0.08)`.

## Weapon System

**Dispatcher:** `WeaponManager` (`src/systems/WeaponManager.js`).

**Bullet groups (all owned by `GameScene`):**
- `scene.playerBullets` — default player bullet pool (`maxSize: 100`, `runChildUpdate: true`).
- `scene.enemyBullets` — enemy projectiles (`maxSize: 80`).
- `weaponManager.weaponBullets` — shared pool for W-series subsystems (`maxSize: 80`).

**Lifecycle:**
- `init()` creates `weaponBullets` group + `aoeGraphics`.
- `addWeapon(id, level)`: if already present, call `setLevel(level)`; else instantiate from `WEAPON_REGISTRY` or `LEGACY_WEAPON_CLASSES`, `onCreate()`, store in `this.weapons: Map<id, WeaponSubsystem>`. Respects dynamic slot cap via `shipEvolution.getWeaponSlots()`.
- `removeWeapon(id)`: `onDestroy()`, delete from map.
- `update(time, delta)`: iterate map, call each `weapon.update(time, delta)`.

**Fusion:** `WeaponFusionManager` polls for max-level weapon pairs and triggers `UpgradeCardUI` fusion prompt, swapping the pair for a `FusedWeapon` (`src/weapons/FusedWeapon.js`).

## Upgrade / Progression System

**`XPManager`** (`src/systems/XPManager.js`):
- `orbs` physics group + `addXP(amount, source)`. On threshold cross, increments `level` and emits level-up → `UpgradeManager.triggerCardSelection()`.

**`UpgradeManager`** (`src/systems/UpgradeManager.js`, 1073 lines):
- Owns `ownedUpgrades: Map<id, level>`, category-specific slot maps (`weaponSlots`, `killSlots`, `controlSlots`, `assistSlots`, `passiveSlots`).
- `triggerCardSelection()` picks 3 cards weighted by rarity (`RARITY_WEIGHTS`) + luck modifiers + near-miss bonus. Meta rewards (`META-SCORE`, `META-SHIELD`, `META-HP`) are injected when the pool is thin.
- `applyUpgrade(id)` mutates `playerStats` via `addFlat()` (so sandbox can cleanly reverse).
- `UpgradeCardUI` (`src/ui/UpgradeCardUI.js`) handles card rendering + selection.

**`ShipEvolutionManager`** (`src/systems/ShipEvolutionManager.js`):
- Gates weapon slot count and unlocks (boost/drift/blink) by level/nanobot collection.

## Error Handling

**Strategy:** graceful best-effort — try/catch around optional subsystems (shaders, rexrainbow plugins, voice manager) with silent fallback. Hard failures log via `DebugLogger.instance?.log(category, message, payload)`.

**Patterns:**
- `try { this._gravityLensShader = createGravityLensShader(this); } catch (_e) { /* Canvas fallback */ }` — shader init.
- Optional chaining everywhere: `this.scene.narrative?.onBossIntro?.(...)`.
- Sprite-destruction guards: `if (sprite?.active)` / `if (this.sys?.isDestroyed?.())` before deferred callbacks.
- `DebugLogger` (`src/systems/DebugLogger.js`) — central structured log sink; ring buffer + `window.debugLog` for E2E harnesses.

## Cross-Cutting Concerns

**Logging:** `DebugLogger` singleton at `window.debugLog` and `DebugLogger.instance`. Categories include `BOSS`, `BBOX`, `GAME`. Initialized in `src/main.js` before Phaser construction.

**Validation:** no formal schema — config files are raw JS registries. Runtime defends via `if (!def) continue` style.

**Authentication:** not applicable (single-player offline game).

**Persistence:** `localStorage` via `PauseMenu.loadFromLocalStorage(audio)` for audio prefs. `RunStatLogger` collects per-run metrics.

**Determinism:** `SeededRandom` (`src/systems/SeededRandom.js`) powers anything that needs reproducibility. Seed is threaded through from `GameScene.create(data.seed)`.

**Performance:**
- Deferred texture generation (`_deferredTextureInits`) spread across `requestAnimationFrame`.
- Deferred heavy asset loads at 6s / 12s post-countdown (`_queueNonCriticalStartupWork`, `_startDeferredLoads`).
- Camera-viewport bullet cleanup (not world bounds) for enemy bullets and boss bullets.
- `ParticleManager` tracks emitters against a per-frame budget.
- `PerfMonitor` overlay (P key in dev mode).

**World-suspension switch:** single source of truth is `BossManager.shouldSuspendWorldSystems()`. Every consumer reads it per frame and gates itself.

**Background refactor:** `ParallaxBackground` (`src/systems/ParallaxBackground.js`) uses viewport-pinned `TileSprite`s for the 3 parallax layers rather than chunked per-region backgrounds. The FiGGY-KUN arena background is likewise a single `TileSprite` sized to cover the arena plus margin — drastically fewer draw calls than the prior tile-grid implementation.

---

*Architecture analysis: 2026-04-17*
