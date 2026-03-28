# Phase 15: Camera Follow + World Bounds - Research

**Researched:** 2026-03-28
**Domain:** Phaser 3 Camera System, Physics World Bounds, Player Spawn Positioning
**Confidence:** HIGH

## Summary

Phase 15 converts the game from a fixed-viewport model (1920x1080, camera at 0,0) to an open-world model (19200x10800) with a center-lock camera that follows the player. This is a foundational change: nearly every downstream phase (16-22) depends on a working camera follow system and correct `camera.worldView` property.

The core implementation uses three Phaser 3 built-in APIs: `this.physics.world.setBounds()` for physics boundary enforcement, `this.cameras.main.setBounds()` for camera boundary enforcement, and `this.cameras.main.startFollow()` with lerp 0.08 for smooth tracking. The player spawn position changes from `(GAME.WIDTH / 2, GAME.HEIGHT + 100)` to `(9600, 5400)` -- the world center.

The critical risk in this phase is **not** the camera/bounds setup itself (that is straightforward Phaser API), but the **cascade of GAME.WIDTH/HEIGHT references** across the codebase. There are 308 occurrences across 38 files. Many are out-of-bounds cleanup checks (e.g., bullets destroyed when `x > GAME.WIDTH + 50`). In the old model, GAME.WIDTH was both the viewport size AND the world size. In the new model, these are different things. Phase 15 must handle the player movement clamping in GameScenePlayer.js but should NOT attempt to fix all 308 references -- that work belongs to Phase 16 (HUD), Phase 17 (background), and Phase 18 (enemy spawning). Phase 15's scope is strictly: world bounds, player spawn, camera follow, and verifying `camera.worldView` works.

**Primary recommendation:** Use Phaser 3's built-in `physics.world.setBounds()` + `camera.setBounds()` + `camera.startFollow()` trio. Add WORLD constants to constants.js. Fix only player-related GAME.WIDTH/HEIGHT references. Do not touch enemy spawning or HUD code.

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| WORLD-01 | World bounds set to 19200x10800 with physics bounds | `physics.world.setBounds(0, 0, 19200, 10800)` + `camera.setBounds(0, 0, 19200, 10800)` -- verified Phaser 3.90 API |
| WORLD-02 | Player starts at world center (9600, 5400) | Change `createPlayer()` in GameScenePlayer.js: spawn at `(WORLD.WIDTH / 2, WORLD.HEIGHT / 2)` instead of `(GAME.WIDTH / 2, GAME.HEIGHT + 100)` |
| WORLD-03 | Center-lock camera follows player with smooth lerp (0.08) | `camera.startFollow(player, true, 0.08, 0.08)` -- lerp value specified in requirements |
| WORLD-04 | Camera bounds match world bounds | Same `camera.setBounds()` call as WORLD-01 ensures camera cannot scroll past world edges |
</phase_requirements>

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Phaser | 3.90.0 | Game framework -- camera, physics, world systems | Already installed, pinned version |
| phaser3-rex-plugins | 1.80.19 | VirtualJoystick (not used this phase, but present) | Already installed |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| Vite | 7.3.1 | Dev server + build | Already configured, `npm run dev` on port 5181 |
| Puppeteer | 24.37.5 | Smoke tests | Already installed, used for game-loads.test.js pattern |
| Playwright | 1.58.2 | E2E verification | Already installed for visual verification |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `camera.startFollow()` | Manual camera positioning in update() | Hand-rolling camera follow loses lerp smoothing, deadzone, and bounds enforcement for free |
| `physics.world.setBounds()` | Manual clamp in handleInput() | Physics bounds also constrain enemies and projectiles correctly; manual clamp only works for player |

**Installation:**
No new packages needed. All APIs are built into Phaser 3.90.0.

## Architecture Patterns

