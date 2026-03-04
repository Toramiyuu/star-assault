---
phase: 13-survivor-io-weapon-overhaul
plan: "08"
subsystem: spawning + hit-feedback
tags: [wave-manager, floating-text, spawning, 4-edge, density-cap, hit-feedback]
dependency_graph:
  requires: ["13-01", "13-02", "13-03"]
  provides: ["4-edge enemy spawning", "250-enemy density cap", "16-slot floating text pool", "spawnHit hit feedback"]
  affects: ["src/systems/WaveManager.js", "src/ui/FloatingTextManager.js", "src/scenes/GameSceneCollisions.js"]
tech_stack:
  added: []
  patterns: ["density-cap guard", "25/25/25/25 edge split", "pool expansion", "reduced-opacity feedback text"]
key_files:
  created: []
  modified:
    - src/systems/WaveManager.js
    - src/ui/FloatingTextManager.js
    - src/scenes/GameSceneCollisions.js
decisions:
  - "4-edge spawning uses equal 25/25/25/25 split instead of 75% top — creates 360 degree pressure matching Survivor.io design"
  - "Density cap placed as first check in _updateSpawning() before minAlive or interval logic — ensures cap is unconditional"
  - "FloatingTextManager pool doubled to 16 slots to prevent silent drops at 40-weapon auto-fire density"
  - "spawnHit() uses 26px font (vs 32px for kills), 0.55 alpha, and soft green color to visually subordinate hit feedback vs kill/crit numbers"
  - "spawnHit() called only for non-kill non-crit hits — kill/crit paths unchanged"
metrics:
  duration: "3 min"
  completed_date: "2026-03-04"
  tasks_completed: 2
  files_modified: 3
---

# Phase 13 Plan 08: 4-Edge Spawning + FloatingTextManager Expansion Summary

**One-liner:** Equal 25/25/25/25 4-edge spawning with 250-enemy density cap plus 16-slot floating text pool with per-hit spawnHit() feedback.

## What Was Built

### Task 1: WaveManager — 4-edge spawning + density cap
- `getEdgeSpawnPosition()` rewritten to use equal 25% probability for top/bottom/left/right edges
- Bottom spawning: `y = GAME.HEIGHT + 60` — enemies approach player from below
- Safety exclusion zone expanded from 100px to 150px; push-away distance from 120px to 180px
- `MAX_ENEMIES_ALIVE = 250` density cap inserted as first guard in `_updateSpawning()` — spawn skipped when at cap regardless of minAlive or crescendo state
- Out-of-bounds cleanup updated to guard all 4 edges (previously only handled top departure; bottom-spawners that drift off the top edge were phantom enemies)

### Task 2: FloatingTextManager — 16 slots + spawnHit()
- Pool loop changed from `i < 8` to `i < 16` — doubles pre-allocated slots
- `spawnHit(x, y, damage)` method added: 26px font, soft green `#aaffaa`, 0.55 alpha, 700ms Quad.easeOut fade
- GameSceneCollisions `onBulletHitEnemy()`: non-kill non-crit branch now calls `scene.floatingText.spawnHit(enemy.x, enemy.y - 20, damage)`
- Kill and crit paths unchanged — spawnHit only activates in the `else` branch after crit check

## Commits

| Task | Commit | Files |
|------|--------|-------|
| Task 1: WaveManager 4-edge + density cap | fffc00d | src/systems/WaveManager.js |
| Task 2: FloatingTextManager 16 slots + spawnHit | e2a90b3 | src/ui/FloatingTextManager.js, src/scenes/GameSceneCollisions.js |

## Deviations from Plan

None — plan executed exactly as written.

## Self-Check: PASSED

- FOUND: src/systems/WaveManager.js
- FOUND: src/ui/FloatingTextManager.js
- FOUND: src/scenes/GameSceneCollisions.js
- FOUND: commit fffc00d (WaveManager 4-edge + density cap)
- FOUND: commit e2a90b3 (FloatingTextManager 16 slots + spawnHit)
- npm run build: PASSED (31.60s, 0 errors)
