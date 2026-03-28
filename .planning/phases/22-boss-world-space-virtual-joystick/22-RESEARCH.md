# Phase 22: Boss World-Space + Virtual Joystick - Research

**Researched:** 2026-03-28
**Domain:** Phaser 3 camera zoom, world-space boss spawning, screen-edge indicators, boss HUD, debug logging
**Confidence:** HIGH

## Summary

Phase 22 migrates the boss system from portrait-mode screen-space coordinates to the open-world architecture established in Phases 15-18. Currently, all three boss types (FiggyKunBoss, AreaBoss, AAXBoss) spawn at hardcoded screen coordinates (`GAME.WIDTH / 2, -220`) and use `GAME.WIDTH`/`GAME.HEIGHT` extensively for movement bounds, bullet cleanup, telegraph overlays, and cutscene positioning. These must all be converted to player-relative world-space coordinates. Additionally, this phase adds camera zoom transitions on boss entry/death, a pre-spawn warning indicator, a UI-layer boss health bar (already partially exists), and debug logging for boss encounters.

The virtual joystick requirement (LAND-04, LAND-05) was already implemented in Phase 16-03 and verified by `tests/smoke/virtual-joystick-active.test.js`. The existing implementation uses phaser3-rex-plugins VirtualJoystickPlugin registered as a global plugin, with analog force normalization, left-third positioning at (15% width, 70% height), and proper viewport pinning via `setScrollFactor(0)`. This is complete and functional. Phase 22's scope for joystick is verification-only -- confirming it still works correctly after the boss system changes.

The primary technical challenge is the massive number of `GAME.WIDTH`/`GAME.HEIGHT` references in Boss.js (~50+ occurrences), FiggyKunBoss.js (~30+ occurrences), and AAXBoss.js (~30+ occurrences). These are used for movement bounds, spawn positions, bullet bounds checks, telegraph graphics, floating text, and cutscene choreography. Each must be carefully converted to either camera-relative (for UI) or player-relative (for world-space positioning) coordinates. The existing pattern from WaveManager.getEdgeSpawnPosition() (using `camera.worldView`) provides the correct approach.

**Primary recommendation:** Convert boss spawn to player-relative world-space using `camera.worldView` for positioning, use Phaser 3's `camera.zoomTo()` for smooth zoom transitions, and leverage the existing HUD boss bar pattern (already uses `setScrollFactor(0)`) for the health display.

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| BOSS-01 | Bosses spawn in world space approaching from specific direction | Boss entities currently use `GAME.WIDTH/2, -220` as spawn point. Must convert to player-relative spawn using `camera.worldView` ring pattern (same as WaveManager.getEdgeSpawnPosition). Boss approach direction determined by random angle offset from camera viewport edge. |
| BOSS-02 | Camera zooms out to 0.85 on boss spawn (1000ms), back to 1.0 on death (500ms) | Phaser 3.90 `camera.zoomTo(zoom, duration, ease, force)` confirmed available. No existing zoom usage in codebase. Must also reset zoom on scene restart to prevent stale zoom state. |
| BOSS-03 | Boss warning indicator before spawn (screen edge arrow, warning text) | No existing screen-edge indicator system. Must build a lightweight arrow + text overlay using Phaser Graphics/Text with `setScrollFactor(0)`, displayed during the 1500ms delay in `_spawnBossSequence()`. Arrow direction matches boss approach direction. |
| BOSS-04 | Boss health bar at top of screen (UI layer, not world space) | Already implemented in HUD.js (`showBossHP`/`hideBossHP`) with `setScrollFactor(0)` on all elements. Already at depth 100-101. Current implementation is correct and complete for UI-layer display. Needs minor verification that it works at zoom 0.85. |
| BOSS-05 | Boss encounters logged in debug system (spawn time, health, damage, time-to-kill) | DebugLogger singleton exists with `log(category, message, context)` API. Categories include GAME and SPAWN. Must add structured logging in BossManager.spawnBoss() and defeat()/onAAXBossDefeated(), tracking: spawn timestamp, boss type, max HP, total damage dealt, time-to-kill. |
</phase_requirements>

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Phaser | 3.90.0 | Game framework (camera, physics, tweens) | Pinned project dependency |
| phaser3-rex-plugins | 1.80.19 | VirtualJoystick global plugin | Pinned project dependency |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| Puppeteer | 24.37.5 | Headless browser smoke tests | Smoke test verification |
| Vite | 7.3.1 | Dev server + bundler | Development and build |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| camera.zoomTo() | scene.tweens.add on camera.zoom | zoomTo is purpose-built, has start/complete events, handles interruption. Tweens would require manual zoom property targeting and conflict management. |
| Graphics-based warning arrow | DOM overlay | Graphics stays in-canvas, consistent with existing HUD pattern. DOM overlay would add a new rendering layer unnecessarily. |

