# Codebase Structure

**Analysis Date:** 2026-04-17

## Directory Layout

```
star-assault/
├── index.html                    # Entry HTML, loads src/main.js as ES module
├── package.json                  # npm manifest (Phaser 3.90.0, rex plugins, Vite)
├── vite.config.js                # Vite dev/build config
├── vite-plugin-game-log.js       # Custom Vite plugin for game-log capture
├── src/                          # ALL production game code lives here
│   ├── main.js                   # Phaser.Game bootstrap + window hooks
│   ├── scenes/                   # Phaser scenes
│   ├── systems/                  # Manager subsystems (gameplay engines)
│   │   └── hazards/              # Hazard implementations (storms, flares...)
│   ├── entities/                 # Long-lived game objects (bosses, player, enemies)
│   ├── weapons/                  # WeaponSubsystem classes (W01-W34 + legacy)
│   ├── passives/                 # Retired PassiveCC ability classes (kept for compat)
│   ├── shaders/                  # GPU shader pipelines (lens, nebula, shield, warp)
│   ├── narrative/                # Prologue/Epilogue scenes + cutscene/dialogue
│   ├── ui/                       # Overlay panels (pause, upgrade, scrapyard, sandbox)
│   ├── config/                   # Data registries (enemies, waves, weapons, upgrades)
│   └── utils/                    # CombatUtils, helpers, runtime asset warmup
├── assets/                       # Static art, audio, portraits (served via Vite)
├── public/                       # Static files copied verbatim
├── dist/                         # Vite build output
├── scripts/                      # Dev/build scripts (audits, SFX gen, icon gen)
├── tests/                        # Smoke/E2E harnesses (Puppeteer/Playwright)
│   └── smoke/
├── logs/                         # Runtime game-log output from vite-plugin-game-log
├── game-state/                   # Captured game-state snapshots from test runs
├── playthrough-screenshots/      # Captured test screenshots
├── output/                       # Misc generated artifacts
├── node_modules/                 # npm packages
├── CLAUDE.md                     # Project directives for Claude Code
├── star-assault-spec.md          # Primary design spec
├── star-assault-expansion-prd-v4.md  # Expansion PRD
├── star-assault-narrative-prd-v2.md  # Narrative PRD
└── balance_table.md / wave_ehp.json / weapon_dps.json / combined_dps.json / game-metrics.json
```

## Directory Purposes

**`src/` — Production source root**
- Purpose: all runtime game code.
- Contains: 142 `.js` files across 10 subdirectories.
- Key files: `src/main.js` (bootstrap).

**`src/scenes/` — Phaser scenes**
- Purpose: lifecycle stages of the game.
- Contains: 10 scene files.
- Key files:
  - `BootScene.js` (26 lines) — rex plugin smoke test → start Preload.
  - `PreloadScene.js` (1603 lines) — asset loading, texture generation, anim registration.
  - `MenuScene.js` (343 lines) — title screen.
  - `StarterSelectScene.js` (380 lines) — starter weapon pick from 40 W/legacy pool.
  - `GameScene.js` (1998 lines) — the gameplay god scene.
  - `GameScenePlayer.js` (891 lines) — partial: player creation, input, damage, victory.
  - `GameSceneCollisions.js` (440 lines) — partial: `setupCollisions(scene)` wires all Phaser overlaps.
  - `GameSceneDevTools.js` (488 lines) — partial: `handleDevKey(scene, key, event)` dev cheats.
  - `SandboxScene.js` (635 lines) — dev-only test scene.
  - `ResultsScene.js` (207 lines) — post-run summary.

