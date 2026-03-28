# Stack Research — Phaser 3 Migration & Open World Architecture

**Domain:** Horde-survivor game, Phaser 4 RC → Phaser 3.90 migration + open world
**Researched:** 2026-03-28
**Confidence:** HIGH for Phaser 3 core APIs; HIGH for rexrainbow imports; MEDIUM for rexrainbow + Phaser 3.90 exact compatibility

---

## Context

This is a **migration milestone** research pass. The game currently runs on Phaser 4.0.0-rc.6 in portrait mode. The goal is:

1. Downgrade from Phaser 4 RC to stable Phaser 3.90 (latest v3 stable as of March 2026)
2. Add `phaser3-rex-plugins` for the virtual joystick
3. Implement open world architecture (12800x7200 world, center-lock camera)
4. Replace the portrait scrolling background with a 3-layer parallax TileSprite starfield
5. Add minimap via Phaser 3's native second-camera system
6. Add a diagnostic logging system (pure JS, no library dependency)

The previous STACK.md covered Phaser 4 UX polish techniques. This document replaces it entirely for the v2.0 milestone.

---

## Recommended Stack

### Core Technologies

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| Phaser | `^3.90.0` | Game engine | Latest and likely final Phaser 3 release. Drop-in from 3.88.x. rexrainbow requires >= 3.80. Active maintenance, stable APIs, all preFX/postFX intact. |
| phaser3-rex-plugins | `^1.80.19` (latest as of research date) | Virtual joystick for mobile | The only validated rex plugin needed for Phase A. Only available for Phaser 3, not Phaser 4. |
| Vite | `^7.3.1` (already installed) | Build & dev server | No change needed. ES module bundling works identically for Phaser 3. |
| JavaScript | ES2022+ | Game logic | No change. Project is vanilla JS, no TypeScript. |

### Supporting Libraries (Phaser 3 Built-In — Zero Install Cost)

| API | Purpose | Notes |
|-----|---------|-------|
| `cameras.main.startFollow()` | Center-lock camera follow | Core to open world. Built-in since Phaser 3.0. |
| `cameras.add()` | Second camera for minimap | Built-in. No rex plugin needed. Use `setZoom()` + `startFollow()`. |
| `scene.add.tileSprite()` | Parallax starfield layers | Built-in. Size to canvas, scroll via `tilePositionX/Y`. Do NOT size to world. |
| `preFX` / `postFX` | Glow, bloom, shadow effects | Re-enabled in Phaser 3. Was broken in Phaser 4 RC. |
| `physics.world.setBounds()` | World bounds for open world | Built-in arcade physics. |
| `scene.textures.createCanvas()` | Generate starfield textures procedurally | Built-in TextureManager. Used to create random-dot textures for TileSprites. |

### New Dependencies to Install

| Package | Version | Import Path | Purpose |
|---------|---------|-------------|---------|
| `phaser` | `^3.90.0` | `import Phaser from 'phaser'` | Replaces `^4.0.0-rc.6` |
| `phaser3-rex-plugins` | `^1.80.19` | See plugin paths below | Virtual joystick only in Phase A |

### rexrainbow Plugin Import Paths (Phase A)

| Plugin | Import Path | Registration |
|--------|-------------|--------------|
| VirtualJoystick (standalone) | `phaser3-rex-plugins/plugins/virtualjoystick.js` | Direct class instantiation |
| VirtualJoystick (global plugin) | `phaser3-rex-plugins/plugins/virtualjoystick-plugin.js` | Register in game config, then `scene.plugins.get('rexVirtualJoystick').add(scene, config)` |

**Recommendation:** Use standalone class import for Phase A. Avoids registering a plugin just for one use case. Simpler integration.

```javascript
import VirtualJoystick from 'phaser3-rex-plugins/plugins/virtualjoystick.js';

// In create():
this._joystick = new VirtualJoystick(this, {
  x: 160,
  y: this.scale.height - 160,
  radius: 80,
  dir: '8dir',
  forceMin: 16,
  enable: true,
});
```

---

## Installation

```bash
# Replace Phaser 4 RC with Phaser 3 stable
npm install phaser@^3.90.0

# Add rexrainbow (needed for virtual joystick)
npm install phaser3-rex-plugins

# No other new runtime dependencies
```

---

## Phaser 4 RC → Phaser 3.90 API Mapping

This is the most important section. The codebase was built on Phaser 4 RC6. Here is what changes going back to Phaser 3.

