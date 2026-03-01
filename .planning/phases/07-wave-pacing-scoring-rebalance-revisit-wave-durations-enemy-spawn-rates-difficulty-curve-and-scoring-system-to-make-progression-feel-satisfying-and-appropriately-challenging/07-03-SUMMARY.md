---
phase: 07-wave-pacing-scoring-rebalance
plan: "03"
subsystem: ui
tags: [craftpix, parallax, background, scrolling, phaser, enemy-bullets]

# Dependency graph
requires:
  - phase: 07-00
    provides: wave-pacing state machine; setTheme() call sites in WaveManager
provides:
  - 4-layer craftpix parallax background system with area-based configs
  - setTheme()/setArea() crossfade API with boss-specific variants
  - Orange-yellow enemy bullets (0xFFAA00) readable against all backgrounds
  - GUI panel texture loads for Plan 06 results screen
affects:
  - 07-04, 07-05, 07-06 — GameScene bg rendering; WaveManager area transitions

# Tech tracking
tech-stack:
  added: []
  patterns:
    - Area-config lookup table: AREA_CONFIGS keyed by numeric/string area key
    - 4-layer parallax: base map + bg/planets/stars overlays at differential scroll speeds
    - Crossfade pattern: alpha=0 incoming layers, 1000ms tweens, delayedCall promote/destroy

key-files:
  created: []
  modified:
    - src/scenes/PreloadScene.js
    - src/systems/ScrollingBackground.js
    - src/entities/EnemyBehaviors.js
    - src/scenes/GameScene.js
    - src/systems/BossManager.js
    - src/systems/WaveManager.js

key-decisions:
  - "ScrollingBackground keeps setTheme() name for WaveManager compatibility; setArea() is alias"
  - "WaveManager boss area keys changed from numeric (1/2/3) to string ('boss_1'/'boss_2'/'boss_3') so ScrollingBackground can distinguish boss vs normal waves"
  - "Legacy bg_base/bg_stars loads kept with @deprecated comment — not removed until craftpix system confirmed stable in production"
  - "Enemy bullet tint changed to 0xFFAA00 in all 3 call sites: EnemyBehaviors, GameScene, BossManager"
  - "MAP_HEIGHT=3000px wrapping matches actual craftpix 1080x3000 asset dimensions"

patterns-established:
  - "Craftpix parallax pattern: 4 image layers per area, differential speeds [0.3, 0.6, 1.0, 1.5] px/frame"
  - "Crossfade pattern: create next layers at alpha=0, tween both sets, delayedCall(1000) promotes next to current"
  - "Boss area key pattern: string keys 'boss_1'/'boss_2'/'boss_3' for boss-specific backgrounds vs numeric for normal areas"

requirements-completed: [BG-01, BG-02, BG-03]

# Metrics
duration: 8min
completed: 2026-03-01
---

# Phase 7 Plan 03: Craftpix Parallax Background Summary

**Replaced procedural tint-based ScrollingBackground with 4-layer craftpix parallax system: 3 distinct area backgrounds + 3 boss variants using Map_04 with colored tints; enemy bullets changed to orange-yellow for cross-background readability**

## Performance

- **Duration:** 8 min
- **Started:** 2026-03-01T15:06:45Z
- **Completed:** 2026-03-01T15:14:00Z
- **Tasks:** 2
- **Files modified:** 6

## Accomplishments
- Loaded 16 craftpix background textures (4 map bases + 12 overlay layers) plus 4 GUI panels in PreloadScene
- Rewrote ScrollingBackground with AREA_CONFIGS lookup, 4-layer parallax, 1-second crossfade transitions
- Boss waves now show distinct Map_04-based backgrounds with cold-blue/blue-shifted/red tints per boss encounter
- Enemy bullets changed from red (0xff4444/0xff0000) to orange-yellow (0xFFAA00) across all 3 fire sites

## Task Commits

1. **Task 1: Load craftpix background + GUI textures** - `d617931` (feat)
2. **Task 2: Rewrite ScrollingBackground + enemy bullet color** - `e0e693b` (feat)

## Files Created/Modified
- `src/scenes/PreloadScene.js` - Added craftpix map/overlay/GUI texture loads; legacy bg_base kept as @deprecated
- `src/systems/ScrollingBackground.js` - Full rewrite: 4-layer parallax, AREA_CONFIGS, setTheme()/setArea(), crossfade
- `src/entities/EnemyBehaviors.js` - Bullet tint 0xff4444 -> 0xFFAA00 (fireDiveSpread, fireAimedBullet)
- `src/scenes/GameScene.js` - Bullet tint 0xff4444 -> 0xFFAA00 (fireEnemyBullet)
- `src/systems/BossManager.js` - Bullet tint 0xff0000 -> 0xFFAA00 (phase 3 aimed bullet)
- `src/systems/WaveManager.js` - Boss area keys changed from {4:1, 8:2, 12:3} to {4:'boss_1', 8:'boss_2', 12:'boss_3'}

## Decisions Made
- Kept `setTheme()` as the public method name (WaveManager already uses it); added `setArea()` as an alias for future use
- WaveManager boss area keys updated to string variants so ScrollingBackground can correctly apply Map_04 base with unique tints per boss
- Legacy bg_base/bg_stars loads retained with @deprecated comment — safe to remove after visual confirmation that craftpix system renders correctly in browser

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Updated WaveManager boss area keys to match new string key format**
- **Found during:** Task 2 (ScrollingBackground rewrite)
- **Issue:** WaveManager was calling `setTheme(1/2/3)` for boss waves, same keys as normal areas — boss variants ('boss_1' etc.) would never be triggered
- **Fix:** Changed `bossAreaKeys = {4:1, 8:2, 12:3}` to `{4:'boss_1', 8:'boss_2', 12:'boss_3'}` in WaveManager
- **Files modified:** `src/systems/WaveManager.js`
- **Verification:** Code review; keys now match AREA_CONFIGS keys in ScrollingBackground
- **Committed in:** e0e693b (Task 2 commit)

---

**Total deviations:** 1 auto-fixed (Rule 1 - bug)
**Impact on plan:** Required fix; without it boss wave backgrounds would silently no-op.

## Issues Encountered
None — assets existed at expected paths. Smoke test passed on first run.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Craftpix parallax background ready for gameplay testing
- Boss wave backgrounds distinguish themselves with tinted Map_04 for each encounter
- Enemy bullets are orange-yellow and should be visible against all 4 background types
- Plan 04 (wave pacing tuning) and Plan 06 (results screen) can now safely build on this visual foundation

---
*Phase: 07-wave-pacing-scoring-rebalance*
*Completed: 2026-03-01*