**`src/systems/` — Manager subsystems**
- Purpose: gameplay subsystem engines; one file per concern.
- Contains: ~60 `.js` files (plus `hazards/` subdirectory with 4 hazard types).
- Naming: `*Manager.js` for stateful subsystems; plain nouns for services (`HUD`, `Explosions`, `ParticleManager`).
- Key files:
  - Boss: `BossManager.js` (1054), `BossArenaManager.js` (204).
  - Combat flow: `WaveManager.js` (1471), `WeaponManager.js` (541), `UpgradeManager.js` (1073), `XPManager.js`, `PlayerStats.js`, `ScoreManager.js`, `ComboCounter.js`.
  - World content: `WarpRiftManager.js` (948), `BlackboxManager.js`, `BeaconManager.js`, `GravityWellManager.js`, `TotemManager.js`, `ShrineManager.js`, `SpaceStructureManager.js`, `DebrisManager.js`, `DroneManager.js`, `DistressManager.js`, `CompanionManager.js`, `GroundDropManager.js`, `DropUnlockManager.js`, `WeaponFusionManager.js`, `TimeDilationManager.js`, `ShieldSurfManager.js`, `ShipEvolutionManager.js`, `HazardManager.js`.
  - Presentation: `ParallaxBackground.js`, `TwinklingStars.js`, `Explosions.js`, `ParticleManager.js`, `CameraFXManager.js`, `LightManager.js`, `LightningRenderer.js`, `RaycastManager.js`.
  - HUD: `HUD.js` (454), `RadarManager.js`, `MinimapManager.js`, `EdgeIndicatorManager.js`, `PerfMonitor.js`.
  - Audio/narrative: `AudioManager.js` (865), `ProceduralMusic.js`, `VoiceManager.js`.
  - Infra: `SeededRandom.js`, `DebugLogger.js`, `RunStatLogger.js`, `SceneTransitionManager.js`.
- `systems/hazards/`: `AsteroidStorm.js`, `BlackHole.js`, `EMPPulse.js`, `SolarFlare.js` (consumed by `HazardManager`).

**`src/entities/` — Long-lived game objects**
- Purpose: entity classes with their own update loops.
- Contains: 13 files.
- Key files:
  - Player: `Player.js` — texture factory helpers.
  - Enemies: `Enemy.js`, `EnemyBehaviors.js`, `BulletPool.js`.
  - Bosses: `AAXBoss.js` (922) + supporting `AAXBossAttacks.js`, `AAXBossEffects.js`, `AAXBossHornMode.js`, `AAXBossHUD.js`; `Boss.js` (AreaBoss for boss_02/boss_03); `FiggyKunBoss.js` (1891); `VoidWalkerBoss.js` (509).
  - Other: `MerchantShip.js`, `PowerUp.js`.

**`src/weapons/` — Weapon subsystems**
- Purpose: player-weapon plugins implementing the `WeaponSubsystem` contract.
- Contains: 25 files.
- Naming: `W<number>_<name>.js` for the 10-weapon W-series; legacy classes use descriptive names.
- Key files: `WeaponSubsystem.js` (base class), `W01_PulseRing.js`, `W06_TrackerBolts.js`, `W10_Railgun.js`, `W14_PlasmaWhip.js`, `W18_RicochetRound.js`, `W20_ArcDischarge.js`, `W23_OrbitalDrones.js`, `W28_NovaBomb.js`, `W32_FrostCross.js`, `W34_InfernoTrail.js`, legacy `MainGun.js`/`SpreadCannon.js`/etc., `FusedWeapon.js` (fusion result).

**`src/config/` — Data registries**
- Purpose: pure-data tuning tables.
- Contains: 9 files.
- Key files: `constants.js` (496 lines — `GAME`, `WORLD`, `PLAYER`, `ENEMIES`, `BOSS_ENCOUNTER`, `BOSS_ARENA`), `waves.js` (`ENEMY_TYPES` + wave definitions, 245 lines), `weapons.js` (`WEAPON_CONFIGS`, 135 lines), `upgrades.js` (`UPGRADES` + `RARITY_WEIGHTS`, 226 lines), `synergies.js`, `shipEvolution.js`, `story.js`, `passiveCCAbilities.js`, `sandboxContent.js`.

**`src/ui/` — Overlay panels**
- Purpose: large overlay UIs (not the in-game HUD).
- Contains: 6 files.
- Key files: `PauseMenu.js`, `DialogueOverlay.js`, `UpgradeCardUI.js`, `ScrapyardPanel.js`, `SandboxPanel.js`, `FloatingTextManager.js`.

**`src/narrative/` — Story / cutscenes**
- Purpose: narrative scenes and dialogue scaffolding.
- Contains: 6 files.
- Key files: `PrologueScene.js`, `EpilogueScene.js`, `NarrativeManager.js` (215 lines), `CutscenePlayer.js`, `DialogueBox.js`, `TauntSystem.js`.

**`src/shaders/` — GPU shaders**
- Purpose: custom WebGL pipelines.
- Contains: 4 files.
- Key files: `GravityLensShader.js`, `NebulaShader.js`, `ShieldBubbleShader.js`, `WarpVortexShader.js`.

