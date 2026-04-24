# Juice Audit — Star Assault
**Date:** 2026-04-23
**Overall score:** 30 / 45

Scoring rubric: 5 = present/consistent/event-weighted/layered, 4 = mostly consistent with 1-2 gaps, 3 = uneven, 2 = weak differentiation, 1 = partial/broken, 0 = absent.

## Scorecard

| Dimension | Score | 1-line summary |
|---|---|---|
| 1. Hit Feedback (flash, tint, knockback) | 4/5 | FEEL-05 damage-proportional knockback with weight mult + tint/flash wired; every bullet hit applies shake. |
| 2. Hitstop / Freeze Frames | 3/5 | Good presets exist (`BOSS_KILL`, `MULTI_KILL`, `PLAYER_LETHAL`, `TOTEM_ACTIVATION`) but no CRIT or ELITE_KILL preset; hitstop is absent on the vast majority of significant events. |
| 3. Screen Shake | 2/5 | Central `CameraFXManager.SHAKE` presets exist but ~31 raw `cameras.main.shake()` sites bypass them across bosses, world events, and GameScene. |
| 4. Particles | 3/5 | `ParticleManager` + `Explosions.js` exist and emitters are pooled per-manager, but only 4 files meaningfully use the particle system; most hits use one-shot graphics/tween blobs (see splash visual in collisions L364-369). |
| 5. Death / Explosion Sequences | 4/5 | Centralized boss death FX in `Boss.js:2246-2253` + `BossManager.js:978-985`; trash/elite deaths use `Explosions.js` with bloom + fade. No dedicated elite multi-stage death. |
| 6. Camera | 4/5 | Lerp 0.08 follow, boss zoom-in (`BossManager.js:177-187`), drift/boost zoom (`GameScenePlayer.js:613-622`), upgrade-card zoom pulse. No aim-based lookahead, no zoom-punch on hits. |
| 7. Audio Layering | 2/5 | `playSFX(key, volume, priority)` signature has NO pitch jitter param; only one `detune` call in entire codebase (`AudioManager.js:431`). Heavy machine-gun-repetition risk on frequent SFX. |
| 8. UI Feedback | 5/5 | `FloatingTextManager` has 5 damage tiers, crit punch anim, elite gold variant, AOE stagger; `ComboCounter` present; XP orbs and "UNLOCKED!" banners wired throughout. |
| 9. Weight / Inertia | 3/5 | Player accel/decel lerp 0.2/frame (`GameScenePlayer.js:521-530`) and decel 0.88 (L518). Rotation deliberately heavier during drift (L598). Heavy-enemy knockback 0.2x multiplier is good. But `scene.player.setVelocity` is also called unconditionally on stop-short (L515) which snaps to 0. |

---

## Findings

### Dimension 1: Hit Feedback — 4/5
- **Present:**
  - FEEL-05 damage-proportional knockback with weight multiplier (`src/scenes/GameSceneCollisions.js:332-353`). Base force 0.8×damage, heavy/boss 0.2× weight mult, cap 300.
  - Every non-kill hit triggers `BULLET_HIT` shake (60ms @ 0.003) at `GameSceneCollisions.js:332-335`.
  - Crit starburst VFX + delayed rim tint at `GameSceneCollisions.js:302-315`.
  - Ice/slow re-tint after hit flash (`GameSceneCollisions.js:322-329`).
  - Damage numbers spawn on every hit via `scene.floatingText.spawnHit` (L320) with crit variant (L318).
  - 40+ `setTint`/`clearTint` pairs with delayedCall timers across enemies and bosses.
- **Missing:**
  - No brief scale-punch on damaged enemies (tint-only — a 0.15→0.0s ×1.1 scale pulse would add weight).
  - Player damage feedback appears to rely on vignette + shield flash, but there is no player sprite scale punch or impact flash distinct from the health-vignette.
- **Inconsistent:** None major — FEEL-05 pipeline is the canonical site.
- **Evidence:** `src/scenes/GameSceneCollisions.js:337-353`, `src/ui/FloatingTextManager.js:22-29`, `src/entities/AAXBoss.js:293,385-396,590-596`.

