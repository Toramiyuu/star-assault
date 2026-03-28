# Pitfalls Research

**Domain:** Phaser 4 RC → Phaser 3 migration + portrait → 16:9 landscape + fixed screen → open world (12800x7200)
**Researched:** 2026-03-28
**Confidence:** HIGH — pitfalls verified against this codebase's source files, Phaser official docs, and community issue trackers. Codebase-specific references are exact (line numbers, file names verified by reading source).

---

## Critical Pitfalls

### Pitfall 1: Phaser Global Namespace Missing After Named Import

**What goes wrong:**
The codebase uses `import { Scene } from "phaser"` (verified in GameScene.js, BootScene.js, MenuScene.js, etc.) but many files also reference `Phaser.BlendModes.ADD`, `Phaser.Math.Clamp`, `Phaser.Math.RND`, and similar namespace-qualified APIs without importing the default export. Under Phaser 4, the default export populated the global `Phaser` namespace automatically. Under Phaser 3 with a bundler like Vite, the named `Scene` import works but `Phaser` as a global is not available unless `import Phaser from 'phaser'` (default import) is also present in `main.js`. Any file that uses `Phaser.X` without a default import will throw `ReferenceError: Phaser is not defined` at runtime.

**Why it happens:**
Phaser 3 is a UMD bundle, not a standard ES module. Named exports work for class access (`Scene`, `Math`, etc.) because they are re-exported, but the global `Phaser` object only exists when the default import side effect runs. Files that import only `{ Scene }` skip the side effect in isolated module contexts.

**How to avoid:**
`main.js` already uses `import Phaser from 'phaser'` (verified). That single default import in the entry point makes `Phaser` globally available to all files in the same bundle because Vite tree-shakes only unused exports, not the side effects. Verify by grepping for `Phaser\.BlendModes\|Phaser\.Math\|Phaser\.Scale\|Phaser\.Physics\|Phaser\.Input` across all files and confirming they resolve after `main.js` has run. Do NOT add `import Phaser from 'phaser'` to every file — one is sufficient and avoids bundle duplication.

**Warning signs:**
- `ReferenceError: Phaser is not defined` in browser console on first load
- Specific error appearing in files like `AAXBossAttacks.js` that use `Phaser.BlendModes.ADD` (line 26, 253) without a local Phaser import
- Error only appears when Vite code-splits (dynamic imports) or when a scene is loaded lazily

**Phase to address:** Step 1 — Phaser 3 migration (confirm immediately after package swap, before any other work)

**Severity:** CRITICAL

---

### Pitfall 2: Portrait Hardcoded Constants Cascading Into Every Subsystem

**What goes wrong:**
`constants.js` defines `GAME.WIDTH = 1080` and `GAME.HEIGHT = 1920` (verified). These values are referenced 305 times across the codebase (verified by grep). Simply changing the constants to `1280/720` will cascade coordinate bugs into every system simultaneously: the ScrollingBackground uses `CENTER_Y = GAME.HEIGHT / 2 = 960` for its two-copy scroll anchor; `GameScenePlayer.js` spawns the player at `GAME.HEIGHT + 100 = 2020`; `WaveManager.js` uses hardcoded spawn positions like `GAME.WIDTH / 2, GAME.HEIGHT / 2 - 100` for wave announcements; bosses enter from `y = -220` and travel to screen center based on portrait height. Changing the constants triggers cascading failures everywhere simultaneously rather than one system at a time.

**Why it happens:**
Constants were designed to be the single source of truth, which is correct. But when every subsystem derives from those constants and no subsystem has been tested against a different aspect ratio, changing them is equivalent to changing the world coordinate system for every object.

**How to avoid:**
Change `GAME.WIDTH/HEIGHT` in constants.js FIRST, then address each subsystem in order: (1) Phaser game config, (2) scale/physics world bounds, (3) player spawn position, (4) ScrollingBackground geometry, (5) spawn coordinate calculations in WaveManager, (6) UI positioning in HUD. Do NOT try to fix all 305 references simultaneously — work through the class hierarchy from the bottom up. After each subsystem fix, run the game and check visually before moving to the next.

**Warning signs:**
- Player spawns off-screen (below the new 720px height)
- Background layers appear clipped or misaligned
- Wave announcement text appears at wrong y position
- Enemies spawn from incorrect edge positions

