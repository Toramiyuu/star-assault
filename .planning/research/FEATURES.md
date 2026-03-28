# Feature Research: Open World Architecture — Star Assault v2.0

**Domain:** Open world horde-survivor game (Phaser 3, 16:9 landscape)
**Researched:** 2026-03-28
**Confidence:** HIGH (Phaser 3 APIs well-documented; genre patterns confirmed across VS/Survivor.io/Megabonk)
**Milestone:** Subsequent — adds open world, center-lock camera, parallax starfield, totem system, minimap, diagnostic logging to existing game

---

## Context: What Already Exists

The following systems are already built and must be preserved through this migration:

- 40-weapon auto-fire pool (VS-style, 5 slots, 5 levels)
- Wave management (12-wave arc, 3 boss encounters)
- XP collection + level-up card selection
- Procedural audio engine (3 phases: cruise/combat/boss)
- HUD system (health, XP, wave, score)
- Boss system (AAX boss with phases, horn mode, death animation)
- Ground drops (6 types with bomb drama sequence)
- All enemy types, behaviors, and spawning logic

This milestone focuses on NEW architectural features only. Do not re-research existing systems.

---

## Feature Landscape

### Table Stakes (Users Expect These)

Features that open world horde-survivor players assume exist. Missing any of these makes the game feel unfinished or amateur relative to genre standards (Vampire Survivors, Survivor.io).

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| **Center-lock camera with smooth follow** | VS-style genre standard. Players expect the world to scroll around them, not the player to hit walls. Fixed-screen feel is jarring after VS established the pattern. | MEDIUM | `camera.startFollow(player, true, 0.08, 0.08)` + `camera.setBounds()`. Lerp 0.08 gives slight responsiveness without jitter. `roundPixels: true` prevents sub-pixel jitter. HIGH confidence — Phaser 3 official docs confirm API. |
| **World bounds that prevent camera/player escape** | No player expects to fly off-map in a bounded game world. | LOW | `physics.world.setBounds(0, 0, 12800, 7200)` + `camera.setBounds()`. Pair with setCollideWorldBounds on player. |
| **World-space enemy spawning (ring outside viewport)** | Enemies appearing on-screen from nowhere breaks immersion and fairness. The VS standard: enemies always approach from off-screen. | MEDIUM | Read `camera.worldView` each frame. Spawn at `angle-based ring` 100-200px beyond worldView edges. Use `Phaser.Math.FloatBetween(0, Math.PI * 2)` for random angle. |
| **Parallax background (2-3 layers)** | Single-speed scrolling background in an open world looks flat and cheap. Genre standard for space games is 2-3 layers. | LOW-MEDIUM | TileSprites with `setScrollFactor(0)`. Update `tilePositionX/Y` each frame at different multipliers (0.05, 0.2, 0.5). Keep TileSprite dimensions at canvas size, not world size — critical for performance. Textures must be power-of-two for WebGL repeat. |
| **16:9 landscape orientation with lock** | VS clones and Survivor.io both run landscape. Portrait survivors-likes exist but landscape is the v2 standard. Mobile users expect a rotate-device prompt if in portrait. | LOW | Phaser Scale Manager `orientationchange` event. Show overlay if portrait. `forceOrientation: 'landscape'` in Scale config. |
| **Landscape-adapted HUD layout** | After orientation change all UI needs repositioning. Players expect all HUD elements at screen edges in landscape, not centered. | LOW | All UI uses `setScrollFactor(0)` and percentage-based positioning. Health top-left, XP bar bottom full-width, wave info top-center. |
| **Boss warning indicator when boss enters world** | Players need advance notice before a boss appears. Flat spawn without warning = unfair death. VS uses warning text + sound. | LOW-MEDIUM | Direction arrow at screen edge pointing toward boss world-position. Use `camera.worldView` to project boss world position to screen edge. Camera `zoomTo(0.85, 1000)` on boss spawn. |
| **Touch input in landscape (virtual joystick)** | Mobile players expect a thumb-area joystick in landscape, not a tap-to-move system designed for portrait. | MEDIUM | rexrainbow VirtualJoystick plugin (`rexvirtualjoystickplugin`). Place on left third of screen. Already in `phaser3-rex-plugins` dependency. Analog force value enables variable speed movement. |

### Differentiators (Competitive Advantage)

