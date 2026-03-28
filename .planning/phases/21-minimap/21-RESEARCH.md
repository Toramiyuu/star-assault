# Phase 21: Minimap - Research

**Researched:** 2026-03-28
**Domain:** Phaser 3 Graphics API / HUD overlay / world-to-minimap coordinate mapping
**Confidence:** HIGH

## Summary

The minimap is a straightforward HUD overlay that maps the 19200x10800 world space onto a small rectangle in the bottom-right corner of the 1920x1080 viewport. All data sources already exist: `WORLD` constants for bounds, `this.player.x/y` for player position, `this.totemManager.totems[]` for totem positions and states, and `this.boss.active`/`this.boss.sprite.x/y` for boss position.

The project has an established pattern for canvas-drawn HUD elements: use `this.scene.add.graphics()` with `.setDepth(N).setScrollFactor(0)`, then clear-and-redraw every frame in `update()`. TotemManager, XPManager, HUD boss bar, player HP/shield bars, and enemy HP bars all follow this exact pattern. The minimap should follow the same approach -- a single Graphics object cleared and redrawn each frame, positioned at fixed screen coordinates via `setScrollFactor(0)`.

There are two common Phaser 3 approaches for minimaps: (1) a secondary camera with reduced zoom, or (2) manual Graphics drawing. The **Graphics approach is strongly preferred** here because: the codebase already uses this pattern everywhere, we only need dots and rectangles (not full scene rendering), it avoids camera-ignore complexity, and it gives total control over what is displayed and how.

**Primary recommendation:** Create a `MinimapManager` class following the TotemManager/XPManager pattern -- single Graphics object, `setScrollFactor(0)`, depth 95, cleared and redrawn every frame in the GameScene `update()` loop.

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| MAP-01 | Small minimap in bottom-right corner | Graphics object at fixed screen coordinates (GAME.WIDTH - margin, GAME.HEIGHT - margin) with setScrollFactor(0), depth 95 |
| MAP-02 | Player position always centered on minimap | World-to-minimap coordinate transform: `minimapX = (player.x / WORLD.WIDTH) * minimapWidth` -- player dot drawn at scaled position |
| MAP-03 | Totem locations shown as colored dots | Read `totemManager.totems[]` array, map each totem's state to a color (READY=green, ACTIVATING=yellow, DORMANT=grey), draw fillCircle at scaled world coords |
| MAP-04 | Boss location shown when boss active | Check `boss.active` and `boss.sprite?.x/y` or `boss._activeAreaBoss?.sprite?.x/y`, draw pulsing red dot at scaled position |
| MAP-05 | World boundary indicators visible | Draw strokeRect for world boundary outline on minimap -- this is the minimap border itself since the minimap represents the entire world |
</phase_requirements>

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Phaser 3 | 3.90.0 | Game framework -- Graphics API for drawing | Already installed, all HUD elements use Graphics |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| None | - | No additional libraries needed | All functionality achieved with Phaser Graphics API |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Graphics batch-draw | Secondary camera with zoom | Camera approach renders full scene at reduced scale -- more GPU work, requires camera.ignore() for every HUD element, no control over dot sizes. Graphics approach matches existing codebase pattern and only draws what we need. |
| Graphics batch-draw | CanvasTexture / RenderTexture | Only beneficial for minimaps that update infrequently (room-based games). This minimap updates every frame (player/boss move), so clear-and-redraw Graphics is simpler and has equivalent performance. |
| Graphics batch-draw | DOM overlay (HTML div) | Would need CSS positioning to match canvas scaling. Project HUD already mixes DOM (top bar) and canvas (boss bar, player bars). Minimap benefits from canvas for pixel-precise dots. |

**Installation:**
```bash
# No new packages needed -- uses existing Phaser 3 Graphics API
```

## Architecture Patterns

### Recommended Project Structure
```
src/
  systems/
    MinimapManager.js     # New file -- minimap rendering
  config/
    constants.js          # Add MINIMAP constants block
  scenes/
    GameScene.js          # Wire MinimapManager into create() + update()
```

