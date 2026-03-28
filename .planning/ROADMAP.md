# Roadmap: Star Assault

## Milestones

- ✅ **v1.0 UX Overhaul** - Phases 1-13 (shipped 2026-03-28)
- 🚧 **v2.0 Phaser 3 Migration & Architecture Overhaul** - Phases 14-22 (in progress)
- 📋 **v2.1 Visual Polish & Effects** - Phases 23+ (planned)

---

<details>
<summary>✅ v1.0 UX Overhaul (Phases 1-13) - SHIPPED 2026-03-28</summary>

Phase 1: HUD Foundations + XP Orb Clarity — 4/4 plans complete
Phase 1.1: HUD Layout Rethink — 2/2 plans complete
Phase 2: Ground Drop Icon System — planned
Phase 3: Weapon Visual Feedback — planned
Phase 3.1: Visual Asset Utilization — 4/4 plans complete
Phase 4: Floating Text + Combat Polish — 3/3 plans complete
Phase 5: Sound Overhaul — 5/5 plans complete
Phase 6: Mobile Controls — planned
Phase 7: Wave Pacing & Scoring Rebalance — planned
Phase 8: Balance Audit — 1/1 plans complete
Phase 9: Area Defense Mechanics — planned
Phase 10: Full Combat Rebalance — complete
Phase 11: Weapon Redesign — complete
Phase 12: Boss Battle Redesign — in progress
Phase 13: Survivor.io Weapon Overhaul — 9/9 plans complete

</details>

---

## 🚧 v2.0 Phaser 3 Migration & Architecture Overhaul

**Milestone Goal:** Migrate from Phaser 4 RC to stable Phaser 3.90+, convert from portrait to 16:9 landscape, implement open world map with center-lock camera, add diagnostic logging for Claude Code self-diagnosis, and clean up the boss system for the new architecture.

### Phase Overview

- [x] **Phase 14: Phaser 3 Migration + Landscape Foundation** - Engine swap, monkey-patches removed, 1920x1080 canvas confirmed, orientation lock active (completed 2026-03-28)
- [x] **Phase 15: Camera Follow + World Bounds** - Player at world center (9600,5400), center-lock camera with lerp 0.08, four-edge world boundary enforcement (completed 2026-03-28)
- [x] **Phase 16: HUD Audit + Landscape Layout** - All HUD elements setScrollFactor(0), landscape-repositioned, no drift as player moves to world corners (completed 2026-03-28)
- [x] **Phase 17: Parallax Starfield Background** - 3-layer procedural TileSprite starfield replaces ScrollingBackground, correct depth parallax in all directions (completed 2026-03-28)
- [x] **Phase 18: World-Space Enemy Spawning** - Enemies spawn in ring outside camera viewport using camera.worldView, all weapons functional after migration (completed 2026-03-28)
- [x] **Phase 19: Diagnostic Logger** - DebugLogger singleton captures errors/warnings/metrics, game-metrics.json on session end, F9 dump accessible (completed 2026-03-28)
- [x] **Phase 20: Totem System** - 8-12 totems scattered across world, proximity activation, spawn-surge risk, 6 reward types, dormant after use (completed 2026-03-28)
- [x] **Phase 21: Minimap** - Bottom-right minimap shows player, totems, boss, world bounds with correct world-space scaling (completed 2026-03-28)
- [x] **Phase 22: Boss World-Space + Virtual Joystick** - Boss spawns relative to player, camera zooms on encounter, warning indicator, virtual joystick for mobile landscape (completed 2026-03-28)

## Phase Details

