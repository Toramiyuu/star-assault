---
name: boss-design-review
description: Audit boss fight design in Star Assault (Phaser 3 top-down bullet-hell). Use when the user asks for a boss review, boss design audit, phase pacing check, telegraph/warning-time review, arena hygiene check, bullet-hell readability pass, or post-regression verification on FiGGY-Kun / AAX / AreaBoss / VoidWalker. Triggers include phrases like "review the boss fight", "boss design", "check telegraphs", "arena cleanup", "phase pacing", "is the boss fair", "FiGGY review", "post-defeat sequence", or "boss HP bar". Produces a scored markdown report with P0/P1/P2 findings and reproduction steps tied to the actual codebase (BossManager, FiggyKunBoss, Boss.js AreaBoss, BossArenaManager).
---

# Boss Design Review — Star Assault

Structured, codebase-specific audit of boss encounters. Grounded in the actual `src/systems/BossManager.js`, `src/entities/FiggyKunBoss.js`, `src/entities/Boss.js` (AreaBoss), `src/entities/AAXBoss.js`, `src/entities/VoidWalkerBoss.js`, and `src/systems/BossArenaManager.js`. Do not produce generic "make telegraphs clearer" advice — every finding must cite a file and line or a reproducible in-game behavior.

Prior research context (already stored in memory, referenced when framing findings):

- **Mike Stout's boss design framework** — boss as a puzzle with readable tells, escalating phases, fair punish windows.
- **Death Must Die boss research** — dense bullet-hell with breathing-room beats, tight arena, post-defeat decompression. FiGGY-Kun's 3.5 s post-defeat pause is a direct application.

## When to use

Invoke this skill whenever the user:

- Asks for a boss fight review, boss audit, boss polish pass, or "is the boss good?".
- Reports a suspected regression in FiGGY-Kun, AAX, AreaBoss (boss_02 / boss_03), or VoidWalker.
- Changes boss phase logic, attack telegraphs, orbit movement, arena setup or teardown, HP bar, camera, or world suspension.
- Requests a bullet-hell readability / fairness check.

Do NOT invoke for: new enemy types (use wave balance), weapon balance (use balance audit), non-boss VFX juice (use juice review).

## Six review dimensions

Score each dimension 0–5 (0 = broken, 3 = acceptable, 5 = excellent). Every non-5 score requires a concrete finding.

### 1. Readability (telegraphs, warning times, attack signposting)

Does the player know what's about to happen, from where, and when?

- Every attack has a visible telegraph (`_telegraphGfx`, `_telegraphType`, `_drawXTelegraph()` in `FiggyKunBoss.js`).
- Warning time is long enough for reasonable reaction (target >= 500 ms for ranged, >= 800 ms for dive/strafe).
- Telegraph color, shape, and position unambiguously signal the danger zone (check `_drawSpreadTelegraph`, `_drawStrafeTelegraph`, `_drawAimedBurstTelegraph`, `_drawDiveBombTelegraph`).
- Telegraph disappears cleanly when attack fires — no lingering ghost graphics.
- On phase transition, new attacks get introduced one at a time, not dumped all at once.

### 2. Pacing (phase transitions, DPS checks, breathing room)

Does the fight have rhythm or is it wall-to-wall bullets?

- Phase HP thresholds actually produce distinct feel (FiGGY: 1400→900, 900→400, 400→0 in `_updatePhase1/2/3`).
- Attack cadence within a phase has inhale/exhale beats (idle → telegraph → attacking → recovery in `_attackState`).
- Phase transitions include a brief invulnerable pause or signature move (`_playCutscene`, phase intro).
- **3.5 s post-defeat breathing-room pause** is intact before victory/rewards fire (search for timers near boss defeat in `BossManager` defeat handlers and `FiggyKunBoss` teardown around lines 1820–1889).
- No infinite stall states: if player hides, boss closes distance or commits after a bounded time.
- DPS check: at expected player DPS for the unlock stage, phase transitions occur every ~20–40 s. Too fast = phases feel skipped; too slow = attrition.