### Dimension 2: Hitstop — 3/5
- **Present:**
  - Four named presets in `src/systems/CameraFXManager.js:40-45`: `BOSS_KILL=80ms`, `MULTI_KILL=50ms`, `PLAYER_LETHAL=120ms`, `TOTEM_ACTIVATION=60ms`.
  - Guarded against stacking via `_hitStopping` flag (`CameraFXManager.js:284-299`).
  - Multi-kill at `src/utils/CombatUtils.js:166-169`, boss kill at `src/entities/Boss.js:2253` and `src/systems/BossManager.js:985`, player lethal at `src/scenes/GameScenePlayer.js:807`, totem at `src/systems/TotemManager.js:492,540`, event accents at `src/systems/BlackboxManager.js:979` (60ms) and `DroneManager.js:196` (40ms) and `TimeDilationManager.js:452` (80ms).
- **Missing:**
  - No `CRIT` preset — crits (a meaningful portion of hits) have zero hitstop.
  - No `ELITE_KILL` preset — only fodder kills → trash and elite feel identical time-wise.
  - No `BOSS_PHASE_CHANGE` preset — phase transitions on FIGGY/AAX would benefit from a 60-80ms freeze.
  - No `PLAYER_SHIELD_BREAK` preset — shield-down moment at `GameScene.js:1000,1018` currently has no freeze.
- **Evidence:** `src/systems/CameraFXManager.js:40-45,284`.

### Dimension 3: Screen Shake — 2/5
- **Present:** `CameraFXManager.SHAKE` defines 6 quantized tiers (BULLET_HIT, ENEMY_DEATH, PLAYER_DAMAGE, MULTI_KILL, BOSS_HIT, BOSS_DEATH) at `src/systems/CameraFXManager.js:23-30`.
- **Missing / Inconsistent:** **31 raw `cameras.main.shake(...)` call sites bypass the manager**, with hand-tuned (duration, intensity) tuples:
  - `src/entities/AAXBoss.js:521` (300,0.012), `:648` (800,0.022)
  - `src/entities/AAXBossAttacks.js:408` (150,0.008)
  - `src/entities/AAXBossHornMode.js:25` (500,0.025), `:210` (600,0.025)
  - `src/entities/Boss.js:947` (400,0.015), `:1242` (100,0.005), `:1380` (200,0.015), `:2008` (200,0.01), `:2062` (500,0.02)
  - `src/entities/FiggyKunBoss.js:660` (60,0.004), `:698` (300,0.015), `:742` (150,0.008), `:977` (200,0.012), `:1247` (200,0.01), `:1300` (400,0.015), `:1817` (500,0.02)
  - `src/entities/VoidWalkerBoss.js:265` (120,0.005), `:327` (300,0.012), `:376` (600,0.022), `:402` (400,0.028)
  - `src/systems/BossManager.js:923,930` (300,0.01 / 200,0.008)
  - `src/systems/BeaconManager.js:720` (200,0.005)
  - `src/systems/CompanionManager.js:494` (200,0.01)
  - `src/systems/DistressManager.js:792` (300,0.008)
  - `src/systems/WaveManager.js:797` (300,0.01), `:1449` (300,0.01)
  - `src/scenes/GameScene.js:998,1014` (180,0.004) — shield hits
  - `src/scenes/SandboxScene.js:531` (180,0.004)
- **Impact:** 8 distinct intensities (0.004, 0.005, 0.008, 0.01, 0.012, 0.015, 0.02, 0.022, 0.025, 0.028) with no documented scale → each boss feels arbitrarily different instead of reading as "bigger event = bigger shake."
- **Evidence:** Grep for `cameras.main.shake` lists above, contrasted with `CameraFXManager.SHAKE` presets in `src/systems/CameraFXManager.js:23-30`.