**`src/passives/` — Retired PassiveCC abilities**
- Purpose: legacy crowd-control passive abilities; retained for back-compat. Phase 11 replaced these with Control-category weapons.
- Contains: `PassiveCCBase.js`, `ArcSentinels.js`, `CrystalOrbiters.js`, `FrostVeil.js`, `GravityWell.js`, `ProximityAura.js`, `RepelBurst.js`, `ShockRing.js`, `SlowField.js`, `VoidShroud.js`.

**`src/utils/` — Shared helpers**
- Purpose: small utilities shared across managers.
- Contains: 3 files.
- Key files: `CombatUtils.js` (`applyEnemyBulletGlow`, damage helpers), `helpers.js`, `runtimeAssetWarmup.js`.

**`assets/` — Static art/audio**
- Purpose: CraftPix sprite kits, Ludo-generated VFX, portraits, audio.
- Contains: `craftpix-981156-space-shooter-game-kit/`, `ludo/`, `bosses/`, `portraits/`, `audio/`, `nanobots/`.

**`public/` — Vite static passthrough**
- Purpose: files copied verbatim to the build output root.

**`scripts/` — Dev utilities**
- Purpose: audits, asset generation, balance checks. Not loaded by the game.
- Examples: `balance-check.cjs`, `generate-upgrade-icons.js`, `generate-sfx.js`, `playthrough-audit.mjs`, `test-flight.mjs`.

**`tests/` — Smoke/E2E harnesses**
- Purpose: Playwright/Puppeteer-driven validation scripts.
- Contains: `boss-world-space-smoke.mjs`, `minimap-smoke.mjs`, `totem-smoke.mjs`, `smoke/`.

**`logs/` / `game-state/` / `playthrough-screenshots/` — Test artifacts**
- Purpose: generated output from smoke tests; gitignored.

## Key File Locations

**Entry Points:**
- `index.html`: browser entry, mounts canvas, hosts HUD DOM.
- `src/main.js`: Phaser bootstrap — THE file to run if you're loading a new scene globally.
- `src/scenes/BootScene.js`: first scene after Phaser starts.
- `src/scenes/GameScene.js`: the gameplay god scene. Read this first to understand what's wired.

**Configuration:**
- `vite.config.js`: dev server, build, static copy.
- `vite-plugin-game-log.js`: custom plugin piping in-game DebugLogger events to `logs/`.
- `package.json`: deps + scripts (`dev`, `build`, `preview`).
- `src/config/constants.js`: tuning constants (`GAME.WIDTH/HEIGHT`, `WORLD.WIDTH/HEIGHT`, `PLAYER.*`, `ENEMIES.*`, `BOSS_ENCOUNTER.*`, `BOSS_ARENA.*`).

**Core Logic:**
- `src/scenes/GameScene.js`: scene composition + per-frame orchestration.
- `src/systems/WaveManager.js`: enemy spawning, wave progression, boss wave detection.
- `src/systems/BossManager.js`: boss dispatch + FiGGY-KUN arena.
- `src/systems/WeaponManager.js`: weapon registry + activation.
- `src/systems/UpgradeManager.js`: card selection + stat application.

**Testing:**
- `tests/*.mjs`: root-level smoke harnesses.
- `tests/smoke/`: smaller individual smoke scripts.
- `scripts/playthrough-audit.mjs`: full playthrough dump.
- No unit-test framework — Playwright/Puppeteer + `window.advanceTime()` in `src/main.js`.

## Naming Conventions

**Files:**
- JS production files: PascalCase — `BossManager.js`, `FiggyKunBoss.js`, `UpgradeCardUI.js`.
- Data/utility modules: lowercase — `constants.js`, `upgrades.js`, `helpers.js`, `weapons.js`.
- Weapon classes: `W<NN>_<Name>.js` — `W01_PulseRing.js`, `W28_NovaBomb.js`.
- Partial scene files: `GameScene<Aspect>.js` — `GameScenePlayer.js`, `GameSceneCollisions.js`, `GameSceneDevTools.js`.
- Scripts / tests: kebab-case — `balance-check.cjs`, `boss-world-space-smoke.mjs`.

**Classes / Exports:**
- PascalCase classes: `WeaponManager`, `FiggyKunBoss`, `BossArenaManager`.
- SCREAMING_SNAKE_CASE for config constants: `WORLD`, `GAME`, `PLAYER`, `BOSS_ENCOUNTER`, `BOSS_ARENA`, `ENEMIES`, `ENEMY_TYPES`, `UPGRADES`, `WEAPON_CONFIGS`, `WEAPON_REGISTRY`, `LEGACY_WEAPON_CLASSES`, `RARITY_WEIGHTS`, `SYNERGIES`, `META_REWARDS`.
- Private-ish manager fields: leading underscore (`_figgyArena`, `_arenaCameraLocked`, `_activeTweens`, `_looseTimers`).

