# Phase 17: Parallax Starfield Background - Research

**Researched:** 2026-03-28
**Domain:** Phaser 3 TileSprite parallax background with procedural texture generation
**Confidence:** HIGH

## Summary

Phase 17 replaces the existing portrait-only `ScrollingBackground` (vertical two-copy scroll loop) with a 3-layer procedurally generated parallax starfield using Phaser 3 TileSprites. The existing system is fundamentally incompatible with the open-world center-lock camera established in Phase 15 -- it only scrolls vertically and uses fixed screen-space coordinates that break when the camera follows the player.

The replacement system uses three TileSprites sized to the viewport (1920x1080), all with `setScrollFactor(0)` to pin them to the screen, and manual `tilePositionX/Y` updates driven by camera scroll position with different parallax multipliers (0.05, 0.2, 0.5). Star textures are generated procedurally at runtime using `scene.textures.createCanvas()` with power-of-two dimensions (512x512) for WebGL `GL_REPEAT` compatibility.

**Primary recommendation:** Use `setScrollFactor(0)` + manual `tilePosition` updates on all three layers. Do NOT use `setScrollFactor(0.05/0.2/0.5)` directly on TileSprites -- this is a known Phaser bug (issue #6128) where device dimensions affect the final position, making parallax inconsistent across screen sizes.

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| BG-01 | 3-layer parallax starfield with procedurally generated textures | Procedural canvas texture generation via `scene.textures.createCanvas()` with 512x512 POT dimensions; three TileSprite layers at different parallax rates |
| BG-02 | Far layer: tiny dim stars, scrollFactor(0) + tilePosition * 0.05 | TileSprite with `setScrollFactor(0)`, update `tilePositionX/Y = camera.scrollX/Y * 0.05` in update loop; 80-120 tiny dots (0.5-1.5px radius), dim whites/grays, alpha ~0.4 |
| BG-03 | Mid layer: medium stars with color tints, tilePosition * 0.2 | Same TileSprite pattern, multiplier 0.2; 40-60 medium stars (1-3px radius), color tints (blue, warm white, pale yellow), alpha ~0.6 |
| BG-04 | Near layer: bright stars + faint nebula patches, tilePosition * 0.5 | Same TileSprite pattern, multiplier 0.5; 15-25 bright stars (2-4px radius) + faint nebula patches via radial gradients, alpha ~0.8 |
| BG-05 | All layers render behind game objects in display list | Negative depth values (-4, -3, -2) matching existing ScrollingBackground DEPTHS pattern; all game objects at depth 0+ are unaffected |
</phase_requirements>

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Phaser | 3.90.0 | Game framework -- TileSprite, TextureManager, Camera | Already installed and verified in Phase 14 |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| Canvas 2D API | (browser built-in) | Procedural star/nebula texture drawing | Used via `scene.textures.createCanvas()` -- no external deps needed |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Procedural canvas textures | Pre-made PNG star assets | PNGs require asset management but guarantee visual consistency; procedural is zero-asset and infinitely variable |
| TileSprite parallax | Multiple large images with scrollFactor | Large images consume massive memory; TileSprite at viewport size + tilePosition is the Phaser-recommended approach |
| setScrollFactor(0) + manual tilePosition | setScrollFactor(0.05/0.2/0.5) directly | Direct scrollFactor on TileSprites is broken (Phaser issue #6128) -- device dimensions affect position |

**Installation:** No new dependencies needed. Phaser 3.90.0 already provides TileSprite and TextureManager.

## Architecture Patterns

### Recommended Project Structure
```
src/
  systems/
    ParallaxBackground.js    # NEW - replaces ScrollingBackground.js
    ScrollingBackground.js   # DELETE after migration
  scenes/
    GameScene.js             # MODIFY - swap bg instantiation + update call
    SandboxScene.js          # MODIFY - swap bg instantiation + update call
```

### Pattern 1: Canvas-Sized TileSprite with Manual tilePosition Parallax
**What:** Three TileSprites sized to the viewport (1920x1080), all with `setScrollFactor(0)`, with `tilePositionX/Y` updated each frame based on camera scroll position scaled by a parallax multiplier.
**When to use:** Any time you need infinite repeating backgrounds with camera-follow parallax in Phaser 3.
**Why this approach:** Phaser official docs state: "You shouldn't ever create a TileSprite any larger than your actual canvas size... use the tilePosition property to scroll the texture." Combined with the scrollFactor device-dimension bug (#6128), manual tilePosition is the only reliable approach.
**Example:**
```javascript
// Source: Phaser 3 official TileSprite docs + PITFALLS.md Pitfall 7
// In constructor:
this._far = scene.add.tileSprite(
  GAME.WIDTH / 2, GAME.HEIGHT / 2,  // center of viewport
  GAME.WIDTH, GAME.HEIGHT,           // viewport-sized (1920x1080)
  'stars_far'                        // procedurally generated 512x512 POT texture
).setOrigin(0.5).setScrollFactor(0).setDepth(-4);

// In update(delta):
const cam = scene.cameras.main;
this._far.tilePositionX = cam.scrollX * 0.05;
this._far.tilePositionY = cam.scrollY * 0.05;
this._mid.tilePositionX = cam.scrollX * 0.2;
this._mid.tilePositionY = cam.scrollY * 0.2;
this._near.tilePositionX = cam.scrollX * 0.5;
this._near.tilePositionY = cam.scrollY * 0.5;
```

### Pattern 2: Procedural Star Texture Generation
**What:** Generate star field textures at runtime using Canvas 2D API via Phaser's `textures.createCanvas()`. Each layer gets a different star density, size range, and color palette.
**When to use:** When you need seamlessly tiling star textures without pre-made assets.
**Example:**
```javascript
// Source: Phaser 3 textures.createCanvas docs + ARCHITECTURE.md Pattern 4
_generateStarTexture(scene, key, starCount, colors, minSize, maxSize) {
  const SIZE = 512; // POT for WebGL GL_REPEAT
  const tex = scene.textures.createCanvas(key, SIZE, SIZE);
  const ctx = tex.getContext();
  // Dark space background
  ctx.fillStyle = '#000011';
  ctx.fillRect(0, 0, SIZE, SIZE);
  for (let i = 0; i < starCount; i++) {
    const x = Math.random() * SIZE;
    const y = Math.random() * SIZE;
    const r = minSize + Math.random() * (maxSize - minSize);
    const color = colors[Math.floor(Math.random() * colors.length)];
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  tex.refresh(); // CRITICAL for WebGL -- without this, texture appears blank
}
```

### Pattern 3: Nebula Patches via Radial Gradients
**What:** For the near layer (BG-04), add faint nebula patches using Canvas 2D radial gradients on top of the star field.
**When to use:** To create visual depth and break up uniform star patterns.
**Example:**
```javascript
// After drawing stars on the near layer texture:
for (let i = 0; i < 3; i++) {
  const nx = Math.random() * SIZE;
  const ny = Math.random() * SIZE;
  const nr = 40 + Math.random() * 60;
  const gradient = ctx.createRadialGradient(nx, ny, 0, nx, ny, nr);
  // Faint purple/blue nebula -- very low alpha so it doesn't obscure gameplay
  gradient.addColorStop(0, 'rgba(80, 40, 120, 0.08)');
  gradient.addColorStop(0.5, 'rgba(40, 60, 120, 0.04)');
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(nx - nr, ny - nr, nr * 2, nr * 2);
}
```

### Anti-Patterns to Avoid
- **World-sized TileSprite:** Creating a TileSprite at 19200x10800 will consume ~800MB of texture memory. Always use viewport size (1920x1080) and scroll via tilePosition.
- **setScrollFactor(0.05) on TileSprite:** Phaser issue #6128 -- device dimensions affect the final position. Use setScrollFactor(0) + manual tilePosition updates instead.
- **Non-POT textures for TileSprite:** WebGL `GL_REPEAT` requires power-of-two dimensions (256, 512, 1024). Non-POT textures get auto-resized with anti-aliasing artifacts. Use 512x512.
- **Forgetting tex.refresh():** After drawing to a canvas texture, `refresh()` must be called or WebGL will show a blank/black texture. Canvas renderer works without it, hiding the bug.
- **Placing background at depth 0:** Game objects (enemies, bullets, player exhaust) default to depth 0+. Background layers must use negative depths to guarantee they render behind everything.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Infinite scrolling background | Two-copy image scroll loop (like current ScrollingBackground) | Phaser TileSprite with tilePosition | TileSprite handles wrapping natively, works in all directions, no edge-case seam management |
| Star textures | External asset loading pipeline | `scene.textures.createCanvas()` + Canvas 2D API | Zero assets to manage, POT-compliant, customizable at runtime, no load time |
| Parallax scroll math | Custom camera-offset tracking | `camera.scrollX/scrollY` * multiplier | Camera scroll values are automatically correct after Phase 15's camera follow setup |

**Key insight:** Phaser's TileSprite + tilePosition is purpose-built for exactly this use case. The existing ScrollingBackground is a hand-rolled vertical scroll loop that was correct for the old fixed-screen portrait layout but is architecturally wrong for an open world with camera follow.

## Common Pitfalls

### Pitfall 1: TileSprite scrollFactor vs tilePosition Confusion
**What goes wrong:** Using `setScrollFactor(0.05)` directly on a TileSprite makes the TileSprite object's rendered position shift with the camera, but the tile texture itself does not scroll. Result: solid-colored rectangles drifting around instead of a scrolling starfield.
**Why it happens:** `scrollFactor` and `tilePosition` are independent mechanisms. `scrollFactor` controls where the game object renders relative to camera scroll. `tilePosition` controls which part of the repeated texture is visible. For parallax backgrounds, you need the texture to scroll, not the object to move.
**How to avoid:** ALL background TileSprites use `setScrollFactor(0)` (screen-pinned). Parallax effect comes from manually setting `tilePositionX/Y` in the update loop.
**Warning signs:** Stars appear as solid dark blocks; stars visible but don't move relative to each other; parallax works on one axis but not the other.

### Pitfall 2: Non-Power-of-Two Canvas Textures
**What goes wrong:** Canvas textures at dimensions like 500x500 or 1000x1000 get auto-converted to the next POT size by WebGL, causing anti-aliasing artifacts (blurry stars, visible seams).
**Why it happens:** TileSprite uses `GL_REPEAT` internally, which requires POT textures. Phaser auto-resizes non-POT textures but applies bilinear filtering in the process.
**How to avoid:** Generate all canvas textures at exactly 512x512 (or 256x256 for simpler layers). Never use dimensions that aren't powers of two.
**Warning signs:** Stars look blurry or smeared; visible seam lines where tile repeats; texture appears to shift by 1px at certain camera positions.

### Pitfall 3: Forgetting to Call tex.refresh()
**What goes wrong:** After drawing to a canvas texture's 2D context, the texture appears blank in WebGL rendering mode. Canvas renderer works fine, hiding the bug during development.
**Why it happens:** `createCanvas()` returns a Canvas-backed texture. WebGL requires an explicit `refresh()` call to upload the canvas data to the GPU texture. Without it, the GPU texture remains uninitialized (black).
**How to avoid:** Always call `tex.refresh()` after all drawing operations on a canvas texture. Do it once, after ALL stars/nebulae are drawn, not after each individual star.
**Warning signs:** Black rectangles where stars should be; works in Canvas mode but not WebGL; no console errors (this is a silent failure).

### Pitfall 4: Background Layers Obscuring Game Objects
**What goes wrong:** TileSprite layers render on top of the player, enemies, or projectiles because depth values were not set or were set incorrectly.
**Why it happens:** Phaser's default depth is 0. If TileSprites are added without explicit negative depth, they render at the same level as game objects and may appear in front of some.
**How to avoid:** Set all three background layers to negative depths: far = -4, mid = -3, near = -2. This matches the existing ScrollingBackground's DEPTHS convention. All game objects (enemies at depth 0, player at depth 10, HUD at depth 50+) will render in front.
**Warning signs:** Stars visible on top of the player sprite; stars flickering in front of/behind enemies; HUD elements partially hidden by background.

### Pitfall 5: Not Removing All ScrollingBackground References
**What goes wrong:** After adding ParallaxBackground, old ScrollingBackground import/instantiation remains in GameScene.js or SandboxScene.js. Both backgrounds render simultaneously, causing visual garbage and wasted GPU memory.
**Why it happens:** The old system is imported and instantiated in two scenes (GameScene.js line 3/111, SandboxScene.js line 15/90). If you only replace one, the other still creates the old background.
**How to avoid:** Search for ALL references: `import { ScrollingBackground }`, `new ScrollingBackground(this)`, `this.bg.update(delta)`, `this.bg.setTheme()`, `this.bg.setArea()`. Remove every occurrence and replace with ParallaxBackground. After removal, delete `ScrollingBackground.js` entirely.
**Warning signs:** Two sets of stars visible; old portrait-style images appearing behind the new starfield; memory usage unexpectedly high.

## Code Examples

Verified patterns from official sources and codebase analysis:

### Complete ParallaxBackground Class Structure
```javascript
// Source: Phaser 3 TileSprite docs + ARCHITECTURE.md Pattern 4 + PITFALLS.md Pitfall 7
import { GAME } from '../config/constants.js';

// Parallax multipliers per layer (far = slowest, near = fastest)
const PARALLAX = { FAR: 0.05, MID: 0.2, NEAR: 0.5 };
// Negative depths -- behind all game objects (enemies=0, player=10, HUD=50+)
const DEPTHS = { FAR: -4, MID: -3, NEAR: -2 };

export class ParallaxBackground {
  constructor(scene) {
    this.scene = scene;
    this._generateTextures(scene);

    // TileSprites at viewport size, pinned to screen
    this._far = scene.add.tileSprite(
      GAME.WIDTH / 2, GAME.HEIGHT / 2,
      GAME.WIDTH, GAME.HEIGHT, 'stars_far'
    ).setOrigin(0.5).setScrollFactor(0).setDepth(DEPTHS.FAR);

    this._mid = scene.add.tileSprite(
      GAME.WIDTH / 2, GAME.HEIGHT / 2,
      GAME.WIDTH, GAME.HEIGHT, 'stars_mid'
    ).setOrigin(0.5).setScrollFactor(0).setDepth(DEPTHS.MID);

    this._near = scene.add.tileSprite(
      GAME.WIDTH / 2, GAME.HEIGHT / 2,
      GAME.WIDTH, GAME.HEIGHT, 'stars_near'
    ).setOrigin(0.5).setScrollFactor(0).setDepth(DEPTHS.NEAR);
  }

  update() {
    const cam = this.scene.cameras.main;
    this._far.tilePositionX = cam.scrollX * PARALLAX.FAR;
    this._far.tilePositionY = cam.scrollY * PARALLAX.FAR;
    this._mid.tilePositionX = cam.scrollX * PARALLAX.MID;
    this._mid.tilePositionY = cam.scrollY * PARALLAX.MID;
    this._near.tilePositionX = cam.scrollX * PARALLAX.NEAR;
    this._near.tilePositionY = cam.scrollY * PARALLAX.NEAR;
  }

  // No delta parameter needed -- parallax is driven by camera position, not time
}
```

### GameScene Integration Point
```javascript
// In GameScene.js create():
// BEFORE (remove):
// import { ScrollingBackground } from "../systems/ScrollingBackground.js";
// this.bg = new ScrollingBackground(this);

// AFTER (add):
import { ParallaxBackground } from "../systems/ParallaxBackground.js";
this.bg = new ParallaxBackground(this);

// In GameScene.js update():
// BEFORE: this.bg.update(delta);
// AFTER:  this.bg.update();  -- no delta needed, driven by camera.scrollX/Y
```

### SandboxScene Integration Point
```javascript
// In SandboxScene.js:
// Same swap: ScrollingBackground -> ParallaxBackground
// Remove this.bg.setTheme() call (ParallaxBackground has no area themes)
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Two-copy vertical image scroll | TileSprite with tilePosition | Required by Phase 15 (open world + camera follow) | Old approach only scrolls vertically; new approach scrolls in all directions |
| Pre-loaded background PNGs per area | Procedural canvas textures | This phase | Eliminates asset loading for backgrounds; textures are POT-compliant by construction |
| scrollFactor on TileSprite | setScrollFactor(0) + manual tilePosition | Phaser issue #6128 (2022+) | Direct scrollFactor is device-dependent; manual tilePosition is reliable |

**Deprecated/outdated:**
- `ScrollingBackground.js`: Designed for portrait fixed-screen. Incompatible with center-lock camera + open world. Must be fully removed.
- Area-based background themes (`setTheme()`/`setArea()`): The old system swapped between 4+ background sets per wave. The new parallax starfield is a single persistent layer -- wave-based theme changes are out of scope for v2.0 (could be revisited in v2.1 with tint tweening).

## Open Questions

1. **Should area/theme transitions be preserved?**
   - What we know: The old ScrollingBackground had per-wave area transitions with crossfade. ParallaxBackground has no concept of area themes.
   - What's unclear: Whether WaveManager calls `this.bg.setTheme()` or `this.bg.setArea()` and expects a response.
   - Recommendation: Add no-op `setTheme()`/`setArea()` stubs to ParallaxBackground so WaveManager doesn't throw. Verify by searching for all `.bg.set` calls. Real theme transitions deferred to v2.1 (VFX polish).

2. **Star density tuning for 1920x1080 viewport**
   - What we know: The 512x512 texture tiles ~3.75x horizontally across 1920px. Star density needs to be tuned so tiling is not visually obvious.
   - What's unclear: Exact star counts per layer will need visual tuning.
   - Recommendation: Start with far=100, mid=50, near=20 stars per 512x512 tile. Use random offsets + varied sizes to break up visible tiling patterns. Tune after first visual pass.

3. **Old background texture assets in PreloadScene**
   - What we know: PreloadScene loads `cp_map_*` and `cp_vbg_*` textures for ScrollingBackground.
   - What's unclear: Whether any other system uses these textures.
   - Recommendation: Leave the preload calls in place for now -- removing them is a cleanup task but won't cause issues. Defer asset cleanup to a future housekeeping pass.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | None -- no test framework configured in project |
| Config file | none |
| Quick run command | `npm run dev` + visual browser verification |
| Full suite command | N/A |
| Estimated runtime | N/A |

### Phase Requirements -> Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| BG-01 | 3 procedural texture layers created as TileSprites | manual-only | Visual verification: open game, confirm 3 star layers visible | N/A |
| BG-02 | Far layer scrolls at 0.05x camera rate | manual-only | Move player to world corners, visually confirm far layer barely moves | N/A |
| BG-03 | Mid layer scrolls at 0.2x camera rate | manual-only | Move player, confirm mid layer moves noticeably faster than far | N/A |
| BG-04 | Near layer scrolls at 0.5x camera rate with nebula patches | manual-only | Move player, confirm near layer is fastest; nebula glow patches visible | N/A |
| BG-05 | All layers behind game objects | manual-only | Confirm no star layer obscures player, enemies, projectiles, or HUD at any position | N/A |

**Justification for manual-only:** All BG requirements are visual rendering outcomes that depend on the Phaser WebGL/Canvas pipeline. They cannot be meaningfully automated without a headless browser + screenshot comparison setup. Verification is via `npm run dev` + visual inspection with player movement to all four world corners.

### Nyquist Sampling Rate
- **Minimum sample interval:** After each task, run `npm run dev` and visually verify in browser
- **Full suite trigger:** After all tasks complete, test at all four world corners + world center
- **Phase-complete gate:** Visual verification at 5 positions (center, NW, NE, SW, SE corners) confirms parallax depth and no object occlusion
- **Estimated feedback latency per task:** ~15 seconds (dev server hot reload + visual check)

### Wave 0 Gaps (must be created before implementation)
None -- this phase is entirely visual and verified by manual browser inspection. No test framework or test files needed.

## Sources

### Primary (HIGH confidence)
- [Phaser 3 Official TileSprite Docs](https://docs.phaser.io/phaser/concepts/gameobjects/tile-sprite) -- size limitations, POT requirements, tilePosition API
- [Phaser 3 Official TileSprite API](https://docs.phaser.io/api-documentation/class/gameobjects-tilesprite) -- constructor, setScrollFactor, tilePositionX/Y
- [Phaser 3 textures.createCanvas API](https://newdocs.phaser.io/docs/3.60.0/focus/Phaser.Textures.TextureManager-createCanvas) -- procedural texture generation + refresh()
- `.planning/research/ARCHITECTURE.md` Pattern 4 -- parallax TileSprite pattern with code example
- `.planning/research/PITFALLS.md` Pitfall 4 + 7 -- ScrollingBackground incompatibility + tilePosition vs scrollFactor
- `.planning/STATE.md` accumulated decisions -- "TileSprite parallax: use setScrollFactor(0) + manual tilePositionX/Y update, NOT setScrollFactor(0.05)"
- Codebase direct audit: `ScrollingBackground.js`, `GameScene.js`, `SandboxScene.js`, `constants.js`, `main.js`, `PreloadScene.js`

### Secondary (MEDIUM confidence)
- [Phaser GitHub Issue #6128](https://github.com/photonstorm/phaser/issues/6128) -- device dimensions affect scrollFactor on parallax layers; confirmed the manual tilePosition approach
- [Phaser Parallax Scrolling Tutorial](https://phaser.io/news/2019/06/parallax-scrolling-with-tilesprites-tutorial) -- general TileSprite parallax patterns
- [Phaser Coding Tips 4](https://phaser.io/tutorials/coding-tips-004) -- tilePosition-based parallax with camera follow
- [rexrainbow TileSprite notes](https://rexrainbow.github.io/phaser3-rex-notes/docs/site/tilesprite/) -- community reference for TileSprite API

### Tertiary (LOW confidence)
- Star density numbers (100/50/20) -- estimated from visual analysis of space game references; will need tuning during implementation

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH -- Phaser 3.90.0 TileSprite API verified against official docs; already installed
- Architecture: HIGH -- pattern verified by both official docs, prior project research (ARCHITECTURE.md, PITFALLS.md), and STATE.md accumulated decisions; critical tilePosition-vs-scrollFactor issue well-documented
- Pitfalls: HIGH -- all 5 pitfalls grounded in official docs, known Phaser issues, or direct codebase audit; the scrollFactor bug is a documented Phaser issue

**Research date:** 2026-03-28
**Valid until:** 2026-04-28 (30 days -- Phaser 3.90 is stable, no breaking changes expected)