### Pattern 1: Manager Class with Graphics Batch-Draw
**What:** A singleton manager class that owns a Graphics object, clears it every frame, and redraws all minimap elements. This is the established pattern used by TotemManager, XPManager, and player HP bars.
**When to use:** Any HUD overlay that needs per-frame updates with primitive shapes.
**Example:**
```javascript
// Source: Codebase pattern (TotemManager.js, XPManager.js, HUD.js)
export class MinimapManager {
  constructor(scene) {
    this.scene = scene;

    // Single Graphics object -- cleared and redrawn every frame
    // setScrollFactor(0): fixed to viewport, not world
    // setDepth(95): above game objects, below HUD text (100+)
    this.gfx = scene.add.graphics();
    this.gfx.setDepth(95);
    this.gfx.setScrollFactor(0);
  }

  update(time, delta) {
    this.gfx.clear();
    this._drawBackground();
    this._drawWorldBounds();
    this._drawTotems();
    this._drawBoss(time);
    this._drawPlayer();
  }

  destroy() {
    if (this.gfx) {
      this.gfx.destroy();
      this.gfx = null;
    }
  }
}
```

### Pattern 2: World-to-Minimap Coordinate Mapping
**What:** Linear scale transformation from world coordinates (0..19200, 0..10800) to minimap pixel coordinates.
**When to use:** Every element drawn on the minimap.
**Example:**
```javascript
// Source: Standard coordinate mapping
// Constants
const MAP_X = GAME.WIDTH - MAP_W - MAP_MARGIN;  // anchor top-left corner
const MAP_Y = GAME.HEIGHT - MAP_H - MAP_MARGIN;

// Coordinate transform
_worldToMinimap(worldX, worldY) {
  return {
    x: MAP_X + (worldX / WORLD.WIDTH) * MAP_W,
    y: MAP_Y + (worldY / WORLD.HEIGHT) * MAP_H,
  };
}
```

### Pattern 3: State-Based Totem Color Mapping
**What:** Map totem states to distinct minimap dot colors, matching the totem's own color scheme from TotemManager.
**When to use:** Drawing totem dots on the minimap.
**Example:**
```javascript
// Source: TotemManager.js state colors (TOTEM constants)
const TOTEM_MAP_COLORS = {
  READY: 0x00ffcc,      // matches TOTEM.READY_COLOR -- green/cyan
  ACTIVATING: 0xffaa00, // matches TOTEM.ACTIVATING_COLOR -- orange
  GRANTING: 0xffffff,   // white flash (brief state)
  DORMANT: 0x444444,    // matches TOTEM.DORMANT_COLOR -- grey
};
```

### Anti-Patterns to Avoid
- **Creating per-element GameObjects:** Do NOT create individual sprites or circles for each minimap dot. Use a single Graphics object with fillCircle calls -- matches TotemManager's batch-draw pattern and avoids GameObject overhead.
- **Using setScrollFactor(1) on the minimap:** The minimap MUST use setScrollFactor(0) to stay fixed on screen. This is the most common Phaser HUD bug in this codebase (documented in STATE.md accumulated context).
- **Drawing in the GameScene update directly:** Encapsulate all minimap logic in a dedicated MinimapManager class. Do NOT add 50+ lines of drawing code directly into GameScene.update().
- **Using camera-based minimap:** Avoid creating a secondary camera. It renders ALL scene objects at reduced scale (wasteful), requires maintaining a camera.ignore() list for every HUD element, and doesn't match the codebase's established Graphics pattern.
- **Forgetting to clear Graphics each frame:** Always call `this.gfx.clear()` at the start of `update()`. Without it, drawings accumulate and create visual artifacts (smearing).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Coordinate mapping | Custom matrix transforms | Simple linear scale (worldX / WORLD.WIDTH * mapW) | World-to-minimap is a trivial linear map; matrix math is overkill |
| Totem state data | Custom totem position tracking | Read `scene.totemManager.totems[]` directly | TotemManager already maintains the array with x, y, state, rewardType |
| Boss active state | Custom boss tracking | Read `scene.boss.active` and `scene.boss.sprite` | BossManager already exposes .active boolean and .sprite position |
| Pulsing animation | Custom timers | `Math.sin(time * speed)` for alpha/radius oscillation | Same pattern used by TotemManager._drawTotem() for pulse animation |