### Phase 14: Phaser 3 Migration + Landscape Foundation
**Goal**: The game runs on Phaser 3.90+ at 1920x1080 with no console errors, portrait orientation shows a rotate prompt, and the rex plugin ecosystem is confirmed working
**Depends on**: Phase 13 (previous milestone complete)
**Requirements**: MIG-01, MIG-02, MIG-03, LAND-01, LAND-02
**Success Criteria** (what must be TRUE):
  1. Game loads at localhost:5181 on Phaser 3.90+ with zero console errors and a visible player on a 1920x1080 canvas
  2. Both Phaser 4 monkey-patches are removed from main.js — no double-stop bug, no broken delayedCall behavior
  3. VirtualJoystick instantiates from phaser3-rex-plugins without throwing — smoke test passes before any other work
  4. Rotating a mobile device to portrait shows a "rotate device" overlay; landscape shows the game
**Plans:** 2/2 plans complete
Plans:
- [ ] 14-01-PLAN.md -- Engine swap (Phaser 3.90 + rex plugins), monkey-patch removal, 1920x1080 config, smoke tests
- [ ] 14-02-PLAN.md -- Orientation lock overlay, setTimeout workaround reverts, orientation smoke test

### Phase 15: Camera Follow + World Bounds
**Goal**: The player spawns at world center, the camera follows with smooth lerp, and the player cannot travel outside the world boundary
**Depends on**: Phase 14
**Requirements**: WORLD-01, WORLD-02, WORLD-03, WORLD-04
**Success Criteria** (what must be TRUE):
  1. Player spawns at (9600, 5400) — the center of the 19200x10800 world — not at a portrait-mode screen coordinate
  2. Camera follows the player smoothly with lerp 0.08 — no jerky tracking, no instant lock
  3. Walking the player to any world edge stops movement at the boundary — no black space or wrap-around visible
  4. camera.worldView is correctly populated and readable (prerequisite for all downstream phases)
**Plans:** 2/2 plans complete
Plans:
- [ ] 15-01-PLAN.md — Smoke tests + WORLD constants + physics/camera bounds + player spawn + camera follow + input fixes
- [ ] 15-02-PLAN.md — Edge-case verification, fixes, and human visual verification of camera/bounds behavior

### Phase 16: HUD Audit + Landscape Layout
**Goal**: Every HUD element stays fixed on screen regardless of player position, and all UI is repositioned and sized for the 1920x1080 landscape layout
**Depends on**: Phase 15
**Requirements**: LAND-03, LAND-04, LAND-05
**Success Criteria** (what must be TRUE):
  1. Walking the player to all four world corners shows no HUD element drift — health, XP, wave info, boss bar all stay pinned to screen
  2. Touch input movement zone occupies the left third of the screen — thumb placement matches Survivor.io convention
  3. Virtual joystick appears on the left side for mobile touch — analog input moves the player proportionally
  4. All HUD positioning uses percentage-based coordinates — no hardcoded 1080x1920 pixel values remain in UI files
**Plans:** 3/3 plans complete
Plans:
- [ ] 16-01-PLAN.md -- setScrollFactor(0) audit + hardcoded dimension fixes for gameplay HUD/overlays
- [ ] 16-02-PLAN.md -- Menu/scene landscape repositioning (percentage-based coordinates)
- [ ] 16-03-PLAN.md -- VirtualJoystick implementation + touch input zone adaptation

### Phase 17: Parallax Starfield Background
**Goal**: A 3-layer procedurally generated starfield background replaces the old portrait ScrollingBackground, with correct depth parallax as the player moves in all four directions
**Depends on**: Phase 15
**Requirements**: BG-01, BG-02, BG-03, BG-04, BG-05
**Success Criteria** (what must be TRUE):
  1. Three distinct star layers are visible simultaneously — far layer (tiny dim stars), mid layer (medium colored stars), near layer (bright stars with faint nebula patches)
  2. Moving the player in any direction shows correct parallax depth — far layer moves slowest, near layer moves fastest, creating a sense of 3D space
  3. No star layer obscures game objects — all three layers render behind the player, enemies, projectiles, and HUD
  4. ScrollingBackground is completely removed — no import references or instantiation remain in the codebase
**Plans:** 1/1 plans complete
Plans:
- [x] 17-01-PLAN.md — ParallaxBackground creation, scene integration, ScrollingBackground removal, visual verification

