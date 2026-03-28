# Phase 16: HUD Audit + Landscape Layout - Research

**Researched:** 2026-03-28
**Domain:** Phaser 3 HUD/UI positioning, setScrollFactor, rexrainbow VirtualJoystick, percentage-based layout
**Confidence:** HIGH

## Summary

Phase 16 addresses three intertwined problems: (1) ensuring every HUD/UI element is pinned to the camera viewport via `setScrollFactor(0)` so nothing drifts when the player moves through the 19200x10800 world, (2) converting all hardcoded portrait-era pixel coordinates to percentage-based landscape positioning for the 1920x1080 viewport, and (3) implementing a left-side virtual joystick for mobile touch input that replaces the current "tap anywhere to move" system.

The codebase has a hybrid HUD architecture: the top bar (timer, kills, XP bar, wave indicator) is **DOM-based** (`#hud-top` in index.html), positioned by `fitHudBars()` in main.js which overlays the canvas. Canvas-rendered HUD elements (boss HP bar, wave timer progress bar, wave announce text) are drawn with Phaser Graphics/Text and already use `setScrollFactor(0)`. However, many non-HUD UI elements (upgrade cards, menu scenes, boss overlays, flash effects) use GAME.WIDTH/HEIGHT for positioning but some still reference hardcoded portrait-era values (540, 960, 1080x1920). Additionally, several full-screen flash/vignette effects use `fillRect(0, 0, GAME.WIDTH, GAME.HEIGHT)` without `setScrollFactor(0)` -- these will drift with the camera because position (0,0) is world-space, not viewport-space. The VirtualJoystick plugin is already installed and smoke-tested (Phase 14) but never instantiated for gameplay use.

**Primary recommendation:** Audit every `scene.add.*` call in gameplay code for missing `setScrollFactor(0)`, replace all hardcoded pixel Y-positions in menus/overlays with `GAME.HEIGHT * fraction` expressions, and implement a VirtualJoystick with `setScrollFactor(0)` in the left third of the screen that drives player movement via `forceX`/`forceY` analog values.

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| LAND-03 | All UI elements repositioned for landscape (percentage-based) | Audit of GAME.WIDTH/HEIGHT usage found ~40 files with hardcoded positions; MenuScene, StarterSelectScene, UpgradeCardUI, ResultsScene all have portrait-era Y coords; XPManager has literal `1080, 1920` values; solution is `GAME.WIDTH * fraction` / `GAME.HEIGHT * fraction` pattern |
| LAND-04 | Touch input adapted for landscape (left-third movement zone) | Current touch system uses `pointerdown` anywhere with `worldX/worldY`; needs restriction to left ~640px zone for movement, with right side reserved for aim/ability; VirtualJoystick handles this via `x`/`y`/`radius` config |
| LAND-05 | Virtual joystick on left side for mobile movement | rexrainbow VirtualJoystickPlugin already registered as global plugin; API provides `forceX`, `forceY`, `angle`, `force` for analog movement; needs `setScrollFactor(0)` for camera-independent positioning |
</phase_requirements>

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Phaser | 3.90.0 | Game framework; `setScrollFactor(0)` for camera-fixed UI | Already installed, pinned |
| phaser3-rex-plugins | 1.80.19 | VirtualJoystickPlugin for mobile joystick | Already installed and smoke-tested |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| Vite | 7.3.1 | Dev server + build | Already configured |
| Puppeteer | 24.37.5 | Smoke tests | Existing test infrastructure |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| rexrainbow VirtualJoystick | Custom touch joystick | Rex already installed and tested; custom adds 200+ lines for dead zones, multi-touch, analog normalization |
| DOM HUD overlay | Pure canvas HUD | DOM already works for top bar; would require rewriting 200+ lines of HTML/CSS; not worth for this phase |

**Installation:** No new packages needed.

## Architecture Patterns