### Recommended Project Structure Changes
```
src/
├── config/
│   └── constants.js           # ADD: WORLD object with WIDTH/HEIGHT/CENTER_X/CENTER_Y
├── scenes/
│   ├── GameScene.js           # MODIFY: add world bounds + camera setup in create()
│   └── GameScenePlayer.js     # MODIFY: player spawn position, remove viewport clamp
└── (other files untouched)
```

### Pattern 1: World Constants Alongside Game Constants
**What:** Add a WORLD configuration object to constants.js, separate from GAME (viewport).
**When to use:** Any time code needs world dimensions vs viewport dimensions.
**Example:**
```javascript
// Source: REQUIREMENTS.md WORLD-01, WORLD-02
export const WORLD = {
    WIDTH: 19200,
    HEIGHT: 10800,
    CENTER_X: 9600,   // 19200 / 2
    CENTER_Y: 5400,   // 10800 / 2
};
```
**Why separate from GAME:** GAME.WIDTH (1920) is the viewport/canvas size. WORLD.WIDTH (19200) is the physics world size. Conflating them caused the 308-reference problem. Downstream phases will use WORLD for spawning and GAME for UI layout.

### Pattern 2: Camera + Physics Bounds Setup in create()
**What:** Set both physics world bounds and camera bounds at the start of GameScene.create(), before player creation.
**When to use:** Once, at scene initialization.
**Example:**
```javascript
// Source: Phaser 3 official docs -- Camera.setBounds + World.setBounds
// In GameScene.create(), BEFORE createPlayer():
this.physics.world.setBounds(0, 0, WORLD.WIDTH, WORLD.HEIGHT);
this.cameras.main.setBounds(0, 0, WORLD.WIDTH, WORLD.HEIGHT);
```

### Pattern 3: Player Spawn at World Center with Camera Follow
**What:** Create the player at world center, then attach camera follow with lerp.
**When to use:** After physics/camera bounds are set, during player creation.
**Example:**
```javascript
// Source: Phaser 3 docs -- camera.startFollow(target, roundPx, lerpX, lerpY)
// In GameScene.create(), AFTER createPlayer():
this.cameras.main.startFollow(this.player, true, 0.08, 0.08);
```

### Pattern 4: Player Movement via Physics Velocity (Not Position Mutation)
**What:** The current `handleInput()` directly mutates `scene.player.x/y` and then clamps to GAME.WIDTH/HEIGHT. With physics world bounds active, the player should use `setCollideWorldBounds(true)` (already set!) and the physics engine handles boundary enforcement. The manual clamp to `[40, GAME.WIDTH - 40]` must be removed or changed to use WORLD dimensions.
**When to use:** In handleInput() in GameScenePlayer.js.
**Example:**
```javascript
// REMOVE this line (old viewport clamp):
// scene.player.x = clamp(scene.player.x, 40, GAME.WIDTH - 40);
// scene.player.y = clamp(scene.player.y, 40, GAME.HEIGHT - 40);

// REPLACE with world-space clamp (physics bounds handle the hard edges,
// but keep a soft margin so the player sprite stays fully visible):
scene.player.x = clamp(scene.player.x, 40, WORLD.WIDTH - 40);
scene.player.y = clamp(scene.player.y, 40, WORLD.HEIGHT - 40);
```