### Phase 18: World-Space Enemy Spawning
**Goal**: Enemies spawn in a ring outside the camera viewport at the player's current world position, all 9 weapons fire correctly, and physics collisions work as expected after the migration
**Depends on**: Phase 16
**Requirements**: WORLD-05, WORLD-06, MIG-04, MIG-05
**Success Criteria** (what must be TRUE):
  1. Enemies appear approaching from off-screen at wave 1 regardless of where the player is standing in the world — no enemies spawning at world origin far from the player
  2. Spawn ring adapts correctly when the camera is zoomed — enemies never spawn inside the visible viewport during boss zoom at 0.85x
  3. All 9 weapons fire and deal damage correctly with no JavaScript errors after migration to Phaser 3
  4. Physics collisions between bullets, enemies, XP orbs, and drops all function correctly — no silent misses or phantom hits
**Plans:** 2/2 plans complete
Plans:
- [ ] 18-01-PLAN.md -- WaveManager world-space migration (spawning, enemy AI, text overlays)
- [ ] 18-02-PLAN.md -- Weapon + entity cleanup migration (bullets, XP, drops, ricochet, event horizon)

### Phase 19: Diagnostic Logger
**Goal**: A DebugLogger singleton captures timestamped errors, warnings, and performance metrics throughout the session, with machine-readable output accessible to Claude Code for self-diagnosis
**Depends on**: Phase 18
**Requirements**: DIAG-01, DIAG-02, DIAG-03, DIAG-04, DIAG-05, DIAG-06, DIAG-07
**Success Criteria** (what must be TRUE):
  1. window.debugLog is accessible in browser devtools and contains categorized timestamped entries (ERROR/WARN/PERF/GAME/SPAWN/PHYSICS/FX)
  2. Any console.error or uncaught exception is automatically captured with a game state snapshot — errors are never silently swallowed
  3. Pressing F9 dumps the full debug log to the console — no manual setup required
  4. On session end (death, quit, or crash), game-metrics.json is written with a complete session summary — a human or Claude can read the file without launching the game
  5. A performance warning appears in the log within 2 seconds of FPS dropping below 30
**Plans:** 2/2 plans complete
Plans:
- [ ] 19-01-PLAN.md — DebugLogger singleton class + game lifecycle wiring (main.js, DevTools, playerDeath)
- [ ] 19-02-PLAN.md — Puppeteer smoke tests + human visual verification

### Phase 20: Totem System
**Goal**: Eight to twelve totems are scattered across the open world; approaching and surviving a totem activation grants one of six powerful upgrades while dramatically increasing enemy spawn pressure
**Depends on**: Phase 19
**Requirements**: TOTEM-01, TOTEM-02, TOTEM-03, TOTEM-04, TOTEM-05, TOTEM-06, TOTEM-07
**Success Criteria** (what must be TRUE):
  1. Eight to twelve totems are visible across the world map — walking in different directions reveals new totems at world-space positions
  2. Walking within 200 pixels of a totem starts a visible progress timer — leaving the range cancels it without penalty
  3. Staying within range for the full 8-10 seconds with increased enemy pressure grants one of 6 reward types (weapon upgrade, temp shield, XP multiplier, speed boost, screen-clear bomb, new weapon unlock)
  4. Enemy spawn rate measurably increases during totem activation — the player can observe more enemies approaching than during normal gameplay
  5. After activation, the totem turns grey with no glow and cannot be activated again in the same session
**Plans:** 3/3 plans complete
Plans:
- [ ] 20-01-PLAN.md — TotemManager core class + constants + placement + proximity + state machine + visuals
- [ ] 20-02-PLAN.md — Spawn surge integration + 6 reward types + GameScene wiring + DebugLogger
- [ ] 20-03-PLAN.md — Puppeteer smoke tests + visual verification checkpoint

