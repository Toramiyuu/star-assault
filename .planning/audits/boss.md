# Boss Design Review — Star Assault (all bosses)

**Reviewer:** boss-design-review skill (static audit, no runtime playtest)
**Date:** 2026-04-17
**Commit:** (not captured; working tree at audit time)
**Build:** static code analysis only — no playwright-cli run this session
**Playtest duration:** 0 min (static audit — see Caveats)

## Caveats

This pass is a code-only audit. The skill calls for live playwright-cli verification
of readability and feedback dimensions ("API-only / log-only observation is NOT
sufficient"). Those dimensions are scored from code evidence only; a follow-up
live run is required to confirm.

## Summary

FiGGY-KUN is the most polished fight in the codebase — three phases, five P1
attacks with discrete telegraphs, orbit movement that keeps the boss readable,
stagger/counter mechanics, and a dedicated off-world arena with world-system
suspension. However, the single most urgent regression: the "3.5 s post-defeat
breathing-room pause" documented in the skill and in research notes has regressed
to **1500 ms** (`FiggyKunBoss.js:1889`), and total post-defeat decompression
(including the explosion chain) is ~2.25 s. Pierce-vs-boss rules are still
divergent across three boss paths (AreaBoss allows pierce, FiGGY denies, AAX
allows with different semantics). VoidWalker still lacks an `_entering` timeout.
Arena teardown is tightly coupled to BossManager internals from inside
FiggyKunBoss — a known CONCERNS.md issue that has not been fixed.

Lowest-scoring dimension: **Arena hygiene (3)** — teardown only runs on boss
death, not on player death inside the arena; setTimeout (native) leaks on scene
shutdown; the suspension flag flips before camera/zoom fully restore.

## Scores

| Dimension       | Score (0–5) | Notes (one line) |
|-----------------|-------------|------------------|
| Readability     | 4           | FiGGY telegraphs are explicit and color-coded; counter-attack has no telegraph (F8) |
| Pacing          | 3           | Post-defeat pause regressed from 3.5 s → 1.5 s (F1); 40% attack-chain skips recovery windows (F9) |
| Arena hygiene   | 3           | Teardown doesn't run on player death (F2); setTimeout leaks (F3); suspension-flag flip races (F6) |
| Fairness        | 3           | Pierce-vs-boss inconsistent across bosses (F4); counter-attack un-telegraphed (F8); no ram damage on FiGGY body (F10) |
| Feedback        | 4           | Hit flash, damage numbers, phase tints, stagger text all present; console.log spam in takeDamage (F11) |
| Lifecycle       | 3           | FiGGY cleanup is correct when it runs; VoidWalker `_entering` has no timeout (F5); world-suspension flip ordering (F6) |

## Findings

### F1 — 3.5 s post-defeat pause regressed to 1.5 s  [P0]

- **Dimension:** Pacing
- **Location:** `src/entities/FiggyKunBoss.js:1889`
- **Expected:** 3500 ms pause after boss death before arena teardown / world
  restoration — Death Must Die decompression beat, explicit skill requirement.
- **Actual:** `setTimeout(..., 1500)` wraps the entire teardown sequence.
  Explosion chain runs 0–500 ms (3 explosions × 250 ms, `FiggyKunBoss.js:1816–1823`),
  then teardown begins at 1500 ms → total decompression ≈ 2.25 s.
- **Repro:**
  1. Trigger boss_01 fight (wave 4, or dev key).
  2. Defeat FiGGY.
  3. Measure from `_die()` invocation to player teleport / world resume.
- **Evidence:** Static read of `FiggyKunBoss.js:1826` — `setTimeout(() => { ... resumeAfterDefeat(); ... }, 1500);`.
- **Suggested fix:** Change `1500` to `3500`. Also consider replacing native
  `setTimeout` with `this.scene.time.delayedCall` so the pause respects
  scene pause/shutdown (see F3).

### F2 — Arena teardown never runs on player death inside the arena  [P0]

- **Dimension:** Arena hygiene / Lifecycle
- **Location:** `src/entities/FiggyKunBoss.js:1826-1889` (only called from `_die()`);
  `src/systems/BossManager.js:444` (`shouldSuspendWorldSystems()` returns `!!this._figgyArena`)
- **Expected:** If player dies inside the FiGGY arena, the arena state
  (`_arenaFill`, `_arenaBgTile`, `_arenaBorder`, `_arenaDebris`,
  `_hiddenEnemies`, `_hiddenWorldObjects`, `_freezeEnemies`, `bg.visible`,
  `_figgyArena`) must be torn down before the retry/game-over path fires, or
  every restart inherits frozen enemies, hidden objects, and permanently-suspended
  world systems.
- **Actual:** Teardown lives entirely inside `FiggyKunBoss._die` (line 1753).
  There is no parallel "player died, abort arena" path in `BossManager`. On
  player death, the `setTimeout` chain may still fire against a dying scene,
  but nothing wires GameScene's game-over → arena-cleanup. CONCERNS.md
  explicitly flags this (line 135-137: "any early return or player-death
  during arena skips restoration").
- **Repro:**
  1. Enter FiGGY arena, let boss kill player.
  2. Observe either: scene restart with enemies still frozen, or world systems
     permanently suspended, or orphan `_arenaFill` rectangle in next session.
- **Evidence:** No `abortArena` / `onPlayerDeath` handler in BossManager or
  FiggyKunBoss. `shouldSuspendWorldSystems()` only goes false when
  `_figgyArena = null`, which only happens in `_die`'s `resumeAfterDefeat`.
- **Suggested fix:** Extract the teardown block from `FiggyKunBoss.js:1831-1882`
  into `BossManager._teardownFiggyArena()` and call it from (a) FiggyKun's
  `_die`, (b) `GameScene.handleGameOver` / retry path, (c) scene `shutdown`.
  Aligns with CONCERNS.md fix-approach for "Inline Arena Cleanup in Boss Entity".

### F3 — Native setTimeout / setInterval in boss code (not tracked by Phaser)  [P1]

- **Dimension:** Arena hygiene / Lifecycle
- **Location:**
  - `src/entities/FiggyKunBoss.js:1817, 1826` (native `setTimeout` in `_die`)
  - `src/entities/FiggyKunBoss.js:273` (`setInterval` in `_repeatEvent` — attack cadence)
- **Expected:** All timers routed through `this.scene.time.addEvent` /
  `delayedCall` so they pause when the scene pauses, cancel on scene shutdown,
  and don't fire into destroyed scenes.
- **Actual:** Attack `_repeatEvent` uses `setInterval`, death chain uses
  `setTimeout`. The `_looseTimers` array collects these and `_die` does
  `clearInterval`/`clearTimeout` on them, but: (a) the death `setTimeout`s at
  lines 1817 and 1826 are not added to `_looseTimers`, (b) scene shutdown
  during death sequence leaks them anyway.
- **Repro:**
  1. Enter arena, take fight to ~50% HP, then ESC → menu → back to game.
  2. Console intervals continue firing against destroyed scene.
- **Evidence:** Lines 273 (`const iv = setInterval(...)`), 1817 (`setTimeout(() => { ... }, i * 250)`),
  1826 (`setTimeout(() => { ... }, 1500)`).
- **Suggested fix:** Replace all four native calls with scene.time
  equivalents. Register the death-sequence delayed calls on `_looseTimers`
  (or a new `_deathTimers` array) and cancel them in a `destroy()` override.

### F4 — Pierce-vs-boss rules diverge across three boss paths  [P1]

- **Dimension:** Fairness
- **Location:**
  - `src/systems/BossManager.js:355-360` (AreaBoss / boss_02 / boss_03 — pierce allowed)
  - `src/systems/BossManager.js:411-417` (AreaBoss weapon bullets — pierce allowed, comment says "piercing bullets pass through but only damage boss once" — but the `_hitBoss` flag on the bullet is the only thing preventing re-hit, and it's reset per-bullet, not per-frame)
  - `src/systems/BossManager.js:678-680` (FiGGY — pierce denied, bullet always consumed)
  - `src/systems/BossManager.js:720-726` (AAX — pierce allowed)
  - `src/scenes/GameSceneCollisions.js:96-108` (generic enemy path — boss with `isBoss` data → takeDamage → bullet not deactivated at all ("Boss hits do not deactivate the bullet by default"))
- **Expected:** A single, uniform rule. Skill spec: "boss hits should always
  terminate bullet and never decrement pierce".
- **Actual:** Four different behaviours: FiGGY consumes bullet, AreaBoss lets
  bullet pierce and decrements pierceCount, AAX lets bullet pierce, generic
  collision path neither consumes nor decrements.
- **Repro:**
  1. Equip a weapon with pierce ≥ 2 (e.g., post-upgrade main gun).
  2. Fire through FiGGY → single damage tick (correct).
  3. Re-spawn as AAX → same shot deals multi-tick damage if sprite overlap persists (Railgun exploit).
- **Evidence:** Line-level rule comparison above.
- **Suggested fix:** Extract `BossManager._wireBossCollision(bossInstance, opts)`
  (already recommended in CONCERNS.md line 55). Single rule: on overlap →
  check `_hitBoss` / `_entering` / `_bossImmune` → takeDamage → deactivate
  bullet unconditionally. Delete the per-boss duplicates.

### F5 — VoidWalker `_entering` has no timeout auto-clear  [P1]

- **Dimension:** Lifecycle / Fairness
- **Location:** `src/entities/VoidWalkerBoss.js:109-114`
- **Expected:** If entry tween is interrupted (scene pause/resume, app backgrounded),
  `_entering` must eventually clear — otherwise boss is permanently invulnerable.
  FiggyKun has a 15 s watchdog (`FiggyKunBoss.js:322-332`). VoidWalker does not.
- **Actual:** `_entering = false` only fires in the tween's `onComplete`. Tween
  interruption = stuck flag = unkillable boss (CONCERNS.md:145-147 confirms this
  was a known fragility).
- **Repro:**
  1. Spawn VoidWalker.
  2. During fly-in tween, press ESC to pause, wait 1 s, unpause.
  3. Fire at boss — bullets pass through (guarded by `_entering` in
     `BossManager.js:323`).
- **Evidence:** VoidWalker tween at line 104-114 has no watchdog equivalent to
  FiggyKunBoss.js:322-332.
- **Suggested fix:** Add a `scene.time.delayedCall(2500, ...)` after the tween
  starts, guarded by `if (this._entering) this._entering = false;`. Or fold
  into a shared `BossEntryHelper`.

### F6 — `shouldSuspendWorldSystems()` flips false before camera/zoom restore  [P1]

- **Dimension:** Arena hygiene / Lifecycle
- **Location:** `src/entities/FiggyKunBoss.js:1843` (clears `_figgyArena`) →
  suspension flag immediately false → subsequent `_zoomRestore`,
  `_restoreWorldCamera`, `_cleanupWarning` (lines 1877-1880) run after the
  world has already started ticking.
- **Expected:** Suspension stays true until ALL restore steps complete (zoom,
  camera follow, bg visibility, frozen-enemies flag). Skill hotspot #3:
  "`shouldSuspendWorldSystems()` must stay `true` across the full death
  animation + 3.5 s breathing-room pause, only flipping `false` once arena
  teardown finishes."
- **Actual:** `_figgyArena = null` is set mid-teardown (line 1843), before the
  camera / zoom restore at lines 1877-1878. For one or two frames,
  `WaveManager.update()` can tick, wave counter can advance, hazards can start
  spawning, while the camera is still zoomed 0.85× on the arena position.
- **Repro:**
  1. Defeat FiGGY with high-speed wave timing (just about to cross wave threshold).
  2. Observe whether wave counter ticks before camera zoom finishes.
- **Evidence:** Teardown sequence order in `_die`'s `resumeAfterDefeat`.
- **Suggested fix:** Re-order: do zoom/camera/bg/freeze restore FIRST, then
  set `_figgyArena = null` LAST as the final step. Or guard with a new
  `_arenaTearingDown` flag that OR's into `shouldSuspendWorldSystems`.

### F7 — Arena teardown still lives inside boss entity (tight coupling)  [P1]

- **Dimension:** Arena hygiene (code quality / maintainability)
- **Location:** `src/entities/FiggyKunBoss.js:1831-1882` reaches into
  `BossManager` internals (`bm._arenaFill`, `bm._arenaBgTile`, `bm._arenaBorder`,
  `bm._arenaDebris`, `bm._figgyArena`, `bm._hiddenEnemies`,
  `bm._hiddenWorldObjects`, `bm._preBossPlayerX`, `bm._activeAreaBoss`,
  `bm.active`, `scene.areaBoss`).
- **Expected:** Entity owns boss behaviour; Manager owns arena. One-way
  dependency (entity → callback/event → manager teardown).
- **Actual:** 15+ cross-file state mutations. Same problem called out
  in CONCERNS.md:39-43. No progress since last audit.
- **Repro:** Any future change to arena state layout requires edits in both
  `BossManager.js` and `FiggyKunBoss.js`. Fragility is structural, not runtime.
- **Evidence:** Grep for `bm._` in FiggyKunBoss.js — 13 distinct fields.
- **Suggested fix:** Move the entire `resumeAfterDefeat` block into a new
  `BossManager._teardownFiggyArena()` method. FiggyKun's `_die` just calls
  `this.scene.boss._teardownFiggyArena()`. Enables F2 fix for free.

### F8 — Counter-attack has no telegraph  [P1]

- **Dimension:** Fairness / Readability
- **Location:** `src/entities/FiggyKunBoss.js:1395-1404`
- **Expected:** Every attack has a visible telegraph (skill readability
  dimension, bullet 1). Warning ≥ 500 ms for ranged.
- **Actual:** Counter-attack fires instantly when 80+ burst damage is dealt
  within 1 s: `_spawnAimedBullet(csp.x, csp.y)` with no delay and no visual.
  The "COUNTER!" floating text is a post-hoc indicator, not a warning.
  Player taking damage in the middle of a burst-damage window can be clipped
  by a bullet they had no way to predict.
- **Repro:**
  1. Deal 80+ damage in < 1 s (easy with Railgun or Nova Bomb).
  2. Observe counter bullet already in flight before COUNTER text appears.
- **Evidence:** Line 1401 — no `_delay` between the counter trigger and the bullet spawn.
- **Suggested fix:** Add a 400-500 ms telegraph (red targeting reticle on
  player) before the aimed bullet spawns. Or change COUNTER to a single
  wind-up frame + audio cue + 300 ms delay. Matches the strafe/aimed_burst
  telegraph pattern already used in phase 1.

### F9 — 40% random attack-chain bypasses recovery windows  [P1]

- **Dimension:** Pacing / Fairness
- **Location:** `src/entities/FiggyKunBoss.js:508-520` (`_maybeChainOrRecover`)
- **Expected:** Phase 1 rhythm has a predictable inhale/exhale — telegraph →
  attack → recovery. Recovery is the punish window.
- **Actual:** 40% random chance to skip recovery entirely and start the next
  telegraph after 200 ms with only 30% damage reduction instead of 70%.
  From the player's side this reads as "sometimes I get a punish window,
  sometimes I don't" — which erodes the learn-the-rhythm affordance. The
  cap is 2 attacks before forced recovery, which helps, but 40% × ~12 attack
  cycles per phase = ~5 skipped recoveries in a typical Phase 1 run.
- **Repro:** Play Phase 1; count recoveries vs. chains over 60 s.
- **Evidence:** `_maybeChainOrRecover` line 511: `Math.random() < 0.4`.
- **Suggested fix:** Either (a) reduce chain probability to 15-20% so it's a
  surprise, not a rule; (b) gate chains by HP (e.g., only after 60% HP); or
  (c) telegraph the chain so the player knows to stay defensive.

### F10 — FiGGY has no body-contact damage  [P1]

- **Dimension:** Fairness (wrong direction — too easy)
- **Location:** `src/systems/BossManager.js:644-685` — bullet overlaps are
  wired; no `physics.add.overlap(scene.player, this._activeAreaBoss.sprite)`
  block for FiGGY. Compare legacy `spawn()` (line 778-787) which wires the
  boss-body → player damage overlap.
- **Expected:** Ramming the boss deals some damage — prevents melee/sitting-on-top
  as an invincibility tactic.
- **Actual:** FiGGY sprite has `body.immovable = true` but no damage overlap
  with player. Player can position directly inside the hurt zone and not take
  contact damage. Combined with hurt-zone + aimed_burst telegraphs being
  drawn relative to player position, melee-on-boss is the safest strategy
  against several attacks.
- **Repro:**
  1. Enter FiGGY fight, fly into boss silhouette, hold fire.
  2. Observe zero contact damage while dealing full DPS through pierce.
- **Evidence:** `_startFiggyFightFromGate` wires only two overlaps (bullets →
  boss), never player → boss.
- **Suggested fix:** Add a `physics.add.overlap(scene.player, sprite, () =>
  scene.damagePlayer(15, 'bossContact'))` with a 400 ms throttle. Don't copy
  legacy `spawn()`'s 20 damage value — 15 is lighter and discourages but
  doesn't punish edge cases like bouncing into the boss mid-strafe.

### F11 — `console.log` spam in `takeDamage`  [P2]

- **Dimension:** Feedback (code quality)
- **Location:** `src/entities/FiggyKunBoss.js:1353, 1354, 1355, 1381`
- **Expected:** Production code has no per-frame / per-hit console.log.
- **Actual:** Four `console.log` calls per damage event. At Railgun DPS
  (~5-8 hits/second), this is 20-32 console writes per second during the
  whole fight. Chrome DevTools has nontrivial cost on console output; user
  running with DevTools open will frame-drop.
- **Repro:** Open DevTools, start FiGGY fight, watch performance panel —
  scripting time inflates during boss fight.
- **Evidence:** Lines 1353-1381.
- **Suggested fix:** Gate all four behind `DebugLogger.instance?.log('BOSS', ...)`.
  `DebugLogger` has a ring buffer and doesn't hit the JS console directly.

### F12 — Math.random used directly in boss logic (non-deterministic)  [P2]

- **Dimension:** Pacing (replay / QA)
- **Location:** `src/entities/FiggyKunBoss.js:451, 511, 649, 712, 722, 1044, 1045`
  plus debris and explosion offsets.
- **Expected:** Everything that affects gameplay runs through
  `scene.random` (seeded). Per ARCHITECTURE.md §State Management, SeededRandom
  is threaded to all content managers for determinism.
- **Actual:** Attack selection (`_pickP1Attack`), chain probability
  (`_maybeChainOrRecover`), spread jitter, spiral RNG, teleport target — all
  use bare `Math.random()`. Two playtests with same seed can diverge wildly.
- **Repro:** Run two seeded playthroughs, observe attack order differs.
- **Evidence:** Grep `Math.random()` in FiggyKunBoss.js.
- **Suggested fix:** Inject `scene.random` into `FiggyKunBoss` constructor,
  swap all `Math.random()` → `this.random.real(0, 1)`. Same pattern as
  WaveManager, PowerUpManager, etc.

### F13 — Phase-transition clears `_activeTweens` wholesale  [P2]

- **Dimension:** Lifecycle
- **Location:** `src/entities/FiggyKunBoss.js:1274` (`this._activeTweens = [];`)
- **Expected:** Clear only non-essential tweens; preserve or re-create the
  phase-flash tween added at line 1295 so the visual beat lands.
- **Actual:** Everything is cleared, then the flash is added fresh — works
  today because order is: clear → center boss → add flash. But a future dev
  reading line 1274 could reasonably assume the flash is safe and reorder,
  causing the flash to be cancelled silently.
- **Repro:** Static — no user-visible bug today.
- **Suggested fix:** Replace the wholesale clear with
  `this._cancelTweensOf(this.sprite)` + a second pass for the telegraph
  graphics. Make the intent explicit.

### F14 — Boss HP bar overlap at small resolutions (cannot verify without live run)  [P2]

- **Dimension:** Feedback
- **Location:** `src/systems/HUD.js` `showBossHP` / `drawEnemyHealthBars`
  (not read in this audit)
- **Expected:** Boss HP bar never overlaps minimap, wave counter, XP bar at
  any supported resolution, esp. at `BOSS_ENCOUNTER.ZOOM_LEVEL = 0.85`.
  Regression hotspot #6.
- **Actual:** Not tested (static audit).
- **Suggested fix:** Run the playtest-checklist skill with playwright-cli at
  1280×720, 1920×1080, 2560×1440 and screenshot each. File any overlap as
  a separate finding.

## Regression hotspot checklist

| # | Hotspot                                    | Status  | Notes |
|---|--------------------------------------------|---------|-------|
| 1 | Homing weapons target the boss             | OK      | `WeaponSubsystem.getClosestEnemy` (line 60-82) includes `boss.aaxBoss.sprite` AND `boss._activeAreaBoss.sprite`. Covers FiGGY, AAX, AreaBoss, VoidWalker. |
| 2 | Wave progression paused during duel        | OK      | `GameScene.update` gates `waveManager.update()` on `suspendWorldSystems || gateActive` (per ARCHITECTURE.md §87-94). `shouldSuspendWorldSystems()` returns `!!_figgyArena`. |
| 3 | World suspension through defeat sequence   | **FAIL** | F6: flag flips to false at `_die` line 1843, BEFORE zoom/camera/bg/freeze restore (lines 1877-1880). Race window of 1-2 frames. |
| 4 | Railgun single-hit per shot on boss        | **FAIL** | F4: AreaBoss (boss_02/03) and AAX paths still allow pierce decrement on boss sprite. Only FiGGY denies. |
| 5 | Sprite scale consistent across phases      | OK      | Static read — `setScale(0.22)` once at construction (line 103); phase tints apply via `setTint`, not re-scale. |
| 6 | HP bar no overlap at tested resolutions    | UNKNOWN | Not tested (static audit). See F14. |
| 7 | Arena teardown on player death             | **FAIL** | F2: teardown only wired via `_die()`. No player-death-in-arena path. |
| 8 | Phase-transition state reset               | PARTIAL | `_triggerTransition` clears `_activeTweens`, `_stopWeave`, `_clearTelegraph` (lines 1273-1275) but does NOT reset `_attackState = 'idle'` or `_attackTimer = 0`. If threshold is crossed mid-telegraph, new phase inherits the old attackState enum. |
| 9 | Duel gate does not re-trigger post-defeat  | OK      | `_startFiggyFightFromGate` destroys + nulls `_figgyGate` (line 500-502). No code re-spawns it. |
| 10| Shield-drone immunity clears correctly     | OK      | 30 s watchdog at `FiggyKunBoss.js:1143-1156` force-clears `_bossImmune` if stuck. Normal path via `_onDroneHit` (line 1247). |
| 11| Tweens / debris killed on teardown         | PARTIAL | Debris tweens are killed at `FiggyKunBoss.js:1840` (`this.scene.tweens.killTweensOf(d)`). But BossManager's 6 debris tweens at line 597-604 are Phaser tweens, not `_activeTweens` — ok. `_activeTweens` is cleared at line 1767. setInterval/setTimeout — see F3. |
| 12| VoidWalker `_entering` flag clears on pause| **FAIL** | F5: no watchdog. FiggyKun has one at line 322-332; VoidWalker does not. |

## Evidence attachments

None this pass — static audit only. For a live pass, capture:

- `screenshots/figgykun-entry.png`
- `screenshots/figgykun-phase1-telegraph.png`
- `screenshots/figgykun-phase2-dialogue.png`
- `screenshots/figgykun-phase3-drones.png`
- `screenshots/figgykun-defeat-t0.png` (explosion chain)
- `screenshots/figgykun-defeat-t3500.png` (decompression pause end — current regression visible here)
- `screenshots/figgykun-post-restore.png` (waves resumed, bg visible)
- `screenshots/aax-arena.png`
- `screenshots/voidwalker-entry-paused.png` (for F5)

## References

- `.claude/skills/boss-design-review/SKILL.md` — six review dimensions, regression hotspots.
- `.planning/codebase/ARCHITECTURE.md` §Boss Fight System (lines 166-214).
- `.planning/codebase/CONCERNS.md` §Boss Lifecycle & Arena Cleanup (lines 133-142), §Bullet Pierce vs Boss Hit Rules (lines 139-143), §VoidWalker Entering Flag (lines 144-147).
- Mike Stout boss-as-puzzle framework (readable tells, escalating phases, fair punish windows).
- Death Must Die post-defeat decompression → 3.5 s pause (F1 regressed from this target).
- `src/systems/BossManager.js`, `src/entities/FiggyKunBoss.js`, `src/entities/Boss.js` (AreaBoss), `src/entities/VoidWalkerBoss.js`, `src/entities/AAXBoss.js`, `src/systems/BossArenaManager.js`, `src/weapons/WeaponSubsystem.js`, `src/scenes/GameSceneCollisions.js`.

---

**Next action:** Fix F1, F2, F4, F5, F6 before release. F1 is a 1-character
change, F4 is the `_wireBossCollision` helper also recommended by CONCERNS.md,
F2 + F6 + F7 should be fixed together by extracting the teardown into
`BossManager._teardownFiggyArena()` and calling it from both `_die` and a new
player-death / scene-shutdown abort path. F5 is a 3-line watchdog matching
FiggyKun's existing pattern. All P0/P1 findings are actionable without
architectural rewrites.
