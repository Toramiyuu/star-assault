---
phase: 04-floating-text-polish
plan: 01
subsystem: ui
tags: [phaser3, object-pool, floating-text, damage-numbers, combat-feedback]

# Dependency graph
requires:
  - phase: 04-00
    provides: smoke test scaffold (tests/smoke/game-loads.test.js)
  - phase: 03-combat-utils
    provides: killEnemy() in CombatUtils.js, flashEnemy(), onBulletHitEnemy() structure
provides:
  - FloatingTextManager: pool of 8 Text objects, spawn(x,y,value,type), reset()
  - Capped damage number display: kill/crit/elite only, max 8 simultaneous
  - Inline unbounded add.text() block removed from GameSceneCollisions
affects:
  - 04-02-PLAN (boss taunts / further floating text work)
  - Any future weapon or combat system touching damage events

# Tech tracking
tech-stack:
  added: []
  patterns:
    - Object pool for Phaser Text objects (pre-allocate 8, reuse via inUse flag)
    - Silent discard when pool full (no error, no fallback creation)
    - Crit punch tween: scale 1.5->1.0 in 80ms Quad.easeOut, then rise+fade in onComplete (not simultaneous)

key-files:
  created:
    - src/ui/FloatingTextManager.js
  modified:
    - src/scenes/GameScene.js
    - src/scenes/GameSceneCollisions.js

key-decisions:
  - "FloatingTextManager pool of 8: pre-allocated at scene create, never dynamically created during gameplay — eliminates unbounded add.text() calls at high fire rates (TwinLaser 100ms ticks)"
  - "Strict spawn rules: kill events always show number (white/yellow/gold), non-kill crit shows yellow, non-kill non-crit shows nothing — POL-02 satisfied"
  - "CRIT! showFloatingText removed: the yellow scaled damage number is the crit signal, removing the redundant orange CRIT! text reduces visual noise"
  - "Crit punch tween chains into rise+fade via onComplete to prevent competing scaleX/scaleY tweens (Pitfall 1 from RESEARCH.md)"

patterns-established:
  - "Object-pool pattern: pre-allocate N Text objects, find first !inUse slot in spawn(), mark inUse=false in tween onComplete, reset() clears all on shutdown"
  - "Spawn-rule guard: isCrit check in non-kill branch ensures only crits trigger floating text, not every damage event"

requirements-completed: [POL-02]

# Metrics
duration: 10min
completed: 2026-02-28
---

# Phase 04 Plan 01: FloatingTextManager Summary

**Pool of 8 pre-allocated Phaser Text objects replaces unbounded add.text() calls, with kill/crit/elite-only spawn rules capping damage numbers at 8 simultaneous**

## Performance

- **Duration:** 10 min
- **Started:** 2026-02-28T02:16:54Z
- **Completed:** 2026-02-28T02:27:00Z
- **Tasks:** 2
- **Files modified:** 3

## Accomplishments
- Created FloatingTextManager (src/ui/FloatingTextManager.js) with 8-slot object pool, spawn() for kill/crit/elite types, and reset() for scene shutdown safety
- Removed unbounded scene.add.text() inline damage block from GameSceneCollisions — eliminates uncapped Text object creation at TwinLaser/AoE fire rates
- Enforced strict spawn rules: kills always show a number, non-kill crits show yellow number, non-kill non-crits show nothing (POL-02)
- Crit punch animation (scale 1.5->1.0 over 80ms) chains into rise+fade via onComplete to prevent competing tween conflict

## Task Commits

Each task was committed atomically:

1. **Task 1: Create FloatingTextManager with 8-slot pool** - `434286d` (feat)
2. **Task 2: Wire FloatingTextManager into GameScene and GameSceneCollisions** - `c093bbf` (feat)

**Plan metadata:** (docs commit follows)

## Files Created/Modified
- `src/ui/FloatingTextManager.js` - New pool class: 8 pre-allocated Text objects, spawn(x,y,value,type), reset()
- `src/scenes/GameScene.js` - Added import, this.floatingText instantiation in create(), reset() in shutdown()
- `src/scenes/GameSceneCollisions.js` - Removed CRIT! text, removed inline add.text() block, added floatingText.spawn() at kill site and non-kill crit site

## Decisions Made
- CRIT! showFloatingText call removed: the yellow scaled number serves as the crit indicator — double-signaling was visual noise
- Pool size 8: matches plan spec; at typical fire rates (1 bullet/second) this is ample; TwinLaser rapid hits that don't crit won't spawn any numbers at all
- Spawn before killEnemy(): damage number spawned at enemy position before killEnemy() removes the sprite, ensuring correct x/y coordinates

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None - Node module parse check passed immediately; implementation matched spec without blocking issues.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- FloatingTextManager in place; 04-02 (boss taunts) can reuse scene.showFloatingText() for boss-specific text or extend FloatingTextManager if needed
- Pool reset() on shutdown prevents stale slot state across scene restarts
- showFloatingText() in GameScene.js is unchanged — score, SHIELD!, BLOCKED!, STREAK BROKEN, life-steal text all intact

---
*Phase: 04-floating-text-polish*
*Completed: 2026-02-28*