### 3. Arena hygiene (isolation, cleanup, restoration)

Is the fight sandboxed from world systems, and does the world come back whole afterward?

- FiGGY: `BossManager.shouldSuspendWorldSystems()` returns `true` for the full fight duration; `GameScene.update()` gates every world manager on it (waves, hazards, rifts, totems, shrines, beacons, blackbox, spaceStructures).
- `_hiddenEnemies` and `_hiddenWorldObjects` are populated on arena entry (`_startFiggyFightFromGate`, ~line 448–688) and fully restored on teardown (`FiggyKunBoss.js:1820–1889`).
- `_arenaFill`, `_arenaBgTile`, `_arenaBorder`, `_arenaDebris` all destroyed on defeat — no orphan graphics, no leftover tweens (see BossManager.js:582–605 for tween-per-debris pattern).
- `scene.bg.setVisible(true)` restored, `scene._freezeEnemies = false`, `controlsLocked = false`, camera `startFollow(player, true, 0.08, 0.08)` re-enabled, zoom restored (`_zoomRestore`).
- `_preBossPlayerX/Y` used to return player to pre-fight world position, not stranded at arena coords.
- AAX / AreaBoss / VoidWalker: `BossArenaManager.dissolve()` called, perimeter mines cleaned, glow walls removed.
- Arena boundary visualization (blue rect + L-corners) present during fight, destroyed cleanly after.
- Arena soft-push + hard-clamp enforces `_figgyArena.halfW/halfH` each frame — player cannot slip outside on collision edge cases.

### 4. Fairness (no unavoidable damage, escape routes, hitbox accuracy)

Can a skilled player take zero damage?

- Every attack has at least one dodge option from any reasonable starting position inside the arena.
- Bullet spawn positions are on the boss silhouette, not on top of the player.
- Player hitbox matches sprite silhouette — no "phantom" hits from overly generous bullet radii.
- Boss hurt-zone union (core + 2 wings + lower hull, 4 overlapping circles in FiGGY `isPointInsideHurtZone`) is visually obvious and not smaller than the sprite suggests.
- Orbit movement (600–800 px radius, `_orbitRadius=800`, `_orbitSpeed=0.25 rad/s`) keeps the boss in view — boss never circles off-camera where its attacks originate unseen.
- No instant-kill moves without telegraph.
- Arena boundary damage (`damagePlayer('arena_boundary')` in `BossArenaManager`, throttled by `BOSS_ARENA.DAMAGE_COOLDOWN`) only triggers when player is clearly outside, not on the edge.

### 5. Feedback (hit flash, damage numbers, HP bar clarity)

Does every action the player takes produce a legible reaction?

- Hit flash on boss sprite on each damage tick (white/red tint, ~80–120 ms).
- Damage numbers (`FloatingTextManager`) appear at the impact point, not the boss center.
- Boss HP bar pinned to top of viewport — does not overlap the minimap, wave counter, or XP bar at any resolution (check `HUD.js` layout and regression notes on camera/HP bar overlap).
- HP bar segments match phase thresholds visually (tick marks or color change at 1400→900 and 900→400 for FiGGY).
- Phase transitions have a clear audio-visual signature (camera shake, scream, flash, `NarrativeManager.onBossIntro` or phase equivalent).
- Death sequence is unambiguous — explosion chain, slow-mo hit, or scripted `_playCutscene` — before rewards drop.
- Player-directed attack aiming: boss telegraphs point toward the player's position at telegraph-start time, not continuously — otherwise strafe/aimed_burst feel un-dodgeable.

### 6. Lifecycle (entry, defeat sequence, post-defeat restoration)

Does the fight start, end, and return cleanly — every time?

