---
phase: 24-shaders-camera-effects
plan: 03
subsystem: vfx
tags: [rexDropShadowPipeline, rexDissolvePipeline, scene-transitions, hud-shadows, css-text-shadow]

requires:
  - phase: 24-shaders-camera-effects
    plan: 01
    provides: "4 rexrainbow pipeline plugins registered globally (shockwave, outline, drop-shadow, dissolve)"
provides:
  - "Drop shadows on HUD elements (CSS text-shadow for DOM, rexDropShadowPipeline for Phaser Text)"
  - "SceneTransitionManager utility with 800ms dissolve transitions between gameplay scenes"
  - "Dissolve wired into 7 scene transition points (menu, game, results, sandbox)"
affects: [26-game-feel]

tech-stack:
  added: []
  patterns: [scene-transition-manager, dom-css-shadow, rex-drop-shadow-pipeline]

key-files:
  created: [src/systems/SceneTransitionManager.js]
  modified: [index.html, src/systems/HUD.js, src/scenes/MenuScene.js, src/scenes/GameScene.js, src/scenes/GameScenePlayer.js, src/scenes/ResultsScene.js, src/scenes/SandboxScene.js]

key-decisions:
  - "DOM HUD elements use CSS text-shadow instead of rexDropShadowPipeline (plugin only works on Phaser GameObjects, HUD is DOM-based)"
  - "Narrative scenes (Prologue, Epilogue) keep their own fade-to-black transitions instead of dissolve"
  - "Double-tap guard and input disabling during dissolve prevents overlapping transitions"

patterns-established:
  - "SceneTransitionManager.dissolveToScene() static utility for all gameplay scene transitions"
  - "CSS text-shadow on DOM HUD elements for readability against dark backgrounds"

requirements-completed: [VFX-10, VFX-11]

duration: 8min
completed: 2026-03-28
---

# Phase 24 Plan 03: HUD Shadows + Dissolve Transitions Summary

**CSS and rexDropShadow on HUD elements for readability, 800ms dissolve transitions between all gameplay scenes via SceneTransitionManager**

## Performance

- **Duration:** 8 min
- **Started:** 2026-03-28T14:33:03Z
- **Completed:** 2026-03-28T14:41:51Z
- **Tasks:** 2
- **Files modified:** 8 (1 created, 7 modified)

## Accomplishments
- Added drop shadows to all HUD elements: CSS text-shadow for DOM elements (timer, kills, coins, wave, XP level), CSS drop-shadow filter on XP bar track, and rexDropShadowPipeline on Phaser Text objects (boss label, wave announce)
- Created SceneTransitionManager (64 lines) with static dissolveToScene() utility providing 800ms dissolve transitions with graceful fallback
- Wired dissolve transitions into 7 scene transition points: Menu->Prologue, Menu->Sandbox (x2), Game->Epilogue, Game->Results, Results->Menu, Sandbox->Menu, GameScene._cleanupAndReturn
- Built-in guards: double-tap prevention, input disabling during transition, try/catch with instant fallback

## Task Commits

Each task was committed atomically:

1. **Task 1: Apply drop shadows to HUD elements** - `157a008` (feat)
2. **Task 2: Create SceneTransitionManager with dissolve transitions** - `fbd3d8c` (feat)

## Files Created/Modified
- `src/systems/SceneTransitionManager.js` - New: static utility for dissolve scene transitions with 800ms default duration
- `index.html` - CSS text-shadow on DOM HUD elements (timer, kills, coins, wave), drop-shadow filter on XP bar track
- `src/systems/HUD.js` - rexDropShadowPipeline applied to Phaser Text objects (boss label, wave announce), shadow config, cleanup
- `src/scenes/MenuScene.js` - Import SceneTransitionManager, 4 scene.start calls replaced with dissolveToScene
- `src/scenes/GameScene.js` - Import SceneTransitionManager, _cleanupAndReturn uses dissolveToScene
- `src/scenes/GameScenePlayer.js` - Import SceneTransitionManager, victory (Epilogue) and death (Results) transitions use dissolveToScene
- `src/scenes/ResultsScene.js` - Import SceneTransitionManager, tap-to-menu uses dissolveToScene
- `src/scenes/SandboxScene.js` - Import SceneTransitionManager, _cleanupAndReturn uses dissolveToScene

## Decisions Made
- DOM HUD elements use CSS text-shadow/filter instead of rexDropShadowPipeline because the HUD is entirely DOM-based (HTML elements, not Phaser GameObjects) -- the rex plugin only works on Phaser renderable objects
- Narrative scenes (PrologueScene, EpilogueScene) retain their existing fade-to-black transitions rather than dissolve, since they have purpose-built camera fade effects that match their cinematic storytelling
- Added double-tap guard (_dissolveActive flag) and input disabling during dissolve to prevent users from triggering overlapping transitions via rapid tapping

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] DOM-based HUD elements cannot use rexDropShadowPipeline**
- **Found during:** Task 1 (HUD shadow implementation)
- **Issue:** Plan assumed HUD elements were Phaser GameObjects. Analysis of HUD.js revealed the main HUD (timer, kills, coins, wave, XP) is entirely DOM-based HTML elements, which rexDropShadowPipeline cannot target
- **Fix:** Applied CSS text-shadow to DOM HUD elements and reserved rexDropShadowPipeline for the few Phaser Text objects (boss label, wave announce text)
- **Files modified:** index.html (CSS), src/systems/HUD.js (rex pipeline on Phaser texts)
- **Verification:** Build passes, visual styling applied to all HUD text
- **Committed in:** 157a008 (Task 1 commit)

---

**Total deviations:** 1 auto-fixed (1 blocking)
**Impact on plan:** CSS text-shadow achieves the same visual readability goal. The plan explicitly anticipated this possibility: "If most HUD elements are Graphics-based, the shadow may only apply to text elements. That's acceptable."

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Phase 24 (Shaders + Camera Effects) is now complete: all 3 plans executed
- All 4 rexrainbow pipeline plugins are actively used: shockwave (24-02), outline (24-02), drop-shadow (24-03), dissolve (24-03)
- CameraFXManager, ShockwaveManager, SceneTransitionManager, and HUD shadows provide the full VFX foundation for Phase 26 (Game Feel)

## Self-Check: PASSED

All artifacts verified:
- `src/systems/SceneTransitionManager.js` -- FOUND (64 lines, exceeds 40-line minimum)
- `src/systems/HUD.js` -- contains rexDropShadowPipeline references (4 occurrences)
- `src/scenes/MenuScene.js` -- contains SceneTransitionManager (5 occurrences)
- `src/scenes/ResultsScene.js` -- contains SceneTransitionManager (2 occurrences)
- Commit `157a008` -- FOUND (Task 1)
- Commit `fbd3d8c` -- FOUND (Task 2)
- `npm run build` -- zero errors, 148 modules transformed

---
*Phase: 24-shaders-camera-effects*
*Completed: 2026-03-28*
