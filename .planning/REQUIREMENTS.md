# Requirements: Star Assault v2.0

**Defined:** 2026-03-28
**Core Value:** The game must feel polished and satisfying — clear visual feedback on every action, intuitive HUD at a glance, instantly recognizable power-ups without reading text

## v2.0 Requirements

Requirements for milestone v2.0 — Phaser 3 Migration & Architecture Overhaul.

### Migration

- [x] **MIG-01**: Game runs on Phaser 3.90+ with zero console errors
- [x] **MIG-02**: Phaser 4 monkey-patches removed (ScenePlugin.start, Clock.delayedCall)
- [x] **MIG-03**: phaser3-rex-plugins installed and VirtualJoystick verified working
- [x] **MIG-04**: All 9 weapons fire correctly after migration
- [x] **MIG-05**: All physics collisions work (bullets, enemies, XP orbs, drops)

### Landscape

- [x] **LAND-01**: Game runs at 1920x1080 base resolution in 16:9 landscape
- [x] **LAND-02**: Mobile orientation lock shows "rotate device" in portrait
- [x] **LAND-03**: All UI elements repositioned for landscape (percentage-based)
- [x] **LAND-04**: Touch input adapted for landscape (left-third movement zone)
- [x] **LAND-05**: Virtual joystick on left side for mobile movement

### Open World

- [x] **WORLD-01**: World bounds set to 19200x10800 with physics bounds
- [x] **WORLD-02**: Player starts at world center (9600, 5400)
- [x] **WORLD-03**: Center-lock camera follows player with smooth lerp (0.08)
- [x] **WORLD-04**: Camera bounds match world bounds
- [x] **WORLD-05**: Enemies spawn in world-space ring outside camera viewport
- [x] **WORLD-06**: Enemy spawn uses camera.worldView (adapts to zoom changes)

### Background

- [x] **BG-01**: 3-layer parallax starfield with procedurally generated textures
- [x] **BG-02**: Far layer: tiny dim stars, scrollFactor(0) + tilePosition * 0.05
- [x] **BG-03**: Mid layer: medium stars with color tints, tilePosition * 0.2
- [x] **BG-04**: Near layer: bright stars + faint nebula patches, tilePosition * 0.5
- [x] **BG-05**: All layers render behind game objects in display list

### Totems

- [x] **TOTEM-01**: 8-12 totems/stations scattered across world map
- [x] **TOTEM-02**: Proximity activation (200px range starts progress timer)
- [x] **TOTEM-03**: Enemy spawn rate increases dramatically during activation (risk)
- [x] **TOTEM-04**: Full activation after 8-10 seconds grants random powerful upgrade (reward)
- [x] **TOTEM-05**: 6 reward types: weapon upgrade, temp shield, XP multiplier, speed boost, screen-clear bomb, new weapon unlock
- [x] **TOTEM-06**: Visual pulse/glow effect visible from distance
- [x] **TOTEM-07**: Dormant state after activation (greyed out, no glow)

### Minimap

- [x] **MAP-01**: Small minimap in bottom-right corner
- [x] **MAP-02**: Player position always centered on minimap
- [x] **MAP-03**: Totem locations shown as colored dots
- [x] **MAP-04**: Boss location shown when boss active
- [x] **MAP-05**: World boundary indicators visible

### Diagnostics

- [x] **DIAG-01**: DebugLogger singleton with timestamped entries and categories (ERROR/WARN/PERF/GAME/SPAWN/PHYSICS/FX)
- [x] **DIAG-02**: Auto-captures console.error, console.warn, and unhandled exceptions with stack traces
- [x] **DIAG-03**: Game state snapshot included with every error entry
- [x] **DIAG-04**: game-metrics.json written on session end (death/quit/crash)
- [x] **DIAG-05**: Performance monitor every 2s (FPS, entity count, particle count)
- [x] **DIAG-06**: Auto-warns when FPS drops below 30 with full context
- [x] **DIAG-07**: window.debugLog accessible + F9 keyboard dump + localStorage auto-save on crash

### Boss

- [x] **BOSS-01**: Bosses spawn in world space approaching from specific direction
- [x] **BOSS-02**: Camera zooms out to 0.85 on boss spawn (1000ms), back to 1.0 on death (500ms)
- [x] **BOSS-03**: Boss warning indicator before spawn (screen edge arrow, warning text)
- [x] **BOSS-04**: Boss health bar at top of screen (UI layer, not world space)
- [x] **BOSS-05**: Boss encounters logged in debug system (spawn time, health, damage, time-to-kill)

