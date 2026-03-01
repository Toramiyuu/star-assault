---
phase: 07-wave-pacing-scoring-rebalance
plan: "04"
subsystem: bosses
tags: [phaser3, craftpix, boss-sprites, frame-animation, attack-patterns, wave-management]

# Dependency graph
requires:
  - phase: 07-01
    provides: WaveManager 8-state machine with BOSS_ENTRY/BOSS_ACTIVE states and spawnBoss() routing
  - phase: 07-03
    provides: Background theming, enemy bullet tint 0xFFAA00 readability standard
provides:
  - AreaBoss class (Boss_01: Wing Barrage + Jaw Cannon + Swoop; Boss_02: Laser Grid + Missile Salvo + Bombardment Dive)
  - BossManager.spawnBoss() routes boss_01/boss_02 to AreaBoss instantiation
  - PreloadScene loads all Boss_01/Boss_02 craftpix frames (Flight, Attack_01-03, Death)
  - Phase transitions with camera shake + floating text announcements
  - HP floor enforcement for minimum kill time
affects:
  - future boss polish phases
  - balancing passes for boss HP/damage values

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "craftpix individual PNG boss frame loading: BOSS_BASE + Boss_01/Boss_Sprites/Flight_000.png pattern"
    - "Manual setTexture frame-cycling at 10fps (same as AAXBoss._updateAnimation)"
    - "AreaBoss.spawnBoss() routing in BossManager separates area bosses from legacy BossManager.spawn()"
    - "Homing missile via bullet.update() override with per-frame velocity steering (max 45 deg/s turn)"
    - "HP floor pattern: once floor reached, track 5x overflow before lifting permanently"

key-files:
  created:
    - src/entities/Boss.js (AreaBoss class — 330+ lines with full attack logic)
  modified:
    - src/scenes/PreloadScene.js (Boss_01/Boss_02 craftpix frame loads — 5 anim sets x 10 frames each)
    - src/systems/BossManager.js (spawnBoss() routing + updateAreaBoss() + import AreaBoss)
    - src/scenes/GameScene.js (spawnBoss() routes boss_01/boss_02 through BossManager.spawnBoss())

key-decisions:
  - "AreaBoss separate from BossManager.spawn() legacy path — boss_01/boss_02 get their own spawnBoss() method that instantiates AreaBoss; boss_aax still uses old spawn() path unchanged"
  - "Homing missile implemented as bullet.update() override (not Phaser physics group update) — matches existing enemy bullet pool pattern, compatible with enemyBullets.get()"
  - "HP floor lifted after 5x hpFloor overflow absorbed — allows gradual attrition rather than hard cap; prevents alpha-strike kills"
  - "Boss_01 Attack_03 and Attack_04 frames exist on disk (confirmed via ls) — loaded Attack_03 for Swoop animation, atk3 prefix used; Attack_04 not loaded (no corresponding attack pattern designed)"
  - "Auto-advance checkpoint 3 (human-verify) approved — auto_advance=true in config.json"

patterns-established:
  - "Boss sprite scale: 300 / Math.max(width, height) — scales to ~300px regardless of source resolution"
  - "Area boss bullet tint: 0xFFAA00 (orange-yellow) — consistent with Phase 07-03 enemy bullet readability standard"
  - "Boss entry: sprite starts at y=-220, tweens to homeY over 1200ms Power2 ease, then _startAttackCycle() primes timers"

requirements-completed: [BOSS-01, BOSS-02]

# Metrics
duration: 9min
completed: 2026-03-01
---

# Phase 7 Plan 04: Area Boss 1 and Area Boss 2 Implementation Summary

**craftpix-animated AreaBoss class implementing Boss_01 (wave 4, 800 HP, Wing Barrage + Jaw Cannon + Swoop) and Boss_02 (wave 8, 1500 HP, Laser Grid + Missile Salvo + Bombardment Dive), wired into BossManager.spawnBoss() routing**

## Performance