**Phase to address:** Step 2 — 16:9 landscape switch (must complete entirely before Step 3)

**Severity:** CRITICAL

---

### Pitfall 3: Enemy Spawning Using Screen Coordinates After World Expansion

**What goes wrong:**
`WaveManager.spawnEnemy()` calculates spawn positions using `GAME.WIDTH` and `GAME.HEIGHT` as the spawn boundary (verified: lines 707-713 spawn at `-60` to `GAME.WIDTH + 60` range for x, `-60` to `GAME.HEIGHT + 60` range for y). After converting to open world (12800x7200), the player starts at world center (6400, 3600) and the camera follows them. The old spawn code will keep spawning enemies at world coordinates 0-1280 (the top-left corner of the world map), which is far off-screen from the player's position at 6400,3600. The player will see no enemies at all for the entire run.

**Why it happens:**
Fixed-screen games conflate screen space and world space because they are identical when the camera is at (0,0). When the player can move to arbitrary world positions, every spawn must be camera-relative (based on `camera.worldView`) not world-origin-relative.

**How to avoid:**
Replace the spawn boundary calculation entirely. Use `this.scene.cameras.main.worldView` to get the current visible rectangle, then spawn in a ring 150-200px outside it. The correct pattern:
```js
const cam = this.scene.cameras.main.worldView;
const angle = this.random() * Math.PI * 2;
const ring = Math.max(cam.width, cam.height) / 2 + 150;
const x = cam.centerX + Math.cos(angle) * ring;
const y = cam.centerY + Math.sin(angle) * ring;
```
Also fix the off-screen culling check at WaveManager lines 993/1017-1019 — currently culls on `GAME.WIDTH/HEIGHT`, should cull when the enemy is >800px outside `camera.worldView` bounds instead.

**Warning signs:**
- No enemies appear after switching to open world
- Enemies appear briefly then immediately disappear (culled as "off screen" at world origin)
- Enemies all come from the top-left direction only

**Phase to address:** Step 3c — Enemy World-Space Spawning

**Severity:** CRITICAL

---

### Pitfall 4: ScrollingBackground Incompatible with Open World + Camera Follow

**What goes wrong:**
The existing `ScrollingBackground` class (verified: `src/systems/ScrollingBackground.js`) uses a vertical two-copy scroll loop where images scroll downward and wrap at `CENTER_Y + GAME.HEIGHT`. This was designed for a fixed-screen portrait game where background and world space are the same. In open world with a center-lock camera, the background must appear to scroll based on camera movement in ALL directions (not just vertical). The current implementation uses `scene.add.image` positioned at fixed y values that move downward — after center-lock camera is enabled, these images will scroll with the world (scroll factor 1 by default), making them appear to fly across the screen as the player moves.

**Why it happens:**
The two-copy vertical scroll trick is a classic fixed-screen technique. It produces a convincing infinity illusion but only works when the player stays in one place on screen. With camera follow, either the background moves with the camera (looks frozen/glued to the world) or it scrolls twice as fast (looks wrong).

**How to avoid:**
Replace `ScrollingBackground` entirely with `TileSprite`-based layers that use `setScrollFactor` for parallax depth:
```js
// Layer 1 (far): scrollFactor(0.05, 0.05) — almost stationary
const far = this.add.tileSprite(0, 0, 1280, 720, 'stars_far').setOrigin(0).setScrollFactor(0);
// In update(): manually set tilePosition based on camera scroll
far.tilePositionX = this.cameras.main.scrollX * 0.05;
far.tilePositionY = this.cameras.main.scrollY * 0.05;
```
Use `tilePosition` updates, NOT scrollFactor directly on TileSprites — see Pitfall 7. Keep each TileSprite sized to the viewport (1280x720), not the world.

**Warning signs:**
- Background appears frozen in place while player moves (stuck to world origin)
- Background layers slide at full speed with player movement (scrollFactor not set)
- Stars appear to jump/warp when crossing old wrap boundaries

**Phase to address:** Step 3d — Parallax Starfield Background

**Severity:** CRITICAL

---

### Pitfall 5: HUD Elements Positioned in World Space Instead of Screen Space