**Key insight:** All data needed for the minimap already exists in established manager classes. The minimap is purely a visualization layer -- it reads existing state, it does not manage any.

## Common Pitfalls

### Pitfall 1: Missing setScrollFactor(0)
**What goes wrong:** Minimap renders correctly at world center but becomes invisible or off-screen when the player moves, because it scrolls with the camera.
**Why it happens:** Default scrollFactor is 1 (moves with camera). In an open world with center-lock camera, HUD elements must be pinned to viewport.
**How to avoid:** Call `.setScrollFactor(0)` immediately after creating the Graphics object. This is documented in STATE.md accumulated context as a recurring issue.
**Warning signs:** Minimap visible at start but disappears when player moves away from world center.

### Pitfall 2: Aspect Ratio Mismatch
**What goes wrong:** Minimap appears stretched or squished because the minimap rectangle's aspect ratio doesn't match the world's aspect ratio.
**Why it happens:** WORLD is 19200x10800 (16:9). If the minimap is drawn as a square, positions will be distorted.
**How to avoid:** Use a minimap rectangle that preserves the 16:9 aspect ratio. For example, 160x90 pixels or 180x101 pixels. The width-to-height ratio must equal 19200/10800 = 16/9.
**Warning signs:** Totems that are equidistant in-game appear at different distances on the minimap.

### Pitfall 3: Boss Sprite Reference During AreaBoss
**What goes wrong:** Boss dot doesn't appear on minimap even though a boss is active, because the code reads `this.boss.sprite` which may be null for AreaBoss-style bosses.
**Why it happens:** BossManager has two boss patterns: direct sprite bosses (legacy) and AreaBoss instances (FiggyKunBoss, AAXBoss) stored in `this._activeAreaBoss`. The `.sprite` property is set differently for each path.
**How to avoid:** Check `scene.boss.sprite?.x` first. If null, check `scene.boss._activeAreaBoss?.sprite?.x`. Both paths set `.active = true` when a boss is present.
**Warning signs:** Minimap shows boss dot for some boss types but not others.

### Pitfall 4: Depth Collision with Existing HUD Elements
**What goes wrong:** Minimap renders behind game elements or overlaps with boss bars, upgrade cards, or other overlays.
**Why it happens:** The depth layer system is spread across many files with no centralized registry.
**How to avoid:** Use depth 95 for the minimap. This places it: above enemy HP bars (50), above all game objects (0-22), below HUD boss bar (100-101), below upgrade cards (300-352), and below flash/vignette effects (399-400).
**Warning signs:** Minimap disappears during boss fights or level-up card selection.

### Pitfall 5: Performance from Overdrawing
**What goes wrong:** FPS drops because the minimap redraws too many elements or uses expensive operations.
**Why it happens:** Drawing 8-12 totem dots + 1 player + 1 boss + 1 rectangle per frame is cheap. But if you add enemy dots (potentially hundreds), alpha blending, or complex shapes, it can add up.
**How to avoid:** Only draw: background, world boundary, totem dots, player dot, boss dot. Do NOT draw individual enemies on the minimap -- the requirements don't ask for it, and it would be expensive. Keep all drawing to fillCircle and fillRect/strokeRect calls.
**Warning signs:** FPS warning from DebugLogger when minimap is active with many entities.

### Pitfall 6: Minimap Blocking Touch Input
**What goes wrong:** On mobile, tapping the minimap area triggers movement or interaction instead of being ignored.
**Why it happens:** The minimap Graphics object can capture or block touch events in the bottom-right corner where the player might accidentally tap.
**How to avoid:** Do not make the minimap interactive. Graphics objects are not interactive by default in Phaser 3, so this should be fine as long as you don't call `.setInteractive()`. The VirtualJoystick is in the left-third of the screen (documented in STATE.md), so there's minimal conflict.
**Warning signs:** Player moves erratically when tapping near the bottom-right on mobile.

## Code Examples

Verified patterns from the existing codebase:

### Graphics Object Creation with HUD Pinning
```javascript
// Source: TotemManager.js lines 122-128, HUD.js lines 114-116
// Pattern: create Graphics, set depth, pin to viewport
this.gfx = scene.add.graphics();
this.gfx.setDepth(95);       // above game, below HUD text
this.gfx.setScrollFactor(0); // fixed to viewport
```

### Clear-and-Redraw Per Frame
```javascript
// Source: TotemManager._drawVisuals(), XPManager.update()
// Pattern: clear all graphics, then redraw everything
update(time, delta) {
  this.gfx.clear();
  // ... draw all elements fresh ...
}
```

### fillStyle + fillCircle for Dots
```javascript
// Source: TotemManager._drawTotem() lines 324-328
// Pattern: set fill color with alpha, then draw circle
this.gfx.fillStyle(0x00ffcc, 0.8);      // color, alpha
this.gfx.fillCircle(x, y, 3);           // x, y, radius
```

### Pulsing Animation with Math.sin
```javascript
// Source: TotemManager._drawTotem() line 343
// Pattern: use time-based sine wave for smooth pulsing
const pulse = 0.5 + 0.5 * Math.sin(time * 0.003 + phase);
this.gfx.fillStyle(0xff4444, 0.5 + 0.5 * pulse);  // modulate alpha
this.gfx.fillCircle(x, y, 3 + pulse);              // modulate radius
```

### strokeRect for Borders
```javascript
// Source: HUD.js showBossHP() lines 136-137
// Pattern: line style then stroke rect
this.gfx.lineStyle(1, 0x4488aa, 0.6);   // thickness, color, alpha
this.gfx.strokeRect(x, y, w, h);        // x, y, width, height
```

### fillRect for Background
```javascript
// Source: TotemManager._drawTotem() progress bar, HUD.js boss bar bg
// Pattern: semi-transparent background rectangle
this.gfx.fillStyle(0x000000, 0.5);      // black, 50% alpha
this.gfx.fillRect(x, y, w, h);
```

### Destroy Pattern
```javascript
// Source: TotemManager.destroy() lines 381-393
// Pattern: null-check, destroy, set to null
destroy() {
  if (this.gfx) {
    this.gfx.destroy();
    this.gfx = null;
  }
}
```