### Dimension 4: Particles — 3/5
- **Present:**
  - `ParticleManager` exists at `src/systems/ParticleManager.js` (7 occurrences of emitter logic).
  - `Explosions.js` runs sprite-based booms with scale bloom 0.8→1.1, alpha fade, frame stepping (`src/systems/Explosions.js:1-55`). Used for enemy/boss deaths.
  - `vfx_crit_impact` starburst on crits (`GameSceneCollisions.js:303`).
  - Thrust emitter state toggles for boost (`GameScenePlayer.js:556-567`).
- **Missing:**
  - Only 4 files use `createEmitter`/`ParticleEmitter` patterns → most "VFX" are one-shot `scene.add.graphics()` + tween blobs (e.g. `GameSceneCollisions.js:364-369` splash, the AoE rings in `WeaponManager`). These are per-frame allocations, not pooled.
  - No universal muzzle flash per weapon fire — per-weapon coverage appears spotty (not inspected exhaustively).
  - No debris particles on structure / asteroid destruction (would need inspection of `DebrisManager`, `SpaceStructureManager`).
- **Evidence:** `src/systems/ParticleManager.js` (7 hits), `src/systems/Explosions.js:1-55`, `src/scenes/GameSceneCollisions.js:364-369` (raw graphics splash, not pooled).

### Dimension 5: Death / Explosion Sequences — 4/5
- **Present:**
  - Centralized boss death FX routine in `src/entities/Boss.js:2246-2253` and `src/systems/BossManager.js:978-985`, each layering shake + flash + hitStop via `cameraFX`.
  - `Explosions.js` provides scaled explosion sprites with bloom+fade for all deaths.
  - Player death multi-stage at `src/scenes/GameScenePlayer.js:806-887`: hitStop → 300ms pause → slow-mo (timeScale 0.5) → fade.
  - Boss camera lock + zoom restore on defeat (`BossManager.js:208,225`).
- **Missing:**
  - **No dedicated "elite" death FX** — elites die with the same `Explosions.play()` call as fodder, just with a larger scale param. No layered hitStop + shake + flash for mid-tier kills.
  - FiGGY-KUN death path is divergent from the centralized routine — `FiggyKunBoss.js:1817` uses a raw `cameras.main.shake(500, 0.02)` rather than routing through `cameraFX.shake(SHAKE.BOSS_DEATH)`.
  - No low-frequency sound layer on explosions (see Audio dimension).
- **Evidence:** `src/entities/Boss.js:2246-2253`, `src/systems/BossManager.js:978-985`, `src/scenes/GameScenePlayer.js:806-887`, `src/systems/Explosions.js:7-55`.

### Dimension 6: Camera — 4/5
- **Present:**
  - Follow lerp 0.08 (`src/scenes/GameScene.js:193`).
  - Boss intro zoom-in via `BossManager._zoomForBoss()` at `BossManager.js:177-187` to `BOSS_ENCOUNTER.ZOOM_LEVEL` (0.85×).
  - Contextual zoom during drift (1.1×) and boost (0.95×) at `GameScenePlayer.js:613-622`.
  - Upgrade-card zoom pulse at `UpgradeManager.js:792`.
  - Boss white flash camera at `BossManager.js` via `cameraFX.flash(FLASH.BOSS_DEATH)` path.
  - Health vignette with smooth tween + red overlay on low HP (`CameraFXManager.js:91-129`).
- **Missing:**
  - **No aim-based lookahead** — camera follows directly on player; aiming doesn't bias camera toward cursor.
  - **No zoom-punch on big hits** — boss kills trigger shake+flash+hitstop but no transient zoom-in (a subtle 1.0→1.02 over 80ms would sell the impact more).
  - No zoom reset on player death (cam zoom state can stay at 1.1 if player dies while drifting).
- **Evidence:** `src/scenes/GameScene.js:193`, `src/systems/BossManager.js:177-225`, `src/scenes/GameScenePlayer.js:613-622`.

### Dimension 7: Audio Layering — 2/5
- **Present:**
  - `playSFX(key, volume, priority)` at `src/systems/AudioManager.js:111` with low/normal priority bucket.
  - Deliberate per-weapon volume scaling to avoid fatigue (e.g. main_gun 0.3, rear_guard 0.28 — `AudioManager.js:133,141`).
  - One documented `detune` use for mechanical whirring layer (`AudioManager.js:431`).
  - `VoiceManager` + procedural music exist for layered experience.