**What goes wrong:**
When camera follow is enabled, all game objects render at their world position offset by the camera scroll. Any HUD element (health bars, XP bar, score, weapon icons) that was positioned using `GAME.WIDTH/HEIGHT` coordinates and does not have `setScrollFactor(0)` will appear to move opposite the player — flying off-screen as soon as the player moves away from the world origin. The player's HP bar graphic (`scene._playerBarGfx`, verified in `GameScenePlayer.js` line 28) is a `Graphics` object added via `scene.add.graphics()` with no scroll factor set. After camera follow, it will scroll with the world and drift away from the screen.

**Why it happens:**
In fixed-screen games, `scrollX/Y = 0` always, so there's no difference between world space and screen space. After `startFollow`, scrollX/Y change dynamically, and any object without `setScrollFactor(0)` will appear to move opposite the camera.

**How to avoid:**
Every HUD/UI element must call `setScrollFactor(0)` immediately after creation AND must be positioned in screen space (values 0-1280 for x, 0-720 for y), not world space. Graphics objects used for HUD bars must also call `setScrollFactor(0)`. Check: `scene._playerBarGfx`, `scene._aimGfx`, all HUD.js graphics, AAXBossHUD graphics. NOTE: `setScrollFactor(0)` already appears on boss HUD elements (AAXBossHUD.js lines 11-12, 24) — these are the reference pattern to follow. Position these objects at viewport-relative coordinates like `(10, 10)` not `(GAME.WIDTH * 0.1, GAME.HEIGHT * 0.05)` since after orientation change GAME dimensions will be 1280x720.

**Warning signs:**
- HUD elements visible at game start but disappear after player moves
- HUD elements anchored at wrong corner (e.g., top-right HUD appears bottom-left)
- Player HP bar follows the player's world position instead of staying in the corner

**Phase to address:** Step 2 (landscape UI redesign) AND Step 3b (camera enable) — must verify after each

**Severity:** CRITICAL

---

### Pitfall 6: Physics World Bounds vs Camera Bounds Mismatch

**What goes wrong:**
After open world conversion, `physics.world.setBounds(0, 0, 12800, 7200)` and `cameras.main.setBounds(0, 0, 12800, 7200)` must both be set independently. They do not share state. If only physics bounds are set, the camera will scroll past the world edge and show empty black space. If only camera bounds are set, the player's physics body (which has `setCollideWorldBounds(true)` — verified in `GameScenePlayer.js` line 17) will collide with the old 1080x1920 physics boundary in the center of the new world. Additionally, `setCollideWorldBounds(true)` currently confines the player to screen bounds. After open world conversion, the player should be confined to world bounds (12800x7200), not camera viewport bounds — these are now different things.

**Why it happens:**
Phaser 3 has three independent bound systems: physics world bounds, camera bounds, and scale/canvas bounds. They are set separately and do not synchronize. Developers frequently set one and forget the others.

**How to avoid:**
Set all three in order:
```js
// 1. Physics world bounds
this.physics.world.setBounds(0, 0, 12800, 7200);
// 2. Camera bounds
this.cameras.main.setBounds(0, 0, 12800, 7200);
// 3. Player body setCollideWorldBounds stays true — but now it bounds to 12800x7200
this.player.setCollideWorldBounds(true);
```
Test by flying to each of the four corners. Player should stop at world edge; camera should stop showing black beyond world edge.

**Warning signs:**
- Camera shows black/empty area beyond the right or bottom edge
- Player can walk off the top-left corner of the world (stopped at wrong boundary)
- Player appears to collide with an invisible wall in the center of the open world

**Phase to address:** Step 3a — World Bounds setup (first commit in open world step)

**Severity:** HIGH

---

### Pitfall 7: TileSprite Parallax — tilePosition vs scrollFactor

**What goes wrong:**
The spec calls for parallax layers with `setScrollFactor(0.05)`, `setScrollFactor(0.2)`, `setScrollFactor(0.5)`. This is the WRONG approach for TileSprites in an open world. Using `scrollFactor` directly on a TileSprite only affects where the TileSprite image is rendered on screen — it does not update the tile texture's internal offset. The result: the TileSprite appears to drift to the correct position but the actual tile texture stays stationary, so parallax layers look like solid-colored rectangles moving around rather than scrolling starfields.