### Phase 21: Minimap
**Goal**: A small minimap in the bottom-right corner shows the player's position, all totem states, and the boss location relative to the world boundary — giving the player enough spatial awareness to make navigation decisions
**Depends on**: Phase 20
**Requirements**: MAP-01, MAP-02, MAP-03, MAP-04, MAP-05
**Success Criteria** (what must be TRUE):
  1. A minimap is visible in the bottom-right corner at all times during gameplay — it does not obscure HUD elements or game objects
  2. The player dot on the minimap matches the player's actual world position — moving to a world corner shows the dot near the corresponding minimap edge
  3. Totem dots are color-coded by state — green for ready, yellow for activating, grey for dormant — and their positions match their actual world locations
  4. When a boss is active, a pulsing red dot appears on the minimap at the boss's world position
  5. The world boundary rectangle is visible on the minimap — the player can see how much of the world remains unexplored
**Plans:** 2/2 plans complete
Plans:
- [ ] 21-01-PLAN.md — MinimapManager class + MINIMAP constants + GameScene wiring
- [ ] 21-02-PLAN.md — Puppeteer smoke tests + visual verification checkpoint

### Phase 22: Boss World-Space + Virtual Joystick
**Goal**: Bosses spawn in world space relative to the player's position with a warning indicator, the camera zooms out on boss entry and restores on death, and virtual joystick input is fully functional for landscape mobile play
**Depends on**: Phase 21
**Requirements**: BOSS-01, BOSS-02, BOSS-03, BOSS-04, BOSS-05
**Success Criteria** (what must be TRUE):
  1. Boss spawns approaching from a specific direction relative to the player's current world position — not from a hardcoded world coordinate
  2. Camera visibly zooms to 0.85x over 1000ms when a boss spawns and restores to 1.0x over 500ms on boss death — zoom resets immediately on scene restart
  3. A screen-edge arrow indicator and warning text appear before boss spawn — the player has a visible cue for which direction the boss is approaching from
  4. The boss health bar is visible at the top of the screen during the fight and disappears after boss death — it stays fixed to the screen regardless of player or boss position
  5. Boss encounter data (spawn time, damage dealt, time-to-kill) is captured in the debug log — a post-session diagnosis can reconstruct what happened during the fight
**Plans:** 3/3 plans complete
Plans:
- [ ] 22-01-PLAN.md — BOSS_ENCOUNTER constants + BossManager world-space spawn + camera zoom + warning indicator + debug logging
- [ ] 22-02-PLAN.md — Boss entity coordinate audit (Boss.js + FiggyKunBoss.js + AAXBoss.js) GAME to camera.worldView
- [ ] 22-03-PLAN.md — Puppeteer smoke tests (BOSS-01 through BOSS-05) + visual verification checkpoint

---

## Progress

**Execution Order:**
Phases execute in numeric order: 14 → 15 → 16 → 17 → 18 → 19 → 20 → 21 → 22

| Phase | Milestone | Plans Complete | Status | Completed |
|-------|-----------|----------------|--------|-----------|
| 1-13. v1.0 UX Overhaul | v1.0 | see details | Complete | 2026-03-28 |
| 14. Phaser 3 Migration + Landscape Foundation | 2/2 | Complete    | 2026-03-28 | - |
| 15. Camera Follow + World Bounds | 2/2 | Complete    | 2026-03-28 | - |
| 16. HUD Audit + Landscape Layout | 3/3 | Complete    | 2026-03-28 | - |
| 17. Parallax Starfield Background | v2.0 | Complete    | 2026-03-28 | 2026-03-28 |
| 18. World-Space Enemy Spawning | 2/2 | Complete    | 2026-03-28 | - |
| 19. Diagnostic Logger | 2/2 | Complete    | 2026-03-28 | - |
| 20. Totem System | 3/3 | Complete    | 2026-03-28 | - |
| 21. Minimap | 2/2 | Complete    | 2026-03-28 | - |
| 22. Boss World-Space + Virtual Joystick | 3/3 | Complete    | 2026-03-28 | - |