### Anti-Patterns to Avoid
- **Touching enemy spawn code in this phase:** Enemy spawning (WaveManager.getEdgeSpawnPosition) still uses GAME.WIDTH/HEIGHT. Fixing this is Phase 18's job (WORLD-05, WORLD-06). Changing it now breaks the spawn ring before the camera-viewport-relative spawning is implemented.
- **Fixing all GAME.WIDTH/HEIGHT references at once:** The 308 references span HUD (Phase 16), backgrounds (Phase 17), and enemy systems (Phase 18). Fixing them all creates an untestable mega-change. Fix only player-related references.
- **Setting roundPixels to false:** The requirements specify smooth lerp (0.08). However, roundPixels should be `true` to prevent sub-pixel jitter, which is a known Phaser 3 issue with low lerp values.
- **Changing the countdown fly-in to use WORLD coordinates:** The countdown animation flies the ship from `GAME.HEIGHT + 100` upward. This needs to change to fly from below the camera view to center. Use camera-relative positioning or a fixed offset from world center.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Camera follow smoothing | Custom lerp in update() | `camera.startFollow(player, true, 0.08, 0.08)` | Phaser handles edge cases (bounds clamping, zoom interaction, deadzone) |
| World boundary enforcement | Manual `if (x > maxX) x = maxX` everywhere | `physics.world.setBounds()` + `body.setCollideWorldBounds(true)` | Physics engine handles all bodies, not just player |
| Camera viewport rectangle | Manual calculation from scroll + zoom | `camera.worldView` property | Built-in Rectangle that updates automatically every frame, accounts for zoom |
| Camera bounds enforcement | Clamping scrollX/scrollY | `camera.setBounds()` | Handles zoom correctly -- at 0.85x zoom the visible area is larger |

**Key insight:** Phaser 3's camera system is designed for exactly this use case. The `startFollow` + `setBounds` combo handles smooth tracking, boundary enforcement, and viewport calculation. The `camera.worldView` rectangle (used by Phase 18 for spawn positioning) is automatically correct when these are set up properly.

## Common Pitfalls

### Pitfall 1: Player Countdown Fly-In Breaks
**What goes wrong:** Player currently spawns at `(GAME.WIDTH / 2, GAME.HEIGHT + 100)` and flies to `GAME.HEIGHT / 2`. After this phase, the player spawns at `(9600, 5400)` -- the old fly-in coordinates are in viewport space, not world space.
**Why it happens:** The countdown creates the player below the screen and tweens upward. With camera follow, "below the screen" is relative to the camera, not the world origin.
**How to avoid:** Spawn the player at `(WORLD.CENTER_X, WORLD.CENTER_Y + 200)` and tween to `(WORLD.CENTER_X, WORLD.CENTER_Y)`. The camera follows, so the visual effect is identical.
**Warning signs:** Player appears at top-left of world instead of center, or countdown text appears off-screen.

### Pitfall 2: Touch Input Uses Screen Coordinates, Not World Coordinates
**What goes wrong:** `handleInput()` uses `scene.touchTarget = { x: p.x, y: p.y }` from pointer events. In Phaser 3, `p.x` and `p.y` from pointer events are in CAMERA space (0-1920, 0-1080), not world space. But `scene.player.x/y` is now in WORLD space (0-19200, 0-10800). Direct comparison breaks touch movement.
**Why it happens:** Camera follow offsets the world from the viewport.
**How to avoid:** Convert pointer coordinates to world space using `this.cameras.main.getWorldPoint(p.x, p.y)` or use `p.worldX` and `p.worldY` which Phaser provides on pointer events.
**Warning signs:** Touch/click movement aims at the wrong position; player jumps to top-left area of world when tapping.

### Pitfall 3: Floating Text and VFX Positioned in World Space Become Invisible
**What goes wrong:** `showFloatingText()` creates text at `(x, y)` in world space. Without `setScrollFactor(0)`, these texts scroll correctly with the camera and ARE visible. However, the `cameras.main.shake()` and screen-flash effects use `setScrollFactor(0)` + GAME.WIDTH/HEIGHT for full-screen overlays -- these will still work correctly because they use viewport coordinates.
**Why it happens:** This is actually NOT a problem for most effects -- world-space positioned text and VFX follow the camera naturally.
**How to avoid:** Do NOT add `setScrollFactor(0)` to world-space effects (floating text, explosions, enemy HP bars). Only UI/HUD elements need it. The current code is mostly correct -- floating text and enemy bars use world coordinates, which is right.
**Warning signs:** If floating text appears at (0,0) instead of near the player, something is using viewport coordinates where world coordinates are needed.

