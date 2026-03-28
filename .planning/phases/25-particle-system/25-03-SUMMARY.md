---
phase: 25-particle-system
plan: 03
subsystem: particles
tags: [phaser, particles, xp, weapons, totems, boss, trails, ambient, burst]

# Dependency graph
requires:
  - phase: 25-particle-system
    provides: ParticleManager with burst() and continuous() emitter creation + placeholder textures
provides:
  - XP collection implosion particles (5-8 toward player on gem pickup)
  - Weapon-specific bullet trail emitters with maxParticles: 8 cap
  - Totem ambient particle emitters (slow upward drift, destroyed on dormant)
  - Boss warning expanding red particle rings (4 rings over 2 seconds)
  - maxParticles config forwarding in ParticleManager.continuous()
affects: [26-game-feel]

# Tech tracking
tech-stack:
  added: []
  patterns: [bullet-trail-lifecycle, ambient-emitter-lifecycle, warning-ring-burst-sequence]

key-files:
  created: []
  modified:
    - src/systems/XPManager.js
    - src/systems/WeaponManager.js
    - src/systems/TotemManager.js
    - src/systems/BossManager.js
    - src/systems/ParticleManager.js
    - src/scenes/GameScene.js

key-decisions:
  - "Bullet trails use maxParticles: 8 cap per emitter to bound performance (50 bullets x 8 = 400 max trail particles)"
  - "Trail cleanup uses delayed destroy (200ms) after bullet deactivation to let fade-out complete"
  - "Totem ambient particles created at placement time (not lazily on first draw) for immediate visual presence"
  - "Boss warning rings use getBossSpawnPosition() for world-space coordinates, triggered alongside HUD warning indicator"

patterns-established:
  - "Bullet trail lifecycle: attach on spawnBullet(), sync position in updateBulletTrails(), clean up on deactivate with delayed destroy"
  - "Ambient emitter lifecycle: create at entity init, destroy on state transition to inactive"
  - "Warning ring burst sequence: delayedCall loop firing one-shot bursts at fixed intervals"

requirements-completed: [PART-04, PART-05, PART-06, PART-07]

# Metrics
duration: 6min
completed: 2026-03-28
---

# Phase 25 Plan 03: World-Interaction Particle Effects Summary

**XP implosion burst toward player, color-matched bullet trails (maxParticles: 8 cap), totem ambient drift particles, and 4 expanding red boss warning rings over 2 seconds**

## Performance

- **Duration:** 6 min
- **Started:** 2026-03-28T15:04:17Z
- **Completed:** 2026-03-28T15:10:33Z
- **Tasks:** 2
- **Files modified:** 6

## Accomplishments
- XP gem collection fires 5-8 particles in a 60-degree fan toward the player, creating a satisfying "sucked in" implosion effect
- Every bullet spawned via WeaponManager.spawnBullet() gets a weapon-color-matched continuous trail emitter with strict maxParticles: 8 cap
- Active totems emit slow upward-drifting ambient particles (1 per 200ms, 2s lifespan) that are destroyed when totem becomes dormant
- Boss spawn warnings produce 4 expanding red particle ring bursts over 2 seconds at the world-space spawn point

## Task Commits

Each task was committed atomically:

1. **Task 1: XP collection implosion and weapon bullet trail particles** - `eadb59e` (feat)
2. **Task 2: Totem ambient particles and boss warning expanding rings** - `7b7bd47` (feat)

## Files Created/Modified
- `src/systems/XPManager.js` - Added implosion particle burst on orb collection (PART-04)
- `src/systems/WeaponManager.js` - Added bullet trail emitter in spawnBullet(), updateBulletTrails() sync method, _syncTrails() helper (PART-05)
- `src/systems/TotemManager.js` - Added _startAmbientParticles(), _stopAmbientParticles(), lifecycle integration (PART-06)
- `src/systems/BossManager.js` - Added _startWarningRings() with 4-ring delayed burst sequence (PART-07)
- `src/systems/ParticleManager.js` - Added maxParticles config forwarding in continuous()
- `src/scenes/GameScene.js` - Wired updateBulletTrails() into update loop

## Decisions Made
- Used maxParticles: 8 per bullet trail emitter as strict performance cap (50 active bullets = max 400 trail particles, well within 3000 budget)
- Trail emitters get a 200ms delayed destroy after bullet deactivation so particles can fade out naturally instead of popping
- Totem ambient particles start at placement time (in _placeTotems) rather than lazily on first render — ensures immediate visual presence
- Boss warning rings fire at the actual world-space spawn position (via getBossSpawnPosition) rather than at screen coordinates — rings are visible in world context

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing Critical] Added maxParticles config forwarding in ParticleManager.continuous()**
- **Found during:** Task 1 (bullet trail implementation)
- **Issue:** ParticleManager.continuous() did not destructure or forward the maxParticles config key, so bullet trail caps would be silently ignored
- **Fix:** Added maxParticles to destructuring and conditional forwarding to emitterCfg
- **Files modified:** src/systems/ParticleManager.js
- **Verification:** Build passes, grep confirms maxParticles appears in continuous() config path
- **Committed in:** eadb59e (Task 1 commit)

---

**Total deviations:** 1 auto-fixed (1 missing critical)
**Impact on plan:** Essential for correctness — without maxParticles forwarding, bullet trails would have no per-emitter cap, potentially causing performance issues.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- All Phase 25 particle effects (Plans 01-03) are now complete
- ParticleManager performance budget (3-tier) is enforced across all emitters
- Ready for Phase 26 (Game Feel) which integrates shake/flash/hitstop with both shader (Phase 24) and particle (Phase 25) systems

## Self-Check: PASSED

All 6 modified files verified on disk. Both commit hashes (eadb59e, 7b7bd47) verified in git log.

---
*Phase: 25-particle-system*
*Completed: 2026-03-28*
