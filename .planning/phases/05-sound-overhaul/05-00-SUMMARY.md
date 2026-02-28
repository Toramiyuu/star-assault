---
phase: 05-sound-overhaul
plan: 00
subsystem: testing
tags: [puppeteer, smoke-test, audio, phaser]

# Dependency graph
requires:
  - phase: 04-floating-text-polish
    provides: game-loads.test.js pattern (base smoke test structure)
provides:
  - Puppeteer smoke test for Phase 5 audio system (tests/smoke/audio-sfx.test.js)
  - Automated verify command for all subsequent Phase 5 plans
affects: [05-01, 05-02, 05-03, 05-04, 05-05]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "window.__GAME__ accessor pattern: main.js exposes Phaser game instance as window.__GAME__ (not window.game)"
    - "Pre-implementation warn-not-fail pattern: smoke test checks for Phase 5 methods and warns rather than fails when missing"

key-files:
  created:
    - tests/smoke/audio-sfx.test.js
  modified: []

key-decisions:
  - "window.__GAME__ (not window.game): main.js assigns game to window.__GAME__ — test uses correct property; plan spec said window.game but codebase uses __GAME__"
  - "AudioManager accessible only during active GameScene: getScene('Game')?.audio is null at menu — test warns gracefully (expected behavior pre-game-start)"
  - "Warn-not-fail for missing Phase 5 methods: playSFX(), startMusic(), setMusicZone() all absent pre-implementation; test exits 0 with WARN lines as designed"

patterns-established:
  - "Phase 5 smoke test pattern: navigate, wait 3s, check JS errors, evaluate audio status, warn on missing methods, exit 0"

requirements-completed: [SND-01, SND-02, SND-03, SND-04]

# Metrics
duration: 4min
completed: 2026-02-28
---

# Phase 05 Plan 00: Audio Smoke Test Scaffold Summary

**Puppeteer smoke test for Phase 5 audio verifying zero JS errors and warning on missing playSFX/startMusic/setMusicZone methods pre-implementation**

## Performance

- **Duration:** 4 min
- **Started:** 2026-02-28T07:02:21Z
- **Completed:** 2026-02-28T07:06:14Z
- **Tasks:** 1
- **Files modified:** 1

## Accomplishments
- Created `tests/smoke/audio-sfx.test.js` following the exact game-loads.test.js pattern (puppeteer, headless, --no-sandbox, pageerror listener)
- Test exits 0 on a running dev server, outputting WARN lines for the not-yet-implemented Phase 5 audio methods (playSFX, startMusic, setMusicZone) — expected behavior pre-implementation
- Discovered and fixed the `window.__GAME__` vs `window.game` discrepancy (plan spec said `window.game` but main.js uses `window.__GAME__`)

## Task Commits

Each task was committed atomically:

1. **Task 1: Create audio smoke test** - `36f4d46` (feat)

**Plan metadata:** (docs commit follows)

## Files Created/Modified
- `tests/smoke/audio-sfx.test.js` - Puppeteer smoke test checking for Phase 5 audio methods; warns if missing; exits 0 pre-implementation

## Decisions Made
- Used `window.__GAME__` instead of `window.game` — main.js line 28 assigns `window.__GAME__ = game`; the plan spec was incorrect about the property name; auto-fixed per Rule 1
- GameScene audio is `null` at menu load (expected) — test warns rather than fails; after Phase 5 implementation the full method check runs when GameScene is active
- `setMusicZone()` is the Phase 5 target method (not `setMusicPhase()` which already exists) — aligned with plan spec

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Corrected window.game to window.__GAME__**
- **Found during:** Task 1 (audio smoke test creation + verification run)
- **Issue:** Plan spec said `window.game.scene.getScene('Game')` but actual main.js (line 28) assigns `window.__GAME__ = game` — test would always report gameExists: false and skip all method checks
- **Fix:** Changed page.evaluate to use `window.__GAME__` and updated warning message accordingly
- **Files modified:** tests/smoke/audio-sfx.test.js
- **Verification:** Test run shows `"gameExists": true, "gameSceneFound": true` after fix
- **Committed in:** 36f4d46 (Task 1 commit)

---

**Total deviations:** 1 auto-fixed (1 bug — wrong global property name)
**Impact on plan:** Essential fix — without it the test would always warn "window.game not found" and never reach the method checks.

## Issues Encountered
- None beyond the window.__GAME__ property name correction documented above.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- `node tests/smoke/audio-sfx.test.js` is the automated verify command for all Phase 5 plans
- All subsequent plans (05-01 through 05-05) can use this as their Nyquist verification step
- After Phase 5 audio implementation: GameScene audio manager will have playSFX(), startMusic(), setMusicZone() — test will log "INFO: All Phase 5 audio methods present" instead of warnings

---
*Phase: 05-sound-overhaul*
*Completed: 2026-02-28*

## Self-Check: PASSED
- tests/smoke/audio-sfx.test.js: FOUND
- Commit 36f4d46: FOUND