**Installation:**
```bash
# No new packages needed -- all dependencies already installed
```

## Architecture Patterns

### Recommended Changes Structure
```
src/
  systems/BossManager.js    # Add world-space spawn logic, camera zoom, warning indicator, debug logging
  systems/WaveManager.js    # Minor: pass spawn direction to boss sequence
  systems/HUD.js            # Already correct -- verify at zoom 0.85
  entities/Boss.js           # Convert GAME.WIDTH/HEIGHT to camera-relative bounds
  entities/FiggyKunBoss.js   # Convert GAME.WIDTH/HEIGHT to camera-relative bounds
  entities/AAXBoss.js        # Convert GAME.WIDTH/HEIGHT to camera-relative bounds
  config/constants.js        # Add BOSS constants (zoom levels, warning duration, spawn offset)
tests/
  boss-world-space-smoke.mjs # Puppeteer smoke tests for BOSS-01 through BOSS-05
```

### Pattern 1: Player-Relative Boss Spawn Position
**What:** Boss spawns at a position outside the camera viewport relative to the player's current world position, approaching from a specific direction.
**When to use:** All boss spawn entry points.
**Example:**
```javascript
// Source: Verified from WaveManager.getEdgeSpawnPosition() pattern in this codebase
getBossSpawnPosition(direction) {
  const cam = this.scene.cameras.main;
  const wv = cam.worldView;
  const offset = 400; // bosses spawn further out than regular enemies (80px)

  switch (direction) {
    case 'top':
      return { x: wv.x + wv.width / 2, y: wv.y - offset };
    case 'bottom':
      return { x: wv.x + wv.width / 2, y: wv.y + wv.height + offset };
    case 'left':
      return { x: wv.x - offset, y: wv.y + wv.height / 2 };
    case 'right':
      return { x: wv.x + wv.width + offset, y: wv.y + wv.height / 2 };
  }
}
```

### Pattern 2: Camera Zoom Transition
**What:** Smooth zoom out on boss spawn, restore on death.
**When to use:** Boss entry and defeat sequences.
**Example:**
```javascript
// Source: Phaser 3.90 Camera.zoomTo API (verified in node_modules/phaser/src/cameras/2d/Camera.js)
// camera.zoomTo(zoom, duration, ease, force, callback, context)
const cam = this.scene.cameras.main;
// Boss spawn: zoom out
cam.zoomTo(0.85, 1000, 'Sine.easeInOut', true);
// Boss death: zoom back
cam.zoomTo(1.0, 500, 'Sine.easeOut', true);
```

### Pattern 3: Boss Coordinate Anchor -- Camera-Relative Positioning
**What:** Boss movement bounds and home positions calculated relative to camera worldView instead of hardcoded GAME constants.
**When to use:** All boss movement, strafing, telegraph drawing, bullet cleanup.
**Example:**
```javascript
// BEFORE (hardcoded screen space):
this.sprite = scene.add.image(GAME.WIDTH / 2, -220, texKey);
const margin = 80;
this.sprite.x = Phaser.Math.Clamp(this.sprite.x, margin, GAME.WIDTH - margin);

// AFTER (camera-relative world space):
const cam = scene.cameras.main;
const wv = cam.worldView;
const spawnX = wv.x + wv.width / 2;
const spawnY = wv.y - 220;
this.sprite = scene.add.image(spawnX, spawnY, texKey);
// Movement clamping to camera viewport + margin
const clampMargin = 80;
this.sprite.x = Phaser.Math.Clamp(this.sprite.x, wv.x + clampMargin, wv.x + wv.width - clampMargin);
```