### Breaking Changes That Affect This Codebase

#### 1. Scene.start() Auto-Stop Patch — REMOVE

**Phaser 4 issue:** `scene.start()` did NOT auto-stop the calling scene in Phaser 4 RC6. The codebase has a monkey-patch in `main.js` (lines 33-39) to fix this:

```javascript
// PHASER 4 WORKAROUND — DELETE IN PHASER 3
const _origSPStart = Phaser.Scenes.ScenePlugin.prototype.start;
Phaser.Scenes.ScenePlugin.prototype.start = function(key, data) {
    const mgr = this.manager;
    const selfKey = this.key;
    if (selfKey !== key) mgr.stop(selfKey);
    return mgr.start(key, data);
};
```

**Phaser 3 behavior:** `scene.start(key)` naturally stops the calling scene and starts the new one. This patch must be removed — it will cause double-stop bugs in Phaser 3.

#### 2. time.delayedCall() Patch — REMOVE

**Phaser 4 issue:** `scene.time.delayedCall()` never fired after scene transitions in Phaser 4 RC6. The codebase patches it with `setTimeout` in `main.js` (lines 42-52):

```javascript
// PHASER 4 WORKAROUND — DELETE IN PHASER 3
const Clock = Phaser.Time.Clock;
const _origDelayedCall = Clock.prototype.delayedCall;
Clock.prototype.delayedCall = function(delay, callback, args, callbackScope) { ... };
```

**Phaser 3 behavior:** `time.delayedCall()` works correctly. The codebase uses `delayedCall` extensively across ~40+ call sites. Remove the patch and verify none of those calls are now broken.

#### 3. preFX / postFX — RESTORED (Phaser 3 Feature)

**Phaser 4 reality:** The Phaser 4 team removed `preFX` / `postFX` and replaced them with a new "Filters" component system. `addGlow()`, `addBloom()`, `addBlur()`, etc. do NOT exist in Phaser 4. They exist in Phaser 3.60+.

**Phaser 3 status:** All FX methods are available on Phaser 3.60+ texture-based objects:
- `sprite.preFX.addGlow(color, outerStrength, innerStrength)`
- `sprite.preFX.addBloom(color, offsetX, offsetY, blurStrength, strength, steps)`
- `sprite.preFX.addBlur(quality, x, y, strength, color, steps)`
- `sprite.preFX.addShadow(x, y, decay, power, color, samples, intensity)`
- `sprite.postFX.addGlow(...)` — all GameObjects have postFX, only texture-based have preFX

**Note:** This codebase does NOT currently use any FX (confirmed by audit). Phase B (v2.1) requires these. The reason to migrate NOW is to unblock Phase B.

#### 4. setTintFill() — UNCHANGED in Phaser 3

**Phaser 4 change:** `setTintFill(color)` was changed in Phaser 4 to `setTint(color).setTintMode(Phaser.TintModes.FILL)`.

**Phaser 3 status:** `setTintFill()` works as-is. The codebase uses it ~24 times across Boss files. No changes needed.

**Confidence:** HIGH — verified via Phaser 4 release notes and confirmed `setTintFill` is Phaser 3 API.

#### 5. BlendModes.ADD — UNCHANGED

`Phaser.BlendModes.ADD` exists identically in Phaser 3 and 4. No changes needed. Used ~14 times in the codebase.

#### 6. Game Config: Scale.orientation — VERIFY

**Phase A adds landscape orientation lock.** The config structure for orientation in Phaser 3 is:

```javascript
scale: {
  mode: Phaser.Scale.FIT,
  autoCenter: Phaser.Scale.CENTER_BOTH,
  // Phaser 3.16+ orientation locking:
  orientation: Phaser.Scale.LANDSCAPE, // or PORTRAIT
}
```

**Note:** The `orientation.forceOrientation` sub-object shown in phase-a-prompt.md is Phaser 4 syntax. In Phaser 3, use `Phaser.Scale.LANDSCAPE` directly on `orientation` key, or handle orientation change events manually.

**Confidence:** MEDIUM — Phaser 3 orientation handling differs slightly per version; verify against `Phaser.Scale.ScaleManager` docs.

### APIs That Are Identical Between Phaser 3 and Phaser 4

These were verified via code audit and release notes. No changes needed:

| API | Files Using It | Status |
|-----|---------------|--------|
| `scene.physics.add.image()` | GameScenePlayer.js, many | Identical |
| `scene.physics.add.group()` | GameScene.js | Identical |
| `scene.physics.world.timeScale` | GameScene.js, SandboxScene.js | Identical |
| `cameras.main.shake()` | AAXBoss.js, Boss.js, others | Identical |
| `cameras.main.flash()` | AAXBoss.js, Boss.js, others | Identical |
| `setScrollFactor(0)` | AAXBossHUD.js, Boss.js | Identical |
| `scene.tweens.add()` | Everywhere | Identical |
| `scene.time.addEvent()` | Everywhere | Identical |
| `scene.add.graphics()` | Everywhere | Identical |
| `scene.add.image()` | Everywhere | Identical |
| `scene.textures.addImage()` | PreloadScene.js | Identical |
| `Phaser.BlendModes` | Multiple files | Identical |
| `setDepth()`, `setAlpha()`, `setScale()` | Everywhere | Identical |
| `setTint()`, `clearTint()` | Multiple files | Identical |
| `scene.sound.getAll()` | AudioManager.js | Identical |

---

## Open World Architecture — Specific API Patterns

### Center-Lock Camera

```javascript
// In GameScene.create(), after player creation:
this.physics.world.setBounds(0, 0, 12800, 7200);
this.cameras.main.setBounds(0, 0, 12800, 7200);
this.cameras.main.startFollow(this.player, true, 0.08, 0.08);
this.cameras.main.setFollowOffset(0, 0);

// Player starts at world center:
this.player.setPosition(6400, 3600);
```

**Key detail:** `startFollow(target, roundPixels, lerpX, lerpY)` — `roundPixels: true` prevents subpixel jitter on player sprite. `lerpX/Y: 0.08` is smooth but responsive.

**Confidence:** HIGH — core Phaser 3 camera API, unchanged since 3.0.

### Parallax TileSprite Starfield

**Critical sizing rule:** TileSprites must be sized to the canvas viewport (1280x720), NOT to the world size. Use `tilePosition` to simulate scrolling.

```javascript
// In create() — BEFORE adding any game objects:
const w = 1280, h = 720;

// Generate procedural textures using canvas
const makeStarTexture = (key, count, alpha, size) => {
  const canvas = this.textures.createCanvas(key, 512, 512);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < count; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = size * (0.5 + Math.random() * 0.5);
    ctx.fillStyle = `rgba(255,255,255,${alpha * Math.random()})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  canvas.refresh();
};

makeStarTexture('stars_far',  200, 0.4, 0.8);  // dim tiny stars
makeStarTexture('stars_mid',   80, 0.7, 1.2);  // medium stars
makeStarTexture('stars_near',  30, 1.0, 2.0);  // bright large stars

this._starFar  = this.add.tileSprite(w/2, h/2, w, h, 'stars_far').setScrollFactor(0).setDepth(-10);
this._starMid  = this.add.tileSprite(w/2, h/2, w, h, 'stars_mid').setScrollFactor(0).setDepth(-9);
this._starNear = this.add.tileSprite(w/2, h/2, w, h, 'stars_near').setScrollFactor(0).setDepth(-8);

// In update():
const cam = this.cameras.main;
this._starFar.tilePositionX  = cam.scrollX * 0.05;
this._starFar.tilePositionY  = cam.scrollY * 0.05;
this._starMid.tilePositionX  = cam.scrollX * 0.15;
this._starMid.tilePositionY  = cam.scrollY * 0.15;
this._starNear.tilePositionX = cam.scrollX * 0.40;
this._starNear.tilePositionY = cam.scrollY * 0.40;
```

**Why `setScrollFactor(0)` + manual `tilePosition`:** Detaching from camera movement and driving `tilePosition` manually gives precise control over each layer's parallax depth. Using `setScrollFactor(N)` alone works for static cameras but produces incorrect parallax behavior with center-lock cameras. Manual update per frame is the validated pattern.

**Confidence:** HIGH — verified against official Phaser TileSprite docs and the official "Parallax Scrolling with TileSprites" tutorial.

### Minimap (Native Second Camera — No Plugin Required)

```javascript
// In create(), after main camera setup:
const MINIMAP_W = 200, MINIMAP_H = 112; // 16:9 ratio
const MINIMAP_X = this.scale.width - MINIMAP_W - 10;
const MINIMAP_Y = this.scale.height - MINIMAP_H - 10;

this.minimap = this.cameras.add(MINIMAP_X, MINIMAP_Y, MINIMAP_W, MINIMAP_H)
  .setZoom(200 / 12800)   // minimap width / world width
  .setName('minimap')
  .setBackgroundColor(0x001122);

