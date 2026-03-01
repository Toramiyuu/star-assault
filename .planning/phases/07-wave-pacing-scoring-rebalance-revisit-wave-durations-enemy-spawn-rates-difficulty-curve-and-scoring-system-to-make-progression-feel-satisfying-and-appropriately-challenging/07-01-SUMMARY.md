---
phase: 07-wave-pacing-scoring-rebalance
plan: "01"
subsystem: wave-structure
tags: [wave-manager, state-machine, hud, wave-config]
dependency_graph:
  requires: ["07-00"]
  provides: ["wave-state-machine", "12-wave-arc", "wave-timer-hud"]
  affects: ["07-02", "07-03", "07-04", "07-05", "07-06"]
tech_stack:
  added: []
  patterns: ["state-machine", "lazy-init-graphics", "optional-chaining-api"]
key_files:
  created: []
  modified:
    - src/config/waves.js
    - src/systems/WaveManager.js
    - src/systems/HUD.js
    - src/scenes/GameSceneDevTools.js
decisions:
  - "WAVE_CONFIGS restructured to 12 entries: boss at indices 3/7/11 (waves 4/8/12)"
  - "WaveManager state machine: IDLE/ANNOUNCE/ACTIVE/ESCALATE/CLEAR/BOSS_ENTRY/BOSS_ACTIVE/VICTORY"
  - "Crescendo at 50s halves spawnInterval (min 400ms floor)"
  - "Boss waves clear all enemies before spawning boss (solo duel)"
  - "ScrollingBackground.setTheme() called with area group key (1/2/3) not per-wave number"
  - "setArea() from plan spec not implemented in ScrollingBackground — use existing setTheme() API"
  - "DevTools skipToBoss updated: currentWave=3 to reach wave 4 (boss_01)"
metrics:
  duration: 5 min
  completed: "2026-03-01"
  tasks: 2
  files: 4
---

# Phase 7 Plan 01: Wave Structure State Machine Summary

WaveManager rewritten as an explicit 8-state machine driving a 12-wave arc, replacing the continuous-spawn model. HUD extended with wave timer bar and announce text.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Replace waves.js with 12-wave arc config | bc9b9bd | src/config/waves.js |
| 2 | Rewrite WaveManager as explicit state machine + extend HUD | 3561134 | src/systems/WaveManager.js, src/systems/HUD.js, src/scenes/GameSceneDevTools.js |

## What Was Built

**src/config/waves.js** — Complete replacement with 12-wave arc:
- 9 normal waves + 3 boss waves (waves 4, 8, 12)
- All normal waves: `duration: 75000`
- Linear HP ramp: 1.0 (wave 1) -> 2.2 (wave 11)
- Enemy introduction schedule: grunts->zigzaggers->divers->leaders->bombers
- Waves 9-11: leaders + bombers dominate (weight 3 each vs 2 for others)
- New module-level exports: `WAVE_COUNT=12`, `BOSS_WAVES=[4,8,12]`, `CRESCENDO_START_MS=50000`, `CRESCENDO_SPAWN_MULTIPLIER=0.5`, `CLEAR_PAUSE_MS=2500`, `ANNOUNCE_DURATION_MS=2000`
- `generateEscalationConfig()` removed entirely

**src/systems/WaveManager.js** — Full state machine rewrite:
- 8 states via `WaveState` enum (exported)
- `startNextWave()` routes: >WAVE_COUNT -> VICTORY, BOSS_WAVES -> BOSS_ENTRY, otherwise -> ANNOUNCE
- ANNOUNCE: 2s display, then ACTIVE
- ACTIVE/ESCALATE: spawn loop + wave timer; crescendo at 50s halves interval; ends at 75s -> CLEAR
- CLEAR: 2.5s pause, perfect-wave bonus, then startNextWave() recursion
- BOSS_ENTRY: kill all enemies/bullets, 1.5s delay, spawnBoss(), -> BOSS_ACTIVE
- `onBossDefeated()`: calls `_enterClear()` for uniform 2.5s pause
- Preserved: `waveActive`, `markDamageTaken`, `onEnemyRemoved`, `getAliveCount`, `updateEnemy`, `_bomberDetonate`, `pickEnemyType`, `getEdgeSpawnPosition`, `getWaveConfig`
- New: `contactRusherRatio` sets `contactRusher` data flag on grunts

**src/systems/HUD.js** — Extended (not rewritten):
- `setWaveTimer(elapsed, duration)`: lazy-init in-canvas progress bar; color interpolates cyan->yellow (0-50s)->orange (50-75s)
- `hideWaveTimer()`: hides bar during non-active states
- `setWaveAnnounce(waveNum)`: pooled text object, fades out 2s after wave starts

**src/scenes/GameSceneDevTools.js** — Minor update:
- `skipToBoss` now sets `currentWave=3` (was 9) so `startNextWave()` increments to wave 4 (boss_01)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] ScrollingBackground API mismatch**
- **Found during:** Task 2
- **Issue:** Plan spec called `this.scene.background?.setArea?.(areaKey)` but scene uses `this.scene.bg` (not `background`) and `ScrollingBackground` has `setTheme(waveNum)` not `setArea()`. If implemented as written, the background calls would silently no-op forever.
- **Fix:** Used `this.scene.bg?.setTheme?.(areaKey)` where areaKey is the area group number (1, 2, or 3) rather than a per-wave number. This triggers zone crossfade with existing zone cycle logic.
- **Files modified:** src/systems/WaveManager.js
- **Commit:** 3561134

**2. [Rule 1 - Bug] DevTools skipToBoss wave number mismatch**
- **Found during:** Task 2
- **Issue:** `skipToBoss` set `currentWave = 9` to reach old boss at wave 10. New arc has boss at wave 4 (first boss).
- **Fix:** Changed to `currentWave = 3` so `startNextWave()` increments to 4 (boss_01).
- **Files modified:** src/scenes/GameSceneDevTools.js
- **Commit:** 3561134

## Verification

```
node tests/smoke/wave-config.test.js  -> 39/39 PASS
node tests/smoke/game-loads.test.js   -> PASS (no JS errors)
```

## Self-Check

Files created/modified:
- src/config/waves.js: exists
- src/systems/WaveManager.js: exists
- src/systems/HUD.js: exists
- src/scenes/GameSceneDevTools.js: exists

Commits:
- bc9b9bd: Task 1 - waves.js
- 3561134: Task 2 - WaveManager + HUD + DevTools