### Recommended Project Structure (changes)
```
src/
├── config/constants.js     # GAME.WIDTH/HEIGHT already 1920x1080 (no change)
├── systems/HUD.js          # Canvas HUD elements (boss bar, wave timer) — audit setScrollFactor
├── systems/XPManager.js    # Fix hardcoded 1080x1920 flash (line 232)
├── scenes/GameScene.js     # Add VirtualJoystick, fix flash/vignette setScrollFactor
├── scenes/GameScenePlayer.js # Replace touch input with joystick, fix bullet bounds
├── scenes/MenuScene.js     # Convert all Y positions to GAME.HEIGHT * fraction
├── scenes/StarterSelectScene.js # Convert portrait layout to landscape
├── scenes/ResultsScene.js  # Convert panel Y positioning
├── ui/UpgradeCardUI.js     # Convert card layout from portrait to landscape (horizontal cards)
├── ui/PauseMenu.js         # Already uses setScrollFactor(0) extensively — verify completeness
├── ui/DialogueOverlay.js   # Already uses setScrollFactor(0) — verify
├── entities/AAXBoss*.js    # Fix GAME.WIDTH/HEIGHT-based overlay effects
├── narrative/*.js          # Fix CutscenePlayer, DialogueBox positioning
└── index.html              # DOM HUD stays; already positioned by fitHudBars()
```

### Pattern 1: Camera-Fixed UI Elements
**What:** Every game object intended to stay on-screen must call `setScrollFactor(0)` immediately after creation
**When to use:** ALL HUD, UI, overlay, flash, and vignette elements
**Example:**
```javascript
// CORRECT: UI stays fixed on screen regardless of camera position
const bossBar = this.scene.add.graphics()
  .setDepth(100)
  .setScrollFactor(0);  // CRITICAL — pins to viewport

// CORRECT: Full-screen flash with setScrollFactor
const flash = this.add.graphics().setDepth(400).setScrollFactor(0);
flash.fillStyle(0xffffff, 0.15);
flash.fillRect(0, 0, GAME.WIDTH, GAME.HEIGHT);
// Position (0,0) is viewport-relative because scrollFactor is 0

// WRONG: Missing setScrollFactor — drifts with camera
const overlay = this.add.graphics().setDepth(300);
overlay.fillRect(0, 0, GAME.WIDTH, GAME.HEIGHT);
// This draws at world (0,0), not viewport (0,0)!
```

### Pattern 2: Percentage-Based Positioning
**What:** Replace all hardcoded pixel Y-values with `GAME.HEIGHT * fraction` or `GAME.WIDTH * fraction`
**When to use:** All UI layout that was designed for portrait 1080x1920 and needs landscape 1920x1080
**Example:**
```javascript
// OLD (portrait-era): hardcoded Y for 1920px height
this.add.text(GAME.WIDTH / 2, 500, "STAR ASSAULT", { ... });  // 500px = ~26% of 1920

// NEW (landscape): percentage-based for any resolution
this.add.text(GAME.WIDTH / 2, GAME.HEIGHT * 0.15, "STAR ASSAULT", { ... });

// OLD: hardcoded portrait Y values in MenuScene
// 500, 650, 740, 850, 930, 1050, 1180 — all designed for 1920px height

// NEW: converted to fractions
// 0.15, 0.30, 0.40, 0.50, 0.58, 0.65, 0.75 — scales to any height
```

### Pattern 3: VirtualJoystick for Mobile
**What:** Create a rexrainbow VirtualJoystick positioned in the left third of the screen for analog movement
**When to use:** Mobile/touch gameplay — replaces the current "tap anywhere" touch target system
**Example:**
```javascript
// Create joystick with visual base and thumb
const joystickPlugin = this.plugins.get('rexVirtualJoystick');
this.joystick = joystickPlugin.add(this, {
  x: GAME.WIDTH * 0.15,        // Left third center
  y: GAME.HEIGHT * 0.7,        // Lower portion of screen
  radius: 100,                  // Touch activation radius
  base: this.add.circle(0, 0, 100, 0x888888, 0.3).setDepth(500),
  thumb: this.add.circle(0, 0, 40, 0xcccccc, 0.6).setDepth(501),
  dir: '8dir',                  // 8-directional
  fixed: false,                 // Joystick appears where thumb touches
  enable: true,
});
this.joystick.setScrollFactor(0);  // CRITICAL: camera-fixed

// In handleInput: read analog values
const forceX = this.joystick.forceX;
const forceY = this.joystick.forceY;
const force = this.joystick.force;  // 0 to radius
if (force > 0) {
  const normalizedForce = Math.min(force / this.joystick.radius, 1);
  const speed = (scene.playerSpeed || 300) * normalizedForce * delta / 1000;
  scene.player.x += (forceX / force) * speed;
  scene.player.y += (forceY / force) * speed;
}
```