### Pattern 4: Warning Indicator (Screen-Edge Arrow)
**What:** A directional arrow and "WARNING" text overlay pinned to the viewport edge closest to the approaching boss.
**When to use:** During the 1500ms pre-spawn delay in `_spawnBossSequence()`.
**Example:**
```javascript
// Arrow triangle pointing toward boss approach direction
const arrow = this.scene.add.triangle(
  arrowX, arrowY, 0, -20, 15, 15, -15, 15, 0xff4444
).setDepth(200).setScrollFactor(0);

const warningText = this.scene.add.text(textX, textY, 'WARNING', {
  fontFamily: 'Arial Black', fontSize: '36px', color: '#ff4444',
  stroke: '#000000', strokeThickness: 4,
}).setOrigin(0.5).setDepth(200).setScrollFactor(0);

// Pulse animation
this.scene.tweens.add({
  targets: [arrow, warningText],
  alpha: { from: 1, to: 0.3 },
  yoyo: true, repeat: 3, duration: 200,
});
```

### Pattern 5: Boss Debug Logging
**What:** Structured logging of boss encounter data via DebugLogger.
**When to use:** Boss spawn, damage events, and defeat.
**Example:**
```javascript
// Source: Existing DebugLogger API in src/systems/DebugLogger.js
window.debugLog?.log('GAME', `Boss spawned: ${bossType}`, {
  bossType,
  maxHP: this.maxHP,
  spawnTime: Date.now(),
  playerPos: { x: scene.player.x, y: scene.player.y },
  wave: scene.waveManager?.currentWave,
});

// On defeat:
window.debugLog?.log('GAME', `Boss defeated: ${bossType}`, {
  bossType,
  timeToKill: Date.now() - this._bossSpawnTime,
  totalDamageDealt: this.maxHP, // boss always dies at 0 HP
  wave: scene.waveManager?.currentWave,
});
```

### Anti-Patterns to Avoid
- **Using GAME.WIDTH/HEIGHT for world-space positioning:** Every occurrence in boss entities must be audited and converted to camera.worldView-relative coordinates. Missing even one creates a boss that spawns at (960, -220) in a 19200x10800 world -- far from the player.
- **Hardcoded home Y positions:** `homeY: 280` in AreaBoss._getConfig() is a screen-space Y. Must be converted to an offset from camera top or player Y.
- **Bullet cleanup using GAME bounds:** Boss bullets currently check `y > GAME.HEIGHT + 60` for cleanup. Must use `camera.worldView` + padding, matching the pattern already established in Phase 18-02.
- **Zoom without reset on scene restart:** If the scene restarts while zoomed to 0.85, the next game starts zoomed out. Must reset zoom in scene shutdown.
- **Telegraph graphics in screen space:** Boss telegraph overlays (`fillRect(0, y, GAME.WIDTH, h)`) must use worldView dimensions or setScrollFactor(0) for viewport-relative rendering.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Camera zoom animation | Manual tweening of camera.zoom property | `camera.zoomTo(zoom, duration, ease, force)` | Built-in effect handles interruption, fires events, manages state correctly |
| Screen-edge detection for arrow | Custom math for boss-to-screen-edge projection | Boss approach direction already known at spawn time | Direction is chosen during spawn, not detected after |
| Boss HP tracking for debug | Custom damage counter | Track `maxHP - hp` at defeat time | Simpler, already have maxHP and hp fields |
| Viewport-relative bounds | Custom worldView calculations | `camera.worldView` | Already used by WaveManager.getEdgeSpawnPosition() |

**Key insight:** The heaviest work in this phase is the GAME.WIDTH/HEIGHT audit across 3 large boss files (~2000+ lines total). The zoom, warning, and logging features are straightforward additions. The audit is the risk.