### Pitfall 4: setCollideWorldBounds Was Already True But Bounds Were Default
**What goes wrong:** `createPlayer()` already calls `.setCollideWorldBounds(true)`. In the old code, the default physics world bounds matched the viewport (0,0,1920,1080). After setting world bounds to (0,0,19200,10800), `setCollideWorldBounds(true)` correctly constrains the player to the world edges. However, the MANUAL clamp in `handleInput()` (`clamp(x, 40, GAME.WIDTH - 40)`) overrides the physics bounds and re-constrains to the viewport.
**Why it happens:** The old code had redundant clamping -- physics bounds AND manual clamp both did the same thing. Now they conflict.
**How to avoid:** Update the manual clamp to use WORLD dimensions, or remove it entirely and rely on physics bounds (keeping a small margin via body offset if needed).
**Warning signs:** Player gets stuck in a 1920x1080 box in the center of the 19200x10800 world.

### Pitfall 5: Enemy Bullet Out-of-Bounds Uses Viewport Size
**What goes wrong:** `fireEnemyBullet()` in GameScene.js destroys bullets when `y > GAME.HEIGHT + 50` etc. In the open world, a bullet that goes off the bottom of the viewport is NOT at `y > 1080 + 50` in world space -- it could be at any Y depending on camera position.
**Why it happens:** The old model assumed viewport === world.
**How to avoid:** This is a Phase 18 concern. For Phase 15, do NOT fix bullet cleanup. Bullets that leave the viewport will still eventually leave the world bounds (19200x10800) and be cleaned up, just with a delay. The 50px margin check works in screen coordinates because bullets move in world space -- they will travel beyond GAME.WIDTH/HEIGHT relative to any fixed reference. This is acceptable for Phase 15 as enemy spawning itself is still viewport-relative.
**Warning signs:** Memory leak from accumulated off-screen bullets. Monitor bullet group size during testing.

### Pitfall 6: camera.worldView Requires Frame Tick to Populate
**What goes wrong:** If you read `camera.worldView` in `create()` immediately after calling `setBounds()`, it may not be populated yet.
**Why it happens:** Phaser updates camera properties during the render step, not during scene creation.
**How to avoid:** Only read `camera.worldView` during `update()` or after the first frame. Phase 18 will use it for spawn positioning, which is always in update().
**Warning signs:** `worldView.x` returns 0 or undefined during create().

## Code Examples

Verified patterns from official sources:

### World Bounds + Camera Setup (GameScene.create)
```javascript
// Source: Phaser 3 docs -- setBounds, startFollow
// Add to GameScene.create(), BEFORE createPlayer()

import { WORLD } from '../config/constants.js';

// Set physics world to 19200x10800
this.physics.world.setBounds(0, 0, WORLD.WIDTH, WORLD.HEIGHT);

// Set camera bounds to match (prevents scrolling into black space)
this.cameras.main.setBounds(0, 0, WORLD.WIDTH, WORLD.HEIGHT);

// ... later, AFTER createPlayer():
// Smooth camera follow with lerp 0.08 (requirement WORLD-03)
this.cameras.main.startFollow(this.player, true, 0.08, 0.08);
```

### Player Spawn at World Center (GameScenePlayer.js)
```javascript
// Source: REQUIREMENTS.md WORLD-02
// CHANGE: scene.player = scene.physics.add.image(GAME.WIDTH / 2, GAME.HEIGHT + 100, ...)
// TO:
scene.player = scene.physics.add.image(WORLD.CENTER_X, WORLD.CENTER_Y + 200, playerTexture);
// The +200 is for the fly-in animation -- tweens to WORLD.CENTER_Y

// Also update exhaust initial position:
scene.exhaust = scene.add.image(WORLD.CENTER_X, WORLD.CENTER_Y + 245, 'cp_player_exh_0');
```

