---
phase: 07-wave-pacing-scoring-rebalance
plan: "00"
subsystem: testing
tags: [smoke-test, wave-config, scoring, results-scene, puppeteer, es-modules]

# Dependency graph
requires:
  - phase: 04-floating-text-polish
    provides: smoke test pattern (plain ES module, warn-not-fail scaffold, check() helper)
  - phase: 05-sound-overhaul
    provides: audio-sfx.test.js pattern for pre-implementation scaffold
provides:
  - tests/smoke/wave-config.test.js — static validation of WAVE_CONFIGS 12-wave structure
  - tests/smoke/scoring.test.js — unit validation of ScoreManager getLetterGrade() + streak multiplier
  - tests/smoke/results-scene.test.js — Puppeteer smoke test for ResultsScene no-JS-error contract
affects: [07-01, 07-02, 07-03, 07-04, 07-05, 07-06]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "warn-not-fail scaffold pattern: pre-implementation tests WARN on missing Phase 7 methods, exit 0 so CI stays green during development"
    - "check(name, 'warn', detail) third-state function: accumulates warned count separately from passed/failed"
    - "Dynamic top-level await import pattern: await import() at module top level in plain ES module scripts"

key-files:
  created:
    - tests/smoke/wave-config.test.js
    - tests/smoke/scoring.test.js
    - tests/smoke/results-scene.test.js
  modified: []

key-decisions:
  - "Warn-not-fail scaffold: all three tests WARN on missing Phase 7 implementation rather than failing — keeps CI green during phased development"
  - "wave-config.test.js detects 15-wave pre-Phase-7 config by array length check, warns with specific message, skips structural assertions"
  - "scoring.test.js checks for getLetterGrade() and getStreakMultiplier() methods — warns on both since neither exists in current ScoreManager"
  - "results-scene.test.js Puppeteer test uses no-JS-error as minimum behavioral contract since canvas content is opaque to DOM inspection"

patterns-established:
  - "Phase 7 scaffold pattern: three-state check() function (pass/warn/fail) where warn accumulates non-zero exit only on fail count"
  - "results-scene.test.js gracefully degrades: WARN if dev server offline, WARN if game not on window, FAIL only on unexpected JS errors"

requirements-completed: [WAVE-STRUCT-01, SCORE-01, SCORE-02, SCORE-03]

# Metrics
duration: 10min
completed: 2026-03-01
---

# Phase 7 Plan 00: Wave Pacing & Scoring Rebalance — Test Scaffolds Summary

**Three plain ES module smoke tests define Phase 7 acceptance contracts for WAVE_CONFIGS structure, ScoreManager letter grades, and ResultsScene rendering — all warn-not-fail during pre-implementation.**

## Performance

- **Duration:** 10 min
- **Started:** 2026-03-01T14:41:30Z
- **Completed:** 2026-03-01T14:51:00Z
- **Tasks:** 3
- **Files modified:** 3

## Accomplishments
- `wave-config.test.js` detects 15-wave pre-Phase-7 config, WARNs with specific message about expected 12-wave structure, exits 0
- `scoring.test.js` warns on missing `getLetterGrade()` and `getStreakMultiplier()` — defines grade thresholds (S>=50k, A>=30k, B>=15k, C<15k) and streak multipliers (0/5/10/20 kills = 1.0/1.5/2.0/2.5)
- `results-scene.test.js` Puppeteer test confirmed PASS with dev server running: ResultsScene starts without JS errors; gracefully WARNs when dev server offline

## Task Commits

Each task was committed atomically:

1. **Task 1: Scaffold wave-config.test.js** - `c8a27bb` (test)
2. **Task 2: Scaffold scoring.test.js** - `47246b7` (test)
3. **Task 3: Scaffold results-scene.test.js** - `df622fe` (test)

## Files Created/Modified
- `tests/smoke/wave-config.test.js` — Validates WAVE_CONFIGS 12-wave structure with boss waves at indices 3, 7, 11; warns on current 15-wave pre-Phase-7 config
- `tests/smoke/scoring.test.js` — Validates ScoreManager.getLetterGrade() and getStreakMultiplier(); warns on missing methods
- `tests/smoke/results-scene.test.js` — Puppeteer test for ResultsScene no-JS-error contract; warns if dev server offline

## Decisions Made
- Warn-not-fail scaffold pattern followed from Phase 04-00 precedent (audio-sfx.test.js): tests WARN on missing Phase 7 implementation, never FAIL during pre-implementation phase
- Three-state `check()` function (pass/warn/fail) enables CI-friendly scaffold that documents contracts without blocking green builds
- `results-scene.test.js` uses no-JS-error as minimum automated contract since Phaser renders to canvas (no DOM to inspect); full visual assertions deferred to manual QA

## Deviations from Plan

None — plan executed exactly as written.

## Issues Encountered
None. All three tests ran cleanly. Dev server was running, ResultsScene started without errors (scene is registered, no crash).

## User Setup Required

None — no external service configuration required. Tests require `npm run dev` for `results-scene.test.js` only; others run fully offline.

## Next Phase Readiness
- All three test scaffolds committed and green
- Phase 7 implementation plans (07-01 through 07-06) can proceed with automated contract validation in place
- `wave-config.test.js` will FAIL (not WARN) when WAVE_CONFIGS has wrong structure after Phase 7 implementation — provides regression protection
- `scoring.test.js` will FAIL when `getLetterGrade()` returns wrong grades — provides grade logic regression protection

---
*Phase: 07-wave-pacing-scoring-rebalance*
*Completed: 2026-03-01*