## Common Pitfalls

### Pitfall 1: Boss Spawn at World Origin Instead of Player Position
**What goes wrong:** Boss spawns at (960, -220) in a 19200x10800 world because GAME.WIDTH/2 was used instead of camera.worldView center.
**Why it happens:** Legacy code assumes the viewport starts at (0, 0). In an open world with a following camera, the viewport can be anywhere.
**How to avoid:** Every `GAME.WIDTH / 2` in boss spawn code must become `camera.worldView.x + camera.worldView.width / 2`.
**Warning signs:** Boss is invisible on spawn -- it's thousands of pixels away from the player.

### Pitfall 2: Boss Movement Exceeds Camera Viewport
**What goes wrong:** Boss strafes from margin to `GAME.WIDTH - margin` (80 to 1840 in screen space) but in world space, this is far from the player's camera.
**Why it happens:** Movement bounds are absolute pixel values instead of camera-relative.
**How to avoid:** Boss movement clamping must use `wv.x + margin` to `wv.x + wv.width - margin` where `wv = camera.worldView`.
**Warning signs:** Boss flies off-screen during strafe patterns.

### Pitfall 3: Telegraph Graphics Rendered in Wrong Coordinate Space
**What goes wrong:** Boss telegraph overlays (warning rectangles, beam paths) appear at screen-space coordinates that don't align with the boss's world-space position.
**Why it happens:** Graphics objects default to world space. If the boss is at world (9600, 5400) but the telegraph draws at (0, boss.y, GAME.WIDTH, 160), it renders at the wrong location.
**How to avoid:** Telegraph graphics should either (a) use `setScrollFactor(0)` and draw relative to screen, or (b) draw in world space using `wv.x` as the left edge and `wv.width` as the span.
**Warning signs:** Red warning rectangles appear but don't align with the boss position.

### Pitfall 4: Zoom Breaks Enemy Spawn Ring
**What goes wrong:** At zoom 0.85, camera.worldView expands (shows more world). If enemy spawn ring uses worldView, enemies spawn further out -- correct behavior. But if boss is checking old-style GAME bounds for bullet cleanup, bullets vanish early.
**Why it happens:** Zoom changes worldView dimensions. Code that mixes worldView (correct) with GAME constants (wrong) gets inconsistent results.
**How to avoid:** All bounds checks (spawn, cleanup, movement) must use the same reference: camera.worldView.
**Warning signs:** Boss bullets disappear mid-flight during zoom transitions.

### Pitfall 5: Zoom State Leaks Across Scene Restart
**What goes wrong:** Player dies during boss fight, restarts game, and the camera is still at 0.85 zoom.
**Why it happens:** Camera zoom is not reset in GameScene shutdown or init.
**How to avoid:** Add `this.cameras.main.setZoom(1.0)` in GameScene.create() and in the scene shutdown handler.
**Warning signs:** New game starts with a zoomed-out view.

### Pitfall 6: Boss Home Y Calculated Once at Spawn, Camera Moves Away
**What goes wrong:** Boss homeY is set to `wv.y + 280` at spawn time. Player moves, camera follows, but boss stays at the old absolute Y position -- drifting off-screen.
**Why it happens:** homeY was a fixed screen position in portrait mode. In open world, the camera continuously moves.
**How to avoid:** Boss movement patterns must either (a) continuously reference the camera's current worldView for bounds, or (b) actively follow the player's Y region (like the existing EventHorizon vortex pattern that follows the player).
**Warning signs:** Boss slowly drifts off the top or bottom of the screen as the player moves.

### Pitfall 7: Cutscene Player Teleport Uses Screen-Space Coordinates
**What goes wrong:** Boss entry cutscene tweens player to `GAME.WIDTH / 2, GAME.HEIGHT / 2 + 100` -- this teleports the player to the top-left area of the world instead of centering them below the boss.
**Why it happens:** Cutscene positioning was designed for a fixed viewport.
**How to avoid:** Cutscene positions must be relative to the boss's current world-space position (e.g., player tweens to `boss.sprite.x, boss.sprite.y + 300`).
**Warning signs:** Player vanishes during boss entry cutscene (teleported far away).