- **Missing / Inconsistent:**
  - **No pitch/rate jitter on `playSFX` API** — signature has no `detune` or `rate` param. Bullet hits, enemy deaths, and weapon fire all play identical samples each time → classic machine-gun ear fatigue risk on auto-weapons (main_gun fires continuously).
  - **No ducking** of music/ambient on big events (boss death, player lethal) — the mix stays flat through the most important moments.
  - **No dedicated low-frequency sub-layer** on player death, boss death, or elite explosions — all impact is in the mid band.
  - No per-kill pitch variation that could make 10-kill streaks feel escalating.
- **Evidence:** `src/systems/AudioManager.js:111` (signature lacks detune), `:431` (only `detune` use in repo), `src/scenes/GameScenePlayer.js:626` (`playSFX('boost_sound')` — no variation).

### Dimension 8: UI Feedback — 5/5
- **Present:**
  - `FloatingTextManager` (`src/ui/FloatingTextManager.js`) with 5 damage tiers (white/yellow/orange/red-orange/deep red) by magnitude (L22-29), crit gold punch animation (L147-154), elite gold variant (L155-162), AOE stagger (L210-220), K/M notation for large values (L34-40).
  - Pool of 120 pre-allocated Text objects, graceful overflow discard (L19, 75).
  - Rich `showFloatingText` integration across shield hits, ability unlocks, dodge bursts, rift returns, beacon unlocks, debris pickups, streak break (~20 call sites in `GameScene.js` alone).
  - Dedicated `ComboCounter` system.
  - `XPManager` orbs with physics-based pop.
  - Boss-specific banner text ("CRIT!", "FINAL FORM!", "CORRUPTED SHIELDS CLEARED!") at `AAXBoss.js:602,745,862`.
- **Missing:** (Per skill notes) whether `ComboCounter` punches at milestone streaks (5x/10x/25x) is unverified from this audit — recommend checking `ComboCounter.js` for milestone flares.
- **Evidence:** `src/ui/FloatingTextManager.js:19-230` complete implementation.

### Dimension 9: Weight / Inertia — 3/5
- **Present:**
  - Player acceleration lerp 0.2/frame toward target velocity (`src/scenes/GameScenePlayer.js:521-530`).
  - Soft deceleration: velocity × 0.88 when no input and speed ≥ 10 (L515-519).
  - Rotation tuning: immediate (18 rad/s) for normal flight, heavier (4 rad/s) during drift (`GameScenePlayer.js:598`).
  - FEEL-05 enemy weight multiplier (heavy/boss 0.2× knockback) at `GameSceneCollisions.js:346`.
  - Drift state also uses velocity scaling (0.985) at L503.
- **Missing / Inconsistent:**
  - Hard snap-to-zero at speed < 10 (`setVelocity(0,0)` on L515) — creates a micro-stutter feel at the end of decel. Could be replaced with continued scale-down to 0.
  - No dedicated "heavy weapons slow you down" or "low HP makes ship drift more" — weight is purely from enemy side.
  - `body.setDrag(0)` is called unconditionally on both drift and normal paths (L500, L506) — seems intentional but means all inertia is manual.
- **Evidence:** `src/scenes/GameScenePlayer.js:500-530,598`, `src/scenes/GameSceneCollisions.js:342-347`.

---

## Priority-Ordered Fix List

1. **[P0 — shipping blocker]** **Route all shake calls through `CameraFXManager.shake()` with named presets.** — Dimension 3 — 31 call sites across `AAXBoss*.js`, `Boss.js`, `FiggyKunBoss.js`, `VoidWalkerBoss.js`, `BossManager.js`, `BeaconManager.js`, `CompanionManager.js`, `DistressManager.js`, `WaveManager.js`, `GameScene.js:998/1014`, `SandboxScene.js:531`. Add missing presets: `BOSS_ATTACK_LIGHT` (150,0.008), `BOSS_ATTACK_HEAVY` (400,0.015), `BOSS_ULTIMATE` (600,0.022), `SHIELD_HIT` (180,0.004), `WORLD_EVENT` (300,0.01). Effort: 1-2 days (mechanical refactor + preset tuning).

