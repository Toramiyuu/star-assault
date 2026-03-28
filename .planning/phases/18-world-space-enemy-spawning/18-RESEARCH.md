# Phase 18: World-Space Enemy Spawning - Research

**Researched:** 2026-03-28
**Domain:** Phaser 3 world-space coordinate systems, camera-relative spawning, physics collision migration
**Confidence:** HIGH

## Summary

Phase 18 has two major work streams: (1) migrating enemy spawning from viewport-relative coordinates to world-space coordinates using `camera.worldView`, and (2) auditing all 10 weapons + physics collisions to ensure they work correctly in the open world after the Phaser 3 migration. The current codebase uses `GAME.WIDTH` (1920) and `GAME.HEIGHT` (1080) as absolute coordinates for spawning, bullet cleanup, enemy on-screen checks, and HUD text positioning. In an open world where the player is at (9600, 5400), these viewport-relative coordinates are thousands of pixels from the camera's actual view.

The `camera.worldView` property (a `Phaser.Geom.Rectangle`) is the canonical Phaser 3 API for getting the world-space rectangle visible through the camera. It automatically accounts for camera scroll, zoom, and bounds. The spawn ring must be calculated relative to `worldView` boundaries, not `GAME` constants. Additionally, when the camera zoom changes (0.85x for boss encounters), `worldView` automatically expands, so the spawn ring calculation adapts without any extra code.

**Primary recommendation:** Replace all viewport-relative coordinate checks (`GAME.WIDTH/HEIGHT`) in spawning, bullet cleanup, enemy behavior, and floating text with `camera.worldView`-based calculations. Create a shared utility function `getViewBounds(scene)` that returns the camera's world-space viewport rectangle (or a padded version) for consistent use throughout the codebase.

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| WORLD-05 | Enemies spawn in world-space ring outside camera viewport | `getEdgeSpawnPosition()` in WaveManager currently uses `GAME.WIDTH/HEIGHT` (viewport coords at origin). Must be rewritten to use `camera.worldView` offset by camera scroll position. Pattern documented in Architecture section. |
| WORLD-06 | Enemy spawn uses camera.worldView (adapts to zoom changes) | `camera.worldView` is a `Phaser.Geom.Rectangle` on `BaseCamera` since Phaser 3.11. Width/height automatically scale with camera zoom. When zoom=0.85, worldView expands from 1920x1080 to ~2259x1271, and spawn ring adapts automatically. |
| MIG-04 | All 9 weapons fire correctly after migration | 10 weapons registered in `WEAPON_REGISTRY` (W01-W34). All fire relative to player position (world-space), which is correct. Key issue: bullet cleanup uses `GAME.WIDTH/HEIGHT` viewport bounds (line 280 in WeaponManager.js). W18 RicochetRound bounces off `GAME.WIDTH/HEIGHT` walls. SeekerDrone and EventHorizon also reference GAME bounds. All need migration to `camera.worldView`. |
| MIG-05 | All physics collisions work (bullets, enemies, XP orbs, drops) | Physics groups use Arcade physics with `physics.world.setBounds(0, 0, WORLD.WIDTH, WORLD.HEIGHT)` (already set in Phase 15). Collisions (`setupCollisions()`) are physics overlap-based and position-independent -- they work in world space. Issue is cleanup/recycling: XP orbs removed at `GAME.HEIGHT+100` (line 104 XPManager), ground drops removed at `GAME.HEIGHT+40` (line 215 GroundDropManager), enemy bullets recycled at GAME bounds (line 400-404 GameScene). All need worldView-relative cleanup. |
</phase_requirements>

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Phaser | 3.90.0 | Game framework | Project standard, pinned version |
| phaser3-rex-plugins | 1.80.19 | VirtualJoystick plugin | Already integrated in Phase 16 |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| Vite | 7.3.1 | Dev server + bundler | `npm run dev` for testing |

No new dependencies needed for this phase. All work is internal coordinate system migration.

## Architecture Patterns

### Recommended Project Structure

No new files needed. Changes are within existing files:

```
src/
├── config/constants.js       # No changes needed (GAME + WORLD already exist)
├── systems/WaveManager.js    # Major: getEdgeSpawnPosition(), updateEnemy(), _triggerSwarm(), text positioning
├── systems/WeaponManager.js  # spawnBullet() cleanup bounds
├── systems/XPManager.js      # orb cleanup bounds
├── systems/GroundDropManager.js  # drop cleanup bounds, spawn bounds
├── scenes/GameScene.js       # fireEnemyBullet() cleanup bounds
├── scenes/GameSceneCollisions.js  # No changes (physics overlap is position-independent)
├── entities/EnemyBehaviors.js # bullet cleanup bounds
├── weapons/W18_RicochetRound.js  # wall bounce bounds
├── weapons/SeekerDrone.js    # bullet cleanup bounds
├── weapons/EventHorizon.js   # vortex position
```

### Pattern 1: Camera WorldView Spawn Ring

**What:** Spawn enemies in a ring outside the camera's visible area, using `camera.worldView` for zoom-adaptive positioning.
**When to use:** Every call to `getEdgeSpawnPosition()` and any code that needs to know "what's visible on screen."

```javascript
// Source: Phaser 3.90 BaseCamera.js — camera.worldView is a Phaser.Geom.Rectangle
// worldView.x, worldView.y = top-left corner in world space
// worldView.width, worldView.height = viewport size in world space (scales with zoom)

getEdgeSpawnPosition() {
  const cam = this.scene.cameras.main;
  const wv = cam.worldView; // Phaser.Geom.Rectangle
  const margin = 80; // spawn outside visible area

  const roll = this.random();
  let x, y;

  if (roll < 0.25) {
    // Top edge
    x = wv.x + this.random() * wv.width;
    y = wv.y - margin;
  } else if (roll < 0.50) {
    // Bottom edge
    x = wv.x + this.random() * wv.width;
    y = wv.y + wv.height + margin;
  } else if (roll < 0.75) {
    // Left edge
    x = wv.x - margin;
    y = wv.y + this.random() * wv.height;
  } else {
    // Right edge
    x = wv.x + wv.width + margin;
    y = wv.y + this.random() * wv.height;
  }

  // Clamp to world bounds so enemies don't spawn outside the physics boundary
  x = Phaser.Math.Clamp(x, 0, WORLD.WIDTH);
  y = Phaser.Math.Clamp(y, 0, WORLD.HEIGHT);

  // Safety exclusion: never spawn within 150px of player
  if (this.scene.player?.active) {
    const dist = Math.hypot(x - this.scene.player.x, y - this.scene.player.y);
    if (dist < 150) {
      const angle = Math.atan2(y - this.scene.player.y, x - this.scene.player.x);
      x = this.scene.player.x + Math.cos(angle) * 180;
      y = this.scene.player.y + Math.sin(angle) * 180;
    }
  }

  return { x, y };
}
```

### Pattern 2: WorldView-Based Entity Cleanup

**What:** Replace all `GAME.WIDTH/HEIGHT` boundary checks for entity recycling with camera.worldView-based checks.
**When to use:** Bullet update() functions, XP orb cleanup, ground drop cleanup, enemy out-of-bounds cleanup.

```javascript
// Instead of:
// if (this.y > GAME.HEIGHT + 50 || this.x < -50 || this.x > GAME.WIDTH + 50)

// Use camera.worldView with generous padding:
const cam = scene.cameras.main;
const wv = cam.worldView;
const pad = 200; // generous padding beyond viewport
if (
  this.x < wv.x - pad ||
  this.x > wv.x + wv.width + pad ||
  this.y < wv.y - pad ||
  this.y > wv.y + wv.height + pad
) {
  this.setActive(false).setVisible(false);
  this.body.enable = false;
}
```

### Pattern 3: WorldView-Based On-Screen Check

**What:** Check if an entity is within or near the visible viewport (used for enemy firing logic).
**When to use:** Enemy firing checks, VFX culling, any "is this visible?" check.

```javascript
// Instead of:
// const onScreen = enemy.x > -40 && enemy.x < GAME.WIDTH + 40 && ...

const wv = this.scene.cameras.main.worldView;
const onScreen =
  enemy.x > wv.x - 40 &&
  enemy.x < wv.x + wv.width + 40 &&
  enemy.y > wv.y - 40 &&
  enemy.y < wv.y + wv.height + 40;
```