Features that set Star Assault apart within the genre. Not expected as baseline, but create memorable gameplay and drive engagement.

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| **Megabonk-style Totem risk/reward stations** | Creates deliberate risk-reward decision-making loops absent from VS and Survivor.io. Players choose to voluntarily enter danger zones for powerful rewards. This is the primary differentiator of v2.0. | HIGH | Totem class extending Phaser.GameObjects.Sprite. Proximity trigger (200px radius). Progress bar with 8-10s fill timer. During activation: dramatically increase spawn rate within 400px radius of totem. On completion: grant one of 6 upgrade types (weapon upgrade, shield recharge, XP multiplier, speed boost, screen-clear bomb, new weapon unlock). Totem goes dormant after use (greyed, no glow). Inspired by Megabonk's "Difficulty Totem" + "Shrine" mechanics — more enemies = more XP = more power scaling. |
| **Minimap showing player, totems, boss, world bounds** | Adds navigation layer that VS lacks entirely. Players can plan routes toward totems while maintaining awareness of boss location. Provides a sense of a large persistent world. | MEDIUM | Phaser 3 second camera approach: `this.cameras.add(x, y, 200, 120).setZoom(0.015).startFollow(player)`. Render world-relative dot positions on a Graphics overlay. Ignore parallax layers and UI elements from minimap camera. Alternative: Graphics-only approach (redraw dots each frame) — lower complexity, lower fidelity. |
| **Procedurally generated starfield with nebula color patches** | Eliminates static or tiled background. Space feels alive and unique per run. Specific to space theme, not present in VS or Survivor.io. | LOW-MEDIUM | Layer 3 (near) includes faint procedural nebula color patches drawn to canvas texture. Use `this.textures.createCanvas()` + random ellipse fills at low alpha. Different color palette per session seed. |
| **Diagnostic logging system (DebugLogger singleton)** | Machine-readable structured logs allow Claude Code to self-diagnose performance issues, spawn errors, and gameplay bugs without requiring manual bug description. This is a developer-experience differentiator unique to AI-assisted development. | MEDIUM | `DebugLogger` singleton. Categories: ERROR, WARN, PERF, GAME, SPAWN, PHYSICS, FX. Auto-intercept `console.error`/`console.warn`. Game state snapshot on any error. `game-metrics.json` on session end. Performance monitor every 2s (FPS, entity count, particle count). localStorage persistence with auto-export. |
| **Camera zoom on boss encounters** | Dynamically pulling back the camera when a boss spawns creates dramatic tension absent from VS. Players get more visual context during high-stakes fights. | LOW | `cameras.main.zoomTo(0.85, 1000, 'Power2', false, callback)` on boss spawn. `zoomTo(1, 500)` on boss death. Uses built-in Phaser 3 Camera Zoom effect, dispatches `ZOOM_START` and `ZOOM_COMPLETE` events. |
| **Large open world (12800x7200) with world-space points of interest** | 10x the visible screen in each direction. Players explore and choose where to go — passive navigation choice adds agency VS lacks. | MEDIUM | World bounds 10x viewport in each direction. Player starts at center (6400, 3600). Totem positions spread across world, marked on minimap. Players can fly toward totems deliberately. |

### Anti-Features (Deliberately NOT Build in v2.0)

Features that seem appealing but create disproportionate cost, breakage, or scope creep relative to value.

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| **World map with terrain/obstacles** | Feels like a richer open world. VS has terrain in some stages. | Requires physics collision shapes for the entire 12800x7200 world. Breaks enemy pathfinding. Creates massive performance and design complexity. The pure open field is intentional — it focuses gameplay on the horde and totem decisions. | Totem visual variety (glows, particle effects) differentiates regions without needing geometry. |
| **Totem respawn cooldown timers (visible countdown)** | Players want to know when totems reactivate. | If totems respawn, run meta-balance becomes complex — players can farm the same totem repeatedly. Creates exploit potential. | Totems go dormant permanently per session. Encourages movement and exploration toward fresh totems rather than camping one spot. |
| **Minimap with enemy positions** | Seems useful for tracking enemy density. | With hundreds of enemies at once, showing enemy positions on minimap creates noisy, unreadable visual. Enemy density already visible on-screen. | Only show high-value targets: player (always), totems, active boss. Keeps minimap clean and decision-relevant. |
| **Minimap zoom controls / interactive minimap** | Seems convenient for exploration planning. | Adds touch interaction complexity for mobile. Players don't need to tap the minimap during an active fight. | Static minimap, always zoomed to show full world bounds. Fixed scale. |
| **Full-screen logging UI accessible during gameplay** | Seems useful for player-facing feedback. | The diagnostic system is for Claude Code / developer use only, not player-facing. Adding in-game log viewer wastes development time on non-player-facing feature. | F9 / backtick keyboard shortcut dumps log to browser console. `window.debugLog` accessible for developer inspection. |
| **Multiple simultaneous active totems** | Multiple totems activating at once could create super-powered runs. | Compounds spawn difficulty multiplicatively — two active totems could mean 4x enemy density. Likely untested and unbalanced. | Allow only one totem active at a time. If player enters second totem range while first is active, second totem starts but first progress persists. Future balance pass can revisit. |
| **Procedural world map generation (different each run)** | Roguelite principle — variability. | Totem placement needs to be balanced and discoverable. Fully procedural placement could front-load or back-load rewards unpredictably. Phase A needs deterministic layouts for testing. | Semi-random: fixed grid sectors with randomized-within-sector placement using the session seed. Adds variability without breakage. |