### Pattern 4: Detect Mobile for Joystick Visibility
**What:** Only show joystick on touch-capable devices
**When to use:** GameScene.create() when setting up input
**Example:**
```javascript
const isMobile = this.sys.game.device.input.touch;
if (isMobile) {
  // Create and show joystick
  this._createJoystick();
} else {
  // Desktop: keyboard + mouse, no joystick
}
```

### Anti-Patterns to Avoid
- **Drawing at world (0,0) for overlays:** Always `setScrollFactor(0)` + draw at (0,0) which becomes viewport-relative
- **Mixing GAME.WIDTH and WORLD.WIDTH for UI:** GAME is viewport (1920x1080), WORLD is map (19200x10800) — UI always uses GAME
- **Hardcoded pixel positions from portrait era:** Every number like 500, 650, 740, 850 in Y-axis was designed for 1920px height; must convert to `GAME.HEIGHT * fraction`
- **Not setting scrollFactor on container children:** In Phaser 3, `setScrollFactor()` does NOT automatically propagate to container children; each child must be set individually
- **Using `fixed: true` joystick on a mobile layout:** With `fixed: false`, the joystick base appears where the user first touches the left zone, which is more natural for mobile

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Virtual joystick | Custom touch tracking with dead zones | rexrainbow VirtualJoystickPlugin | Already installed, handles multi-touch, dead zones, analog normalization, scroll factor |
| Mobile detection | Custom userAgent parsing | `this.sys.game.device.input.touch` | Phaser's built-in device detection handles edge cases |
| HUD overlay positioning | Custom DOM resize listeners | Existing `fitHudBars()` in main.js | Already works; just needs minor adjustment for landscape |
| Percentage layout math | Custom layout engine | Simple `GAME.WIDTH * fraction` arithmetic | No library needed; Phaser games use this pattern universally |

**Key insight:** The rexrainbow VirtualJoystick handles the hardest parts (multi-pointer tracking, analog force calculation, scroll factor support, visual base/thumb positioning) and is already installed and verified working.

## Common Pitfalls

### Pitfall 1: setScrollFactor Not Applied to ALL Game Objects in a Group
**What goes wrong:** You call setScrollFactor(0) on a container or parent, but Phaser 3 does NOT propagate this to children
**Why it happens:** Unlike CSS inheritance, Phaser 3 scrollFactor is per-object
**How to avoid:** Set scrollFactor(0) on EVERY individual game object (graphics, text, image, sprite) that should be camera-fixed
**Warning signs:** UI elements that work at world center (9600,5400) but drift when player moves to edges

### Pitfall 2: fillRect(0, 0, ...) Without setScrollFactor(0)
**What goes wrong:** Full-screen overlays (flash effects, vignettes, dark overlays) appear at world position (0,0) instead of viewport position (0,0), making them invisible when the camera is at world center
**Why it happens:** Graphics objects default to scrollFactor(1) — they scroll with the world
**How to avoid:** Chain `.setScrollFactor(0)` immediately after creating any overlay/flash Graphics
**Warning signs:** Flashes and overlays that appear during testing at world center but vanish when testing at world edges
**Current violations found:**
- `GameScene.js:437` — shield break flash: already has setScrollFactor(0) -- OK
- `GameScene.js:471` — red vignette: already has setScrollFactor(0) -- OK
- `XPManager.js:232` — ship evolve flash: uses hardcoded `1080, 1920` — MUST FIX
- `UpgradeCardUI.js:50` — dark overlay: no setScrollFactor — MUST FIX
- Various boss effect overlays — need audit

### Pitfall 3: Portrait-Era Card Layout in Landscape
**What goes wrong:** UpgradeCardUI and StarterSelectScene lay out 3 tall vertical cards (290x580) side-by-side, designed for 1080px wide portrait — in 1920px landscape, cards may look correct in width but Y positioning is wrong
**Why it happens:** Card dimensions and Y offsets were tuned for 1920px height
**How to avoid:** Recalculate card heights for 1080px viewport height; consider shorter/wider cards for landscape
**Warning signs:** Cards overflow bottom of screen, text overlaps, touch targets too close together