### Pattern 4: W18 RicochetRound Camera-Relative Bounce

**What:** Bounce bullets off the visible viewport edges rather than fixed GAME coordinates.
**When to use:** W18_RicochetRound bounce timer callback.

```javascript
// Bounce off camera viewport edges (not fixed GAME bounds)
const wv = this.scene.cameras.main.worldView;
if (bullet.x < wv.x + WALL_MARGIN || bullet.x > wv.x + wv.width - WALL_MARGIN) {
  body.setVelocityX(-body.velocity.x);
  bullet.x = Phaser.Math.Clamp(bullet.x, wv.x + WALL_MARGIN + 1, wv.x + wv.width - WALL_MARGIN - 1);
  bounced = true;
}
if (bullet.y < wv.y + WALL_MARGIN || bullet.y > wv.y + wv.height - WALL_MARGIN) {
  body.setVelocityY(-body.velocity.y);
  bullet.y = Phaser.Math.Clamp(bullet.y, wv.y + WALL_MARGIN + 1, wv.y + wv.height - WALL_MARGIN - 1);
  bounced = true;
}
```

### Pattern 5: Floating Text with setScrollFactor(0) for HUD Messages

**What:** Wave announcement texts ("HORDE INCOMING!", "BOSS INCOMING", etc.) must be pinned to viewport, not world-space.
**When to use:** Any text in WaveManager that's meant to be a HUD overlay.

```javascript
// Add setScrollFactor(0) to pin text to viewport
// Use GAME.WIDTH/HEIGHT for viewport-relative positioning (correct for scrollFactor 0)
const txt = this.scene.add.text(
  GAME.WIDTH / 2, GAME.HEIGHT / 2,
  'HORDE INCOMING!',
  { /* styles */ }
).setOrigin(0.5).setDepth(200).setScrollFactor(0);
```

### Anti-Patterns to Avoid

- **Using GAME.WIDTH/HEIGHT for world-space position calculations:** These are viewport dimensions (1920x1080), not world positions. In the open world, the camera viewport could be anywhere from (0,0) to (17280,9720).
- **Hardcoding spawn positions without clamping to WORLD bounds:** Enemies spawned outside world physics bounds will have no collision and drift away forever.
- **Assuming worldView dimensions are constant:** When camera zoom changes (0.85x for boss), worldView.width/height expand. Any code that caches viewport dimensions must re-read worldView each frame.
- **Mixing setScrollFactor(0) text with world-space coordinates:** Text with scrollFactor 0 uses viewport coordinates (0,0 = top-left of screen). Text without scrollFactor uses world coordinates. Don't mix them.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Viewport bounds calculation | Manual scroll + zoom math | `camera.worldView` | Phaser maintains this automatically, accounts for zoom, rotation, bounds |
| Entity visibility check | Custom distance-to-camera calculation | `camera.worldView` contains check | `Phaser.Geom.Rectangle.Contains(wv, x, y)` is built-in |
| World bounds clamping | Manual min/max | `Phaser.Math.Clamp` | Standard Phaser utility, handles edge cases |

**Key insight:** `camera.worldView` is updated every frame by Phaser's camera system. It already handles zoom, scroll, and bounds. Never manually calculate what the camera can see.

## Common Pitfalls

### Pitfall 1: Forgetting setScrollFactor(0) on HUD Overlay Text
**What goes wrong:** Text created at `GAME.WIDTH/2, GAME.HEIGHT/2` appears at world position (960, 540) instead of screen center. When the player is at (9600, 5400), this text is thousands of pixels off-screen.
**Why it happens:** WaveManager creates announcement texts ("BOSS INCOMING", "HORDE INCOMING", wave clear text) without `setScrollFactor(0)`. This was fine pre-Phase 15 when the camera didn't follow the player.
**How to avoid:** Add `.setScrollFactor(0)` to ALL text objects in WaveManager that are HUD overlays. Use `GAME.WIDTH/HEIGHT` for positioning (correct since scrollFactor(0) makes them viewport-relative).
**Warning signs:** Text doesn't appear during gameplay even though the code runs. Console shows no errors.

