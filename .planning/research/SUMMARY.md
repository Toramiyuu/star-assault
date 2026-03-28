# Project Research Summary

**Project:** Star Assault v2.0 — Phaser 3 Migration & Open World Architecture
**Domain:** Horde-survivor game (browser, mobile-first 16:9 landscape)
**Researched:** 2026-03-28
**Confidence:** HIGH (core APIs verified against official sources; one MEDIUM gap noted)

## Executive Summary

Star Assault v2.0 is a migration milestone combined with an architectural expansion. The game currently runs on Phaser 4 RC6 in portrait mode with a fixed 1080x1920 canvas. The v2.0 goal is to downgrade to stable Phaser 3.90, rotate to 16:9 landscape (1280x720), expand to a 12800x7200 open world with center-lock camera follow, replace the portrait scrolling background with a 3-layer parallax TileSprite starfield, add a totem risk/reward system as the primary gameplay differentiator, add a minimap, and wire in a diagnostic logging singleton for AI-assisted self-diagnosis. All of this runs on the existing Vite + vanilla JS stack — no new build tooling required. The only new runtime dependencies are `phaser@^3.90.0` (replacing RC6) and `phaser3-rex-plugins@^1.80.19` (for the virtual joystick).

The recommended approach is strict sequential step ordering driven by a single architectural dependency chain: orientation and canvas dimensions must be confirmed first, then the Phaser 3 migration verified, then the camera follow system established — and every subsequent system (spawning, background, HUD, totems, boss, minimap) is layered on top of that verified camera foundation. Attempting to parallelize steps before the camera is confirmed working is the primary delivery risk. The codebase has 305 references to `GAME.WIDTH=1080` and `GAME.HEIGHT=1920` — changing constants without incremental per-subsystem verification triggers simultaneous failures everywhere. Work through the class hierarchy from the bottom up, running the game and checking visually after each subsystem fix before moving to the next.

The three critical risks are: (1) the portrait-to-landscape constant cascade affecting 305 reference sites, (2) every HUD element needing `setScrollFactor(0)` after center-lock camera is enabled (objects at world position 640,200 are invisible when the player is at world center 6400,3600), and (3) enemy spawn code using screen-space coordinates that will cluster all enemies at the world origin far from the player. Each risk has a well-documented prevention strategy with exact code patterns. The `phaser3-rex-plugins` compatibility with Phaser 3.90 is the only area of MEDIUM confidence and should be smoke-tested immediately after the package swap before any other work proceeds.

---

## Key Findings

### Recommended Stack

The stack change is minimal. Swap `phaser@^4.0.0-rc.6` for `phaser@^3.90.0` and add `phaser3-rex-plugins@^1.80.19` for the virtual joystick. Vite 7.3.1 requires no changes. The migration removes two monkey-patches from `main.js` that worked around genuine Phaser 4 RC6 bugs: a `scene.start()` auto-stop patch (lines 33-39) and a `time.delayedCall()` patch (lines 42-52). Both must be removed — they cause double-stop bugs and broken timer behavior in Phaser 3. Moving back to Phaser 3 also restores `preFX`/`postFX` (glow, bloom, blur, shadow) which are absent in Phaser 4 and are required for Phase B (v2.1 FX polish).

**Core technologies:**
- `phaser@^3.90.0`: Game engine — latest and likely final Phaser 3 release; restores preFX/postFX; rexrainbow ecosystem requires >= 3.80; drop-in from 3.88; fixes Chrome 134 text rendering bug
- `phaser3-rex-plugins@^1.80.19`: Virtual joystick — use standalone class import (`virtualjoystick.js`), not the plugin registry, for Phase A simplicity
- `vite@^7.3.1`: Already installed, zero changes required
- `JavaScript ES2022+`: No TypeScript migration; vanilla JS continues throughout