**Why it happens:**
`scrollFactor` and `tilePosition` are two independent mechanisms on TileSprite. `scrollFactor` controls how the camera's scroll affects the game object's rendered position. `tilePosition` controls what part of the repeated texture is visible. For parallax, you need the texture to scroll, not the object to move. Official Phaser docs state: "you shouldn't ever create a TileSprite any larger than your actual canvas size... use the tilePosition property to scroll the texture."

**How to avoid:**
Set ALL TileSprite layers to `setScrollFactor(0)` (they stay fixed on screen). In `update()`, manually drive `tilePositionX/Y` based on camera scroll, scaled by the parallax factor:
```js
// update() each frame
this.bgFar.tilePositionX = this.cameras.main.scrollX * 0.05;
this.bgFar.tilePositionY = this.cameras.main.scrollY * 0.05;
this.bgMid.tilePositionX = this.cameras.main.scrollX * 0.2;
this.bgMid.tilePositionY = this.cameras.main.scrollY * 0.2;
this.bgNear.tilePositionX = this.cameras.main.scrollX * 0.5;
this.bgNear.tilePositionY = this.cameras.main.scrollY * 0.5;
```
Keep TileSprite dimensions exactly `1280x720` — never larger than the canvas.

**Warning signs:**
- Background layers appear as solid dark rectangles instead of star patterns
- Parallax effect visible on object position but texture appears frozen
- Stars appear to "jump" when the camera crosses an arbitrary threshold

**Phase to address:** Step 3d — Parallax Starfield

**Severity:** HIGH

---

### Pitfall 8: rexrainbow Plugin Import Requires Individual Plugin Path, Not Package Root

**What goes wrong:**
Importing `import RexPlugins from 'phaser3-rex-plugins'` will fail or import a stub. Each rexrainbow plugin must be imported from its specific deep path: `import VirtualJoystickPlugin from 'phaser3-rex-plugins/plugins/virtualjoystick-plugin.js'`. Additionally, every plugin must be registered in the Phaser game config under `plugins.scene` (for scene plugins) or `plugins.global` (for global plugins) before it can be used in any scene. If a plugin is imported but not registered in config, calling `this.plugins.get('rexVirtualJoystick')` returns null with no helpful error.

**Why it happens:**
`phaser3-rex-plugins` is a monorepo-style package containing 100+ individual plugins. The package root does not re-export all plugins (it would be enormous). Developers assume a top-level import works because many npm packages do export everything from root.

**How to avoid:**
Use the specific deep import per plugin. Required plugins for Phase A: `virtualjoystick-plugin.js` (mobile input). Example registration pattern:
```js
import VirtualJoystickPlugin from 'phaser3-rex-plugins/plugins/virtualjoystick-plugin.js';

const config = {
  plugins: {
    scene: [{
      key: 'rexVirtualJoystick',
      plugin: VirtualJoystickPlugin,
      mapping: 'rexVirtualJoystick'
    }]
  }
};
```
Do NOT attempt to use a plugin in a scene's `create()` until verifying the plugin appears in the game config.

**Warning signs:**
- `Cannot find module 'phaser3-rex-plugins'` from bundler
- `this.rexVirtualJoystick is undefined` in scene create
- `Invalid Scene Plugin` error in console at scene start

**Phase to address:** Step 1 package installation AND Step 2 mobile input

**Severity:** HIGH

---

### Pitfall 9: Camera Zoom Invalidates worldView Spawn Radius Calculation

**What goes wrong:**
The boss system zooms the camera out when a boss spawns (`this.cameras.main.zoomTo(0.85, 1000)` — specified in the Phase A spec). Enemy spawn code that calculates positions relative to `camera.worldView` will produce a correctly-sized ring while zoom = 1, but when zoom = 0.85, `camera.worldView.width` becomes approximately 1506px wide (1280/0.85) and `camera.worldView.height` becomes 847px tall. Spawn ring calculations that assume normal viewport size will place enemies inside the visible area during boss encounters — enemies will pop into existence on screen rather than entering from off-screen.

**Why it happens:**
`camera.worldView` accounts for zoom: at zoom 0.85 the camera sees a larger portion of the world, so `worldView.width` and `worldView.height` are larger than the canvas dimensions. Spawn ring formulas that use canvas dimensions (1280x720) instead of `worldView` dimensions will be too small when zoomed out.