### Pitfall 2: Enemy Bullet Cleanup at GAME Bounds (Already Noted in STATE.md)
**What goes wrong:** Enemy bullets spawned at world center (near the player at 9600,5400) are immediately recycled because their `update()` function checks against `GAME.HEIGHT + 50` (1130) and `GAME.WIDTH + 50` (1970). Since the bullets start at y=5400, they're immediately "out of bounds."
**Why it happens:** `fireEnemyBullet()` in GameScene.js (line 400-404) uses `GAME.HEIGHT/WIDTH` for cleanup. This was correct when the world was viewport-sized.
**How to avoid:** Replace with `camera.worldView` plus generous padding. The STATE.md explicitly calls this out: "Bullet cleanup bounds (GAME vs WORLD) deferred to Phase 18."
**Warning signs:** Enemy bullets vanish immediately after spawning. No enemy projectiles visible.

### Pitfall 3: XP Orbs and Ground Drops Disappearing
**What goes wrong:** XP orbs spawned at enemy death position (world-space) are immediately cleaned up because `XPManager.update()` checks `orb.y > GAME.HEIGHT + 100`. Ground drops have similar issue with `drop.y > GAME.HEIGHT + 40`.
**Why it happens:** Same pattern as bullet cleanup — GAME bounds used for world-space entities.
**How to avoid:** Replace with camera.worldView-relative checks for cleanup.
**Warning signs:** No XP orbs or ground drops appear despite enemies dying.

### Pitfall 4: Enemies Spawning at World Origin
**What goes wrong:** If `getEdgeSpawnPosition()` isn't updated, enemies spawn in a ring around (0-1920, 0-1080) — the original viewport area. When the player is at (9600, 5400), enemies spawn 8000+ pixels away and are never seen.
**Why it happens:** `getEdgeSpawnPosition()` uses `GAME.WIDTH/HEIGHT` as absolute spawn coordinates.
**How to avoid:** Use `camera.worldView` to calculate spawn positions relative to the camera's current view.
**Warning signs:** Wave progresses but no enemies are visible. `getAliveCount()` returns non-zero but enemies are off-screen.

### Pitfall 5: W18 RicochetRound Bullets Vanishing
**What goes wrong:** Ricochet bullets bounce off the rectangle (0-1920, 0-1080). When the player is at (9600, 5400), bullets bounce off walls thousands of pixels away from the player, creating bizarre behavior or immediate cleanup.
**Why it happens:** W18 uses `GAME.WIDTH/HEIGHT` for wall bounce coordinates.
**How to avoid:** Use `camera.worldView` for wall bounce boundaries.
**Warning signs:** Ricochet bullets fire but never bounce visibly. They either vanish or bounce off invisible walls far off-screen.

### Pitfall 6: Enemy "On-Screen" Check for Firing
**What goes wrong:** Elite enemies only fire when the `onScreen` check passes (WaveManager line 991-995). This check uses `GAME.WIDTH/HEIGHT`. In the open world, enemies at the player's position (9600, 5400) fail the check because 9600 > GAME.WIDTH + 40. No enemies ever fire.
**Why it happens:** On-screen check uses viewport origin coordinates, not camera-relative world coordinates.
**How to avoid:** Replace with `camera.worldView`-based check.
**Warning signs:** Elite enemies approach the player but never shoot. No enemy bullet collision events.

### Pitfall 7: Enemy Out-of-Bounds Cleanup Using GAME Bounds
**What goes wrong:** `updateEnemy()` destroys enemies that wander beyond `GAME.WIDTH + 600` or `GAME.HEIGHT + 600` (lines 1015-1019). Enemies spawned at world positions like (9600, 5400) are immediately classified as "far off edge" because 9600 > 2520.
**Why it happens:** Safety cleanup uses GAME-relative bounds.
**How to avoid:** Use `camera.worldView` plus generous padding for cleanup, or use distance-from-player check.
**Warning signs:** Enemies are immediately destroyed after spawning. Wave counts never build up.