### Pitfall 4: Touch Input Zone Conflicts
**What goes wrong:** Virtual joystick captures touches in the left zone, but existing pointerdown handler also fires, creating conflicting movement inputs
**Why it happens:** Both systems listen to the same pointer events
**How to avoid:** Disable the tap-to-move system when joystick is active (mobile); keep tap-to-move as fallback for desktop mouse
**Warning signs:** Player jitters or moves erratically on mobile

### Pitfall 5: VirtualJoystick Base/Thumb at World Coordinates
**What goes wrong:** Joystick visual elements (base circle, thumb circle) are placed at world coordinates and drift with the camera
**Why it happens:** Game objects created for the joystick default to scrollFactor(1)
**How to avoid:** Call `joystick.setScrollFactor(0)` AND set scrollFactor(0) on the base and thumb game objects individually
**Warning signs:** Joystick visuals move when player walks

### Pitfall 6: DOM HUD Already Works — Don't Re-implement
**What goes wrong:** Attempting to recreate the top bar (timer, kills, XP bar) as canvas objects
**Why it happens:** Seeing DOM elements and assuming they need canvas equivalents
**How to avoid:** The DOM-based `#hud-top` is already correctly positioned by `fitHudBars()` which tracks the canvas position on resize. It stays fixed by CSS `position: fixed`. No conversion needed.
**Warning signs:** Duplicate HUD elements appearing

### Pitfall 7: MenuScene Background Image at Portrait Coordinates
**What goes wrong:** `this.bg = this.add.image(540, 960, "bg_base")` places the background at portrait-center (540, 960), which is off-center in landscape (1920x1080)
**Why it happens:** Literal pixel values from portrait era
**How to avoid:** Use `GAME.WIDTH / 2, GAME.HEIGHT / 2` for centering

## Code Examples

Verified patterns from the codebase and rexrainbow type definitions:

### VirtualJoystick Creation (from type definitions)
```javascript
// Source: node_modules/phaser3-rex-plugins/plugins/input/virtualjoystick/VirtualJoyStick.d.ts
// Config interface:
const config = {
  x: number,         // Joystick center X (screen coords when scrollFactor=0)
  y: number,         // Joystick center Y
  radius: number,    // Touch activation radius
  base: GameObject,  // Visual base (circle, image, etc.)
  thumb: GameObject, // Visual thumb/knob
  dir: '8dir',       // Direction mode: 'up&down' | 'left&right' | '4dir' | '8dir'
  forceMin: 16,      // Minimum force to register input
  fixed: false,      // false = joystick follows first touch position
  enable: true,      // Start enabled
};

// Available properties for movement:
joystick.force;    // Magnitude (0 to radius)
joystick.forceX;   // X component
joystick.forceY;   // Y component
joystick.angle;    // Direction in degrees
joystick.rotation; // Direction in radians
joystick.left;     // Boolean directional
joystick.right;    // Boolean directional
joystick.up;       // Boolean directional
joystick.down;     // Boolean directional
```

### setScrollFactor Audit Pattern
```javascript
// Pattern: search for scene.add.* WITHOUT .setScrollFactor(0)
// that should be camera-fixed

// SAFE (already correct):
this.scene.add.graphics().setDepth(100).setScrollFactor(0);

// UNSAFE (needs fix):
const overlay = this.scene.add.graphics().setDepth(300);
overlay.fillRect(0, 0, GAME.WIDTH, GAME.HEIGHT);
// FIX: add .setScrollFactor(0) after creation
```