- Entry: duel gate spawn (`_spawnFiggyGate`) → proximity check → white flash → teleport → arena build → boss fly-in → `_playCutscene('intro')` → phase 1 start. No step skippable.
- During fight: `cutscenePlaying` gate correctly zeroes player velocity and skips weapon fire in `GameScene.update()`.
- On defeat: boss death animation plays with world still suspended; 3.5 s breathing-room pause; then arena teardown; then world restore.
- `shouldSuspendWorldSystems()` MUST remain `true` through the entire defeat sequence — if it flips early, wave spawning, hazards, or rifts resume mid-cutscene.
- After teardown: player position, camera, bg, frozen-enemies flag, hidden world objects all restored BEFORE `triggerVictory()` / reward drop.
- Wave progression is gated: `WaveManager.update()` skipped while `suspendWorldSystems || gateActive`. Wave timer does not tick during duel gate approach or arena fight.
- AAX / AreaBoss defeat path: `bossArena.dissolve()`, `_zoomRestore()`, `_restoreWorldCamera()`, then `narrative.onAAXDefeat()` → `triggerVictory()` — in that order, no race.
- Homing weapons (`W06_TrackerBolts`, `SeekerDrone`) actually acquire the boss as a target — boss is registered in whatever target list homing weapons scan.

## Files to inspect

Exact paths in this codebase. Read these before forming findings.

**Boss dispatcher and arena orchestration:**
- `src/systems/BossManager.js` (1054 lines) — spawn dispatch, four boss paths, FiGGY arena setup at `_startFiggyFightFromGate` (~448–688), world suspension switch `shouldSuspendWorldSystems()`, defeat handlers `onAAXBossDefeated` (~828–852), legacy `defeat()` (~987–1040), arena tween-per-debris (~582–605), collision overlap blocks (VoidWalker 318–336, AreaBoss 376–422, FiggyKun 644–685).
- `src/systems/BossArenaManager.js` (204 lines) — on-world arena for AAX / boss_02 / boss_03; `activate()`, `dissolve()`, perimeter mines, boundary damage.
- `src/systems/ArenaManager.js` — possibly dead or partially overlapping (see CONCERNS.md "Arena/Boss System Class Proliferation"). Verify before adding findings.

**Boss entities:**
- `src/entities/FiggyKunBoss.js` (1891 lines) — 3 phases (`_updatePhase1/2/3`), orbit system (`_orbitActive`, `_orbitAngle`, `_orbitRadius=800`, `_orbitSpeed=0.25`), telegraph state machine (`_attackState`, `_telegraphType`), hurt zone union (`isPointInsideHurtZone`), manual tween system (`_manualTween`, `_activeTweens`, `_updateTweens`), arena teardown (~1820–1889, tightly coupled to BossManager internals).
- `src/entities/Boss.js` (2395 lines) — `AreaBoss` for boss_02/boss_03, mixes movement + attack choreography + dialogue + sweep visuals. Check phase HP thresholds near line 292.
- `src/entities/AAXBoss.js` + `AAXBossAttacks.js` + `AAXBossEffects.js` + `AAXBossHornMode.js` + `AAXBossHUD.js` — good refactor model; use as reference for splitting FiggyKun.
- `src/entities/VoidWalkerBoss.js` — in-world rift encounter, viewport overlay.

**Supporting systems:**
- `src/scenes/GameScene.js` — `update()` loop with `suspendWorldSystems` gating (~per-frame section described in ARCHITECTURE.md lines 87–102).
- `src/scenes/GameSceneCollisions.js:91–113` — bullet pierce vs boss hit rules (divergent across bosses; see CONCERNS.md).
- `src/systems/HUD.js` — boss HP bar rendering; `drawEnemyHealthBars`, `hud.updateTimer/Kills`.
- `src/systems/WaveManager.js` — confirm `update()` skipped during fight via `suspendWorldSystems`.
- `src/narrative/NarrativeManager.js` — `onBossIntro`, `onAAXDefeat`, cutscene triggers.
- `src/config/constants.js` — `BOSS_ENCOUNTER.ZOOM_LEVEL` (0.85), `BOSS_ARENA.MINE_COUNT`, `BOSS_ARENA.DAMAGE_COOLDOWN`.

## Audit procedure

Run in order. Do not skip dimensions.