### Pitfall 8: Crimson Phase-Shift Reappear Position Uses GAME Bounds
**What goes wrong:** Crimson enemy phase-shift (WaveManager line 936-937) clamps reappear position to `GAME.WIDTH - 40` (1880). When the player is at (9600, 5400), this teleports the crimson enemy to (1880, 1040) — far from the player.
**Why it happens:** `Phaser.Math.Clamp` uses `GAME.WIDTH/HEIGHT` instead of `WORLD.WIDTH/HEIGHT` or camera-relative bounds.
**How to avoid:** Clamp to `WORLD.WIDTH/HEIGHT` (the full world boundary) since the teleport is player-relative (already uses player position for center).
**Warning signs:** Crimson enemies teleport off-screen during phase-shift. They "disappear" and never reappear visually.

### Pitfall 9: GroundDropManager Spawn Area Constants
**What goes wrong:** `SPAWN_X_MAX = GAME.WIDTH - 80` and `SPAWN_Y_MAX = GAME.HEIGHT - 220` are used for ground drop spawn positions. These are at (1840, 860), far from the player at world center.
**Why it happens:** GroundDropManager was written for viewport-sized world.
**How to avoid:** Ground drops are spawned at enemy death positions (CombatUtils.killEnemy passes `x, y`), so the spawn position is already correct. The `SPAWN_X_MIN/MAX` constants are used for forced spawns — update these to be relative to the player's position or camera.worldView.
**Warning signs:** Forced ground drop spawns (e.g., bomb from bomber death) appear at (0-1840, 200-860) in world space, far from the player.

## Code Examples

### Complete getEdgeSpawnPosition() Rewrite

```javascript
// Source: Phaser 3.90 BaseCamera.js — camera.worldView
getEdgeSpawnPosition() {
  const cam = this.scene.cameras.main;
  const wv = cam.worldView;
  const margin = 80; // pixels outside visible area

  const roll = this.random();
  let x, y;

  if (roll < 0.25) {
    x = wv.x + this.random() * wv.width;
    y = wv.y - margin;
  } else if (roll < 0.50) {
    x = wv.x + this.random() * wv.width;
    y = wv.y + wv.height + margin;
  } else if (roll < 0.75) {
    x = wv.x - margin;
    y = wv.y + this.random() * wv.height;
  } else {
    x = wv.x + wv.width + margin;
    y = wv.y + this.random() * wv.height;
  }

  // Clamp to world physics bounds
  x = Phaser.Math.Clamp(x, 20, WORLD.WIDTH - 20);
  y = Phaser.Math.Clamp(y, 20, WORLD.HEIGHT - 20);

  // Safety: never spawn within 150px of player
  if (this.scene.player?.active) {
    const dist = Math.hypot(x - this.scene.player.x, y - this.scene.player.y);
    if (dist < 150) {
      const angle = Math.atan2(y - this.scene.player.y, x - this.scene.player.x);
      x = this.scene.player.x + Math.cos(angle) * 180;
      y = this.scene.player.y + Math.sin(angle) * 180;
    }
  }

  return { x, y };
}
```

### WorldView-Based Bullet Cleanup (for WeaponManager.spawnBullet)

```javascript
// In WeaponManager.spawnBullet() — replace the bullet.update closure
b.update = function () {
  const cam = scene.cameras.main;
  const wv = cam.worldView;
  const pad = 200; // generous padding
  if (
    this.x < wv.x - pad ||
    this.x > wv.x + wv.width + pad ||
    this.y < wv.y - pad ||
    this.y > wv.y + wv.height + pad
  ) {
    this.setActive(false).setVisible(false);
    this.body.enable = false;
  }
};
```

### Floating Text Fix for WaveManager

```javascript
// _triggerSwarm() — add setScrollFactor(0)
const txt = this.scene.add.text(
  GAME.WIDTH / 2, GAME.HEIGHT / 2 - 100,
  'HORDE INCOMING!',
  { /* styles */ }
).setOrigin(0.5).setDepth(200).setScale(0).setAlpha(1).setScrollFactor(0);
// Same for _showAnnounceText() and _showClearText()
```

## Comprehensive GAME.WIDTH/HEIGHT Audit

All files requiring changes, with specific line references:

### WaveManager.js (CRITICAL — highest impact)
| Line(s) | Current | Fix |
|---------|---------|-----|
| 233-234 | `GAME.WIDTH/2, GAME.HEIGHT/2` in `_enterClear()` text | Add `setScrollFactor(0)` — positions are correct for viewport-relative |
| 385, 396 | Swarm text at `GAME.WIDTH/2, GAME.HEIGHT/2 - 100` | Add `setScrollFactor(0)` |
| 476 | Announce text at `GAME.WIDTH/2` | Add `setScrollFactor(0)` |
| 520-521 | Clear text at `GAME.WIDTH/2, GAME.HEIGHT/2` | Add `setScrollFactor(0)` |
| 707-713 | `getEdgeSpawnPosition()` — 4 edges use `GAME.WIDTH/HEIGHT` | Replace with `camera.worldView` |
| 933-937 | Crimson phase-shift clamp uses `GAME.WIDTH/HEIGHT` | Use `WORLD.WIDTH/HEIGHT` |
| 991-995 | On-screen check for enemy firing | Use `camera.worldView` |
| 1015-1019 | Enemy out-of-bounds cleanup | Use `camera.worldView` + padding or distance-from-player |

### WeaponManager.js
| Line(s) | Current | Fix |
|---------|---------|-----|
| 280 | Bullet cleanup at `GAME.HEIGHT/WIDTH + 50` | Use `camera.worldView` + 200px padding |

### GameScene.js
| Line(s) | Current | Fix |
|---------|---------|-----|
| 400-404 | Enemy bullet cleanup at `GAME.HEIGHT/WIDTH + 50` | Use `camera.worldView` + 200px padding |
| 818-819 | Sandbox `spawnEnemy` uses `GAME.WIDTH/HEIGHT` for positions | Use `camera.worldView` for sandbox spawn positions |

### XPManager.js
| Line(s) | Current | Fix |
|---------|---------|-----|
| 104 | Orb cleanup at `GAME.HEIGHT + 100` / `GAME.WIDTH + 100` | Use `camera.worldView` + generous padding |

### GroundDropManager.js
| Line(s) | Current | Fix |
|---------|---------|-----|
| 6-8 | `SPAWN_X_MAX = GAME.WIDTH - 80`, etc. | Dynamic calculation from camera.worldView or remove entirely (drops spawn at enemy death position) |
| 215 | Drop cleanup at `GAME.HEIGHT + 40` | Use `camera.worldView` + padding |

### EnemyBehaviors.js
| Line(s) | Current | Fix |
|---------|---------|-----|
| 40-43 | Aimed bullet cleanup at `GAME.HEIGHT/WIDTH + 50` | Use `camera.worldView` + 200px padding |
| 86-89 | Formation leader bullet cleanup | Same fix |

### W18_RicochetRound.js
| Line(s) | Current | Fix |
|---------|---------|-----|
| 91-98 | Wall bounce at `GAME.WIDTH/HEIGHT` boundaries | Use `camera.worldView` boundaries |

### SeekerDrone.js
| Line(s) | Current | Fix |
|---------|---------|-----|
| 47-48 | Drone cleanup at `GAME.HEIGHT/WIDTH + 50` | Use `camera.worldView` + 200px padding |

### EventHorizon.js
| Line(s) | Current | Fix |
|---------|---------|-----|
| 7 | Vortex position at `GAME.WIDTH/2` | Use player position or `camera.worldView` center |

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Viewport-sized world (GAME = WORLD) | Open world (19200x10800) with camera follow | Phase 15 (2026-03-28) | All position calculations must account for camera scroll |
| `GAME.WIDTH/HEIGHT` for entity bounds | `camera.worldView` for visibility checks | Phase 18 (this phase) | Every file listed in audit needs updating |
| Fixed spawn positions | Camera-relative spawn ring | Phase 18 (this phase) | Enemies spawn from all directions relative to player |

## Open Questions

1. **Should bullet cleanup use camera.worldView or distance-from-player?**
   - What we know: Both approaches work. `camera.worldView` + padding is consistent with the rest of the migration. Distance-from-player would survive zoom changes better but is more expensive to compute per bullet.
   - What's unclear: Performance at 80+ active bullets per frame with camera.worldView reads.
   - Recommendation: Use `camera.worldView` for consistency. The worldView rectangle is cached by Phaser and reading it is O(1). Store a reference to `scene.cameras.main` in closures to avoid property chain traversal each frame.