**How to avoid:**
Always use `camera.worldView.width/height` or `camera.worldView.right/left/top/bottom` for spawn boundary calculations — never use `GAME.WIDTH/HEIGHT`. The `worldView` rectangle already accounts for zoom, scroll, and bounds. This is the correct formula:
```js
const cam = this.scene.cameras.main;
const spawnRadius = Math.max(cam.worldView.width, cam.worldView.height) / 2 + 200;
const x = cam.worldView.centerX + Math.cos(angle) * spawnRadius;
const y = cam.worldView.centerY + Math.sin(angle) * spawnRadius;
```

**Warning signs:**
- Enemies appear to teleport/pop into existence during boss fights
- Spawn ring appears correct in normal play but breaks during boss camera zoom
- Enemies appear inside the visible area only when boss zoom is active

**Phase to address:** Step 5 — Boss System Cleanup (camera zoom + spawn interaction)

**Severity:** HIGH

---

### Pitfall 10: localStorage Silent Failure on Mobile/Embedded Contexts

**What goes wrong:**
The diagnostic logging system will write debug logs and game metrics to `localStorage`. The `ArenaManager` (verified: `src/systems/ArenaManager.js`) already uses localStorage with a `try/catch` around reads. However, the new `DebugLogger` and metrics writer are likely to call `localStorage.setItem` directly without error handling. On Android WebView contexts (itch.io, PWA shells), localStorage access throws `DOMException: Access is denied` instead of silently failing. This crashes the entire logging system and can propagate to crash the game if the exception is unhandled.

**Why it happens:**
localStorage works in desktop Chrome/Firefox without restriction. Developers test on desktop, where it never fails. Mobile embedded contexts (itch.io, Capacitor, Cordova) may have security contexts that deny localStorage access entirely.

**How to avoid:**
Wrap ALL localStorage reads and writes in `try/catch`. The `ArenaManager` pattern (lines 29-35) is the correct reference — replicate it everywhere. For `DebugLogger`, implement a fallback to an in-memory log array when localStorage write fails. Never let a localStorage failure propagate to crash game logic.

**Warning signs:**
- Game crashes on mobile but works on desktop
- `DOMException: Access is denied` in console
- Diagnostic log missing entirely on mobile test devices

**Phase to address:** Step 4 — Diagnostic Logging System

**Severity:** HIGH

---

## Technical Debt Patterns

Shortcuts that seem reasonable but create long-term problems.

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| Keeping ScrollingBackground and wrapping it for open world | Reuses existing vertical scroll code | Texture seams appear when player moves horizontally; direction-specific bugs; confusing two-copy logic in new context | Never — the old class is fundamentally portrait-vertical; rebuild as TileSprite-based |
| Setting scrollFactor on TileSprites instead of updating tilePosition | One-line setup, matches docs examples for non-TileSprite objects | Tiles appear static; parallax is visual-position only, not texture offset | Never for TileSprite parallax |
| Using GAME.WIDTH/HEIGHT in spawn calculations instead of camera.worldView | Simpler code, familiar constants | Spawn breaks when camera zooms (boss fights) or when resolution changes | Never in open world context |
| Placing HUD in world space and relying on scrollFactor(0) for position correction | Fast to implement | Objects placed at world-space coords off-screen; requires manual offset math | Only if positioned at screen-space coords (0-1280/720) from the start |
| Single Physics Group for all enemies in open world | Existing code pattern works | O(n²) overlap checks against all bullets when 50+ enemies are active; mobile FPS drops at wave 8+ | Acceptable up to ~30 enemies; add spatial partitioning or Group.maxSize limits if escalating past that |
| Writing DebugLogger after all other systems are working | Don't block other work | Logger misses early errors and startup conditions that are hardest to reproduce | Acceptable only if `console.error` capture is wired first; log array must start filling from scene create |

---

## Integration Gotchas