this.minimap.startFollow(this.player);
this.minimap.ignore(this._starFar);   // don't render parallax layers on minimap
this.minimap.ignore(this._starMid);
this.minimap.ignore(this._starNear);
this.minimap.ignore(this.hudGroup);   // ignore HUD objects on minimap
```

**Rendering HUD over minimap:** Objects at `scrollFactor: 0` (HUD elements) render on BOTH cameras. Use a dedicated `Layer` or `Group` for HUD objects and call `minimap.ignore(hudGroup)` to keep them off the minimap.

**Confidence:** HIGH — official Phaser example "Minimap Camera" at phaser.io/examples/v3.85.0/camera/view/minimap-camera confirms this exact pattern.

### Enemy Spawning in World Space

**Core pattern:** Spawn enemies in a ring around the player's WORLD position, just outside the camera viewport.

```javascript
// Spawn ring offset: viewport half-size + margin
const MARGIN = 150;
const halfW = 1280 / 2 + MARGIN;
const halfH = 720 / 2 + MARGIN;

const angle = Phaser.Math.RND.between(0, 360) * (Math.PI / 180);
const spawnX = this.player.x + Math.cos(angle) * halfW;
const spawnY = this.player.y + Math.sin(angle) * halfH;

// Clamp to world bounds:
const clampedX = Phaser.Math.Clamp(spawnX, 0, 12800);
const clampedY = Phaser.Math.Clamp(spawnY, 0, 7200);
```

**Why not circular ring:** An elliptical spawn (halfW != halfH for landscape viewport) ensures enemies spawn just outside the visible 16:9 frame from all sides, not just the corners.

### Boss Camera Zoom

```javascript
// Boss spawn — zoom out to show more world:
this.cameras.main.zoomTo(0.85, 1000, 'Quad.Out');

// Boss death — zoom back:
this.cameras.main.zoomTo(1.0, 500, 'Quad.In');
```

**Confidence:** HIGH — `zoomTo()` is documented Phaser 3 Camera API.

---

## Diagnostic Logging System — Architecture (Pure JS, No Library)

The `DebugLogger` is a pure JavaScript singleton. No runtime dependencies.

```javascript
// src/systems/DebugLogger.js
class DebugLogger {
  static _instance = null;
  static getInstance() { return DebugLogger._instance || new DebugLogger(); }