2. **W18 RicochetRound bounce behavior at world edges**
   - What we know: Currently bounces off viewport edges. In open world, it should bounce off the visible viewport edges (camera.worldView), not world bounds.
   - What's unclear: When player is near a world edge, the spawn ring gets clamped but the ricochet should still bounce off the visible viewport.
   - Recommendation: Bounce off `camera.worldView` edges. This gives the expected "bounce around the screen" visual feedback regardless of player position.

3. **GroundDropManager SPAWN_X_MIN/MAX constants**
   - What we know: These are only used for forced spawns. Normal drops spawn at enemy death position (correct in world space). The constants at lines 6-8 are calculated from GAME constants at module load time.
   - What's unclear: Are forced spawns ever called with these constants, or always with enemy position?
   - Recommendation: Investigate call sites. If they're always called with position params, remove the constants. If used, make them dynamic from camera.worldView.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | None installed (no jest/vitest/mocha in devDependencies) |
| Config file | None |
| Quick run command | `npm run dev` + manual browser verification |
| Full suite command | `npm run build` (zero-error Vite build) |
| Estimated runtime | ~5 seconds (build), ~30 seconds (manual verification) |

### Phase Requirements -> Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| WORLD-05 | Enemies spawn in ring outside camera viewport | manual-only | Open game, move player to world corner, verify enemies approach from off-screen | N/A |
| WORLD-06 | Spawn ring adapts to camera zoom | manual-only | Trigger boss wave (zoom 0.85x), verify enemies don't spawn inside viewport | N/A |
| MIG-04 | All 10 weapons fire correctly | manual-only | Dev mode: equip each weapon, verify firing with no console errors | N/A |
| MIG-05 | Physics collisions work correctly | manual-only | Kill enemies, verify XP orbs appear + collect, ground drops appear, bullets hit | N/A |

**Justification for manual-only:** This is a browser-based Phaser game with no test framework. All verification requires running the game in a browser and observing visual behavior. The `npm run build` command verifies zero JS errors at build time.

### Nyquist Sampling Rate
- **Minimum sample interval:** After every task -> run: `npm run build` (verify no build errors)
- **Full suite trigger:** Before marking phase complete -> run game in browser, walk to all 4 world corners, trigger wave 1, verify enemy spawning + weapon firing
- **Phase-complete gate:** Manual browser verification + zero console errors
- **Estimated feedback latency per task:** ~5 seconds (build), ~60 seconds (manual game verification)

### Wave 0 Gaps (must be created before implementation)
- No test framework to set up (game is verified manually via browser)
- Build check (`npm run build`) serves as the automated validation gate
- Browser-based verification is the only meaningful test for visual game behavior

## Sources

### Primary (HIGH confidence)
- Phaser 3.90.0 source code (`node_modules/phaser/src/cameras/2d/BaseCamera.js`) — `camera.worldView` is a `Phaser.Geom.Rectangle`, readonly, updated every frame
- Codebase inspection of `WaveManager.js`, `WeaponManager.js`, `GameScene.js`, `XPManager.js`, `GroundDropManager.js`, `EnemyBehaviors.js`, `W18_RicochetRound.js`
- `STATE.md` accumulated decisions — explicitly calls out "Bullet cleanup bounds (GAME vs WORLD) deferred to Phase 18"

### Secondary (MEDIUM confidence)
- `WORLD` constants verified in `constants.js` (WIDTH: 19200, HEIGHT: 10800, CENTER_X: 9600, CENTER_Y: 5400)
- Camera setup verified in `GameScene.js` (setBounds + startFollow with lerp 0.08)

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — no new dependencies, all existing Phaser 3.90 APIs
- Architecture: HIGH — camera.worldView pattern is well-documented in Phaser source, verified in node_modules
- Pitfalls: HIGH — comprehensive line-by-line audit of all GAME.WIDTH/HEIGHT references completed
- Code examples: HIGH — based on verified Phaser 3.90 API from source code

**Research date:** 2026-03-28
**Valid until:** 2026-04-28 (stable — Phaser 3.90 is pinned, no version changes expected)