## Code Examples

Verified patterns from this codebase:

### Camera WorldView Spawn Ring (from WaveManager)
```javascript
// Source: src/systems/WaveManager.js:706-731
getEdgeSpawnPosition() {
  const cam = this.scene.cameras.main;
  const wv = cam.worldView;
  const margin = 80;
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
  // ... clamp to world bounds
}
```

### HUD Boss Bar (existing, already viewport-pinned)
```javascript
// Source: src/systems/HUD.js:111-151
showBossHP(current, max, _phases, bossName) {
  const barX = (GAME.WIDTH - BOSS_BAR_W) / 2;
  if (!this.bossBarBg) {
    this.bossBarBg = this.scene.add.graphics().setDepth(100).setScrollFactor(0);
    this.bossBarFill = this.scene.add.graphics().setDepth(101).setScrollFactor(0);
    this.bossLabel = this.scene.add.text(GAME.WIDTH / 2, BOSS_BAR_Y - 4, bossName || 'BOSS', {
      // ...
    }).setOrigin(0.5, 1).setDepth(101).setScrollFactor(0);
  }
  // ... draw bars
}
```

### DebugLogger API
```javascript
// Source: src/systems/DebugLogger.js
// Categories: ERROR, WARN, PERF, GAME, SPAWN, PHYSICS, FX
window.debugLog?.log('GAME', 'message string', { optional: 'context' });
```