---

## Feature Dependencies

```
[Open World Map 12800x7200]
    └──requires──> [Physics World Bounds]
    └──requires──> [Center-Lock Camera]
                       └──requires──> [Player at World Center Start Position]

[Center-Lock Camera]
    └──requires──> [World Bounds set on camera AND physics]
    └──enables──> [World-Space Enemy Spawning]
    └──enables──> [Parallax Starfield] (scrollFactor works relative to camera scroll)
    └──enables──> [Minimap] (second camera needs main camera established first)
    └──enables──> [Boss World-Space Spawn + Warning Indicator]

[World-Space Enemy Spawning]
    └──requires──> [Center-Lock Camera] (worldView rect needed for ring calculation)
    └──requires──> [World Bounds] (bounds prevent enemies spawning off-map)

[Parallax Starfield]
    └──requires──> [16:9 Landscape Orientation] (TileSprite dimensions must match canvas)
    └──must precede──> [all GameObjects in display list] (renders behind everything)

[Totem System]
    └──requires──> [Open World Map] (totems need world-space positions)
    └──requires──> [Center-Lock Camera] (player proximity uses world coordinates)
    └──enhances──> [Minimap] (totems shown as colored dots)
    └──enhances──> [Diagnostic Logging] (totem activation/failure events logged)

[Minimap]
    └──requires──> [Center-Lock Camera] (second camera's scroll synced to main camera)
    └──requires──> [Open World Map] (nothing to show on a fixed screen)
    └──enhances──> [Totem System] (shows totem positions for navigation)

[Diagnostic Logging]
    └──requires──> [nothing] (standalone singleton, no feature dependencies)
    └──enhances──> [all features] (every system should emit structured log events)
    └──enables──> [Performance Monitor] (FPS warnings require logging infrastructure)

[Boss World-Space Spawn]
    └──requires──> [Open World Map] (boss needs world-space position)
    └──requires──> [Center-Lock Camera] (warning indicator uses worldView edges)
    └──enhances──> [Diagnostic Logging] (boss events: spawn time, health, kill time)

[16:9 Landscape + Orientation Lock]
    └──must precede──> [all other features] (canvas size drives every other layout decision)

[Virtual Joystick (mobile)]
    └──requires──> [16:9 Landscape] (joystick positioned in left third of landscape canvas)
    └──requires──> [phaser3-rex-plugins] (rexvirtualjoystickplugin)
```

### Dependency Notes

- **16:9 landscape must be first:** Every other feature — TileSprite dimensions, HUD positioning, joystick zones, camera viewport — depends on the canvas being the correct 1280x720 size.
- **Center-lock camera is the architectural keystone:** World-space spawning, parallax, minimap, and boss indicators all depend on `camera.worldView` being available and accurate.
- **Parallax must be added before all other game objects:** TileSprite layers must be at position 0 in the display list. Adding them after game objects exist is workable but requires careful insertion.
- **Diagnostic logging has no dependencies:** Can be built at any point. Best built early — before other systems — so it can capture errors from the migration itself.
- **Totem system requires the open world:** A totem at world position (8000, 5000) is meaningless in a fixed 1280x720 screen.

---

## MVP Definition

### Phase A Launch Requirements (v2.0 — All required)

Every item below is mandatory for Phase A completion. These were specified in `phase-a-prompt.md` and are not optional.

