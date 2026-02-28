---
phase: 05-sound-overhaul
plan: "04"
subsystem: ui
tags: [phaser3, pause-menu, volume-sliders, localStorage, audio-controls]

# Dependency graph
requires:
  - phase: 05-02
    provides: AudioManager with setSFXVolume/setMusicVolume/setVoiceVolume + _*Volume fields
  - phase: 05-03
    provides: VoiceManager + chatter system wired in GameScene
provides:
  - PauseMenu overlay with SFX/Music/Voice volume sliders (src/ui/PauseMenu.js)
  - HUD pause button wired to pauseMenu.show()
  - localStorage volume persistence across page refreshes
  - PauseMenu.loadFromLocalStorage() static utility
affects: [phase-06, phase-07, audio-settings, HUD-system]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Pause overlay pattern: physics.pause() + upgradePaused=true (same as UpgradeCardUI)"
    - "Slider drag pattern: zone.pointerdown sets _draggingSlider, global input pointermove updates, pointerup clears"
    - "Volume persistence: localStorage read in AudioManager.init() + PauseMenu._saveVolumes() on drag end"

key-files:
  created:
    - src/ui/PauseMenu.js
  modified:
    - src/systems/HUD.js
    - src/scenes/GameScene.js

key-decisions:
  - "PauseMenu uses Phaser in-canvas Graphics overlay (not a separate Phaser scene) — consistent with UpgradeCardUI pattern"
  - "Pause button placed as in-canvas Phaser image in HUD constructor at (GAME.WIDTH-60, 50) depth 150 — avoids HTML/canvas z-index conflict"
  - "PauseMenu.loadFromLocalStorage() is idempotent — safe to call after AudioManager.init() since AudioManager.init() already loads localStorage; double-call ensures volumes set before PauseMenu reads slider initial positions"
  - "Slider drag uses global scene input pointermove (not zone-local) to handle fast mouse/touch movement beyond zone bounds"
  - "scene.time NOT paused during pause menu — tweens for music ducking and crossfades must keep running"

patterns-established:
  - "Pause overlay pattern: new PauseMenu(scene, audioManager) + show()/hide() lifecycle; all objects pushed to _objects array for batch destroy"
  - "Slider zone wider than visual track (KNOB_R * 2 + 10 height) for touch-friendly hit area"

requirements-completed: [SND-01, SND-02, SND-03, SND-04]

# Metrics
duration: 2min
completed: 2026-02-28
---

# Phase 5 Plan 04: Pause Menu Summary

**In-game pause overlay with SFX/Music/Voice sliders using Phaser Graphics + zone drag, wired to HUD pause button with localStorage persistence**

## Performance

- **Duration:** 2 min
- **Started:** 2026-02-28T07:31:54Z
- **Completed:** 2026-02-28T07:34:30Z
- **Tasks:** 1 auto + 1 checkpoint (auto-approved)
- **Files modified:** 3 (+ 1 created)

## Accomplishments
- PauseMenu.js (170 lines): fullscreen dark overlay, panel background, 3 volume sliders with real-time audio feedback, Resume button, localStorage save on drag
- HUD.js: pause_btn image added at top-right (depth 150), wired to scene.pauseMenu?.show()
- GameScene.js: PauseMenu imported, instantiated after AudioManager init, nulled in shutdown()
- Smoke test (32/32) passes — audio system fully verified

## Task Commits

Each task was committed atomically:

1. **Task 1: Build PauseMenu overlay with 3 volume sliders + localStorage persistence** - `e5c431b` (feat)
2. **Task 2: Human verify checkpoint** - auto-approved (auto_advance=true)

**Plan metadata:** (docs commit — see below)

## Files Created/Modified
- `src/ui/PauseMenu.js` - Pause overlay with SFX/Music/Voice sliders, localStorage persistence, PauseMenu.loadFromLocalStorage() static utility
- `src/systems/HUD.js` - Added in-canvas pause_btn image wired to scene.pauseMenu.show()
- `src/scenes/GameScene.js` - PauseMenu import, instantiation after AudioManager.init(), shutdown cleanup

## Decisions Made
- PauseMenu is an in-canvas Phaser overlay on GameScene (not a separate Phaser scene) — consistent with UpgradeCardUI pattern already established in the codebase
- Pause button is Phaser in-canvas image in HUD constructor at (GAME.WIDTH-60, 50) depth 150 — avoids HTML/canvas z-index conflicts since HUD.js is DOM-based but pause button needs to be in-canvas
- scene.time is NOT paused — music crossfade tweens must keep running during the pause menu
- Slider drag uses global scene input pointermove listener (not zone-only) so fast pointer movements outside zone bounds still update the slider
- PauseMenu.loadFromLocalStorage() is safe to call after AudioManager.init() (both are idempotent localStorage reads)

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Phase 5 Sound Overhaul is now code-complete. All 4 SND requirements are wired.
- Audio generation scripts (generate-sfx-phase5.js + apply-radio-filter.js) are ready for use when ELEVENLABS_API_KEY is available
- System degrades gracefully with missing audio files (AudioManager.playSFX() guards against missing cache keys)
- Pause menu gives players full volume control persisted across sessions

---
*Phase: 05-sound-overhaul*
*Completed: 2026-02-28*

## Self-Check: PASSED

- FOUND: src/ui/PauseMenu.js
- FOUND: src/systems/HUD.js (modified)
- FOUND: src/scenes/GameScene.js (modified)
- FOUND: .planning/phases/05-sound-overhaul/05-04-SUMMARY.md
- FOUND commit e5c431b (feat(05-04): add PauseMenu overlay with 3 volume sliders + localStorage persistence)
