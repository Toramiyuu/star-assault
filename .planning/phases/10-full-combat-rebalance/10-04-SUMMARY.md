---
plan: "10-04"
phase: "10-full-combat-rebalance"
status: complete
completed: 2026-03-02
---

# Plan 10-04 Summary: Faction Bullet Sprites

## What Was Built

Added faction-specific bullet sprite textures for enemy projectiles across all three enemy factions.

### PreloadScene
Added three faction bullet sprite loads in `src/scenes/PreloadScene.js`:
- `cp_enem_shot_1`: Enemy/Ship_Effects_Sprites/Shot_001.png
- `cp_pir_shot_1`: Pirate/Ship_Effects_Sprites/Fire_Shot_001.png
- `cp_ufo_shot_1`: UFO/Ship_Effects_Sprites/Shot_001.png

### GameScene.fireEnemyBullet()
Updated `src/scenes/GameScene.js` to read the enemy's `faction` data key and apply the matching `cp_${faction}_shot_1` texture at scale 0.08 with `clearTint()`. Falls back to orange tintFill ellipse (0xFFAA00) when the texture doesn't exist.

### EnemyBehaviors
Applied the same faction-texture pattern in `src/entities/EnemyBehaviors.js`:
- `fireDiveSpread()` — uses pirate faction texture for divers
- `fireAimedBullet()` — uses pirate faction texture for zigzaggers

## Key Files
- `src/scenes/PreloadScene.js` — faction bullet sprite loading
- `src/scenes/GameScene.js` — faction texture in fireEnemyBullet()
- `src/entities/EnemyBehaviors.js` — faction texture in dive/aimed behaviors

## Self-Check: PASSED
- game-loads.test.js: PASS
- Faction paths verified via filesystem check before implementation