### Percentage-Based Landscape Positioning
```javascript
// Conversion table for MenuScene Y positions (portrait 1920 -> landscape 1080):
// Old Y   Portrait%   New Expression
// 500     26%         GAME.HEIGHT * 0.15   (title higher in landscape)
// 650     34%         GAME.HEIGHT * 0.30
// 740     39%         GAME.HEIGHT * 0.40
// 850     44%         GAME.HEIGHT * 0.50
// 930     48%         GAME.HEIGHT * 0.58
// 1050    55%         GAME.HEIGHT * 0.65
// 1180    61%         GAME.HEIGHT * 0.75
// NOTE: Ratios must be RE-DESIGNED for landscape, not just mathematically converted
// Landscape has less vertical space — elements need tighter spacing
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Portrait 1080x1920 coordinates | Landscape 1920x1080 with GAME constants | Phase 14 (constants changed) | All UI files still have portrait-era pixel values |
| No camera follow (static viewport) | Center-lock camera at (9600,5400) | Phase 15 | Every HUD element now MUST have setScrollFactor(0) |
| Tap-anywhere touch movement | Needs VirtualJoystick (left zone) | This phase | Touch input completely redesigned for landscape |

**Deprecated/outdated:**
- **Portrait pixel positions (540, 960, etc.):** All menu/overlay Y-values designed for 1920px height must be converted
- **`1080, 1920` literals in XPManager.js line 232:** Must become `GAME.WIDTH, GAME.HEIGHT`
- **`1080x1920` comment references:** Update comments in UpgradeCardUI.js and StarterSelectScene.js

## Open Questions

1. **Card layout strategy for landscape UpgradeCardUI**
   - What we know: Current layout is 3 vertical cards (290x580px each) designed for portrait. In landscape (1920x1080), 580px cards would fill 54% of screen height.
   - What's unclear: Should cards be shorter/wider for landscape, or is vertical scrolling acceptable?
   - Recommendation: Make cards shorter (e.g., 290x400) and reflow content to fit. The ship preview area can be moved to the side instead of above. Test with actual card content.

2. **Floating text and world-space VFX**
   - What we know: `showFloatingText()` in GameScene creates text at world coordinates (e.g., near the player) — these SHOULD move with the world, not be camera-fixed
   - What's unclear: Are there any floating texts that should be camera-fixed instead?
   - Recommendation: Keep floating text as world-space (no setScrollFactor change). Only HUD/overlay elements need camera-fixing.

3. **Touch input conflict resolution**
   - What we know: Current system uses `pointerdown`/`pointermove` for tap-to-move. Adding joystick creates two input sources.
   - What's unclear: Should desktop keep tap-to-move or use keyboard only?
   - Recommendation: Mobile: joystick only (left zone), disable tap-to-move. Desktop: keyboard + mouse (no joystick). Use `device.input.touch` to branch.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Puppeteer-based smoke tests (custom, no test runner) |
| Config file | None (each test is a standalone node script) |
| Quick run command | `node tests/smoke/game-loads.test.js` |
| Full suite command | `for f in tests/smoke/*.test.js; do node "$f"; done` |
| Estimated runtime | ~10 seconds per test (8s timeout + browser launch) |

### Phase Requirements -> Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| LAND-03 | No hardcoded 1080x1920 pixel values in UI files | smoke | `node tests/smoke/hud-no-drift.test.js` | No — Wave 0 gap |
| LAND-03 | HUD elements stay pinned when player at world corners | smoke + manual | `node tests/smoke/hud-no-drift.test.js` | No — Wave 0 gap |
| LAND-04 | Touch input movement zone occupies left third | manual-only | Visual verification with playwright-cli | N/A (touch simulation requires device) |
| LAND-05 | Virtual joystick appears on left side for mobile | smoke | `node tests/smoke/virtual-joystick-active.test.js` | No — Wave 0 gap |

### Nyquist Sampling Rate
- **Minimum sample interval:** After every committed task -> run: `node tests/smoke/game-loads.test.js`
- **Full suite trigger:** Before merging final task of any plan wave
- **Phase-complete gate:** Full suite green + manual HUD drift verification at all 4 world corners
- **Estimated feedback latency per task:** ~12 seconds

### Wave 0 Gaps (must be created before implementation)
- [ ] `tests/smoke/hud-no-drift.test.js` -- covers LAND-03: navigate player to world corner, verify HUD elements visible and at expected screen positions
- [ ] `tests/smoke/virtual-joystick-active.test.js` -- covers LAND-05: verify VirtualJoystick instantiation in Game scene on touch-capable browser
- [ ] No framework install needed -- Puppeteer already available

## Detailed File Audit

### Files Requiring setScrollFactor(0) Audit/Fix

**HIGH priority (gameplay HUD):**
| File | Line(s) | Issue | Fix |
|------|---------|-------|-----|
| `src/systems/XPManager.js` | 232 | `flash.fillRect(0, 0, 1080, 1920)` — hardcoded portrait dimensions | Change to `GAME.WIDTH, GAME.HEIGHT` |
| `src/ui/UpgradeCardUI.js` | 49-51 | Dark overlay created without setScrollFactor(0) | Add `.setScrollFactor(0)` |
| `src/ui/UpgradeCardUI.js` | 4 | Comment says "1080x1920" | Update comment to "1920x1080" |
| `src/scenes/StarterSelectScene.js` | 6 | Comment says "1080x1920" | Update comment to "1920x1080" |

**MEDIUM priority (menus/scenes — portrait positioning):**
| File | Issue |
|------|-------|
| `src/scenes/MenuScene.js` | Background at (540, 960), all Y positions hardcoded for portrait |
| `src/scenes/StarterSelectScene.js` | Card layout (310x620) designed for portrait height |
| `src/scenes/ResultsScene.js` | Panel Y at 960, header Y at 160 — portrait values |
| `src/ui/UpgradeCardUI.js` | Card dimensions (290x580) and vertical layout for portrait |
| `src/narrative/PrologueScene.js` | Text Y positions hardcoded |
| `src/narrative/EpilogueScene.js` | Text Y positions hardcoded |

**LOWER priority (boss/narrative — already partially converted):**
| File | Issue |
|------|-------|
| `src/entities/AAXBoss.js` | Uses `GAME.WIDTH/HEIGHT` (OK) but some hardcoded Y like 800 |
| `src/entities/AAXBossEffects.js` | Overlay effects — need setScrollFactor verification |
| `src/entities/AAXBossHornMode.js` | Text positions use GAME but centered for portrait feel |
| `src/entities/AAXBossAttacks.js` | Bullet bounds use GAME.WIDTH/HEIGHT — deferred to Phase 18 |
| `src/entities/Boss.js` | Telegraph/overlay graphics — verify setScrollFactor |
| `src/entities/FiggyKunBoss.js` | Similar to Boss.js |
| `src/narrative/CutscenePlayer.js` | Uses `GAME.WIDTH * fraction` (percentage) — mostly OK |
| `src/narrative/DialogueBox.js` | Uses `GAME.HEIGHT * 0.20` — percentage-based, OK |
| `src/ui/DialogueOverlay.js` | Already uses setScrollFactor(0) — OK |
| `src/ui/PauseMenu.js` | Already uses setScrollFactor(0) extensively — OK |

### Files NOT Requiring Changes
| File | Reason |
|------|--------|
| `src/config/constants.js` | Already correct: GAME 1920x1080, WORLD 19200x10800 |
| `index.html` DOM HUD | CSS `position: fixed` + `fitHudBars()` already handles positioning |
| `src/main.js` | `fitHudBars()` already correct for landscape |
| `src/systems/HUD.js` | Canvas elements already use setScrollFactor(0) and GAME.WIDTH |
| `src/entities/AAXBossHUD.js` | Already uses setScrollFactor(0) and GAME.WIDTH |

## Sources

### Primary (HIGH confidence)
- Codebase analysis: Grep for `setScrollFactor`, `GAME.WIDTH`, `GAME.HEIGHT`, `1080`, `1920` across all src/ files
- `node_modules/phaser3-rex-plugins/plugins/input/virtualjoystick/VirtualJoyStick.d.ts` — full VirtualJoystick API including `setScrollFactor`, `forceX`, `forceY`, `fixed`, `dir` options
- `src/main.js` — VirtualJoystickPlugin registered as global plugin with key `rexVirtualJoystick`
- `tests/smoke/rex-joystick.test.js` — confirms VirtualJoystick instantiation works on Phaser 3.90

### Secondary (MEDIUM confidence)
- Phaser 3 `setScrollFactor(0)` behavior: confirmed by existing working code in HUD.js, PauseMenu.js, DialogueOverlay.js; scrollFactor(0) pins to viewport, scrollFactor(1) scrolls with world
- STATE.md accumulated context: "setScrollFactor(0) audit: every HUD/UI element needs this after center-lock camera enabled — missing it makes elements invisible at world center"

### Tertiary (LOW confidence)
- None — all findings verified from codebase inspection

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all libraries already installed and verified
- Architecture: HIGH — patterns extracted directly from working code in the project
- Pitfalls: HIGH — pitfalls identified from actual codebase inspection and STATE.md warnings

**Research date:** 2026-03-28
**Valid until:** 2026-04-28 (stable — no external dependency changes expected)