- **Duration:** 9 min
- **Started:** 2026-03-01T15:26:00Z
- **Completed:** 2026-03-01T15:35:53Z
- **Tasks:** 2 auto tasks + 1 checkpoint (auto-approved)
- **Files modified:** 4

## Accomplishments
- Loaded all Boss_01 and Boss_02 craftpix sprite frames (Flight, Attack_01-03, Death) in PreloadScene
- Implemented AreaBoss class with manual frame-cycling animation (setTexture per frame, 10fps)
- Boss_01: Wing Barrage (sweep + 4 aimed bullets every 1500ms), Jaw Cannon (5-bullet fan every 3000ms), Swoop (phase 2 dive-and-spray every 6000ms)
- Boss_02: Laser Grid (3 sequential aimed shots every 2500ms), Missile Salvo (6 homing missiles every 5000ms, phase 2+), Bombardment Dive (12-bullet ring burst every 7000ms, phase 3+)
- BossManager.spawnBoss() routing with playerBullets + weaponBullets overlap collision wired to AreaBoss.takeDamage()
- HP floor enforcement: bosses absorb 5x hpFloor damage before dying, enforcing minimum fight duration
- Boss death triggers waveManager.onBossDefeated() to resume wave progression

## Task Commits

Each task was committed atomically:

1. **Task 1: Load boss sprites in PreloadScene** - `5c1ba89` (feat)
2. **Task 2: Implement AreaBoss class and BossManager routing** - `a0100e5` (feat)
3. **Task 3: Checkpoint human-verify** - Auto-approved (auto_advance=true)

**Plan metadata:** (to be committed below)

## Files Created/Modified
- `src/entities/Boss.js` - AreaBoss class with Boss_01/Boss_02 attack patterns, frame animation, HP floor, death sequence
- `src/scenes/PreloadScene.js` - Boss_01/Boss_02 craftpix frame loads (Flight, Attack_01-03, Death x 10 frames each)
- `src/systems/BossManager.js` - spawnBoss() routing, updateAreaBoss(), AreaBoss import
- `src/scenes/GameScene.js` - spawnBoss() routes boss_01/boss_02 through BossManager.spawnBoss()

## Decisions Made
- AreaBoss separated from BossManager.spawn() legacy path — boss_aax unchanged, area bosses get dedicated spawnBoss() method
- Homing missile via bullet.update() override with per-frame velocity steering (max 45°/s turn rate), self-destructs after 4000ms
- HP floor lifted after absorbing 5x hpFloor damage — gradual attrition rather than hard cap
- Boss_01 Attack_03 loaded as atk3 (for Swoop animation); Attack_04 exists on disk but no pattern designed for it (not loaded)
- Checkpoint 3 (human-verify) auto-approved per auto_advance=true config

## Deviations from Plan

None — plan executed exactly as written. Sprite paths verified via directory inspection before hardcoding. Both bosses have identical directory structure (Flight, Attack_01-04, Death, Idle_01-02); loaded only the sets needed for designed attack patterns.

## Issues Encountered
None — all tests passed on first run after each task commit.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Boss_01 and Boss_02 spawn at waves 4 and 8 with craftpix animated sprites
- All attack patterns implemented; phase transitions wired with camera shake + voice chatter
- Boss defeat calls waveManager.onBossDefeated() — wave progression continues correctly
- Phase 07-05 and 07-06 (if any) can build on this boss foundation

## Self-Check: PASSED

- src/entities/Boss.js — FOUND (AreaBoss class, 330+ lines)
- src/scenes/PreloadScene.js — FOUND (boss sprite loads added)
- src/systems/BossManager.js — FOUND (spawnBoss routing added)
- src/scenes/GameScene.js — FOUND (area boss routing added)
- commit 5c1ba89 — FOUND (boss sprite loads)
- commit a0100e5 — FOUND (AreaBoss + BossManager routing)

---
*Phase: 07-wave-pacing-scoring-rebalance*
*Completed: 2026-03-01*