### Step 1 — Establish baseline by reading code

1. Read `src/entities/FiggyKunBoss.js` phase functions (`_updatePhase1`, `_updatePhase2`, `_updatePhase3`) and the telegraph dispatch (lines ~470–495).
2. Read `BossManager._startFiggyFightFromGate` and arena teardown at the top of `FiggyKunBoss.js:1820–1889`.
3. Read `BossArenaManager.activate/dissolve`.
4. Read `GameScene.update()` world-suspension gating block.
5. Note the HP thresholds, telegraph durations, orbit params. These are the ground truth for any "is this value right?" finding.

### Step 2 — Run the game and play each boss

Build and open with playwright-cli (session-isolated). For each boss:

1. Trigger the boss (dev tools / wave skip / direct spawn hook).
2. Screenshot arena on entry, mid-fight during each phase, at the defeat moment, and 5 s after victory.
3. Verify the six dimensions from these screenshots and live observation. API-only / log-only observation is NOT sufficient for readability and feedback dimensions.
4. For FiGGY specifically, test: approach gate, enter arena, observe 3-phase progression, die once and restart to confirm cleanup path works on player death too, defeat and confirm world restores (waves resume, bg visible, freeze cleared, camera follows again).

### Step 3 — Per-dimension checks

For each dimension:

- Run through its bullet points against the live fight.
- For every failing point, capture: file + line, screenshot if visual, expected vs actual.
- Score 0–5.

### Step 4 — Regression sweep

Walk the "Known regression hotspots" list below. Each hotspot = one explicit yes/no check with repro steps.

### Step 5 — Write the report

Use the output format below.

## Known regression hotspots

These have broken at least once before. Explicitly re-verify every audit.

1. **Homing weapons missing the boss.** Bosses are not standard enemies. Confirm `W06_TrackerBolts`, `SeekerDrone`, and any other homing logic treat `scene.boss` / active boss instance as a valid target. Repro: equip tracker bolts, fire near boss, expect bullets to curve toward it.
2. **Wave progression during boss duel.** `WaveManager.update()` must be skipped while `suspendWorldSystems || gateActive`. Repro: approach FiGGY gate, idle; confirm wave counter and wave timer do not tick.
3. **World suspension during defeat sequence.** `shouldSuspendWorldSystems()` must stay `true` across the full death animation + 3.5 s breathing-room pause, only flipping `false` once arena teardown finishes. Repro: defeat FiGGY, watch for wave spawns or hazards appearing during the death cutscene.
4. **Railgun multi-hit exploit.** `W10_Railgun` vs boss: should deal damage at most once per shot regardless of sprite overlap duration. Check `_hitBoss` flag and pierce rules (GameSceneCollisions.js:91–113; BossManager.js:355 AreaBoss allows pierce, 678 FiggyKun denies — unify). Repro: fire railgun through boss from close range, assert single damage tick.
5. **Sprite scale issues.** Boss sprite scale sometimes drifts (texture atlas swap, phase transition tween reset). Verify `setScale` at spawn matches expected silhouette size in all three phases.
6. **Camera / HP bar overlap.** At different resolutions and zoom levels (0.85× boss zoom + viewport resize), confirm the boss HP bar at top of viewport does not clip, overlap minimap, or slide off-screen.
7. **Arena teardown on player death.** If player dies inside the arena, confirm `_hiddenEnemies` and `_hiddenWorldObjects` still restore on scene restart. Early returns in `FiggyKunBoss.js:1820–1889` historically skip restoration.
8. **Phase-transition attack spam.** At phase threshold crossings (1400→900, 900→400), confirm the `_attackState` is forced to `idle` and the telegraph graphics are destroyed, so the new phase does not inherit a mid-telegraph state.
9. **Duel gate re-trigger.** After FiGGY is defeated, the gate sprite must not reappear or be re-enterable. Confirm `_figgyGate` is nulled and no proximity check fires.
10. **Boss immunity in shield-drone phase (Anxiety Mode).** Phase 3 spawns two shield drones that grant `_bossImmune`. Confirm flag clears when both drones die and does not persist if one is killed off-screen or despawned.
11. **Tween leaks.** `_activeTweens` and debris tweens (BossManager.js:582–605) must be killed on arena teardown. Repro: repeat boss fight via dev tools; profile tween count — should return to baseline after defeat.
12. **VoidWalker `_entering` flag stuck.** If rift entrance animation is interrupted (pause/resume), `_entering` can stay true and boss becomes unkillable (BossManager.js:323, 345). Verify pause during VoidWalker entry, then resume, then damage.

