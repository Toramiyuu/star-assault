---
phase: 07-wave-pacing-scoring-rebalance
plan: "06"
subsystem: ui
tags: [scoring, results-screen, hud, craftpix, letter-grade, kill-streak]

# Dependency graph
requires:
  - phase: 07-00
    provides: scaffold tests (scoring.test.js, results-scene.test.js) that this plan implements against

provides:
  - ScoreManager.getStreakMultiplier(streak): 0=1.0x / 5=1.5x / 10=2.0x / 20=2.5x kill-streak scoring
  - ScoreManager.addKill(type, streakMultiplier): streak-scaled kill scoring with backwards compat default
  - ScoreManager.addWaveClear(waveNum): 500*wave bonus + wavesCleared counter
  - ScoreManager.getLetterGrade(scoreOverride): S/A/B/C grade as string
  - ScoreManager.getLetterGradeObj(scoreOverride): { grade, color } for ResultsScene display
  - ScoreManager.getWavesCleared(): wavesCleared accessor
  - HUD.setScore(score): toLocaleString formatted score DOM update
  - ResultsScene: craftpix gui_you_win/you_lose panel, 240px letter grade, score breakdown, "See you tomorrow!" messaging
  - WaveManager._enterClear: calls addWaveClear() to award wave bonus
  - CombatUtils.killEnemy: passes getStreakMultiplier(streak) to addKill()

affects:
  - phase 07-07 (final verification)
  - any future plan touching scoring, results, or HUD

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "getLetterGrade(scoreOverride): accepts optional param so smoke tests can call with a number directly"
    - "getLetterGradeObj(): separate method for ResultsScene needing { grade, color } object"
    - "streak multiplier applied at kill site (CombatUtils) not in addKill() itself — kill site has scene context"

key-files:
  created: []
  modified:
    - src/systems/ScoreManager.js
    - src/scenes/ResultsScene.js
    - src/systems/HUD.js
    - src/utils/CombatUtils.js
    - src/systems/WaveManager.js

key-decisions:
  - "getLetterGrade() returns plain string ('S'/'A'/'B'/'C') to match smoke test expectation (sm.getLetterGrade(score) === 'S'); getLetterGradeObj() provides { grade, color } for visual use in ResultsScene"
  - "Streak multiplier read at kill site (CombatUtils.killEnemy) before incrementing streak counter — so first kill of a streak uses the streak value before that kill, matching player intuition"
  - "ResultsScene handles both breakdown-object format (from GameScene) and flat data format (from smoke test / future use)"
  - "wavesCleared added to getBreakdown() return object so ResultsScene can display N/12 from stored breakdown"
  - "No retry button — 'See you tomorrow!' is the entire CTA; tap anywhere goes to MenuScene only (FiGGYZ World daily play model)"

patterns-established:
  - "Dual-format data handling: results scene reads breakdown?.field ?? data?.field for all values"

requirements-completed: [SCORE-01, SCORE-02, SCORE-03]

# Metrics
duration: 3min
completed: 2026-03-01
---

# Phase 07 Plan 06: Score System + ResultsScene Summary

**Kill-streak multiplied scoring (0-20+ streak = 1x-2.5x), letter grade results (S/A/B/C), craftpix You_Win/You_Lose panels, and "See you tomorrow!" daily-play endpoint replacing Retry**

## Performance

- **Duration:** 3 min
- **Started:** 2026-03-01T15:14:06Z
- **Completed:** 2026-03-01T15:16:53Z
- **Tasks:** 2 auto + 1 checkpoint (auto-approved)
- **Files modified:** 5

## Accomplishments
- ScoreManager extended with `getStreakMultiplier()`, `addWaveClear()`, `getLetterGrade()` — scoring.test.js 15/15 PASS
- ResultsScene rewritten with craftpix panel background, 240px letter grade as dominant visual element, score breakdown, and "See you tomorrow!" messaging
- Streak multiplier wired at kill site in CombatUtils, wave-clear bonus wired in WaveManager
- results-scene.test.js 5/5 PASS (dev server was running)

## Task Commits

Each task was committed atomically:

1. **Task 1: Extend ScoreManager + add HUD setScore()** - `f9097b0` (feat)
2. **Task 2: Rewrite ResultsScene with craftpix panel and letter grade** - `41e3456` (feat)
3. **Task 3: Human verify (auto-approved — auto_advance=true)** — checkpoint

## Files Created/Modified
- `src/systems/ScoreManager.js` — added getStreakMultiplier, addKill(type, mult), addWaveClear, getLetterGrade, getLetterGradeObj, getWavesCleared; wavesCleared added to getBreakdown()
- `src/scenes/ResultsScene.js` — full rewrite: craftpix panel, letter grade, breakdown, "See you tomorrow!" no-retry model
- `src/systems/HUD.js` — added setScore(score) method with toLocaleString formatting
- `src/utils/CombatUtils.js` — killEnemy() now passes getStreakMultiplier(streak) to addKill()
- `src/systems/WaveManager.js` — _enterClear() calls scoreManager.addWaveClear(currentWave)

## Decisions Made
- `getLetterGrade()` returns a plain string to match smoke test assertion (`result === 'S'`); `getLetterGradeObj()` is a separate method returning `{ grade, color }` for ResultsScene. This dual-method pattern avoids breaking test expectations.
- Streak multiplier is read from `scene.killStreak` **before** incrementing the counter in `killEnemy()` (step 6 before step 8), so the multiplier applies to the kill that built the streak, not the next one. This matches player intuition.
- ResultsScene handles both `data.breakdown` (breakdown object from GameScene) and flat `data.score` / `data.kills` / `data.timeSurvived` (from smoke test). No schema change to GameScene launch path needed.
- `wavesCleared` added to `getBreakdown()` return object so it persists through the data pass to ResultsScene.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None. The dev server was already running which allowed results-scene.test.js to pass fully (5/5 PASS) rather than the scaffold warn path.

## Next Phase Readiness
- Scoring system complete (SCORE-01, SCORE-02, SCORE-03 fulfilled)
- ResultsScene is the daily-play endpoint — permadeath model confirmed, no retry
- Ready for Phase 07-07 final verification wave

---
*Phase: 07-wave-pacing-scoring-rebalance*
*Completed: 2026-03-01*

## Self-Check: PASSED

All 5 files verified on disk. Both task commits (f9097b0, 41e3456) confirmed in git log.