**Directories:**
- Plural lowercase — `scenes/`, `systems/`, `entities/`, `weapons/`, `shaders/`, `narrative/`, `ui/`, `config/`, `utils/`, `passives/`.

## Where to Add New Code

**New manager / subsystem:**
- Primary code: `src/systems/<Name>Manager.js`
- Pattern: export a class with `constructor(scene, random?)`, optional `init()`, `update(time, delta)`, `destroy()`. If it needs runtime textures, expose `static createTextures(scene)`.
- Wire up: instantiate in `GameScene.create()`; call `update()` from `GameScene.update()` (decide whether the new system is world-suspension-gated); call `destroy()` from `GameScene.shutdown()`.

**New weapon:**
- Implementation: `src/weapons/W<NN>_<Name>.js` extending `src/weapons/WeaponSubsystem.js`.
- Register: add entry in `WEAPON_REGISTRY` map inside `src/systems/WeaponManager.js`.
- Balance/data: add entry to `WEAPON_CONFIGS` in `src/config/weapons.js`.
- If it can appear as an upgrade: add entry in `src/config/upgrades.js`.

**New enemy type:**
- Data: add entry to `ENEMY_TYPES` in `src/config/waves.js`.
- Behavior: add/extend a function in `src/entities/EnemyBehaviors.js`.
- Spawn: reference the type from wave definitions in `src/config/waves.js`.

**New boss:**
- Entity: `src/entities/<Name>Boss.js` (class with `update(time, delta)`, `takeDamage(dmg)`, `_isDead` flag, exposed `sprite`).
- Dispatch: add a branch in `BossManager.spawnBoss(bossType, direction)` (`src/systems/BossManager.js`). Wire `physics.add.overlap` for `scene.playerBullets` and `scene.weaponManager.weaponBullets`.
- Arena: for on-world use `BossArenaManager.activate(cx, cy)`. For an isolated arena follow the FiGGY-KUN pattern (see `_startFiggyFightFromGate` — dedicated world region + `_figgyArena` + `shouldSuspendWorldSystems()`).

**New scene:**
- File: `src/scenes/<Name>Scene.js` exporting a class that extends `Phaser.Scene` with a unique `super('<Key>')`.
- Register: add import + add to the `scene:` array in `src/main.js`.

**New HUD element:**
- In-game HUD: extend `src/systems/HUD.js`.
- Overlay panel: new file in `src/ui/`, instantiated from `GameScene.create()`.

**New shader:**
- File: `src/shaders/<Name>Shader.js` exporting a factory (`create<Name>(scene)`).
- Instantiate: in `GameScene.create()` behind a `try/catch` fallback. Update call goes in `GameScene.update()`.

**New config / tuning data:**
- File: `src/config/<name>.js` as a plain export of data.

**New upgrade:**
- Entry in `UPGRADES` array in `src/config/upgrades.js` (fields: `id`, `name`, `rarity`, `category`, `type`, `maxLevel`, `levels[]`, `description`, `_apply?`).

## Special Directories

**`node_modules/`**
- Purpose: npm packages.
- Generated: Yes (by `npm install`).
- Committed: No.

**`dist/`**
- Purpose: Vite production build output.
- Generated: Yes (by `npm run build`).
- Committed: No.

**`logs/`**
- Purpose: runtime game-log capture from `vite-plugin-game-log.js`.
- Generated: Yes.
- Committed: No.

**`game-state/` / `playthrough-screenshots/`**
- Purpose: outputs from Playwright/Puppeteer smoke harnesses in `tests/` and `scripts/`.
- Generated: Yes.
- Committed: No.

**`assets/` and `public/`**
- Purpose: static game content.
- Generated: No (art/audio authored manually or via `scripts/generate-*.js`).
- Committed: Yes.

**Root-level screenshots (`*.png`)**
- Purpose: ad-hoc captures from verification runs (CLAUDE.md's "prove your code" approach).
- Generated: Yes (manually during test runs).
- Committed: Mixed — some reference captures checked in, most ephemeral.

---

*Structure analysis: 2026-04-17*