2. **[P0 — shipping blocker]** **Add pitch/rate jitter to `AudioManager.playSFX`.** — Dimension 7 — `src/systems/AudioManager.js:111`. Extend signature to `playSFX(key, volume, priority, { detuneRange = 0, rateRange = 0 } = {})`. Apply `detune = Phaser.Math.Between(-detuneRange, detuneRange)` at play time. Configure defaults: bullet/hit SFX ±300 cents, death SFX ±200 cents, weapon SFX ±100 cents. Effort: 2-4 hours.

3. **[P1 — polish]** **Add `CRIT` and `ELITE_KILL` hitstop presets.** — Dimension 2 — `CameraFXManager.js:40-45`. `CRIT: 30ms`, `ELITE_KILL: 50ms`. Wire in `GameSceneCollisions.js` crit path (L302-320) and in the kill handler when `enemy.getData('isElite')`. Effort: 1 hour.

4. **[P1 — polish]** **Add low-frequency sub-layer + music ducking on major events.** — Dimension 7 — On boss death, player lethal, and elite-kill, briefly lower music volume 30% for 400ms and play a low-frequency "thump" sample (sine 60Hz with envelope). Integrates with existing `ProceduralMusic`. Effort: 4-6 hours.

5. **[P1 — polish]** **Consolidate FiGGY-KUN defeat into the central routine.** — Dimension 5 — `src/entities/FiggyKunBoss.js:1817` uses raw shake. Replace with `scene.cameraFX.shake(CameraFXManager.SHAKE.BOSS_DEATH)` and dispatch through `Boss.js:2246` pattern (shake+flash+hitStop layered). Effort: 2 hours.

6. **[P1 — polish]** **Add enemy hit scale-punch.** — Dimension 1 — In `handleBulletHitEnemy` alongside the tint flash (near `GameSceneCollisions.js:302-315`), tween `enemy.scaleX/scaleY` briefly to ×1.1 over 60ms and back. Skip for bosses (already heavy via shake). Effort: 1 hour.

7. **[P2 — nice-to-have]** **Add aim-based camera lookahead.** — Dimension 6 — Offset camera follow target toward cursor direction by ~60px with 0.05 lerp. Add to `GameScene.update()` after player input processing. Effort: 2 hours.

8. **[P2 — nice-to-have]** **Add zoom-punch on boss kill / player lethal.** — Dimension 6 — On `BOSS_KILL` and `PLAYER_LETHAL` events, tween camera zoom from current to ×1.03 over 80ms then back to 1.0 over 200ms. Effort: 1 hour.

9. **[P2 — nice-to-have]** **Pool the splash graphic at `GameSceneCollisions.js:364-369`.** — Dimension 4 — Reuse the AoE graphics object instead of per-hit `scene.add.graphics()`. Effort: 2 hours.

10. **[P2 — nice-to-have]** **Replace hard snap-to-zero with continued decel.** — Dimension 9 — `GameScenePlayer.js:515` `if (speed < 10) setVelocity(0,0)` → allow the 0.88 decel to asymptote naturally for 1-2 more frames. Effort: 30 minutes.

11. **[P2 — nice-to-have]** **Add `BOSS_PHASE_CHANGE` and `PLAYER_SHIELD_BREAK` hitstop presets** and wire into AAX/FIGGY phase transitions and `GameScene.js:1000,1018`. Effort: 1 hour.

12. **[P2 — nice-to-have]** **Verify `ComboCounter` milestone flares** at 5/10/25x streaks — if missing, add scale-punch + color shift on those thresholds. Effort: 2 hours to inspect + implement.

13. **[P2 — nice-to-have]** **Add per-weapon muzzle flash audit.** — Dimension 4 — Spot-check each `src/weapons/W*.js` for a dedicated muzzle flash particle. Standardize via a helper `spawnMuzzleFlash(x, y, color)` in `ParticleManager`. Effort: half-day.
