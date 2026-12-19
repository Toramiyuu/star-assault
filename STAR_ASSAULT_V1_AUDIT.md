# Star Assault V1 — Comprehensive Audit

**Date:** 2026-04-27
**Purpose:** Extract design knowledge, tuning numbers, and lessons learned from the V1 codebase to inform a clean-room V2 rebuild in Godot via godogen. This document does NOT describe what the game was supposed to be — it describes what the code actually does today.

**Source material:** Direct reading of `src/`, plus the seven prior audit reports in `.planning/audits/` (balance-v2.md, boss.md, code-quality.md, gamescene-refactor-options.md, juice.md, listener-timer-leaks.md, perf.md, playtest.md), the codebase map in `.planning/codebase/`, and three rounds of live playtest feedback from April 2026.

---

## 1. WHAT THIS GAME ACTUALLY IS

Star Assault is a Vampire-Survivors / Survivors.io style auto-firing roguelite shooter set in space. The player flies a single ship through an open 19200×10800 world, holds direction with WASD or a virtual joystick while weapons auto-fire, kills enemy ships in 12 **kill-count-driven** waves (no time limit per wave) to harvest XP orbs, and picks one of three randomly-drawn upgrade cards on each level-up. The session is roughly **8–12 minutes** with three fixed boss interruptions (waves 4, 8, 12) and a periodic warp-rift mini-boss roughly every 2-3 minutes. Win condition is defeating the wave-12 final boss (VoidWalker by default — AAXBoss exists in code but isn't wired to any wave); lose condition is player HP reaching zero, triggering a 6-stage cinematic death sequence into a Results scene. The game is built in Phaser 3 (browser, 1920×1080 landscape, WebGL), uses a **weekly-seeded** run for shared procedural placement (the UI calls it "Daily" but the seed rotates weekly) with a localStorage-only personal-history "leaderboard" — no backend, no real cross-player scores. Currently runs around 50–60 FPS with a known 11 FPS startup hitch when the wave-1 dialogue overlay first opens.

---

## 2. SYSTEMS INVENTORY

Flat list of every gameplay system. Complexity rating reflects code size, number of cross-system reaches, and known bug history.

### Core combat / flow

| System | What it does | Files | Complexity |
|---|---|---|---|
| GameScene | The god scene — owns 25+ managers, runs the per-frame update loop, holds run state on `this` | `src/scenes/GameScene.js` (2046L) | **Tangled** |
| Player input + movement | WASD / virtual joystick → velocity lerp; boost/drift; aim-direction tracking | `src/scenes/GameScenePlayer.js` (902L) | Complex |
| Collisions | All Phaser overlap wiring: bullets/enemies/player/drops/walls | `src/scenes/GameSceneCollisions.js` (~440L) | Moderate |
| WaveManager | Spawns enemies from per-wave config rosters, applies separation forces, advances waves on roster + alive=0 | `src/systems/WaveManager.js` (1477L) | **Tangled** |
| WeaponManager | Owns `Map<id, WeaponSubsystem>`, ticks each weapon's `update`, manages bullet groups + shared pierce/crit pipelines | `src/systems/WeaponManager.js` (541L) | Complex |
| Weapon subsystems (10 active + ~13 legacy) | Per-weapon firing logic; each owns its own `_intervals` / `_counts` / `_damages` arrays | `src/weapons/W*.js`, `src/weapons/MainGun.js` etc. (25 files) | Moderate–Complex |
| UpgradeManager | Triggers card selection on level-up, weighted RNG draw, applies effects through PlayerStats | `src/systems/UpgradeManager.js` (1073L) | Complex |
| WeaponFusionManager | Auto-detects 2+ MAX-level weapons, opens modal to merge two into a hybrid `FusedWeapon` | `src/systems/WeaponFusionManager.js` (770L) | Complex |
| XPManager | XP orb collection + level-up triggers; thresholds 50/90/140/200 (Megabonk-style) | `src/systems/XPManager.js` | Simple |
| PlayerStats | Centralized stat mutation (`addFlat`/`removeFlat`) so sandbox panel can reverse upgrades cleanly | `src/systems/PlayerStats.js` | Simple |
| ScoreManager | Score accumulation; per-kill, perfect-wave bonus, accuracy multiplier | `src/systems/ScoreManager.js` | Simple |
| ComboCounter | Kill-streak tracking → fire-rate bonus + UI flair | `src/systems/ComboCounter.js` | Simple |

### Bosses & arenas

| System | What it does | Files | Complexity |
|---|---|---|---|
| BossManager | Spawns boss, wires unified collision, owns FiGGY arena state | `src/systems/BossManager.js` (1012L) | **Tangled** |
| FiGGY-KUN boss | 3-phase orbital boss with 5+ attack patterns, off-world arena | `src/entities/FiggyKunBoss.js` (1861L) | **Tangled** |
| AAXBoss + helpers | Multi-phase boss split across 5 files: core, attacks, effects, horn-mode, HUD | `src/entities/AAXBoss*.js` (5 files, ~2000L) | Complex |
| AreaBoss | Generic boss class used for boss_02 / boss_03 — has a HARDCODED HP table that overrides waves.js | `src/entities/Boss.js` (2417L) | **Tangled** (god class) |
| VoidWalker | Final boss, alternate path, sine-wave patrol + 3 weighted attacks | `src/entities/VoidWalkerBoss.js` (~530L) | Moderate |
| BossArenaManager | Survivor.io-style red containment ring with boundary push-back | `src/systems/BossArenaManager.js` (~204L) | Simple |

### World content & pacing

| System | What it does | Files | Complexity |
|---|---|---|---|
| ParallaxBackground | Multi-layer scrolling space background, 6 zone crossfade | `src/systems/ParallaxBackground.js` (933L) | Moderate |
| GroundDropManager | 6 drop types (heart, shield, bomb, magnet, boost, etc.) | `src/systems/GroundDropManager.js` | Moderate |
| DropUnlockManager | Gates which drops can spawn at which wave | `src/systems/DropUnlockManager.js` | Simple |
| TotemManager | 8–12 risk/reward activation totems, 9s channel, 3× spawn surge | `src/systems/TotemManager.js` (823L) | Moderate |
| ShrineManager | Random encounter shrines with instant-activation rewards | `src/systems/ShrineManager.js` | Moderate |
| GravityWellManager | 8–12 planets with slingshot mechanic (state machine: IDLE → APPROACHING → SLINGSHOTTING → EXITING) | `src/systems/GravityWellManager.js` (872L) | **Complex** (3 recent fix commits, fragile) |
| SpaceStructureManager | 13 decorative stations (friendly/hostile/derelict) with turrets | `src/systems/SpaceStructureManager.js` (1129L) | Moderate |
| BeaconManager | Level-gated player-placed beacons that grant zone effects | `src/systems/BeaconManager.js` (1103L) | Complex |
| DebrisManager | World debris fragments with rotation, magnet collection | `src/systems/DebrisManager.js` | Simple |
| DistressManager | Random NPC rescue events; reward = companion ship | `src/systems/DistressManager.js` (893L) | Complex |
| CompanionManager | Rescued NPCs follow in formation, auto-fire | `src/systems/CompanionManager.js` (726L) | Complex |
| BlackboxManager | Boss/elite drops, carry penalty, scan-station decode for stacking rewards | `src/systems/BlackboxManager.js` (1287L) | **Complex** |
| WarpRiftManager | Portal-spawning, pocket-dimension transition (Phase 41 — partial) | `src/systems/WarpRiftManager.js` (948L) | **Tangled** |
| HazardManager + 4 hazards | Asteroid storms, solar flares, EMP pulses, black holes | `src/systems/HazardManager.js`, `src/systems/hazards/*.js` (4 files) | Moderate |
| DroneManager | Drone companions (orbit, fire, expire) | `src/systems/DroneManager.js` | Moderate |
| ShieldSurfManager | Offensive shield ramming build path | `src/systems/ShieldSurfManager.js` (788L) | Complex |
| TimeDilationManager | Slow-motion farming bubble totem subtype | `src/systems/TimeDilationManager.js` (747L) | Moderate |
| MerchantShip | Wandering merchant for credit-spend | `src/entities/MerchantShip.js` | Simple |
| ScrapyardPanel | Between-wave shop UI for credit spend | `src/ui/ScrapyardPanel.js` | Moderate |

### Progression

| System | What it does | Files | Complexity |
|---|---|---|---|
| ShipEvolutionManager | 6-tier ship progression unlocking weapon slots & max levels | `src/systems/ShipEvolutionManager.js` (906L) | Complex |

### Presentation / FX

| System | What it does | Files | Complexity |
|---|---|---|---|
| AudioManager | SFX + music routing (no pitch jitter; one detune call in entire codebase) | `src/systems/AudioManager.js` (865L) | Complex |
| ProceduralMusic | Web Audio oscillator engine, 3 phases (cruise/combat/boss) | `src/systems/ProceduralMusic.js` | Complex |
| VoiceManager | Boss/event chatter playback | `src/systems/VoiceManager.js` | Simple |
| Explosions | Pooled explosion VFX | `src/systems/Explosions.js` | Simple |
| ParticleManager | Centralized particle budget + pooled emitters (only 4 files use it meaningfully) | `src/systems/ParticleManager.js` | Moderate |
| CameraFXManager | Vignette, bloom, hitstop presets, shake presets | `src/systems/CameraFXManager.js` | Moderate |
| LightManager | Pooled PointLight system with player + boss lights | `src/systems/LightManager.js` | Moderate |
| LightningRenderer | Procedural jagged lightning bolts for W20 | `src/systems/LightningRenderer.js` | Simple |
| RaycastManager | Beam weapons + LOS checks | `src/systems/RaycastManager.js` | Simple |
| GPU shaders | Gravity lens (postFX), shield bubble, nebula (rex pipelines) | `src/shaders/*.js` | Moderate |
| TwinklingStars | Star field background layer | `src/systems/TwinklingStars.js` | Simple |

### HUD & camera-space UI

| System | What it does | Files | Complexity |
|---|---|---|---|
| HUD | HP/shield/wave/score bars, boss HP bar | `src/systems/HUD.js` (454L) | Moderate |
| RadarManager (live) | Circular radar/minimap with fog of war + landmark icons | `src/systems/RadarManager.js` | Moderate |
| MinimapManager (DEAD) | 659-line legacy minimap — unused as of audit, still in tree until session 2026-04-17 | `src/systems/MinimapManager.js` (deleted) | — |
| EdgeIndicatorManager | Off-screen enemy arrows | `src/systems/EdgeIndicatorManager.js` | Simple |
| FloatingTextManager | Damage numbers, crit punch, kill banners | `src/ui/FloatingTextManager.js` | Simple |
| PauseMenu | ESC overlay | `src/ui/PauseMenu.js` | Simple |
| DialogueOverlay | JRPG portrait+text overlay (boss intros / story beats) | `src/ui/DialogueOverlay.js` | Moderate |
| UpgradeCardUI | 3-card level-up picker | `src/ui/UpgradeCardUI.js` | Moderate |
| PerfMonitor | Dev FPS overlay | `src/systems/PerfMonitor.js` | Simple |

### Narrative

| System | What it does | Files | Complexity |
|---|---|---|---|
| NarrativeManager | Wave-trigger dialogue dispatcher | `src/narrative/NarrativeManager.js` | Moderate |
| CutscenePlayer | 919-line full-screen cutscene engine for boss intros | `src/narrative/CutscenePlayer.js` | **Complex** |
| DialogueBox | Typewriter portrait + line advance | `src/narrative/DialogueBox.js` | Moderate |
| PrologueScene / EpilogueScene | Pre/post-game story scenes | `src/narrative/*Scene.js` | Moderate |
| Story content | All dialogue lines, character configs | `src/config/story.js` | Simple (data) |

### Infrastructure

| System | What it does | Files | Complexity |
|---|---|---|---|
| ArenaManager | **Weekly** seeded run + localStorage leaderboard. NOT a daily seed. | `src/systems/ArenaManager.js` (128L) | Simple |
| SeededRandom | Mulberry32-style seeded PRNG | `src/systems/SeededRandom.js` | Simple |
| DebugLogger | Ring-buffer logger with category filters; vite plugin dumps to `logs/session-*.json` | `src/systems/DebugLogger.js` (533L) | Moderate |
| RunStatLogger | Tracks DPS, kills-by-wave, damage-taken-by-source for end-of-run analysis | `src/systems/RunStatLogger.js` | Moderate |
| SceneTransitionManager | Dissolve transitions between scenes | `src/systems/SceneTransitionManager.js` | Simple |

### Scenes (lifecycle)

`Boot → Preload → Menu → StarterSelect → (Sandbox optional) → Prologue → Game → Epilogue → Results`. Boot/Preload do asset loading and runtime texture generation (Preload is 1567L). Menu/StarterSelect/Sandbox are normal screens. Prologue/Epilogue are story bookends. Game is the 2046-line god scene. Results is a stat summary.

---

## 3. WHAT FEELS GOOD

Numbers and patterns that show signs of deliberate iteration and should be inherited into V2.

### Player movement (`src/config/constants.js`, `src/scenes/GameScenePlayer.js`)

- **Base speed: 240 px/s** — the reference value all enemy speeds are derived from (grunts at ~54%, sentinels at ~92%, none above)
- **Acceleration lerp: 0.2 per frame** when input is held — smooth ramp instead of instant snap
- **Decel coefficient: 0.88 per frame** when input released, with a snap-to-zero at speed < 10
- **Boost multiplier: 1.8×**
- **Camera lerp: 0.08, 0.08** — smooth follow without rubber-band
- **Drift mode: drag = 0, velocity scaled 0.985** when no input — preserves momentum cleanly

### Enemy speed curve (`src/config/waves.js`)

Tuned so player can always kite the horde and only sentinels approach player speed:

```
grunt   130  (54% of player)
zigzag  160  (67%)
crimson 150  (63%)
diver   210  (88%)
sentinel 220 (92% — barely outrunnable)
formation_leader 100 (you flank around them)
bomber   90  (slowest, threat = explosion)
```

The comments in `waves.js` are the design philosophy in plain English — V2 should preserve this entire principle: **threat is volume + surrounding, not speed**. Only one enemy per faction matches player speed.

### Enemy HP pacing

```
grunt   15 HP — 1-2 hits from L1 weapons
zigzag  25 HP
diver   22 HP
crimson 25 HP
sentinel 15 HP (fragile, fast)
formation_leader 35 HP (tank, has 2 shield)
bomber  45 HP (tank, has 2 shield, telegraph 1200ms)
```

This is well-tuned for a 240 px/s player with a 4-DPS-ish L1 weapon — wave 1 is roughly 60-70 seconds of clean killing. Inherit verbatim.

### Wave structure (`src/config/waves.js`)

12 waves total with bosses at 4, 8, 12. The hpMultiplier curve is the spine of difficulty:

```
W1 1.0×     (40 grunts)
W2 1.1×     (+ zigzaggers)
W3 1.3×     (+ divers)
W4 BOSS     (FiGGY-KUN, 1400 HP)
W5 1.3×     (+ formation_leaders)
W6 1.6×     (+ crimson)
W7 2.2×     (+ bombers — full roster)
W8 BOSS     (AreaBoss boss_02)
W9 2.8×     (+ sentinels)
W10 3.2×    (peak horde)
W11 3.8×    (max density — sea of enemies)
W12 BOSS    (VoidWalker / AAX final)
```

`spawnInterval` ramps from 800ms → 200ms in lockstep. New enemy types unlock at specific waves — this is a strong design pattern.

### XP curve (per `XPManager`)

`50, 90, 140, 200` is the level-up threshold ladder. Comment in PROJECT.md notes this was tuned away from an earlier "leveling every 3 seconds" feel.

### Boss-fight production values

- **Camera zoom: 0.85×** during boss (`BOSS_ENCOUNTER.ZOOM_LEVEL`) — gives a sense of weight
- **Zoom-in over 1000ms / out over 500ms** with ease curves
- **Boss-arena ring radius: 900px** — large enough to fight, small enough to feel contained
- **Boss spawn offset: 400px beyond viewport edge**
- **FiGGY-KUN orbit radius: 550px** (after April 2026 reduction) so boss stays on camera
- **Post-defeat decompression: 3500ms** (Death Must Die-style breathing room)
- **Hit flash 80ms** with phase-tinted return color

### Hit feedback pipeline

`src/scenes/GameSceneCollisions.js:332-353` is a clean canonical site:
- Knockback force = `0.8 × damage × weight_mult` (heavy/boss = 0.2× mult), capped at 300
- Every non-kill hit shakes camera 60ms × 0.003
- Crit spawns starburst + delayed rim tint
- All damage routes through `floatingText.spawnHit(x, y - 20, dmg)` with crit variant

### CameraFXManager hitstop presets (`src/systems/CameraFXManager.js:40-45`)

```
BOSS_KILL: 80ms
MULTI_KILL: 50ms
PLAYER_LETHAL: 120ms
TOTEM_ACTIVATION: 60ms
```

Plus event-accent freezes at 40-80ms in DroneManager / BlackboxManager / TimeDilationManager. The system is right; the gap is missing CRIT and ELITE_KILL presets.

### Floating text tiers (`src/ui/FloatingTextManager.js`)

5 damage tiers, crit punch animation, elite gold variant, AOE stagger — best-in-codebase juice surface. Inherit pattern.

### Combo counter

Kill-streak tracked, fire-rate bonus applied, UI escalates color through tiers. Cheap and effective.

---

## 4. WHAT GREW BEYOND ITS USEFULNESS

The unfortunate growth log. Each entry is a candidate for **NOT IN V2**.

### Half-implemented or never-reachable

- **`src/systems/WarpRiftManager.js` (948L)** — Phase 41 was a separate "pocket dimension" scene that the player could enter via portal. The whole inner-scene path is now inert; `_handleRiftReturn` exists but the new gameplay path bypasses it. The legacy `riftReturnSurvival` event fires nowhere meaningful. Manager still constructs every game.
- **`src/systems/CompanionManager.js` (726L) + `DistressManager.js` (893L)** — full NPC-rescue side quest with formation flying and combat AI. Reachable but the audit found zero playtest mentions. Cost vs use-rate suggests low ROI.
- **`src/systems/BeaconManager.js` (1103L)** — player-placed level-gated zone effects (+15% damage, -30% spawn). Conceptually good, but the playtest agent never reached it because beacon placement requires reaching wave 6+ ship-evolution gate. Untested feature surface.
- **`src/systems/BlackboxManager.js` (1287L)** — boss/elite drops + scan-station decode meta-loop. The decode UI is wired through `events.on('blackboxDecoded', …)` in GameScene. Function points exist but flow is opaque without reading 1300 lines. This and Beacons are the two biggest "do we need this?" features.
- **`src/systems/TimeDilationManager.js` (747L)** — slow-motion farming bubble. Triggered by a totem subtype. Niche.
- **`src/systems/ShieldSurfManager.js` (788L)** — offensive shield-ramming build path. Requires specific upgrade. Low-discovery.
- **`src/systems/MinimapManager.js` (deleted 2026-04-17)** — 659 lines of dead code shipped for ~2 months while RadarManager replaced it; the original was never deleted. Pattern: `MinimapManager.js` flagged as dead in CONCERNS.md, finally removed. **There may be more like this still hidden.**
- **Legacy weapon classes** — `src/weapons/MainGun.js`, `SpreadCannon.js`, `RearGuard.js`, `PlasmaBurst.js`, `SeekerDrone.js`, `NebulaRounds.js`, `TwinLaser.js`, `OrbitalCannon.js`, `BlackHole.js`, `WarpStrike.js`, `EventHorizon.js`, `PhotonDevastator.js`, `BulletStorm.js` — 13 legacy weapons mapped under `LEGACY_WEAPON_CLASSES` in `WeaponManager.js`. The 10 "modern" `W*_*.js` weapons are the documented set; legacy weapons are still constructed if upgrades reference them. This is explicit zombie code.
- **`src/passives/`** — entire directory marked "retired but still instantiable" in ARCHITECTURE.md (`PassiveCCManager` retired). Still in tree.
- **`PreloadScene._processUpgradeIcons` (40 lines, deleted 2026-04-17)** — orphaned synchronous icon pipeline; was never called once `runtimeAssetWarmup.js` was added. Lived in tree for an unknown period.

### Files significantly larger than peers

The "above 1000 lines" club — every entry is a candidate for either splitting or trimming:

```
2417  src/entities/Boss.js                    # AreaBoss god class
2046  src/scenes/GameScene.js                 # the god scene
1861  src/entities/FiggyKunBoss.js            # one boss
1567  src/scenes/PreloadScene.js              # preload mixed with texture gen
1477  src/systems/WaveManager.js
1287  src/systems/BlackboxManager.js
1129  src/systems/SpaceStructureManager.js
1103  src/systems/BeaconManager.js
1073  src/systems/UpgradeManager.js
1012  src/systems/BossManager.js
```

Boss.js at 2417 lines for what is essentially a single boss class is the worst offender. It mixes movement, multi-phase attack choreography, dialogue triggers, sweep visuals, bullet spawning, and sprite lifecycle — and includes a **destroy-override that logs a stack trace on accidental destroy** (line 135), which by itself is a smell that this class has been broken many times.

### Multiple competing implementations

- **MinimapManager + RadarManager** — solved by deletion in April 2026.
- **ArenaManager + BossArenaManager** — different things sharing a confusing prefix. ArenaManager is the localStorage weekly-seed layer; BossArenaManager is the boss containment ring. Pure naming collision, but easy to misread.
- **Display vs gameplay tuning** — `src/config/weapons.js WEAPON_STATS` is **display-only** (StarterSelectScene + UpgradeCardUI tooltips); real tuning is in `src/weapons/W*.js` `_intervals` / `_counts` / `_damages` arrays. **6 of 9 weapons diverge between the two**, with W06 (2.1× off) and W28 (2× off) actively misleading the player at character select. This is a dual-source-of-truth bug that shipped.
- **Boss HP dual source-of-truth** — `waves.js bossHP` was edited to apply rebalance, but `Boss.js BOSS_CONFIGS` table hardcodes `maxHP: 1500` for boss_02 and `VoidWalkerBoss.js:48` hardcodes `2200`. The waves.js value is **inert** for these two bosses. Same trap as above.
- **Sync vs deferred texture init** — GameScene has both `_deferredTextureInits` (RAF-based) and direct `Manager.createTextures()` calls. As of 2026-04-17 the deferred path had a race condition where `SpaceStructureManager.init()` ran before its textures were generated.

### Polluted update loop

`GameScene.update` (lines 1774-1965 in pre-fix version) calls `update(time, delta)` on 20+ managers each frame. **Some are gated on `!suspendWorldSystems`**, but `debrisManager`, `droneManager`, `companionManager`, `lightManager`, `shieldSurfManager` run unconditionally even during boss world-suspension when those systems are frozen and invisible. Wasted work.

### TODO / FIXME / dead-code commentary

The audit found per-file commentary density of **8-13%** in the largest files (Boss 8%, GameScene 11%, FiggyKun 11%, PreloadScene 13%, BlackboxManager 9%). High comment density in large files is a strong signal that some of the "documentation" is actually preserved-just-in-case dead code.

---

## 5. COUPLING AND BREAKAGE HOTSPOTS

The architectural lessons V2 must avoid.

### God objects

- **`GameScene` (2046L)** — every manager hangs off `this`. Constructed in `create()` synchronously; ~25+ manager instantiations on frame 0. Touched by every system that needs to read run state, broadcast an event, or schedule a timer. The audit measured `create()` at ~281ms which is ~16 frames at 60Hz — visible startup hitch.
- **`Boss.js` (2417L)** — single AreaBoss class houses both data (config table) and behavior. `BOSS_CONFIGS` at line 268-298 contains hardcoded `maxHP: 1500` that overrides the constructor argument silently.
- **`FiggyKunBoss.js` (1861L)** — until April 2026, this entity reached into `BossManager` internals (`bm._arenaFill`, `bm._arenaBgTile`, `bm._arenaDebris`, `bm._hiddenEnemies`, `bm._hiddenWorldObjects`, `bm._figgyArena`, `bm._preBossPlayerX`) — 13 distinct fields mutated cross-class. Refactor consolidated this into `BossManager._teardownFiggyArena()`, but the pattern is endemic.

### Shared mutable state on the scene

`GameScene` holds: `hp, score, credits, runElapsed, totalKills, playerMaxHP, playerShield, playerShieldCurrent, playerDamage, playerSpeed, playerBlastArea, killStreak`, plus flags `isGameOver, gameStarted, controlsLocked, cutscenePlaying, godMode, upgradePaused, weaponsDisabled, _freezeEnemies`. **Anyone with a reference to the scene can mutate these**, and they do. PlayerStats was added to centralize stat changes for sandbox-reversibility but most managers still read `scene.playerSpeed` etc. directly.

### Velocity multi-writer

The audit found **5 files writing `player.setVelocity` / `player.body.setVelocity`**: input handler, drift system, boost system, gravity well slingshot, shield surf, warp rift. There is no priority chain. Order of operations within a single frame determines who wins.

### Player MaxVelocity vs gravity well force cap (live bug fixed in this audit cycle)

Gravity well orbit force capped at `baseSpeed * 1.15 ≈ 345`, slingshot exit at `baseSpeed * 2 ≈ 600`. Player body's `setMaxVelocity(320)` from `handleInput` clamped **below** both → Phaser physics nulled out the gravity force every frame → mechanic was functionally disabled. Pure cross-file logic bug, invisible in single-file review. Fixed by raising cap to 400 base / 650 during slingshot.

### Listener and timer leaks

The 2026-04-23 audit found **534 findings** across 6 categories:

```
22  events.on    (4 P0 in GameScene + RunStatLogger, no off())
20  input.on     (6 P0 in GameScene/SandboxScene)
189 delayedCall  (18 P0 fire-and-forget; no handle stored, fires into destroyed scenes)
61  addEvent     (6 P0)
223 tweens.add   (8 P0; only 6-8 of 223 are tracked in arrays for cleanup)
19  setTimeout/setInterval  (3 P0 self-rescheduling loops in DebugLogger, ProceduralMusic, SandboxPanel)
```

Net: **45 P0 findings**. `tweens.add` is the largest surface — if a sprite is destroyed mid-tween Phaser fires `onUpdate` against a dead target → silent error or crash. Same for `delayedCall` callbacks captured against destroyed scenes.

V2 must enforce a **per-manager timer/tween/listener registry** at the framework level. Godot has `Timer` nodes that are tree-attached and auto-cleanup; that's the model.

### Boss collision wiring

Until April 2026, `BossManager` had **four near-identical `physics.add.overlap` blocks** for VoidWalker / AreaBoss / FiGGY — same pattern, divergent rules (some allowed pierce on boss, some didn't, only FiGGY consumed the bullet). A pierce-on-boss exploit existed in the AreaBoss path because the rule was duplicated inconsistently. Refactor consolidated into `_wireBossCollision(bossInstance)`, but this is the textbook symptom of copy-pasted code paths that drift.

### Balance constants scattered

A V2 designer wanting to tune "boss HP" has to look in:
- `src/config/waves.js` — bossHP (informational for FiGGY, inert for AreaBoss/VoidWalker)
- `src/entities/Boss.js` BOSS_CONFIGS — actual maxHP for AreaBoss
- `src/entities/FiggyKunBoss.js:48-49` — actual maxHP for FiGGY (matches waves.js by accident)
- `src/entities/VoidWalkerBoss.js:48` — actual hp for VoidWalker
- `src/entities/AAXBoss.js:109` — actual hp via constructor arg (correct pattern)

Every weapon's tuning splits between display (`src/config/weapons.js`) and gameplay (`src/weapons/W*.js`). Every enemy stat is in `src/config/waves.js` ENEMY_TYPES — that one is clean. **Centralize in V2 or this drift will recur.**

### "Fix one, break another" history

Recent commits show repeated fixes to the same systems:

- Gravity well: 3 fixes (movement crash, exit boost, player lock)
- Player movement: 4 fixes (drift, boost, conflicts, debug)
- Shield glow: 3 fixes (state tracking, sync)
- Minimap: 2-3 fixes (positioning, fog overhaul)
- Graphics → Ludo migration: 5+ commits, 127 remaining `add.graphics()` sites stalled mid-migration

Each system that took 3+ fixes is a fragility flag — V2 should consciously redesign the problem domain rather than copy the solution.

---

## 6. CONTENT INVENTORY

### Enemy types: **7 distinct**

| Name | HP | Speed | Faction | Role |
|---|---|---|---|---|
| grunt | 15 | 130 (54%) | ufo | 1-shot fodder, baseline horde |
| zigzagger | 25 | 160 (67%) | pirate | Flanker, can cut off escape routes |
| diver | 22 | 210 (88%) | pirate | Fast lunge attacker |
| formation_leader | 35 | 100 (42%) | enemy | Slow tank, 2 shield, fires bursts |
| bomber | 45 | 90 (38%) | enemy | Slowest, 2 shield, telegraph 1200ms, AoE 180px |
| crimson | 25 | 150 (63%) | red | Aggressive mid-tier, 1 shield, wave 6+ |
| sentinel | 15 | 220 (92%) | gold | Fast evasive, fragile, wave 9+ |

Speeds shown as percentage of player base 240 px/s. Plus **elite** modifier (8% chance, golden tint, 2.5× HP, 1.3× speed capped at 90% of player).

### Weapons: **9 implemented + 1 placeholder + 13 legacy = 23 nominal**

Active modern weapons (in `WEAPON_CONFIGS`, fully wired):

| ID | Name | Category | Role | Rarity |
|---|---|---|---|---|
| W01 | Pulse Ring | omnidirectional | Starter, 360° ring of bullets, pierce | common |
| W06 | Tracker Bolts | auto-targeting | Homing darts, single-target | common |
| W10 | Railgun | facing-direction | Pierce-all beam, lock-on | rare |
| W14 | Plasma Whip | facing-direction | Arc swipe, 3× shield damage, tip bonus | common |
| W18 | Ricochet Round | bounce | Wall-bouncing, +10% per bounce | common |
| W20 | Arc Discharge | chain | Chain lightning, 4-7 chains by level | rare |
| W23 | Orbital Drones | orbital | 2-5 orbiting damage orbs | epic |
| W28 | Nova Bomb | zone-denial | AoE fire-zone bombs, 2.5-4s duration | common |
| W32 | Frost Pulse | zone-denial | Aura + ranged frost bolt + freeze shatter | epic |

Each weapon has 4 levels with a named "evolved" L4 variant (SUPERNOVA, SWARM, STORM LASH, SHRAPNEL, TESLA, SENTINEL, CARPET, ZERO, ORBITAL).

**W34 (Inferno Trail) is a placeholder** — appears only in `WEAPON_RATINGS` and the upgrades.js header comment. No `WEAPON_CONFIGS` entry, no implementation. Ghost slot.

**13 legacy weapons** in `LEGACY_WEAPON_CLASSES` (MainGun, SpreadCannon, RearGuard, PlasmaBurst, SeekerDrone, NebulaRounds, TwinLaser, OrbitalCannon, BlackHole, WarpStrike, EventHorizon, PhotonDevastator, BulletStorm) — still constructable but not in current upgrade pool.

Plus **FusedWeapon** generated dynamically by WeaponFusionManager.

### Upgrades: **15 entries** in `src/config/upgrades.js`

Breakdown:
- **9 weapon upgrades** — one per W-series weapon (4 common, 2 rare, 2 epic; W14/W18/W28 common gives them strong common-pool draw weight)
- **6 passive stats:**

| ID | Category | Rarity | Per-level | Cap |
|---|---|---|---|---|
| STAT_HP | defense | common (12) | +15% | +45% |
| STAT_DMG | weapon | common (12) | +20% | +60% |
| STAT_SPD | utility | common (10) | +10% | +30% |
| STAT_SHIELD | defense | rare (8) | +25% | +75% |
| STAT_CRIT | weapon | rare (8) | +8% | +24% |
| STAT_LIFESTEAL | defense | rare (8) | +5% | +15% |

- **Zero "special unlock" upgrades.** No boost/drift/blink unlock cards in the current pool. The `ability_unlocked` event hook exists in code but no upgrade fires it currently — design intent dropped or never landed.

Rarity weights: `common: 10, rare: 6, epic: 3`. Common pool total weight: 74. Rare: 36. Epic: 6 (only 2 weapons; no epic passives). **No upgrades are `needsWeapon`-gated** as of the latest balance fixes.

**`src/config/synergies.js`** exists but synergies are not modeled in balance audits — bonus damage/effect when specific weapon-pairs coexist.

### Bosses: **3 active + 2 dead/unused configs**

| Boss | Wave | maxHP (after fix) | Phases | Mechanic |
|---|---|---|---|---|
| FiGGY-KUN | 4 | 1400 | 3 (phase gates 64%/29%) | Off-world rectangular arena 6000×4000 at (2000,2000); orbits player at 550px; 5+ attacks (strafe, aimed burst, dive bomb, spiral burst, counter); 50% damage reduction during attacks; phase 3 spawns 2 shield drones (boss immune until killed). Dialogue + portraits. |
| AreaBoss boss_02 | 8 | 8500 (constructor override) | 3 (66%/33%) | On-world containment ring (BossArenaManager 900px radius); orbital satellite turrets at phase transitions; HP-floor / overflow system in Boss.js |
| VoidWalker | 12 | 25000 (constructor override) | 2 (50%) | On-world; sine-wave patrol upper-quarter of viewport; 3 weighted attacks (triple cannon 33%, void pulse 25%, lightning spray 42%); phase 2 = red tint + faster cooldown 2500→1700ms |

**Boss HP routing was fixed in commit 92f0ebd** — `waves.js bossHP` is now passed through the constructor and proportionally scales phase gates. (This contradicts older balance-v2 audit which captured pre-fix state.) Verification still pending live playtest because automation couldn't reach wave 8+.

**Unused / dead boss configs:**
- **AreaBoss boss_03 (Dreadnought)** — full config in `Boss.js:312-324` (3500 HP, claw boss). Not wired to any wave. Ghost content.
- **AAXBoss** — complete multi-file boss (5 files, ~2000L) with horn-mode and fury phases. Spawns only on `bossKey === 'boss_aax'` (`BossManager.js:660-661`). **No wave references it.** Possibly retired or arena-mode-only.

### Ship evolution: **6 levels** (`src/config/shipEvolution.js`)

| Lvl | Name | weaponSlots | weaponMaxLevel | Trigger wave |
|---|---|---|---|---|
| 1 | MK-I Scout | 1 | 1 | start |
| 2 | MK-II Striker | 2 | 2 | post-wave 2 |
| 3 | MK-III Vanguard | 2 | 3 | post-wave 5 |
| 4 | MK-IV Dreadnought | 3 | 3 | post-wave 7 |
| 5 | MK-V Apex | 3 | 4 | post-wave 9 |
| 6 | MK-VI Omega | 4 | 4 | post-wave 11 (was 3 slots — fixed in this session) |

### World

- **Single open-world map: 19200 × 10800 px** (10× viewport in each axis at 1920×1080)
- **Player spawn: world center (9600, 5400)**
- **Camera follow with 0.08 lerp**
- **6 background zones with crossfade** (`ParallaxBackground.js` 933L)
- **Boss arena ring radius: 900 px** (containment for AreaBoss/VoidWalker on-world fights)
- **FiGGY arena: separate off-world rectangular zone at (2000, 2000), 6000×4000** (player teleported in, world systems suspended)

### World content placement counts

| Object | Count | Placement |
|---|---|---|
| Totems | 8-12 | Seeded random, min spacing 1500, margin 500 |
| Shrines | 6-10 | After totems, checks totem clearance |
| Gravity wells | 8-12 | Seeded random, min spacing 2000, totem clearance 1200 |
| Space structures | 15-20 | Seeded random, well clearance 500, min spacing 800 |
| Scan stations (blackbox) | 4 fixed | Predetermined positions |
| Time-dilation totems | 2 (subset of totem count) | Seeded subset |
| Beacons | up to 9 player-placed | Unlocked at player level 5; +1 per 3 levels |
| Warp rifts | 1 concurrent (2 after 15min) | First at 2:30; every 2-3 min |

Total fixed placement objects mid-roll: ~37-54 procedurally placed across the 19200×10800 world.

### Drops: **6 types**

heart (HP), shield (shield refill), bomb (clear-screen), magnet (XP pull), boost (speed), ground-drop generic. 15% drop chance from kills.

### Audio

- Procedural music engine — 3 phases (cruise / combat / boss)
- Web Audio oscillator-driven SFX (no audio file dependency)
- ElevenLabs voice files for boss chatter and key beats
- 2-channel mix (music + SFX), no pitch jitter on SFX layer (juice gap)

### Story / dialogue

`src/config/story.js` contains keyed dialogue for FIGGYKUN, JOSE, and references to today's leaderboard rank. Acts as: prologue → wave-1 line → boss encounter dialogues → epilogue. Uses portraits in spritesheets up to 3968×6912 (huge — caused the 11 FPS startup hitch).

---

## 7. THE DAILY SEED AND LEADERBOARD

**Important: it's a WEEKLY seed, not daily.**

### Seed implementation (`src/systems/ArenaManager.js`)

```js
static getWeekString() {
  // ISO-like year-week, e.g. "2026-W17"
}
static getSeed() {
  return `starassault-${getWeekString()}`;
}
```

The seed string is a constant per ISO week (year-week tuple). Every player who plays in the same week gets the same seed.

### What the seed feeds

The seed is hashed via `hashString(str)` (32-bit string hash) → fed into `mulberry32(hash)` PRNG, all in `src/systems/SeededRandom.js`. Then passed by reference to **14 managers** that share the single PRNG stream:

- **WaveManager** — Fisher-Yates spawn-pool shuffle, chest count/position, drop tables, enemy direction, sprite variant, elite roll, fire-rate jitter, edge-spawn position
- **UpgradeManager** — weighted card-rarity draw, crit chance roll, Death Nova proc
- **XPManager** — orb spawn jitter, animation start frame
- **PowerUpManager** — drop-chance gate, powerup type pick
- **TotemManager** — count + placement (rejection sampling), pulse phase, reward pick
- **ShrineManager** — count + placement, type pick
- **GravityWellManager** — count + placement, pulse phase, particle ring
- **SpaceStructureManager** — variant pick, edge selection, placement, particle scatter, XP reward jitter
- **BeaconManager** — placement RNG (minimal use — most rolls live in WaveManager)
- **DistressManager** — NPC angle/distance, sprite pick, weapon-reward pick, next-event interval
- **HazardManager** — hazard type, spawn-chance, cooldown jitter
- **WarpRiftManager** — spawn-chance, rift placement, next-rift interval
- **BossManager** — forwarded to AAXBoss (boss attack pattern selection)
- **RadarManager** — passed but not consumed in current code

**Bare `Math.random()` calls remain** in:
- `FiggyKunBoss.js` — attack selection, chain probability, spread jitter, spiral RNG, teleport target
- Multiple boss bullet spawners
- Visual jitter in `MenuScene` shooting-stars, `ParallaxBackground`, `TwinklingStars`, particle effects

### Determinism caveat (important for V2)

Because **all 14 managers consume from the SAME PRNG stream**, ordering of consumption (frame-rate-dependent timer callbacks, physics step timing, player input timing) effectively scrambles determinism. **Two players on the same week-seed will NOT see identical wave layouts** unless every event fires in the same order — which they won't, because hazard cooldowns, distress intervals, and warp-rift intervals are themselves consumers of the shared stream.

A "true" deterministic daily/weekly seed needs **per-system PRNG streams** (e.g., `mulberry32(hash(seed + ":waves"))`, `mulberry32(hash(seed + ":upgrades"))`). V2 should fix this.

### Known bug: `scene.registry.get("seed")` returns undefined

`GameScenePlayer.js:786, 896` reads `scene.registry.get("seed")` to attach to the Results data — but `seed` is never `registry.set()` anywhere in `src/`. The Results data's `seed` field is silently null. The seed used for the run is therefore not persisted to the attempt record.

### Seed scope

Per-session, set on `GameScene.create({ seed })` from the menu's start handler. Does not change mid-session except for weekly rollover (handled by `ArenaManager.ensureCurrentWeek()` which archives last week's high score).

### Leaderboard

**Pure localStorage. There is no backend.**

```
STORAGE_KEY = 'star-assault-arena'
```

The data shape:

```js
{
  currentWeek: '2026-W17',
  seed: 'starassault-2026-W17',
  attempts: [
    { date, day, score, wave, timestamp, breakdown }
  ],
  highScore: 0,
  leaderboard: [
    { week, score, attempts }   // archived weeks only
  ]
}
```

### Score lifecycle

Score is accumulated on `ScoreManager` via per-event credits (kill, perfect-wave bonus, etc.). At end-of-run (death or victory), `ResultsScene` displays the breakdown and `ArenaManager.recordAttempt(breakdown)` writes the row. There is NO HTTP submission. The dialogue references in `src/config/story.js` like *"There are forty-seven players on today's leaderboard ahead of where you started"* are **flavor text**, not real player counts.

The `vite-plugin-game-log.js` `/api/log-dump` endpoint is a **dev-only DebugLogger sink** — writes to `logs/session-*.json` for Claude Code's diagnostics. Not leaderboard-related.

### `hasPlayedToday()` check

ArenaManager exposes `canPlay() = !hasPlayedToday()`. **Currently no code checks this** — there's no daily-attempt-limiting gate anywhere in the start path. The function exists but is unwired. Suggests an earlier "1 attempt per day" design that was abandoned.

### V2 implication

If V2 wants real cross-player leaderboards, it must add a backend. The V1 "leaderboard" is a personal score history per browser. The weekly-seed mechanic is sound and worth preserving — every player on the same browser, same week, gets identical procedural placement.

---

## 8. SESSION ARC

A typical session walkthrough. **Important architectural detail:** waves are **kill-count-driven, NOT time-based**. A wave ends when its spawn pool is exhausted AND `getAliveCount() === 0` (`WaveManager.js:758`). There is no `WAVE_DURATION` constant. Session length is therefore variable based on player kill rate (estimated 8-12 minutes for a complete run, with the boss HP fix landing).

### 0:00 — Startup

Player clicks "Start Run" in menu → StarterSelect picks one of **3 randomly drawn starter cards** from the ~9-weapon eligible pool (seeded). 3-2-1-GO countdown over 3.2s while player ship flies in from spawn offset.

Visible: 11 FPS hitch when wave-1 dialogue overlay first renders (30-60MB GPU upload of FiGGY portraits). Partial fix landed via `_prewarmDialoguePortraits` deferred to 400ms post-create, but pre-HUD 126ms manager-construction block still produces noticeable jank.

### 0:03 — Wave 1 begins (40 grunts at 800ms intervals)

40 grunts incoming over ~32 seconds. Player kills 1-2 grunts to reach first XP threshold (50 XP). First level-up triggers UpgradeCardUI — 3 cards drawn, player picks one. Likely a weapon upgrade (L1→L2) or a stat passive.

Ship: MK-I Scout, 1 weapon slot.

Combat rhythm: kite, fire, collect orbs. No threat from individual enemies.

### Post-wave-1 → Wave 2

Ship evolves to **MK-II Striker** (2 slots, weapons cap L2). Optional merchant ship visit between waves on slot-evolution waves. Wave 2 adds zigzaggers (45 enemies total).

### 2:00 — Wave 3 active, first warp rift triggers

Wave 3 spawns at 600ms intervals with divers. **First warp rift fires at 2:30** (`WarpRiftManager` `FIRST_RIFT_TIME`) — a Void Walker mini-boss encounter (HP 800), separate from the wave-12 final. Subsequent rifts every 2-3 minutes.

### ~3:30 — Wave 4 — FiGGY-KUN gate

Spawn surge stops. **Camera zooms to 0.85×, FiGGY warning arrow + flash + warning text for 1500ms**, FiGGY spawns from beyond the viewport edge, player is teleported into the off-world arena (separate 6000×4000 zone at world-coords (2000, 2000)), world systems suspend. FiGGY enters phase 1: orbital movement at 550px from player, 5 attacks (strafe run, aimed burst, dive bomb, spiral burst, counter-attack on burst damage).

Boss HP: 1400. Phase gates at 64% (900) and 29% (400). Damage reduction during attacks: 50% (was 70%, lowered for low-DPS weapons).

Expected TTK: ~28 seconds at ship lvl 2 average DPS (50-90).

On defeat: 3.5s breathing-room pause → world restore → player teleported back to pre-arena position → wave 5 spawns.

### 5:00 — Wave 5-6

**MK-III Vanguard** post-wave 5 (still 2 slots, weapons cap L3 — only the level-cap changes). Wave 5 adds formation leaders. Wave 6 adds crimson faction. hpMultiplier jumps to 1.6×. Spawn interval drops to 500ms.

### 6:30 — Wave 7

**MK-IV Dreadnought** post-wave 7 — third weapon slot unlocks here. Wave 7 has the full 6-type roster (grunt + zigzag + diver + formation_leader + bomber + crimson) at 400ms spawn interval, hpMultiplier 2.2×. Average combined DPS 100-140.

### ~7:30 — Wave 8 — AreaBoss gate

Same warning + camera-zoom pattern, but on-world. AreaBoss spawned in BossArenaManager containment ring (900px radius red boundary). With the **boss HP fix from commit 92f0ebd**, HP is now 8500 (waves.js authoritative via constructor override). Pre-fix it was 1500 and TTK ~10.8s — a 56-second buildup followed by a 10-second fight. Post-fix, target TTK ~60s at ship lvl 4 avg 139 DPS. Pending live verification.

### 8:30 — Wave 9-11

**MK-V Apex** post-wave 9 — fourth and final weapon-level cap unlocks (L4 evolved variants now reachable). Sentinels enter at wave 9. Spawn interval 300→200ms. hpMultiplier 2.8 → 3.8×.

Wave 11: **maximum chaos** — 103 enemies queued, 7-type roster, 200ms intervals. 150 enemy cap (`MAX_ENEMIES_ALIVE` in WaveManager) hard-clamps to prevent FPS death spiral.

**MK-VI Omega** post-wave 11 — 4th weapon slot unlocks just before the final boss (was a no-op pre-fix; now actually adds a slot). Combined DPS 240-339 at this stage.

### ~10:00 — Wave 12 — Final boss (VoidWalker)

VoidWalker spawn (default path; AAXBoss alternate is wired but no wave references it). With boss HP fix, effective HP is 25000 (waves.js authoritative). Pre-fix it was 2200 and TTK ~9s. Post-fix target ~105s at ship lvl 6 avg 242 DPS.

Two phases: Phase 1 patrol + 3 weighted attacks (triple-cannon 33%, void pulse 25%, lightning spray 42%). Phase 2 at 50% HP: red tint, faster cooldown 2500→1700ms.

On boss defeat → triggerVictory → Epilogue scene → ResultsScene → ArenaManager.recordAttempt(breakdown) writes to localStorage.

### Inter-wave events

- **Merchant ship visits** on slot-evolution waves (≥7) and boss-ability waves (4, 8, 10) — credit-spend opportunity
- **Beacons** unlock at player level 5 — player can place up to 9 (1 per 3 levels above)
- **Hazards** (asteroid storms, solar flares, EMP pulses, black holes) scheduled by `HazardManager` throughout

### Difficulty drivers, ranked

1. **Stat scaling (hpMultiplier ramp 1.0 → 3.8×)** — the dominant driver. Wave-11 grunts have effectively 57 HP (15 × 3.8) vs early-game's 15. Steepest jump at wave 7 (1.6→2.2) and wave 9 (2.2→2.8).
2. **Spawn density (interval 800ms → 200ms — 4× faster)** — secondary; can compress further with totem 3× surge or blackbox bonus, capped at 4× (`WaveManager.js:730-734`).
3. **Enemy type variety** — new types unlock at fixed waves (zigzag W2, diver W3, formation_leader W5, crimson W6, bomber W7, sentinel W9). By wave 9 player faces all 7 types simultaneously. More tactical layer than raw threat.
4. **Boss interruptions** — 3 fixed gates at waves 4/8/12. With HP fix landed, all 3 should now feel boss-shaped (pending playtest verification).
5. **Ambient hazards + warp rifts** — every 2-3 min a rift spawns a Void Walker mini-boss (HP 800). Plus periodic environmental hazards.

### Win / lose state

- **Lose:** Player HP reaches 0 → 6-stage death sequence (`playerDeath` in `GameScenePlayer.js:790`): hitstop 120ms → particle burst 35+ → screen shake → shockwave ring → slow-mo 1s @ 0.3× → fade-to-black → ResultsScene with run breakdown.
- **Win:** Defeat wave-12 boss → triggerVictory → dissolve to Epilogue → ResultsScene. The check is `currentWave > WAVE_COUNT (12)` in `WaveManager.js:111-113` → `_enterVictory()`.

### Session length reality check

Target was probably ~12 minutes. **Pre-boss-HP-fix**, real average was closer to ~8 minutes because waves 8 and 12 collapsed in seconds (1500 HP / 2200 HP fights). **Post-fix** (commit 92f0ebd), sessions should hit the ~12-minute target — pending live playtest verification. Wave 8 fight target 60s, wave 12 fight target 105s.

The score breakdown captured in `ScoreManager.getBreakdown()`:
- `baseScore` — kill + wave + powerup score
- `kills: { basic, elite, boss, mine }`
- `accuracy` (%) and `accuracyMultiplier`
- `survivalSeconds` and `survivalBonus`
- `perfectWaves`, `powerupsCollected`, `waveReached`, `wavesCleared`
- `finalScore = floor((baseScore + survivalBonus) × accuracyMultiplier)`

Letter grade S/A/B/C/D/F derived from `wavesCleared` thresholds 12/10/7/4/2 (`ScoreManager.getLetterGrade`).

---

## 9. THINGS V2 SHOULD EXPLICITLY NOT HAVE

Opinionated list. These contributed disproportionately to V1 scope sprawl.

### Cut entirely

1. **Open world (19200×10800).** Replace with a single contained arena per session. The world serves only as a stage for procedural placement, but every placement system (totems, shrines, gravity wells, structures, beacons) duplicates rejection-sampling logic. A finite arena gives the same gameplay with a fraction of the code.
2. **WarpRiftManager (948L).** Pocket-dimension scene transitions are an entire orthogonal feature. The Phase 41 in-world rework already deprecated the inner scene; the manager remains as legacy.
3. **CompanionManager + DistressManager (1619L combined).** Rescued NPC formation flying is a genre stretch. Neither was reached in playtest; it's complexity for an unverified payoff.
4. **BlackboxManager (1287L).** Boss/elite drop + scan-station decode meta-loop. A second economy on top of credits + XP. Cut it — the core loop doesn't need it.
5. **BeaconManager (1103L).** Player-placed zone effects. Cool concept, never reaches the table because of late-wave gating. Cut.
6. **TimeDilationManager (747L).** Slow-motion farming bubble totem subtype. Niche.
7. **ShieldSurfManager (788L).** Offensive ramming build path. Single-purpose feature requiring specific upgrade lock-in.
8. **All 13 legacy weapons** (MainGun through BulletStorm). The 10 W-series modern weapons cover the same design space.
9. **PassiveCC retired classes.** Marked retired, still in tree.
10. **Procedural music engine.** 800+ lines of Web Audio oscillator code for a 3-phase track loop. Replace with 3 looping audio files.
11. **Fusion system.** Auto-popping modal that confuses players (literal playtest quote: "I don't even know what this is"). The discovery cost outweighs the depth payoff. If kept, must be opt-in via HUD icon, not a blocking modal.
12. **Cutscene engine (CutscenePlayer, 919L).** Full-screen story cutscenes for boss intros — 919 lines of code. Replace with a 3-line dialogue popup at most.
13. **Hazard system + 4 hazards (AsteroidStorm, BlackHole, EMPPulse, SolarFlare).** Environmental events scheduled randomly during waves. Sounds great, in practice creates noise the player can't reliably read.
14. **6 background zones with crossfade.** The 933-line ParallaxBackground is a piece of engineering art. Replace with 1-2 static parallax layers.
15. **Story content infrastructure.** PrologueScene + EpilogueScene + DialogueOverlay + DialogueBox + NarrativeManager + story.js + portraits up to 3968×6912 px. Massive content-and-engine load for narrative beats that V2's "one fight, three boss moments" scope doesn't need.

### Trim hard

- **Drop types: 6 → 3** (heart, shield, magnet — drop bomb/boost/etc).
- **Enemy types: 7 → 4** (grunt fodder, fast flanker, tank, telegraphed bomber).
- **Boss count: 4 → 3** (one early intro boss, one mid escalation, one final).
- **Ship evolution tiers: 6 → 3** (start, mid, max).
- **Upgrade pool: 30+ → 12-15** (10 weapons + 5 well-tuned passives).
- **Camera lerp + zoom system: keep, but** drop the boss-zoom + drift-zoom + upgrade-card-zoom as separate features. Single camera function.

### Dual-source-of-truth elimination

- Tuning numbers must be in **one** file per domain. No `WEAPON_STATS` display + `_damages` gameplay split. No `bossHP` config + hardcoded entity HP. **One source. Auto-generate display from data.**

---

## 10. THINGS V2 MUST KEEP

The five non-negotiables. If V2 lacks any of these, it isn't Star Assault.

1. **Auto-firing weapon system with 1-N slots and per-slot leveling.** This is the genre. Player picks a starter, levels it via XP, picks new weapons via card draws on level-up. Survivors-loop intact.
2. **Three-card upgrade pick on level-up with rarity weights and a small dominant-strategy gap.** The weighted random card draw is the engagement engine. Common/rare/epic ratio at roughly 10/6/3 per V1.
3. **Wave-based pacing with hpMultiplier ramp + new enemy types entering at fixed waves.** Enemy variety on a schedule + stat scaling — V1's hpMultiplier curve (1.0 → 3.8 over 12 waves) is the spine of difficulty.
4. **At least one well-shaped boss with telegraphed multi-phase attacks and a containment arena.** FiGGY-KUN is the most polished thing in the codebase. The orbit-around-player + 3-phase + telegraph pattern is the boss template V2 must hit (even if only with 1 boss instead of 4).
5. **Weekly-seeded leaderboard.** Every player same browser same week → same procedural seed. Makes runs comparable, even with localStorage-only score storage. Easy for V2 to preserve and a clear hook for future backend.

Two honorable mentions that almost made the cut:

- **The hit-feedback pipeline** (knockback proportional to damage, weight-multiplier for heavies, flash + tint + crit sparks + floating numbers). It's the best system in the codebase and feels right.
- **Player movement curve** (acceleration lerp 0.2, decel 0.88, snap-to-zero at speed < 10, drift drag = 0 + velocity scale 0.985). Directly tunable, feels good at 240 px/s base.

---

## 11. OPEN QUESTIONS

Things the code alone can't answer that V2 specs need.

1. **Is the contract piece "daily" or "weekly" seeded?** V1 ships with weekly. The user has used the term "daily" repeatedly. If V2 must be daily, that's a 1-line change to ArenaManager but it has gameplay implications (24-hour vs 7-day shared reference frame).
2. **Is the leaderboard going to have a real backend in V2, or stay localStorage?** This determines whether the score-submission pipeline needs to be designed in or stubbed.
3. **What is the target session length for V2?** "A single fight, a couple of waves, around three boss-tier moments total" — does that mean 3-5 minutes? 8-10 minutes? V1 averages ~8 because of the boss HP bug; intent was probably ~12.
4. **Is the world open or arena-bounded in V2?** The audit recommendation is arena-bounded. User's "tighter scope" language supports this but never says it explicitly.
5. **One starter ship or multiple?** V1's ship-evolution system suggests upgrade-based progression of a single ship; V2 could either keep that or move to a class-pick model.
6. **Procedural music or audio files?** V1 has a custom Web Audio synth engine. V2 in Godot probably wants audio file imports — much simpler, but loses the procedural quality.
7. **How important is the FiGGY-KUN boss specifically vs. having "a boss with that quality"?** The character has lore + dialogue + portraits. Is V2 keeping the named boss or building a generic equivalent? Significant content-pipeline impact.
8. **Pretty narrative scenes or dialogue popups?** Cutscene engine + portrait spritesheets are ~1500 lines and 100MB+ of art. V2 can ship the story in floating dialogue boxes and lose <2% of the experience but gain a month of dev time.
9. **Mobile target?** V1 has rex virtual joystick + responsive scaling explicitly tuned for mobile. V2 in Godot can target mobile but it's a build-target decision.
10. **Is "fusion" a V1 experiment or a V2 keep?** The auto-popping modal is the worst UX in V1 by playtest. The mechanic is interesting. V2 needs an explicit yes/no.
11. **Is the gravity well slingshot keeping?** It's in CONCERNS.md as fragile (3 fix commits) but it's also one of the more distinctive gameplay moments. Keep or cut?
12. **Are the legacy weapons (MainGun-era) decorative content for V2 to potentially port, or zombie code to forget?** 13 weapons of legacy code that could be brought back.
13. **What does "Star Assault" mean visually for V2?** V1's CraftPix sprite kit + Ludo art mix is mid-fidelity. V2 in Godot — same fidelity? Higher? Pixel art?
14. **What kind of hardware is V2 targeting?** This drives pool sizes (V1's 150-enemy cap is a low-end-mobile compromise) and whether the O(n²) separation-force loop needs replacing with spatial hash.
15. **Does V2 need dev tools?** V1's SandboxScene + GameSceneDevTools is ~1100 lines of cheats and test rigs. V2 in Godot has the editor — much of this becomes free.

---

## Summary

Star Assault V1 is a 54,000-line Phaser 3 codebase that implements a Survivors-like with significant scope sprawl across the boss, world-content, and side-system surfaces. The **core loop** (auto-fire, XP orbs, level-up cards, wave escalation, boss interruptions) is fundamentally sound and well-tuned. The **infrastructure** (god scene, dual-source-of-truth tuning, 534 listener/timer leaks, 9 files over 1000 lines) is the architecture lesson. V2's path to a tighter scope is to keep the four core loop systems verbatim with V1's tuning numbers, drop the entire side-system layer (warp rifts, blackboxes, beacons, distress, time dilation, shield surf, fusion, hazards, companions), simplify the world from open-19200×10800 to a single contained arena, and centralize all tuning data in single-source files so the dual-truth bugs that broke V1's own balance rebalance cannot recur. The weekly-seeded leaderboard is a thin localStorage layer that's easy to preserve. The hit-feedback pipeline (knockback proportional to damage, hitstop presets, floating numbers) and the FiGGY-KUN boss arc (telegraphed phases, orbit movement, containment) are the parts of V1 worth porting at the design level.

---

*Audit complete. 2026-04-27.*