## Future Requirements

Deferred to v2.1 (Phase B — Visual Polish & Effects):

### Visual FX
- **VFX-01**: Additive blending on all projectiles, particles, energy pickups, explosions
- **VFX-02**: Built-in Phaser 3 preFX/postFX (glow on player/weapons/gems, vignette, bloom)
- **VFX-03**: Rexrainbow shader plugins (shockwave, outline, drop-shadow, dissolve)
- **VFX-04**: Particle effects (enemy death, hit sparks, thrust, gem collection, bullet trails, totem ambient, boss warning)

### Game Feel
- **FEEL-01**: Screen shake scaled to event significance
- **FEEL-02**: Camera flash on boss death, level-up, totem activation
- **FEEL-03**: Hitstop/freeze frames on significant kills and events
- **FEEL-04**: Damage numbers with pooled text objects
- **FEEL-05**: Enemy knockback on damage

### UI Polish
- **UI-01**: Kill counter with combo system (escalating visual feedback)
- **UI-02**: XP bar smooth tween animation + level-up burst
- **UI-03**: Health bar damage ghost + low-health pulse
- **UI-04**: Screen-edge enemy indicators (red arrows for nearby off-screen enemies)

## Out of Scope

| Feature | Reason |
|---------|--------|
| Multiplayer / co-op | Complexity too high, single-player focus |
| IAP / monetization | Gameplay-first, no paywall |
| Backend services | All local, seeded RNG for determinism |
| Native mobile build | Browser-based, responsive scaling via Phaser |
| CRT shader effect | Doesn't fit space aesthetic (per phase-b-prompt.md) |
| preFX/postFX effects | Deferred to v2.1 — requires stable v2.0 foundation first |
| Particle system overhaul | Deferred to v2.1 — performance budget needs v2.0 diagnostics first |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| MIG-01 | Phase 14 | Complete |
| MIG-02 | Phase 14 | Complete |
| MIG-03 | Phase 14 | Complete |
| MIG-04 | Phase 18 | Complete |
| MIG-05 | Phase 18 | Complete |
| LAND-01 | Phase 14 | Complete |
| LAND-02 | Phase 14 | Complete |
| LAND-03 | Phase 16 | Complete |
| LAND-04 | Phase 16 | Complete |
| LAND-05 | Phase 16 | Complete |
| WORLD-01 | Phase 15 | Complete |
| WORLD-02 | Phase 15 | Complete |
| WORLD-03 | Phase 15 | Complete |
| WORLD-04 | Phase 15 | Complete |
| WORLD-05 | Phase 18 | Complete |
| WORLD-06 | Phase 18 | Complete |
| BG-01 | Phase 17 | Complete |
| BG-02 | Phase 17 | Complete |
| BG-03 | Phase 17 | Complete |
| BG-04 | Phase 17 | Complete |
| BG-05 | Phase 17 | Complete |
| TOTEM-01 | Phase 20 | Complete |
| TOTEM-02 | Phase 20 | Complete |
| TOTEM-03 | Phase 20 | Complete |
| TOTEM-04 | Phase 20 | Complete |
| TOTEM-05 | Phase 20 | Complete |
| TOTEM-06 | Phase 20 | Complete |
| TOTEM-07 | Phase 20 | Complete |
| MAP-01 | Phase 21 | Complete |
| MAP-02 | Phase 21 | Complete |
| MAP-03 | Phase 21 | Complete |
| MAP-04 | Phase 21 | Complete |
| MAP-05 | Phase 21 | Complete |
| DIAG-01 | Phase 19 | Complete |
| DIAG-02 | Phase 19 | Complete |
| DIAG-03 | Phase 19 | Complete |
| DIAG-04 | Phase 19 | Complete |
| DIAG-05 | Phase 19 | Complete |
| DIAG-06 | Phase 19 | Complete |
| DIAG-07 | Phase 19 | Complete |
| BOSS-01 | Phase 22 | Complete |
| BOSS-02 | Phase 22 | Complete |
| BOSS-03 | Phase 22 | Complete |
| BOSS-04 | Phase 22 | Complete |
| BOSS-05 | Phase 22 | Complete |

**Coverage:**
- v2.0 requirements: 45 total (5 MIG + 5 LAND + 6 WORLD + 5 BG + 7 TOTEM + 5 MAP + 7 DIAG + 5 BOSS)
- Mapped to phases: 45
- Unmapped: 0

---
*Requirements defined: 2026-03-28*
*Last updated: 2026-03-28 — traceability populated after roadmap creation*