  constructor() {
    DebugLogger._instance = this;
    this._entries = [];        // in-memory log
    this._metrics = {};        // game metrics accumulator
    this._startTime = Date.now();
    this._interceptConsole();
    this._interceptErrors();
    window.debugLog = this;
  }
  // ... log(category, message, context), flush(), exportLog(), exportMetrics()
}
```

**Storage:** `localStorage` with key `star-assault-debug-{timestamp}`. No file system access needed in browser context. Export to downloadable file via `Blob` + `URL.createObjectURL()`.

**Categories:** `ERROR`, `WARN`, `PERF`, `GAME`, `SPAWN`, `PHYSICS`, `FX`

**Confidence:** HIGH — pure browser JS, no library dependency, localStorage is universal.

---

## What NOT to Use

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| Phaser 4.0.0-rc.6 | rexrainbow plugins broken; preFX/postFX removed; time.delayedCall bug; scene.start bug | Phaser 3.90.0 |
| Phaser 3.85.x–3.86.x | 3.85 had severe GPU memory regression on mobile (RenderTexture resize bug); 3.86 fixed it | 3.90.0 (incorporates all fixes) |
| TileSprite sized to world dimensions (12800x7200) | Catastrophic memory usage; never create a TileSprite larger than the canvas | TileSprite sized 1280x720, scrolled via `tilePositionX/Y` |
| `setScrollFactor(0.05)` alone for parallax (with center-lock camera) | With `startFollow`, scroll factor alone causes incorrect parallax position offsets; known Phaser bug #6128 | `setScrollFactor(0)` + manual `tilePositionX = cam.scrollX * factor` in update() |
| rexrainbow Board plugin for minimap | Board plugin is for chess/board game tile structures; has no minimap functionality | Phaser 3 native `cameras.add()` second camera |
| CDN loading for rexrainbow plugins | Adds network dependency; breaks offline dev; inconsistent with bundled assets approach | `npm install phaser3-rex-plugins`, direct ES module import |
| phaser3-rex-plugins for Phase A shaders | Phase A requires only virtual joystick; rex shaders (outline, shockwave, CRT, dissolve) are Phase B | Import only `virtualjoystick.js` in Phase A |

---

## Alternatives Considered

| Recommended | Alternative | Why Not |
|-------------|-------------|---------|
| `phaser@^3.90.0` | Stay on Phaser 4 RC6 | preFX/postFX removed in v4; entire rexrainbow ecosystem broken; two critical runtime bugs patched in main.js that need monkey-patching to work |
| `phaser@^3.90.0` | Phaser 3.86.0 specifically | 3.90 is drop-in replacement for 3.88, which is drop-in for 3.86. Using latest avoids Chrome 134/Edge 134 text rendering bug fixed in 3.90. No reason to pin to 3.86. |
| Native second camera minimap | phaser3-rex-plugins minimap | No dedicated minimap plugin in rexrainbow; Board "Mini Board" is for tile-based chess containers only |
| Manual tilePositionX/Y parallax | scrollFactor-only parallax | Center-lock camera + scrollFactor causes position drift bugs; manual update is the only reliable pattern |
| Standalone VirtualJoystick class import | Plugin registry pattern | Plugin registry requires registration in game config and adds boilerplate; standalone class import is simpler for one plugin |

---

## Version Compatibility

| Package | Compatible With | Notes |
|---------|-----------------|-------|
| `phaser@3.90.0` | `phaser3-rex-plugins@1.80.19` | rex requires Phaser >= 3.80.0; 3.90 is within range. No confirmed incompatibilities. MEDIUM confidence — not tested exhaustively against 3.90 specifically. |
| `phaser@3.90.0` | `vite@7.3.1` | Phaser 3 ships as ES module; Vite handles it identically to Phaser 4. No config changes needed. |
| `phaser3-rex-plugins@1.80.x` | `phaser@3.80+` | Official requirement from rexrainbow docs. Older versions (0.x) had different import paths — always use 1.x. |
| `preFX` / `postFX` | `phaser@3.60+` | Introduced in 3.60. Available in 3.90. NOT available in Phaser 4 RC (replaced by Filter system). |

---

## Sources

- [Phaser v3.90 Release](https://phaser.io/news/2025/05/phaser-v390-released) — confirmed drop-in from 3.88; last v3; Chrome 134 fix. Confidence: HIGH
- [Phaser v3.86.0 Release](https://phaser.io/news/2024/10/phaser-v3860-released) — GPU memory fix for RenderTexture resize (mobile crash). Confidence: HIGH
- [Phaser 3 vs 4 Breaking Changes](https://phaser.io/news/2024/11/phaser-v387-and-v400-released) — preFX/postFX removed; Filters system; BitmapMask removed; Point removed; coordinate orientation change. Confidence: HIGH
- [Phaser FX Docs](https://docs.phaser.io/phaser/concepts/fx) — Full preFX/postFX method list. Confidence: HIGH
- [Phaser TileSprite Docs](https://docs.phaser.io/phaser/concepts/gameobjects/tile-sprite) — size to canvas not world; tilePosition scroll pattern. Confidence: HIGH
- [Phaser Minimap Camera Example (v3.85)](https://phaser.io/examples/v3.85.0/camera/view/minimap-camera) — `cameras.add()` + `setZoom()` pattern validated. Confidence: HIGH
- [phaser3-rex-plugins on npm](https://www.npmjs.com/package/phaser3-rex-plugins) — version 1.80.19, requires Phaser >= 3.80.0. Confidence: HIGH
- [rexrainbow VirtualJoystick docs](https://rexrainbow.github.io/phaser3-rex-notes/docs/site/virtualjoystick/) — exact import paths confirmed. Confidence: HIGH
- [Phaser 4 Rendering Concepts](https://phaser.io/tutorials/phaser-4-rendering-concepts) — Filter system replaces preFX/postFX. Confidence: HIGH
- [Phaser GitHub Issue #6128](https://github.com/photonstorm/phaser/issues/6128) — setScrollFactor parallax position bug with device dimensions. Confidence: MEDIUM (bug confirmed, workaround validated via community)
- [Phaser Cameras Docs](https://docs.phaser.io/phaser/concepts/cameras) — startFollow, setBounds, setZoom API. Confidence: HIGH

---

*Stack research for: Star Assault v2.0 — Phaser 3 Migration & Open World Architecture*
*Researched: 2026-03-28*