Common mistakes when connecting the new systems in this migration.

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| Phaser 3 + rexrainbow VirtualJoystick | Setting up joystick in `preload` or expecting it in a scene before plugin registration | Register plugin in game config before `new Phaser.Game(config)`; create joystick only in scene `create()` after the scene plugin is available via `this.rexVirtualJoystick` |
| camera.startFollow + HUD Graphics redraw | `_playerBarGfx.clear()` redraws at wrong position because Graphics object coordinates are world-space while HUD should be screen-space | Call `setScrollFactor(0)` on all HUD Graphics; ensure bar positions use screen-space coords (camera viewport x/y, not player world x/y) |
| Boss system + open world camera | Boss enters from fixed y=-220 (portrait, top of screen). In open world the boss should enter from a direction relative to the player's world position | Boss spawn position must be calculated relative to player position + camera worldView, not hardcoded world-origin coordinates |
| WaveManager swarm burst spawning + open world | Swarm at t=30s spawns from "all sides" using `GAME.WIDTH/HEIGHT` edge math — in open world this is the world origin boundary, not the player-visible boundary | Replace all WaveManager edge calculations with camera.worldView equivalents |
| DebugLogger + ProceduralMusic setTimeout | ProceduralMusic already has unhandled setTimeout leak (prior pitfall). DebugLogger captures unhandled exceptions. If ProceduralMusic fires after scene death, DebugLogger captures the resulting error, creating false noise | Fix ProceduralMusic.stop() before adding DebugLogger to avoid false error cascade |
| Totem proximity detection + camera follow | Totem activation radius check compares `Phaser.Math.Distance.Between(player.x, player.y, totem.x, totem.y)` — this is already world-space correct, no change needed | No mistake here — distance checks between world-space objects are camera-independent by default |

---

## Performance Traps

Patterns that work in the portrait fixed-screen game but fail in open world at 60fps mobile.

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| O(n²) physics overlap checks with 50+ world-space enemies | FPS drops to 30-40fps during late waves even though individual enemy update logic is cheap | Disable physics bodies of enemies that are far from player (>1000px); use `setActive(false)` + `body.enable = false` for culled enemies | Breaks at ~40 active enemies with Arcade Physics |
| TileSprite sized to world dimensions (12800x7200) | Massive VRAM usage; GPU texture upload stall on creation; potential WebGL NPOT texture issues | Keep TileSprite size = viewport size (1280x720); use tilePosition for scrolling | Breaks immediately on creation if world-sized |
| Minimap second camera rendering all 12800x7200 world objects | Minimap camera calls draw for every game object in the scene including enemies, bullets, effects | Use `minimap.ignore([...])` to tell the minimap camera to ignore most objects; only show player marker, totem markers, boss marker as simple dots | Breaks as soon as minimap camera is added — immediate FPS hit |
| Graphics.clear() redraw for totem progress bar + minimap dots per frame | Same Graphics-per-frame pitfall as prior pitfall research; now multiplied by 8-12 totems | Use static Sprites for totem icons; draw progress arc once into a RenderTexture and update only when progress changes | Breaks at 8+ totems with progress bars all active simultaneously |
| Enemy bullet group checking overlap with player every frame at O(n) | Acceptable in portrait game (max ~30 enemy bullets). In open world with 50+ enemies, enemy bullet pool grows proportionally | Pool enemy bullets, set maxSize on group, despawn bullets >800px from camera.worldView center | Breaks at 80+ active enemy bullets (wave 10+) |
| console.log in hot paths for DebugLogger | Performance monitor logs every 2 seconds; if log entry includes JSON.stringify of full game state (playerPos, all enemy positions), stringify can take 5-15ms | Log only scalar values in the 2-second monitor tick; reserve full state snapshots for error events only | Breaks if game state object has >50 active enemies (stringify cost) |

---

## UX Pitfalls

Migration and open world-specific UX mistakes.

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| Portrait UI elements reused in landscape without repositioning | Health bar appears at left edge in portrait (wrong in landscape — should be top-left horizontal) | Redesign HUD layout from scratch for 1280x720 using percentage-based positioning (10% from left = 128px, not hardcoded) |
| No orientation lock message on mobile | Mobile player starts in portrait, sees squashed/rotated game, confusion or unplayable | Show "Rotate your device" overlay when `scale.isPortrait` is true; hide when landscape; use `this.scale.on('orientationchange')` event |
| Parallax background with identical star density at all depths | Far/mid/near layers all look the same; no depth perception | Far layer: 40-50 tiny dim stars; Mid: 20-30 medium stars with slight color tint; Near: 8-12 bright stars + 2-3 small nebula patches |
| Totem with no distance indicator until already on top of it | Player accidentally activates totem during intense combat, enemy surge catches them off guard | Show subtle glow pulse around totem visible at 400-500px distance; minimap dots for all totems from game start |
| Boss camera zoom-out with no visual indicator | Player briefly sees more of the world during boss zoom and thinks the game has changed resolution | Brief "WARNING: BOSS INCOMING" text overlay timed with the zoom animation hides the abrupt viewport change |
| Minimap shows player at fixed position even when near world edge | Player at world corner sees minimap player dot in center — minimap lies about relative position | Scale minimap player position relative to world bounds: `minimapX = (player.x / 12800) * minimapWidth` |