**Do NOT use:**
- `phaser@^4.0.0-rc.6`: preFX/postFX removed; rexrainbow broken; two runtime bugs requiring monkey-patches
- TileSprites sized to world dimensions (12800x7200): catastrophic VRAM usage; keep at 1280x720
- `setScrollFactor(N)` alone for TileSprite parallax: broken with center-lock camera (Phaser issue #6128); use `setScrollFactor(0)` + manual `tilePositionX/Y` in update

### Expected Features

All Phase A features are mandatory P1 requirements — explicitly specified in `phase-a-prompt.md`. There are no optional or deferred items for v2.0.

**Must have (table stakes — genre standard, absence makes game feel unfinished):**
- Center-lock camera with smooth follow (lerp 0.08) + world bounds — VS-style genre standard; fixed-screen feel is jarring after Vampire Survivors established the pattern
- 16:9 landscape orientation with device-rotate overlay — mobile users expect rotate prompt in portrait
- World-space enemy spawning in a ring outside the camera viewport — enemies appearing on-screen is a fairness violation; the VS standard is always off-screen approach
- 3-layer parallax starfield (procedurally generated TileSprites at 0.05/0.15/0.40 scroll factors) — single-speed background in open world looks flat
- HUD redesigned for 1280x720 landscape, all elements `setScrollFactor(0)`
- Boss warning indicator (screen-edge arrow) + camera zoom to 0.85 on boss spawn
- Virtual joystick for mobile (rexrainbow VirtualJoystick, left-third placement, analog input)

**Should have (primary differentiators — set Star Assault apart from VS and Survivor.io):**
- Totem risk/reward stations (8-12 on map): proximity activation, 8-10s progress bar, spawn-surge difficulty during activation, powerful reward on completion — this is the primary v2.0 differentiator; VS and Survivor.io have no interactive risk/reward stations
- Minimap (player position, totem state dots, boss indicator, world boundary) — VS and Survivor.io both lack minimap; adds navigation layer that makes totem-hunting decisions meaningful
- DebugLogger singleton with game-metrics.json export — developer-experience differentiator enabling Claude Code self-diagnosis without manual bug descriptions

**Defer to v2.1 / Phase B:**
- Visual FX on totems (preFX glow shaders, rexrainbow particle rings) — requires preFX being available (yes in Phaser 3) but is polish, not gameplay
- Zone-based nebula color variation in parallax layers
- Totem reward animation polish (cinematic upgrade reveal)
- Minimap totem pulse animation on approach

**Intentional anti-features (do not build in v2.0):**
- World terrain/obstacles: breaks enemy pathfinding, massive physics collision complexity, defeats the horde focus
- Totem respawn with cooldown timers: exploit potential; permanent dormancy encourages exploration over camping
- Enemy positions on minimap: unreadable noise with 100+ enemies; show only totems, player, boss
- Multiple simultaneous active totems: multiplicative spawn difficulty is unbalanced and untested

### Architecture Approach

The existing GameScene hub pattern and manager class structure is preserved. Five new files are created from scratch (`ParallaxBackground`, `TotemManager`, `Totem`, `Minimap`, `DebugLogger`). One file is fully replaced (`ScrollingBackground` → `ParallaxBackground` — architecturally incompatible; the old two-copy portrait scroll cannot be retrofitted). Six files require non-trivial modification (`constants.js`, `GameScene.js`, `GameScenePlayer.js`, `WaveManager.js`, `BossManager.js`, `HUD.js`). Five UI files need a mechanical `setScrollFactor(0)` audit only. The majority of the codebase (weapons, combat, XP, drops, audio, player stats, collisions) requires zero changes because those systems already operate in world-space coordinates.

**Major components:**
1. `GameScene.js` (MODIFIED) — hub; camera/world bounds setup, new manager instantiations, `update()` wiring for totem and minimap
2. `ParallaxBackground.js` (NEW) — 3 TileSprites at 1280x720 with `setScrollFactor(0)`; `tilePositionX/Y` driven manually in `update()` from `camera.scrollX/Y * factor`; created before all other game objects in `create()`
3. `WaveManager.js` (MODIFIED) — `getEdgeSpawnPosition()` replaced with `camera.worldView`-based ring; all announcement text gets `setScrollFactor(0)`; bullet culling fixed to use worldView bounds
4. `TotemManager.js` (NEW) — scatter placement at world-space positions; distance-based proximity detection (no physics overlap needed); `activeDifficultyBoost` scalar shared with WaveManager via scene namespace (avoids circular import)
5. `Totem.js` (NEW) — Phaser.GameObjects.Sprite subclass; idle/activating/dormant state machine; screen-space progress bar (`setScrollFactor(0)`)
6. `Minimap.js` (NEW) — Graphics overlay with `setScrollFactor(0)` at bottom-right; redraws per frame: player dot, color-coded totem dots, pulsing boss dot, world boundary rect
7. `DebugLogger.js` (NEW) — singleton; intercepts `console.error/warn`; `window.debugLog` global; 2s performance monitor; localStorage flush on `beforeunload`; game-metrics.json on session end
8. `BossManager.js` (MODIFIED) — world-space spawn offset from `camera.worldView`; `camera.zoomTo(0.85, 1000)` on spawn, `zoomTo(1.0, 500)` on death; `shutdown()` hook resets zoom immediately

**Universal rules:**
- `setScrollFactor(0)` is mandatory for all HUD/UI/overlay objects — world objects must NOT call it
- All spawn calculations use `camera.worldView` (accounts for zoom), never `GAME.WIDTH/HEIGHT`
- WaveManager and TotemManager communicate via `scene.totemManager.activeDifficultyBoost` on the shared scene namespace — no direct imports between managers
- TileSprites at 1280x720 only; parallax via manual `tilePosition` update, not `scrollFactor` on the TileSprite itself

### Critical Pitfalls

1. **Two Phaser 4 monkey-patches must be removed (CRITICAL)** — `main.js` lines 33-39 patch `ScenePlugin.prototype.start` and lines 42-52 patch `Clock.prototype.delayedCall` to fix Phaser 4 RC6 bugs. These patches cause double-stop and broken timer behavior in Phaser 3. Remove both as the absolute first code change after the package swap.

2. **Portrait constants cascade (CRITICAL)** — 305 references to `GAME.WIDTH=1080, GAME.HEIGHT=1920` throughout the codebase. Changing constants without incremental per-subsystem verification triggers simultaneous failures everywhere. Fix in strict order: game config → player spawn → background → wave spawning → HUD. Run the game and visually verify after each subsystem before proceeding to the next.

3. **HUD elements in world space after camera follow (CRITICAL)** — any `scene.add.text/graphics/image` without `setScrollFactor(0)` positioned at screen coords (e.g., `640, 200`) will exist at world position 640,200. With the player at world center (6400,3600), these objects are completely off-screen. Every HUD element needs `setScrollFactor(0)` added. Reference pattern: `AAXBossHUD.js` lines 11-12 already do this correctly.

4. **Enemy spawn at world origin (CRITICAL)** — `WaveManager.getEdgeSpawnPosition()` uses `GAME.WIDTH/HEIGHT` as spawn boundaries. After open world conversion, this places all enemies in the top-left 1280x720 pixels of the 12800x7200 world — far off-screen from the player at world center. Replace entirely with `camera.worldView`-based elliptical ring calculation. Also fix enemy bullet culling in `GameScene.fireEnemyBullet()` (same screen-coordinate bug).

5. **TileSprite parallax — tilePosition vs scrollFactor (HIGH)** — using `setScrollFactor(0.05)` on a TileSprite moves the object's rendered position, not the texture offset. Result: solid dark rectangles drifting across the screen, not scrolling star textures. Correct pattern: `setScrollFactor(0)` on all TileSprite layers, then in `update()`: `bgFar.tilePositionX = camera.scrollX * 0.05`. Keep TileSprites at 1280x720, never world-sized.

6. **Camera zoom invalidates worldView spawn ring (HIGH)** — when `camera.zoomTo(0.85)` fires on boss spawn, `camera.worldView.width` expands to ~1506px (1280/0.85). Spawn ring code using canvas dimensions (1280x720) will place enemies inside the visible area during boss fights. Always use `camera.worldView.width/height` for all spawn boundary calculations — worldView already accounts for current zoom.

---

## Implications for Roadmap

Feature dependencies create a strict ordering enforced by the architecture: landscape dimensions must be confirmed before camera work; camera must be confirmed before spawning, background, and HUD work; DebugLogger should be instantiated before all other managers to capture early errors; Minimap depends on TotemManager existing. No phase can safely start until the preceding phase is verified working.

### Phase 1: Phaser 3 Migration + Landscape Foundation

**Rationale:** Nothing else works until Phaser 4 → Phaser 3 is confirmed and canvas dimensions are correct. The two monkey-patches in `main.js` must be removed first, and the rexrainbow plugin must be smoke-tested for Phaser 3.90 compatibility before any other work begins.
**Delivers:** Game loads on Phaser 3.90 with no console errors; player visible on 1280x720 canvas; orientation lock active; VirtualJoystick instantiates without throwing; both Phaser 4 patches removed.
**Addresses:** Canvas dimension foundation for all subsequent features; rexrainbow plugin registration; Phaser 3 API compatibility
**Avoids:** Phaser global namespace missing (Pitfall 1); rexrainbow root import failure (Pitfall 8); portrait constants cascade starting with game config first
**Files:** `package.json`, `main.js` (remove patches, optional rex plugin registration), `config/constants.js` (1280x720 + WORLD object), `index.html` (orientation meta)

### Phase 2: Camera Follow + World Bounds

**Rationale:** Center-lock camera is the architectural keystone. Every subsequent feature reads from `camera.worldView`. This phase must be verified in isolation before building on top of it — the camera is the foundation everything else assumes.
**Delivers:** Player spawns at world center (6400, 3600); camera follows with lerp 0.08; player stops at all four world edges; no black space visible beyond world boundary.
**Addresses:** Center-lock camera with smooth follow (table stakes); world bounds; player-at-center start position
**Avoids:** Physics/camera bounds mismatch (Pitfall 6 — both `physics.world.setBounds` and `cameras.main.setBounds` must be set); player spawning at old portrait position off-screen
**Files:** `GameScene.js` (camera setup), `GameScenePlayer.js` (world center spawn)

### Phase 3: HUD Audit + Landscape Layout

**Rationale:** Must happen before parallax and spawning are tested, because HUD bugs and spawn bugs produce confusingly similar visual symptoms (things off-screen). Isolating HUD correctness first gives clean visual feedback during spawn testing.
**Delivers:** All HUD elements stay fixed on screen as player moves to all four world corners. Health, XP, wave info, boss bar all correctly positioned for 1280x720 landscape. No HUD element drifts.
**Addresses:** Landscape-adapted HUD layout (table stakes); `setScrollFactor(0)` correctness across all UI
**Avoids:** HUD elements in world space (Pitfall 5); UI drift after camera follow; announcement text and damage vignette flying off-screen
**Files:** `HUD.js`, `WaveManager.js` (announce text + scrollFactor), `GameScene.js` (dev overlay, vignette, fireEnemyBullet bounds), `PauseMenu.js`, `UpgradeCardUI.js`, `DialogueOverlay.js`, `ScrapyardPanel.js`, `AAXBossHUD.js`

### Phase 4: Parallax Starfield Background

**Rationale:** Replaces the portrait-only `ScrollingBackground` which is architecturally incompatible with center-lock camera. Pure visual feature with no downstream dependencies — safe to build in isolation after camera is confirmed, before tackling spawning complexity.
**Delivers:** 3-layer procedurally generated starfield with correct depth parallax in all four directions as player moves. `ScrollingBackground` fully removed and replaced.
**Addresses:** Parallax background (table stakes); procedurally generated starfield (differentiator)
**Avoids:** ScrollingBackground incompatibility (Pitfall 4); TileSprite scrollFactor vs tilePosition (Pitfall 7); world-sized TileSprite memory trap; texture non-power-of-two for WebGL GL_REPEAT
**Files:** `ParallaxBackground.js` (new), `GameScene.js` (swap bg manager, remove ScrollingBackground import)

### Phase 5: World-Space Enemy Spawning

**Rationale:** Depends on the confirmed camera from Phase 2 to access `camera.worldView`. Must come after HUD audit (Phase 3) so visual verification during spawning testing is unambiguous. Fixing spawning is the last step needed before a fully playable open-world game session.
**Delivers:** Enemies spawn from all four sides relative to player's current position at any world location. Enemy bullet culling uses worldView bounds. Enemies visible at wave 1 regardless of player position.
**Addresses:** World-space enemy spawning (table stakes); bullet lifetime management
**Avoids:** Enemy spawn at world origin (Pitfall 3); bullet culling using screen coords; spawn ring broken during camera zoom (Pitfall 9 — use `camera.worldView.width/height` always)
**Files:** `WaveManager.js` (getEdgeSpawnPosition rewrite + off-screen cull fix), `GameScene.js` (fireEnemyBullet bounds check), `GameSceneDevTools.js` (sandbox spawn positions)

### Phase 6: DebugLogger Singleton

**Rationale:** No feature dependencies — can be built at any point. Placed here (after core gameplay loop works) so its first major function is capturing totem and boss events in Phases 7-9. Building before totems means it captures totem initialization errors.
**Delivers:** `window.debugLog` accessible in browser devtools; `console.error/warn` intercepted and structured; 2s performance monitor with FPS warnings; game-metrics.json written on session end; localStorage flush on `beforeunload`; in-memory fallback if localStorage throws.
**Addresses:** Diagnostic logging system (P1 dev tooling); game-metrics.json; performance monitor
**Avoids:** localStorage mobile crash (Pitfall 10 — wrap all writes in try/catch using ArenaManager.js pattern as reference); DebugLogger instantiated too late to capture startup errors (must be first in `GameScene.create()`)
**Files:** `DebugLogger.js` (new), `GameScene.js` (instantiate as very first manager in `create()`)

### Phase 7: Totem System

**Rationale:** Requires open world (Phase 2) for world-space positions. Benefits from DebugLogger (Phase 6) for activation event capture. This is the highest-complexity new feature and the primary v2.0 differentiator — it earns its own dedicated phase.
**Delivers:** 8-12 totems placed across the world; proximity detection at 200px radius; 8-10s activation progress bar (screen-space, `setScrollFactor(0)`); 2x spawn-surge difficulty during activation; one of 6 reward types on completion; totem goes dormant after use (grey, no respawn per session).
**Addresses:** Totem risk/reward system (primary differentiator); WaveManager spawn boost integration
**Avoids:** Circular import between TotemManager and WaveManager (communicate via `scene.totemManager.activeDifficultyBoost` on shared scene namespace); totem progress bar in world space (must be `setScrollFactor(0)`); multiple simultaneous active totems (out of scope per anti-features)
**Files:** `TotemManager.js` (new), `Totem.js` (new), `WaveManager.js` (activeDifficultyBoost read), `GameScene.js` (wire manager + update loop)

### Phase 8: Minimap

**Rationale:** Depends on TotemManager (Phase 7) existing to show totem position dots. Pure UI overlay — the last major visual feature before the boss system cleanup. Uses Graphics overlay approach, not a second Phaser camera, to avoid the full-scene re-render performance trap.
**Delivers:** Bottom-right minimap: world boundary rect, player dot (always centered on minimap when at world center), totem dots (green=ready, yellow=activating, grey=dormant), pulsing red boss dot when active.
**Addresses:** Minimap navigation aid (differentiator); totem position awareness
**Avoids:** Minimap second camera rendering all world objects (severe FPS hit — use Graphics overlay instead); minimap player dot at fixed center instead of correctly scaled to world position
**Files:** `Minimap.js` (new), `GameScene.js` (wire update)

### Phase 9: Boss System World-Space + Virtual Joystick

**Rationale:** Boss system changes (world-space spawn, camera zoom, warning indicator) are grouped with virtual joystick as final polish on existing systems. Placed last so the camera zoom interaction with spawn ring (Pitfall 9) can be verified against a fully stable spawning system.
**Delivers:** Boss spawns in world space relative to player position (not hardcoded y=-220); camera zooms to 0.85 on boss spawn and restores to 1.0 on death; `shutdown()` hook resets zoom immediately on scene restart; screen-edge warning arrow; virtual joystick in left third for mobile with analog force input.
**Addresses:** Boss world-space spawn + warning indicator (table stakes); camera zoom drama (differentiator); touch input in landscape (table stakes)
**Avoids:** Boss spawning at world origin; camera zoom state persisting across restarts (shutdown hook required); spawn ring broken during boss zoom — use `camera.worldView` (Pitfall 9); old portrait boss entry from `y=-220` hardcoded
**Files:** `BossManager.js`, `GameScene.js` (shutdown zoom reset, VirtualJoystick create), relevant boss entity files

---

### Phase Ordering Rationale

- **Phases 1-2 are immovable.** Everything in Phases 3-9 either reads from `camera.worldView`, uses 1280x720 canvas coordinates, or depends on Phaser 3 APIs. No later phase can start without these confirmed working.
- **Phase 3 (HUD) before Phase 5 (spawning)** isolates two classes of "things off-screen" bugs so each can be diagnosed and verified independently.
- **Phase 4 (parallax) between HUD and spawning** is a contained visual feature with no downstream dependencies — a clean win that adds depth to the game world before spending effort on gameplay mechanics.
- **Phase 6 (DebugLogger) before Phase 7 (totems)** ensures totem activation events and errors are captured from the first moment of totem development.
- **Phase 7 (totems) before Phase 8 (minimap)** — minimap reads `scene.totemManager.totems` directly; it cannot be built without the totem data structure existing.
- **Phase 9 (boss + joystick) last** — boss camera zoom interacts with spawn ring calculations; better to have all other systems stable before introducing the zoom variable.

### Research Flags

Phases needing careful validation at implementation start:
- **Phase 1:** rexrainbow + Phaser 3.90 exact runtime compatibility is MEDIUM confidence. Create a throwaway `TestScene` that instantiates `VirtualJoystick` immediately after `npm install`. If it throws, investigate before any other work. Also verify Phaser 3.90 orientation lock syntax (`Phaser.Scale.LANDSCAPE` vs Phaser 4 `forceOrientation` syntax).
- **Phase 7:** Totem reward integration into the existing `upgradeManager` — `grantTotemReward()` does not yet exist; verify the upgrade card display flow will not conflict with wave-triggered upgrade cards before designing the dispatch interface.

Phases with well-documented standard patterns (low research risk):
- **Phase 2:** `camera.startFollow()` + `setBounds()` is core Phaser 3 API unchanged since 3.0 — HIGH confidence
- **Phase 5:** Enemy spawn ring from `camera.worldView` — exact code patterns provided in both ARCHITECTURE.md and PITFALLS.md — HIGH confidence
- **Phase 6:** DebugLogger — pure browser JS singleton, no library dependencies — HIGH confidence
- **Phase 8:** Minimap as Graphics overlay — chosen approach avoids the second-camera performance trap entirely; well-documented pattern — HIGH confidence

---

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | Phaser 3.90 APIs verified against official docs and release notes; rexrainbow import paths confirmed; gap: rexrainbow 1.80.x + Phaser 3.90 exact runtime compatibility is MEDIUM |
| Features | HIGH | All Phase A features explicitly specified in phase-a-prompt.md; genre analysis confirms table-stakes classifications; totem mechanic confirmed via Megabonk reference game analysis |
| Architecture | HIGH | Derived from direct audit of actual codebase source files with line-number verification; component boundaries and data flow verified against real code; one conflict noted between ARCHITECTURE.md and STACK.md/PITFALLS.md on TileSprite approach (resolved below) |
| Pitfalls | HIGH | All critical pitfalls grounded in actual file contents with verified line numbers; Phaser bug tracker and community forum references; not speculative |

**Overall confidence:** HIGH

### Gaps to Address

- **rexrainbow 3.90 runtime compatibility:** Immediately after `npm install`, create a minimal `TestScene` that instantiates `VirtualJoystick`. If it errors, pin to a specific Phaser 3 minor that is confirmed compatible before proceeding with any other feature work.

- **TileSprite parallax approach conflict (resolved):** ARCHITECTURE.md Pattern 4 uses `setScrollFactor(N)` directly on TileSprites; STACK.md and PITFALLS.md correctly say use `setScrollFactor(0)` + manual `tilePositionX/Y`. The ARCHITECTURE.md code sample is incorrect. **Use the tilePosition approach confirmed in STACK.md and PITFALLS.md** — this is validated by Phaser issue #6128 and official TileSprite documentation. All implementation must follow this pattern.

- **Phaser 3.90 orientation lock syntax:** STACK.md rates this MEDIUM. The `forceOrientation: 'landscape'` shown in `phase-a-prompt.md` is Phaser 4 syntax. Phaser 3 uses `orientation: Phaser.Scale.LANDSCAPE` or `orientationchange` event handling. Verify against `Phaser.Scale.ScaleManager` docs for 3.90 before Phase 1 implementation.

- **Upgrade card integration for totem rewards:** `upgradeManager.grantTotemReward()` does not yet exist. Before Phase 7 implementation, read `UpgradeManager.js` and `UpgradeCardUI.js` to understand the card display flow and ensure the totem reward dispatch does not conflict with wave-triggered upgrade card presentations.

---

## Sources

### Primary (HIGH confidence)
- Phaser v3.90 Release (phaser.io/news/2025/05/phaser-v390-released) — drop-in from 3.88; last Phaser 3 release; Chrome 134 text fix confirmed
- Phaser 3 vs 4 Breaking Changes (phaser.io/news/2024/11/phaser-v387-and-v400-released) — preFX/postFX removed in v4; Filter system; `setTintFill` unchanged; coordinate orientation change
- Phaser FX Docs (docs.phaser.io/phaser/concepts/fx) — full preFX/postFX method list for Phase B planning
- Phaser TileSprite Docs (docs.phaser.io/phaser/concepts/gameobjects/tile-sprite) — size to canvas not world; tilePosition scroll pattern; power-of-two textures for WebGL GL_REPEAT
- Phaser Minimap Camera Example v3.85 (phaser.io/examples/v3.85.0/camera/view/minimap-camera) — `cameras.add()` + `setZoom()` pattern validated
- Phaser Cameras API Docs (docs.phaser.io/phaser/concepts/cameras) — `startFollow`, `setBounds`, `worldView`, `zoomTo` API
- phaser3-rex-plugins on npm (npmjs.com/package/phaser3-rex-plugins) — v1.80.19; requires Phaser >= 3.80.0
- rexrainbow VirtualJoystick docs (rexrainbow.github.io/phaser3-rex-notes/docs/site/virtualjoystick/) — exact import paths and config confirmed
- Phaser 4 Rendering Concepts (phaser.io/tutorials/phaser-4-rendering-concepts) — Filter system replaces preFX/postFX; confirms reason for migration
- Codebase direct audit — constants.js, WaveManager.js, ScrollingBackground.js, GameScenePlayer.js, AAXBossHUD.js, ArenaManager.js, main.js — all pitfalls grounded in actual source with line numbers

### Secondary (MEDIUM confidence)
- Phaser GitHub Issue #6128 (github.com/photonstorm/phaser/issues/6128) — scrollFactor parallax position bug with center-lock camera; workaround validated via community; confirms tilePosition approach is required
- TileSprite large-world rendering on mobile — community reports of WebGL NPOT/size limits on older devices; not in official Phaser docs
- rexrainbow 1.80.x + Phaser 3.90 exact runtime compatibility — expected compatible (>= 3.80 required per docs); not exhaustively tested against 3.90 specifically

### Reference games analyzed
- Vampire Survivors (Steam) — center-lock camera, world-space spawning, VS-style genre patterns confirmed
- Survivor.io (habby.com) — UX/weapon systems reference; no minimap confirmed
- Megabonk (Steam) — totem/shrine risk-reward design; spawn-surge difficulty scaling mechanics confirmed

---
*Research completed: 2026-03-28*
*Ready for roadmap: yes*