- [ ] **16:9 landscape orientation** — canvas 1280x720, orientation lock, rotate-device overlay
- [ ] **Center-lock camera with smooth follow** — lerp 0.08, world bounds, player at center
- [ ] **World-space enemy spawning** — ring pattern beyond camera worldView, all directions
- [ ] **3-layer parallax starfield** — procedurally generated textures, TileSprites at 0.05/0.2/0.5 scroll factors
- [ ] **8-12 totems placed and interactive** — proximity detection, progress bar, risk mechanic (spawn surge), reward on activation
- [ ] **Minimap** — player position, totem dots, boss indicator, world boundary
- [ ] **DebugLogger singleton** — structured log format, categories, localStorage persistence
- [ ] **game-metrics.json on session end** — all gameplay stats, performance stats, error list
- [ ] **Performance monitor** — FPS check every 2s, PERF warnings below 30fps with full context
- [ ] **Boss system adapted** — world-space spawn, camera zoom (0.85), warning indicator, boss health bar in UI layer
- [ ] **Virtual joystick for mobile** — rexvirtualjoystickplugin in left third, analog input

### Add After Phase A Validation (v2.1 / Phase B)

- [ ] **Visual FX on totems** — glow shaders, particle rings, rexrainbow effects (Phase B spec)
- [ ] **Zone-based nebula color variation** — existing zone system extended to influence parallax layer tints
- [ ] **Totem reward animation polish** — cinematic upgrade reveal
- [ ] **Minimap animation** — totem pulse effect on minimap when approaching

### Future Consideration (v3+)

- [ ] **Totem respawn with cooldown** — revisit after balance testing shows whether permanent dormancy feels limiting
- [ ] **Multiple parallel active totems** — revisit after single-totem balance is validated
- [ ] **Procedural world layout** — seeded sector-based totem placement for run variability

---

## Feature Prioritization Matrix

| Feature | Player Value | Implementation Cost | Priority |
|---------|-------------|---------------------|----------|
| 16:9 landscape + orientation lock | HIGH (architecture foundation) | LOW | P1 |
| Phaser 3 migration (prerequisite) | HIGH (nothing else works without it) | HIGH | P1 |
| Center-lock camera + world bounds | HIGH (core open world feel) | LOW | P1 |
| World-space enemy spawning | HIGH (fairness + feel) | MEDIUM | P1 |
| Parallax starfield | MEDIUM (visual polish) | LOW | P1 |
| Diagnostic logging system | HIGH (developer tooling) | MEDIUM | P1 |
| Totem system (proximity + progress + reward) | HIGH (primary differentiator) | HIGH | P1 |
| Minimap | MEDIUM (navigation aid) | MEDIUM | P1 |
| Boss world-space spawn + warning | HIGH (fairness) | LOW-MEDIUM | P1 |
| Camera zoom on boss | MEDIUM (drama) | LOW | P1 |
| Virtual joystick (mobile) | MEDIUM (mobile UX) | MEDIUM | P1 |
| game-metrics.json | HIGH (self-diagnosis) | LOW | P1 |
| Performance monitor | HIGH (self-diagnosis) | LOW | P1 |

All items are P1 for Phase A — they are specified requirements, not optional enhancements.

---

## Competitor Feature Analysis

How reference games handle each new feature:

| Feature | Vampire Survivors | Survivor.io | Megabonk | Star Assault v2.0 Approach |
|---------|-------------------|-------------|----------|---------------------------|
| **Camera** | Center-lock, world scrolls, no lerp | Center-lock, smooth follow | Center-lock, smooth | Center-lock with 0.08 lerp for slight responsiveness |
| **World size** | Large map per stage, distinct regions | Bounded arena | Medium arena | 12800x7200, ~10x viewport, open field |
| **Background** | Static or slowly animated, no parallax | Scrolling parallax layers | Simple parallax | 3-layer procedurally generated TileSprites |
| **Interaction stations** | None (no totems) | Supply drops (static, no risk) | Shrines/Totems (risk = more enemies, reward = upgrade) | Totems: proximity activation, spawn surge risk, powerful upgrade reward |
| **Minimap** | None | None | None | Bottom-right corner: player, totems, boss |
| **Enemy spawning** | Ring outside camera viewport | Ring outside camera viewport | Ring outside camera viewport | Ring outside camera.worldView, all directions |
| **Boss warning** | No advance warning, sudden spawn | Screen-edge arrow indicator | Warning text + audio | Screen-edge arrow + camera zoom out + audio cue |
| **Logging / diagnostics** | None | None | None | DebugLogger singleton + game-metrics.json for Claude Code self-diagnosis |
| **Mobile joystick** | Not applicable (desktop focus) | Virtual joystick, thumb-friendly | Not applicable | rexrainbow VirtualJoystick, left third of landscape screen |

---

## Phaser 3-Specific Implementation Notes

