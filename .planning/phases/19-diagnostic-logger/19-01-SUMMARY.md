---
phase: 19-diagnostic-logger
plan: 01
subsystem: diagnostics
tags: [debug-logger, singleton, performance-monitor, error-capture, localStorage]

requires:
  - phase: 18-world-space-spawning
    provides: "Camera-relative game scene with world-space entities"
provides:
  - "DebugLogger singleton with 7 categories, console monkey-patching, error handlers"
  - "Automatic performance monitor (2s interval FPS + entity counts)"
  - "FPS < 30 warning with 10s cooldown"
  - "Game state snapshots (primitives only, no circular refs)"
  - "Metrics export to localStorage on death/victory/crash/tab-close"
  - "F9 dev key to dump debug log to console"
  - "window.debugLog global for devtools access"
affects: [22-boss-encounters, diagnostic-overlay, debug-download]

tech-stack:
  added: []
  patterns: [singleton-with-init, console-monkey-patching, recursion-guard, fifo-log-buffer]

key-files:
  created:
    - src/systems/DebugLogger.js
  modified:
    - src/main.js
    - src/scenes/GameSceneDevTools.js
    - src/scenes/GameScenePlayer.js

key-decisions:
  - "DebugLogger import is first import in main.js — ES modules hoist all imports, but error handlers install at init() call time"
  - "_isCapturing recursion guard prevents infinite loops when console.error triggers inside logger code"
  - "Game state snapshots use only primitive values — no Phaser objects to avoid circular reference errors in JSON.stringify"
  - "dumpToConsole() uses stored _originalLog to avoid being captured by monkey-patched console"

patterns-established:
  - "Singleton with static init()/instance: DebugLogger pattern for single-instance systems"
  - "Console monkey-patching with recursion guard: store originals before override, _isCapturing flag"
  - "FIFO log buffer: cap at MAX_ENTRIES, shift oldest when exceeded"
  - "Game state snapshot: try/catch wrapper, primitives only, graceful degradation"

requirements-completed: [DIAG-01, DIAG-02, DIAG-03, DIAG-04, DIAG-05, DIAG-06, DIAG-07]

duration: 4min
completed: 2026-03-28
---

# Phase 19 Plan 01: Diagnostic Logger Summary

**Singleton DebugLogger with auto-capture (errors, warnings, FPS), 7 categories, perf monitor, F9 console dump, and localStorage persistence on death/victory/crash**

## Performance

- **Duration:** 4 min
- **Started:** 2026-03-28T06:40:32Z
- **Completed:** 2026-03-28T06:44:57Z
- **Tasks:** 2
- **Files modified:** 4

## Accomplishments
- DebugLogger singleton captures all console.error/warn calls and uncaught exceptions with game state snapshots
- Performance monitor samples FPS + entity counts every 2s, warns on FPS < 30 with 10s cooldown
- F9 key dumps formatted debug log to browser console with floating text confirmation
- Metrics auto-saved to localStorage on player death, victory, crash, and tab close
- window.debugLog accessible in devtools for programmatic log inspection

## Task Commits

Each task was committed atomically:

1. **Task 1: Create DebugLogger singleton class** - `7a92a93` (feat)
2. **Task 2: Wire DebugLogger into game lifecycle** - `c71f4cc` (feat)

## Files Created/Modified
- `src/systems/DebugLogger.js` - Singleton diagnostic logger (265 lines) with 7 categories, console patching, error handlers, perf monitor, metrics export
- `src/main.js` - DebugLogger.init() before Phaser.Game, setGame() on ready event
- `src/scenes/GameSceneDevTools.js` - F9 key handler to dump debug log to console
- `src/scenes/GameScenePlayer.js` - exportMetrics('death'/'victory') calls before scene transitions

## Decisions Made
- DebugLogger import is first import in main.js to capture startup errors as early as possible
- Recursion guard (_isCapturing flag) prevents infinite loops when console.error is called inside logger code
- Game state snapshots use only primitive values to avoid circular reference errors in JSON.stringify
- dumpToConsole() stores and uses original console.log before monkey-patching to avoid self-capture

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- DebugLogger is fully operational and capturing diagnostics
- Phase 19-02 (if applicable) can build on this foundation
- Phase 22 (Boss encounters) can log to debug system via DebugLogger categories

---
*Phase: 19-diagnostic-logger*
*Completed: 2026-03-28*