## Output format

Produce a single markdown report named `boss-design-review-<boss-key>-<YYYYMMDD>.md`. Use exactly these sections.

```markdown
# Boss Design Review — <Boss Name> (<boss_key>)

**Reviewer:** <session>
**Date:** <YYYY-MM-DD>
**Commit:** <git short sha>
**Build:** <local / CI>
**Playtest duration:** <min>

## Summary

<2–4 sentence verdict. Cite the lowest-scoring dimension and the single most urgent finding.>

## Scores

| Dimension       | Score (0–5) | Notes (one line) |
|-----------------|-------------|------------------|
| Readability     |             |                  |
| Pacing          |             |                  |
| Arena hygiene   |             |                  |
| Fairness        |             |                  |
| Feedback        |             |                  |
| Lifecycle       |             |                  |

## Findings

For each finding:

### F<N> — <short title>  [P0 | P1 | P2]

- **Dimension:** <one of the six>
- **Location:** `src/<path>:<line>` (or `runtime: <observed behavior>`)
- **Expected:** <what should happen>
- **Actual:** <what does happen>
- **Repro:**
  1. …
  2. …
- **Evidence:** <screenshot filename or log excerpt>
- **Suggested fix:** <one-paragraph plan, referencing the right file>

Priority rubric:
- **P0** — fight is broken, unwinnable, softlocks, or corrupts world state on teardown.
- **P1** — damages fairness or readability; experienced player can still clear but new player cannot.
- **P2** — polish, nice-to-have, minor telegraph / feedback gap.

## Regression hotspot checklist

| # | Hotspot                                   | Status  | Notes |
|---|-------------------------------------------|---------|-------|
| 1 | Homing weapons target the boss            | OK/FAIL |       |
| 2 | Wave progression paused during duel        | OK/FAIL |       |
| 3 | World suspension through defeat sequence   | OK/FAIL |       |
| 4 | Railgun single-hit per shot on boss        | OK/FAIL |       |
| 5 | Sprite scale consistent across phases      | OK/FAIL |       |
| 6 | HP bar no overlap at tested resolutions    | OK/FAIL |       |
| 7 | Arena teardown on player death             | OK/FAIL |       |
| 8 | Phase-transition state reset               | OK/FAIL |       |
| 9 | Duel gate does not re-trigger post-defeat  | OK/FAIL |       |
| 10| Shield-drone immunity clears correctly     | OK/FAIL |       |
| 11| Tweens / debris killed on teardown         | OK/FAIL |       |
| 12| VoidWalker `_entering` flag clears on pause| OK/FAIL |       |

## Evidence attachments

- `screenshots/<boss>-entry.png`
- `screenshots/<boss>-phase1.png`
- `screenshots/<boss>-phase2.png`
- `screenshots/<boss>-phase3.png`
- `screenshots/<boss>-defeat.png`
- `screenshots/<boss>-post-restore.png`

## References

- Mike Stout boss design framework (boss-as-puzzle, readable tells, escalating phases).
- Death Must Die bullet-hell pacing research (post-defeat decompression → FiGGY 3.5 s pause).
- `.planning/codebase/ARCHITECTURE.md` §Boss Fight System.
- `.planning/codebase/CONCERNS.md` §Boss Lifecycle & Arena Cleanup.
```

Close the report with a one-line "next action" for the developer: either "All P0/P1 clear — ship" or "Fix F<n> before release".