These notes are informed by verified Phaser 3 documentation and are HIGH confidence:

### Center-Lock Camera
```js
// In GameScene.create():
this.physics.world.setBounds(0, 0, 12800, 7200);
this.cameras.main.setBounds(0, 0, 12800, 7200);
this.cameras.main.startFollow(this.player, true, 0.08, 0.08);
// roundPixels: true in game config to prevent sub-pixel jitter
```

### Parallax TileSprites (canvas-sized, not world-sized)
```js
// TileSprite at canvas size (1280x720), NOT world size
const far = this.add.tileSprite(0, 0, 1280, 720, 'stars-far')
  .setOrigin(0).setScrollFactor(0);
// Update in update():
far.tilePositionX = this.cameras.main.scrollX * 0.05;
far.tilePositionY = this.cameras.main.scrollY * 0.05;
```
TileSprite textures must be power-of-two dimensions for WebGL GL_REPEAT.

### World-Space Enemy Ring Spawning
```js
const cam = this.cameras.main;
const spawnPad = 150;
const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
const rx = (cam.worldView.width / 2) + spawnPad;
const ry = (cam.worldView.height / 2) + spawnPad;
const x = cam.worldView.centerX + Math.cos(angle) * rx;
const y = cam.worldView.centerY + Math.sin(angle) * ry;
```

### Minimap as Second Camera
```js
this.minimap = this.cameras.add(
  this.scale.width - 220, this.scale.height - 130, 200, 110
).setZoom(0.015).setName('minimap');
this.minimap.startFollow(this.player);
// Ignore UI elements and parallax layers from minimap camera:
this.minimap.ignore([this.hudLayer, this.parallaxLayer]);
```

### Camera Zoom for Boss
```js
// Boss spawns:
this.cameras.main.zoomTo(0.85, 1000, 'Power2');
// Boss dies:
this.cameras.main.zoomTo(1.0, 500, 'Linear');
```

### DebugLogger - Structured Entry Format
```
[MM:SS.mmm] [CATEGORY] message | {jsonContext}
```
Categories: ERROR, WARN, PERF, GAME, SPAWN, PHYSICS, FX

---

## Sources

Reference games analyzed:
- [Vampire Survivors](https://store.steampowered.com/app/1794680/Vampire_Survivors/) — center-lock camera, world-space spawning, VS-like genre patterns
- [Survivor.io](https://www.habby.com/games/survivor-io/) — UX/weapon systems reference, existing v1.0 reference game
- [Megabonk](https://store.steampowered.com/app/3405340/Megabonk/) — totem/shrine risk-reward design, difficulty scaling mechanics

Phaser 3 documentation:
- [Phaser 3 Camera API](https://docs.phaser.io/api-documentation/class/cameras-scene2d-camera) — center-lock, zoom, worldView
- [Phaser 3 TileSprite docs](https://docs.phaser.io/api-documentation/class/gameobjects-tilesprite) — parallax scrolling, tilePosition
- [Phaser 3 Camera Notes (rexrainbow)](https://rexrainbow.github.io/phaser3-rex-notes/docs/site/camera/) — second camera, minimap patterns
- [Phaser 3 VirtualJoystick (rexrainbow)](https://rexrainbow.github.io/phaser3-rex-notes/docs/site/virtualjoystick/) — mobile input
- [Phaser 3 RenderTexture](https://docs.phaser.io/phaser/concepts/gameobjects/render-texture) — minimap alternative approach
- [Phaser 3 Minimap Camera Example](https://phaser.io/examples/v3/view/camera/minimap-camera) — official minimap example

Community sources:
- [Creating a Rogue-like like Vampire Survivors (Part 1)](https://blog.terresquall.com/2022/11/creating-a-rogue-like-vampire-survivors-part-1/) — genre design patterns
- [Megabonk Shrines Guide](https://gamerblurb.com/articles/megabonk-shrines-guide-all-shrine-effects-explained) — totem mechanics analysis
- [Megabonk difficulty totem discussion](https://steamcommunity.com/app/3405340/discussions/0/600791249529693066/) — risk/reward tuning data
- [Nine Tips for Logging in Games](https://www.loggly.com/blog/nine-tips-for-implementing-logging-in-games/) — structured logging best practices
- [Phaser 3 Optimization (2025)](https://phaser.io/news/2025/03/how-i-optimized-my-phaser-3-action-game-in-2025) — performance monitoring patterns

---

*Feature research for: Star Assault v2.0 — Open World Architecture*
*Researched: 2026-03-28*