---

## "Looks Done But Isn't" Checklist

Things that appear complete but are missing critical pieces specific to this migration.

- [ ] **Phaser 3 migration**: Game loads and player can move — but verify ALL weapons fire correctly. `WeaponManager` fires 9 weapons; confirm each fires, collides, deals damage. Some weapons use Physics Group overlap detection that may break silently if `Phaser.BlendModes` references cause an early error.
- [ ] **Landscape layout**: UI positioned correctly in browser DevTools — but test on actual mobile device in landscape. Percentage-based positioning that looks right at 1280x720 may clip at 1024x576 (iPad) or letterbox at 1920x1080.
- [ ] **Open world scrolling**: Player can move freely in all directions — but verify the world EDGE stops the player. Fly to `(0, 0)`, `(12800, 0)`, `(0, 7200)`, `(12800, 7200)`. Camera should stop; player body should stop.
- [ ] **Enemy spawning**: Enemies appear from all directions — but verify they appear from OUTSIDE the viewport, not inside. Zoom in (ctrl+scroll) during play and confirm no enemies teleport into existence on screen.
- [ ] **Parallax background**: Stars scroll at different rates — but verify all three layers scroll in BOTH x AND y as player moves diagonally. A common partial implementation only scrolls horizontally.
- [ ] **rexrainbow joystick**: Virtual joystick appears on mobile — but test multi-touch: joystick on left thumb + no accidental input from right thumb on the display area. Verify `forceMin` is set to prevent micro-jitter from resting thumb.
- [ ] **Diagnostic logging**: DebugLogger singleton accessible at `window.debugLog` — but verify it captures the FIRST game event, not just events after some delay. Start log array in constructor, not in `create()`.
- [ ] **Boss world-space spawn**: Boss spawns and approaches player — but verify boss enters from off-screen (outside camera worldView), not from world origin (0,0) which may be far off-screen from the player.
- [ ] **ScrollingBackground replacement**: New parallax TileSprites are visible — but verify the old `ScrollingBackground` class is fully removed/replaced. Leftover instances from the old system will conflict.

---

## Recovery Strategies

When pitfalls occur despite prevention, how to recover.

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| Phaser global namespace missing | LOW | Add `import Phaser from 'phaser'` to main.js (likely already there); if issue persists, identify the specific file using bare `Phaser.X` and add explicit import there |
| Enemy spawns at world origin after open world | LOW | Replace GAME.WIDTH/HEIGHT spawn math with camera.worldView calculation in WaveManager.spawnEnemy(); 1-2 hour fix with testing |
| HUD elements off-screen after camera follow | MEDIUM | grep for all `scene.add.graphics()`, `scene.add.image()`, `scene.add.text()` in HUD-related files; add `.setScrollFactor(0)` to each; reposition using screen-space coords; 3-4 hours |
| TileSprite parallax shows solid rectangles | LOW | Add tilePosition update loop in scene update(); confirm layers have setScrollFactor(0); 1 hour |
| rexrainbow plugin not found | LOW | Verify deep path import (not root); verify game config registration; check plugin key spelling matches what scene uses |
| Physics/camera bounds mismatch | LOW | Call both setBounds with same dimensions; test all 4 world corners; 30 min |
| Boss spawns on-screen in open world | MEDIUM | Rework Boss entry position calculation to use player.x/y + worldView offset instead of fixed y=-220; 2-3 hours |
| localStorage crash on mobile | LOW | Wrap write in try/catch with in-memory fallback; reference ArenaManager.js pattern; 30 min |

---

## Pitfall-to-Phase Mapping

