# Deferred Items - Phase 15

## Discovered During 15-02 Edge-Case Verification

### 1. Enemy Bullet Cleanup Uses GAME Dimensions (Phase 18 Scope)
- **File:** `src/scenes/GameScene.js` lines 347-351
- **Issue:** `fireEnemyBullet` cleanup bounds check uses `GAME.WIDTH + 50` / `GAME.HEIGHT + 50` (1970/1130). In the open world, enemy bullets at world center (9600, 5400) would be immediately recycled since their Y coordinate exceeds 1130.
- **Impact:** Enemy bullets fired at the player when far from origin will be instantly recycled (invisible).
- **Fix needed:** Change to `WORLD.WIDTH + 50` / `WORLD.HEIGHT + 50`, or better, use camera-relative bounds check.
- **Deferred to:** Phase 18 - Bullet Cleanup

### 2. Player Missile Cleanup Uses GAME Dimensions (Phase 18 Scope)
- **File:** `src/scenes/GameScenePlayer.js` lines 365-371
- **Issue:** Missile cleanup in `firePlayerBullet` uses `GAME.WIDTH + 50` / `GAME.HEIGHT + 50`. Same world-space coordinate issue.
- **Impact:** Homing missiles will be recycled when they're more than 1970/1130 from origin (always at world center).
- **Fix needed:** Same as above -- update to WORLD dimensions or camera-relative.
- **Deferred to:** Phase 18 - Bullet Cleanup

### 3. Sandbox spawnEnemy Uses GAME Dimensions (Low Priority)
- **File:** `src/scenes/GameScene.js` lines 760-761
- **Issue:** `spawnEnemy()` sandbox method spawns at `100 + Math.random() * (GAME.WIDTH - 200)` which creates enemies near (0,0) instead of near the player at world center.
- **Impact:** Dev sandbox only, not player-facing. Spawned enemies would be far off-screen.
- **Fix needed:** Spawn relative to `this.player.x/y` or use WORLD coordinates.
- **Deferred to:** Phase 16 - Enemy Spawning (or dev tools cleanup)