### Phaser 3 Camera zoomTo
```javascript
// Source: node_modules/phaser/src/cameras/2d/Camera.js:478
// camera.zoomTo(zoom, duration, ease, force, callback, context)
this.scene.cameras.main.zoomTo(0.85, 1000, 'Sine.easeInOut', true);
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Portrait screen-space boss positioning | Must convert to world-space camera-relative | Phase 22 (this phase) | All 3 boss entities need coordinate system overhaul |
| No camera zoom during boss fights | `camera.zoomTo()` for boss entry/exit | Phase 22 (this phase) | Wider viewport during boss fight, matches Survivor.io feel |
| Boss spawns at screen center top | Boss spawns from direction relative to player | Phase 22 (this phase) | More immersive, works in open world |

**Deprecated/outdated:**
- GAME.WIDTH/HEIGHT for positioning in boss entities: Legacy from portrait mode. Must be replaced with camera.worldView-relative coordinates.
- Fixed homeY values (280, 260, 270): Must become offsets from camera viewport top, not absolute pixel values.

## Open Questions

1. **How should boss movement track the player in open world?**
   - What we know: Bosses currently have fixed homeY and strafe within GAME.WIDTH bounds. Players can now move freely in a 19200x10800 world.
   - What's unclear: Should the boss continuously follow the player (like EventHorizon vortex), or should the boss anchor to its spawn position and the player must stay nearby?
   - Recommendation: Boss should follow the player's camera region -- recalculate movement bounds each frame from camera.worldView. This matches the Survivor.io convention where bosses are always on-screen. The boss homeY becomes `wv.y + homeYOffset` (e.g., 280px below viewport top).

2. **Should boss cutscene choreography be simplified?**
   - What we know: FiggyKunBoss and AreaBoss have elaborate entry cutscenes that tween the player to `GAME.WIDTH/2, GAME.HEIGHT/2 + 100`. Converting these to world-space requires changing every position reference.
   - What's unclear: Whether the cutscenes should remain as-is (converted to world-space) or be simplified.
   - Recommendation: Keep the cutscene structure but convert all position references to be relative to the boss sprite position. Player tweens to `boss.sprite.x, boss.sprite.y + 300` instead of `GAME.WIDTH/2, playerCutsceneY`.

3. **Boss bullet cleanup: worldView or fixed radius?**
   - What we know: Phase 18-02 established camera.worldView + padding for all bullet/entity cleanup. Boss bullets currently use `GAME.HEIGHT + 60` etc.
   - What's unclear: Whether boss bullets need larger padding than regular enemy bullets (200px).
   - Recommendation: Use camera.worldView + 300px padding for boss bullets (slightly larger than the 200px for regular bullets, since boss bullets travel faster at 420 speed).

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Puppeteer 24.37.5 (headless browser smoke tests) + Node.js assertion scripts |
| Config file | None -- tests are standalone .mjs/.test.js scripts |
| Quick run command | `node tests/boss-world-space-smoke.mjs` |
| Full suite command | `for f in tests/smoke/*.test.js tests/*.mjs; do node "$f"; done` |
| Estimated runtime | ~15 seconds per Puppeteer test (browser launch + scene init + checks) |

### Phase Requirements -> Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| BOSS-01 | Boss spawns in world space relative to player position | e2e (Puppeteer) | `node tests/boss-world-space-smoke.mjs` | No -- Wave 0 gap |
| BOSS-02 | Camera zooms to 0.85 on spawn, 1.0 on death | e2e (Puppeteer) | `node tests/boss-world-space-smoke.mjs` | No -- Wave 0 gap |
| BOSS-03 | Warning indicator before spawn | e2e (Puppeteer) | `node tests/boss-world-space-smoke.mjs` | No -- Wave 0 gap |
| BOSS-04 | Boss health bar at top of screen (UI layer) | e2e (Puppeteer) | `node tests/boss-world-space-smoke.mjs` | No -- Wave 0 gap |
| BOSS-05 | Boss encounter logged in debug system | e2e (Puppeteer) | `node tests/boss-world-space-smoke.mjs` | No -- Wave 0 gap |

### Nyquist Sampling Rate
- **Minimum sample interval:** After every committed task -> run: `node tests/boss-world-space-smoke.mjs`
- **Full suite trigger:** Before merging final task of any plan wave
- **Phase-complete gate:** Full suite green before `/gsd:verify-work` runs
- **Estimated feedback latency per task:** ~15 seconds

### Wave 0 Gaps (must be created before implementation)
- [ ] `tests/boss-world-space-smoke.mjs` -- Puppeteer smoke test covering BOSS-01 through BOSS-05 (follows minimap-smoke.mjs pattern: launch browser, emulate touch, start Game scene, force boss spawn, verify world-space position, zoom level, warning indicator presence, health bar visibility, debug log entries)

## Sources

### Primary (HIGH confidence)
- Codebase analysis: `src/systems/BossManager.js` (440 lines), `src/entities/Boss.js` (~2200 lines), `src/entities/FiggyKunBoss.js` (~1600 lines), `src/entities/AAXBoss.js` (~850 lines)
- Codebase analysis: `src/systems/WaveManager.js` -- getEdgeSpawnPosition() world-space spawn pattern
- Codebase analysis: `src/systems/HUD.js` -- showBossHP/hideBossHP viewport-pinned pattern
- Codebase analysis: `src/systems/MinimapManager.js` -- boss sprite reference pattern
- Phaser 3.90.0 source: `node_modules/phaser/src/cameras/2d/Camera.js:478` -- zoomTo API confirmed
- Codebase analysis: `src/systems/DebugLogger.js` -- log(category, message, context) API
- Existing test patterns: `tests/minimap-smoke.mjs`, `tests/smoke/virtual-joystick-active.test.js`

### Secondary (MEDIUM confidence)
- Boss movement behavior under open-world camera tracking is extrapolated from the EventHorizon vortex pattern (follows player) and enemy spawn ring pattern (camera.worldView-relative)

### Tertiary (LOW confidence)
- None

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - All libraries already installed and verified working in previous phases
- Architecture: HIGH - Patterns directly derived from existing codebase (WaveManager spawn ring, HUD scroll factor, DebugLogger API)
- Pitfalls: HIGH - Identified from direct code analysis of 50+ GAME.WIDTH/HEIGHT references in boss entities

**Research date:** 2026-03-28
**Valid until:** 2026-04-28 (stable -- Phaser 3.90 pinned, no expected changes)