How roadmap phases should address these pitfalls.

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| Phaser global namespace missing | Step 1 — Migration | `console.log(typeof Phaser)` in browser; all files using Phaser.X work without errors |
| Portrait constants cascade | Step 2 — Landscape switch | Run game; player spawns at screen center; UI positioned correctly in 1280x720 |
| Enemy spawn at world origin | Step 3c — World-space spawning | Enemies visible approaching from all four directions relative to player's current position |
| ScrollingBackground incompatibility | Step 3d — Parallax starfield | All three layers scroll in both x and y; no seams or jumps during diagonal movement |
| HUD in world space | Step 2 + Step 3b | HUD stays fixed on screen while player moves to world corners |
| Physics/camera bounds mismatch | Step 3a — World bounds | Player stops at all four world corners; no black space visible beyond world edge |
| TileSprite scrollFactor vs tilePosition | Step 3d — Parallax | Star texture scrolls correctly (not position of TileSprite object) |
| rexrainbow plugin import | Step 1 — Installation | `this.rexVirtualJoystick` available in scene create without errors |
| Camera zoom invalidates spawn ring | Step 5 — Boss system | Enemies do not appear on screen during boss camera zoom-out |
| localStorage mobile crash | Step 4 — Diagnostic logging | Run game in embedded iframe (itch.io preview); no crash; log exists in memory |

---

## Sources

- Phaser 4 vs Phaser 3 rendering breaking changes: https://phaser.io/tutorials/phaser-4-rendering-concepts
- Phaser 4 RC1 release notes (removed Mesh, Bloom, Gradient, Shine, Vignette, Wipe): https://phaser.io/news/2025/04/phaser-v4-release-candidate-1
- Phaser 3 camera startFollow + worldView docs: https://docs.phaser.io/api-documentation/class/cameras-scene2d-camera
- Phaser 3 TileSprite: size to canvas, use tilePosition not scrollFactor: https://docs.phaser.io/api-documentation/class/gameobjects-tilesprite
- TileSprite parallax pattern (tilePosition approach): https://blog.ourcade.co/posts/2020/add-pizazz-parallax-scrolling-phaser-3/
- scrollFactor device dimension bug: https://github.com/photonstorm/phaser/issues/6128
- Physics bodies ignore scrollFactor: https://photonstorm.github.io/phaser3-docs/Phaser.GameObjects.Components.ScrollFactor.html
- rexrainbow VirtualJoystick plugin docs: https://rexrainbow.github.io/phaser3-rex-notes/docs/site/virtualjoystick/
- rexrainbow plugin setup via ES modules: https://www.npmjs.com/package/phaser3-rex-plugins
- Phaser 3 named import vs global namespace issue: https://github.com/phaserjs/phaser/issues/6335
- camera.worldView for spawn calculations accounting for zoom: https://rexrainbow.github.io/phaser3-rex-notes/docs/site/camera/
- Minimap second camera performance (all objects re-rendered): https://www.html5gamedevs.com/topic/37357-creating-minimap-as-second-camera-view/
- RenderTexture + camera zoom edge artifacts (WebGL): https://github.com/phaserjs/phaser/issues/5369
- Physics world setBounds for portrait-to-landscape migration: https://janisjenny.medium.com/how-to-set-world-bounds-with-phaser-99bde692970e
- localStorage Access Denied on Android/embedded: https://phaser.discourse.group/t/android-and-localstorage/8959
- Arcade Physics O(n²) + 100+ entities performance: https://phaser.discourse.group/t/phaser-arcade-physics-circle-performance-questions/6078
- setScrollFactor(0) on world-space positioned objects disappearing: https://phaser.discourse.group/t/setscrollfactor-makes-objects-to-disappear/9026
- Camera lerp jitter with non-integer zoom: https://github.com/photonstorm/phaser/issues/3738
- VirtualJoystick multi-touch + buttons: https://phaser.discourse.group/t/rex-plugins-virtualjoystick-buttons-working-together-multi-touch/12719
- This codebase: verified source files (constants.js, WaveManager.js, ScrollingBackground.js, GameScenePlayer.js, AAXBossHUD.js, ArenaManager.js) — all pitfalls grounded in actual file contents

---

*Pitfalls research for: Phaser 4→3 migration, portrait→landscape, fixed-screen→open world (12800x7200)*
*Researched: 2026-03-28*