### Suggested MINIMAP Constants Block
```javascript
// Add to src/config/constants.js alongside existing TOTEM block
export const MINIMAP = {
  WIDTH: 160,            // px -- minimap width on screen
  HEIGHT: 90,            // px -- 16:9 to match WORLD aspect ratio
  MARGIN: 16,            // px from bottom-right corner
  BG_ALPHA: 0.4,         // semi-transparent dark background
  BORDER_COLOR: 0x4488aa,
  BORDER_ALPHA: 0.6,
  PLAYER_RADIUS: 3,
  PLAYER_COLOR: 0x44ff44,
  TOTEM_RADIUS: 2.5,
  BOSS_RADIUS: 3.5,
  BOSS_COLOR: 0xff4444,
  BOSS_PULSE_SPEED: 0.005,
};
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Camera-based minimap (second camera) | Graphics-based minimap (batch draw) | Project convention | Camera approach was the "official" Phaser example but Graphics is used for all HUD elements in this codebase |
| Per-element GameObjects | Single Graphics object batch-draw | Phase 20 (TotemManager) | GPU-efficient pattern established for totem rendering; minimap should follow same approach |
| DOM-based HUD | Canvas Graphics HUD + DOM top bar | Phase 16 | Project uses DOM for the top HUD bar (timer, kills, XP) but canvas Graphics for in-game overlays (boss bar, HP bars, wave timer) |

**Deprecated/outdated:**
- Camera-based minimap: While still functional in Phaser 3.90, this project standardized on Graphics batch-draw for all HUD elements. Using a camera would be inconsistent.

## Open Questions

1. **Minimap visibility during boss fights/cutscenes**
   - What we know: GameScene.update() returns early when `upgradePaused` or `cutscenePlaying` is true. If the minimap update is called after these guards, it won't update during those states.
   - What's unclear: Should the minimap be hidden during upgrade card selection and cutscenes, or should it remain visible (frozen at last state)?
   - Recommendation: Place the minimap update call AFTER the `upgradePaused` guard but handle visibility gracefully -- the minimap simply freezes during pauses (no flicker, no hide). This matches how boss bars and player bars behave during cutscenes.

2. **Minimap visibility during countdown**
   - What we know: The countdown runs before `gameStarted = true`. TotemManager updates regardless.
   - What's unclear: Should the minimap be visible during the 3-2-1-GO countdown?
   - Recommendation: Show the minimap after `gameStarted = true` to avoid confusion. The player hasn't started exploring yet during countdown.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Puppeteer headless smoke tests (custom, no test runner) |
| Config file | none -- standalone .mjs scripts |
| Quick run command | `node tests/minimap-smoke.mjs` |
| Full suite command | `node tests/minimap-smoke.mjs` |
| Estimated runtime | ~10 seconds |

### Phase Requirements -> Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| MAP-01 | Minimap visible in bottom-right corner | smoke (Puppeteer) | `node tests/minimap-smoke.mjs` | No -- Wave 0 gap |
| MAP-02 | Player dot moves correctly on minimap | smoke (Puppeteer) | `node tests/minimap-smoke.mjs` | No -- Wave 0 gap |
| MAP-03 | Totem dots shown with correct colors | smoke (Puppeteer) | `node tests/minimap-smoke.mjs` | No -- Wave 0 gap |
| MAP-04 | Boss dot shown when boss active | smoke (Puppeteer) | `node tests/minimap-smoke.mjs` | No -- Wave 0 gap |
| MAP-05 | World boundary visible on minimap | smoke (Puppeteer) | `node tests/minimap-smoke.mjs` | No -- Wave 0 gap |

### Nyquist Sampling Rate
- **Minimum sample interval:** After every committed task -> run: `node tests/minimap-smoke.mjs`
- **Full suite trigger:** Before merging final task of any plan wave
- **Phase-complete gate:** Full suite green before `/gsd:verify-work` runs
- **Estimated feedback latency per task:** ~10 seconds

### Wave 0 Gaps (must be created before implementation)
- [ ] `tests/minimap-smoke.mjs` -- covers MAP-01 through MAP-05 (follows totem-smoke.mjs pattern: Puppeteer + page.evaluate() to inspect MinimapManager state and Graphics object)

## Sources

### Primary (HIGH confidence)
- Codebase analysis: `src/systems/TotemManager.js` -- established Graphics batch-draw pattern, totem state machine and colors
- Codebase analysis: `src/systems/HUD.js` -- Graphics HUD overlay pattern, depth/scrollFactor conventions
- Codebase analysis: `src/systems/BossManager.js` -- boss active state and sprite position access patterns
- Codebase analysis: `src/config/constants.js` -- WORLD (19200x10800) and GAME (1920x1080) dimensions
- Codebase analysis: `src/scenes/GameScene.js` -- update loop structure, manager initialization order
- Codebase analysis: `.planning/STATE.md` -- setScrollFactor(0) requirement, depth conventions, accumulated decisions

### Secondary (MEDIUM confidence)
- [Phaser Forum: Which game object for minimap](https://phaser.discourse.group/t/which-phaser-game-object-best-suited-to-create-a-minimap-graphics-container-blitter/12191) -- confirms Graphics approach for frequently-updating minimaps
- [Phaser Graphics API Docs](https://docs.phaser.io/api-documentation/class/gameobjects-graphics) -- fillCircle, fillRect, strokeRect, setScrollFactor API reference
- [Phaser Official Minimap Camera Example](https://phaser.io/examples/v3/view/camera/minimap-camera) -- alternative camera-based approach (not used, but verified as option)

### Tertiary (LOW confidence)
- None

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH -- uses only existing Phaser 3 Graphics API already used throughout the codebase
- Architecture: HIGH -- follows exact pattern established by TotemManager (Phase 20), verified by reading source
- Pitfalls: HIGH -- all pitfalls derived from actual codebase issues documented in STATE.md and experienced in prior phases

**Research date:** 2026-03-28
**Valid until:** 2026-04-28 (stable -- Phaser 3.90 is pinned, no API changes expected)