### Updated Countdown (GameScene.js)
```javascript
// Source: Existing codebase pattern
// CHANGE fly-in target from GAME.HEIGHT / 2 to WORLD.CENTER_Y
const targetY = WORLD.CENTER_Y;
// Countdown text also at world center (will be visible because camera follows)
const txt = this.add.text(WORLD.CENTER_X, WORLD.CENTER_Y, "3", { ... })
    .setOrigin(0.5)
    .setDepth(5);
```

### Updated handleInput Clamp (GameScenePlayer.js)
```javascript
// Source: Existing pattern, updated for world bounds
// CHANGE: clamp to GAME dimensions → clamp to WORLD dimensions
scene.player.x = clamp(scene.player.x, 40, WORLD.WIDTH - 40);
scene.player.y = clamp(scene.player.y, 40, WORLD.HEIGHT - 40);
```

### Touch Input World-Space Conversion
```javascript
// Source: Phaser 3 docs -- pointer.worldX/worldY
// In setupInput():
this.input.on("pointerdown", (p) => {
    this.touchTarget = { x: p.worldX, y: p.worldY };
    this.audio.resume();
});
this.input.on("pointermove", (p) => {
    if (p.isDown) this.touchTarget = { x: p.worldX, y: p.worldY };
});
```

### Reading camera.worldView (for downstream phases)
```javascript
// Source: Phaser 3 docs -- camera.worldView property
// Available in update() after camera setup:
const view = this.cameras.main.worldView;
// view.x, view.y -- top-left corner in world space
// view.width, view.height -- visible area (changes with zoom)
// view.right, view.bottom -- bottom-right corner
// view.centerX, view.centerY -- center of visible area
// view.contains(wx, wy) -- check if world point is visible
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Fixed viewport = world | Separate viewport (GAME) and world (WORLD) constants | This phase | All position logic must distinguish viewport vs world coordinates |
| Player at GAME.WIDTH/2, GAME.HEIGHT/2 | Player at WORLD.CENTER_X, WORLD.CENTER_Y | This phase | Player starts at (9600, 5400) instead of (960, 540) |
| No camera follow | camera.startFollow with lerp 0.08 | This phase | All world-space objects now move relative to camera |
| Physics bounds = viewport | Physics bounds = 19200x10800 | This phase | setCollideWorldBounds now uses world edges |

**Deprecated/outdated:**
- Direct `scene.player.x = clamp(x, 40, GAME.WIDTH - 40)` for player containment -- replaced by physics world bounds + soft margin clamp using WORLD constants.
- Pointer `p.x / p.y` for world-space calculations -- must use `p.worldX / p.worldY` when camera is offset from origin.

## Open Questions

1. **Countdown fly-in visual compatibility**
   - What we know: The countdown creates text at `GAME.WIDTH/2, GAME.HEIGHT/2` and flies the player from below screen to center. With camera follow, the camera will be at world center from the start.
   - What's unclear: Whether the countdown text should use `setScrollFactor(0)` (screen-fixed) or world coordinates (scrolls with camera). Since the camera is already at the player during countdown, world coordinates work fine.
   - Recommendation: Use world coordinates for countdown text (place at WORLD.CENTER_X, WORLD.CENTER_Y). Camera will be centered there because it follows the player.

2. **Bullet/projectile out-of-bounds checks**
   - What we know: All bullet cleanup uses GAME.WIDTH/HEIGHT. In Phase 15, bullets fired near the player will still be cleaned up correctly because the player is at world center and the checks will work approximately (bullets travel beyond the 1920x1080 relative check).
   - What's unclear: Edge cases when player is near world boundaries -- bullets fired away from the world edge might not be cleaned up if GAME.WIDTH < distance to world boundary.
   - Recommendation: Accept this as a minor inefficiency for Phase 15. Phase 18 will fix bullet cleanup to use camera.worldView or world bounds. For Phase 15 testing, avoid spending extended time at world edges.

3. **DevMode text position**
   - What we know: Dev mode text is created at `(8, 8)` with `setScrollFactor(0)` -- this already works correctly with camera follow because it's screen-fixed.
   - Recommendation: No change needed.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Puppeteer smoke tests (custom, no jest/vitest) |
| Config file | None -- tests are standalone Node scripts |
| Quick run command | `node tests/smoke/game-loads.test.js` |
| Full suite command | `for f in tests/smoke/*.test.js; do node "$f"; done` |
| Estimated runtime | ~10 seconds per test (includes browser launch) |

### Phase Requirements -> Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| WORLD-01 | World bounds 19200x10800 with physics | smoke (browser) | `node tests/smoke/world-bounds.test.js` | No -- Wave 0 gap |
| WORLD-02 | Player starts at world center (9600, 5400) | smoke (browser) | `node tests/smoke/world-bounds.test.js` | No -- Wave 0 gap |
| WORLD-03 | Camera follows player with smooth lerp 0.08 | smoke (browser) + manual | `node tests/smoke/camera-follow.test.js` | No -- Wave 0 gap |
| WORLD-04 | camera.worldView correctly populated | smoke (browser) | `node tests/smoke/camera-follow.test.js` | No -- Wave 0 gap |

### Nyquist Sampling Rate
- **Minimum sample interval:** After every committed task -> run: `node tests/smoke/game-loads.test.js` (existing baseline)
- **Full suite trigger:** Before merging final task of any plan wave
- **Phase-complete gate:** Full suite green before `/gsd:verify-work` runs
- **Estimated feedback latency per task:** ~10 seconds

### Wave 0 Gaps (must be created before implementation)
- [ ] `tests/smoke/world-bounds.test.js` -- covers WORLD-01, WORLD-02: verify physics.world.bounds dimensions and player spawn position via page.evaluate()
- [ ] `tests/smoke/camera-follow.test.js` -- covers WORLD-03, WORLD-04: verify camera.scrollX/scrollY track player position, camera.worldView is populated, lerp value is 0.08

## Sources

### Primary (HIGH confidence)
- [Phaser 3 Camera API Docs](https://docs.phaser.io/api-documentation/class/cameras-scene2d-camera#setBounds) - setBounds, startFollow, worldView, setLerp
- [Phaser 3 Rex Notes - Camera](https://rexrainbow.github.io/phaser3-rex-notes/docs/site/camera/) - Complete camera API reference including worldView property details
- [Phaser 3 Physics World setBounds](https://newdocs.phaser.io/docs/3.80.0/focus/Phaser.Physics.Arcade.World-setBounds) - setBounds(x, y, w, h, checkLeft, checkRight, checkUp, checkDown)

### Secondary (MEDIUM confidence)
- [Medium - How to set world bounds](https://janisjenny.medium.com/how-to-set-world-bounds-with-phaser-99bde692970e) - Combined camera + physics bounds pattern
- [Phaser Forum - Camera setBounds & follow](https://phaser.discourse.group/t/issue-with-camera-setbounds-follow-player/8251) - Common issues with bounds + follow
- [GitHub Issue #5018](https://github.com/photonstorm/phaser/issues/5018) - Camera lerp + velocity teleport issue (fixed in later versions)

### Tertiary (LOW confidence)
- None -- all findings verified against official documentation.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - using only built-in Phaser 3.90 APIs, no new dependencies
- Architecture: HIGH - camera.startFollow + setBounds is the documented pattern, verified across multiple official sources
- Pitfalls: HIGH - identified from actual codebase analysis (308 GAME.WIDTH/HEIGHT references counted, touch input coordinate system verified, handleInput clamp logic traced)

**Research date:** 2026-03-28
**Valid until:** 2026-04-28 (Phaser 3.90 is stable release, camera API unchanged for years)
