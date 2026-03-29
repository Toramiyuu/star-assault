# Requirements: Star Assault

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

## v2.1 Requirements

Requirements for milestone v2.1 — Phase B: Visual Polish & Game Feel.

### Visual FX

- [x] **VFX-01**: Additive blending on all projectiles, particles, energy pickups, explosions (not player/enemies/UI/background)
- [x] **VFX-02**: Player ship has subtle preFX glow (blue); damage flash (red, 300ms); invulnerability shine effect
- [x] **VFX-03**: Each of 9 weapons has distinct glow color on bullets via preFX.addGlow
- [x] **VFX-04**: Enemy bullets have red/orange danger glow
- [x] **VFX-05**: XP gems/pickups have pulsing glow intensity tween
- [x] **VFX-06**: Subtle camera vignette (always on); intensifies + red tint when HP < 25%
- [x] **VFX-07**: Brief camera bloom on boss kill and large enemy group kills (250ms)
- [x] **VFX-08**: Rexrainbow shockwave on boss death and totem activation (600ms expanding ring)
- [x] **VFX-09**: Rexrainbow 2px outline on player ship (cyan, maintains readability in particle chaos)
- [x] **VFX-10**: Rexrainbow drop shadow on HUD elements (health bar, XP bar, score text)
- [x] **VFX-11**: Rexrainbow dissolve transition between menu and game scene (800ms)

### Particles

- [x] **PART-01**: Every enemy death has visible particle burst (8-15 particles, 300-500ms, color-matched, additive)
- [x] **PART-02**: Hit sparks on bullet impact (3-5 tiny white/yellow particles, 80-120ms, very fast)
- [x] **PART-03**: Player ship thrust trail (continuous, blue-to-white, scales with movement/idle)
- [x] **PART-04**: XP gem collection implosion effect (5-8 particles toward player, color-matched)
- [x] **PART-05**: Weapon-specific bullet trails (1 per 30-50ms, same color as weapon glow, maxParticles cap 8-10)
- [x] **PART-06**: Totem ambient particles (slow drift/orbit, 1 per 200ms, 2s lifespan, visible from distance)
- [x] **PART-07**: Boss warning expanding red particle rings (3-4 rings over 2s before spawn)
- [x] **PART-08**: Particle performance budget: warn at 1000, alert at 2000, cap at 3000 via DebugLogger

### Game Feel

- [x] **FEEL-01**: Screen shake scaled to event: bullet hit 0.003, player damage 0.015, enemy death 0.005, multi-kill 0.01, boss hit 0.008, boss death 0.035
- [x] **FEEL-02**: Camera flash: boss death (white 200ms), level-up (blue 150ms), totem activation (green 150ms)
- [x] **FEEL-03**: Hitstop: boss kill 80ms, multi-kill 5+ 50ms, player lethal damage 120ms, totem activation 60ms
- [x] **FEEL-04**: Damage numbers at hit position: white normal, yellow 1.3x crit, font scales with damage, tween up 40px + fade over 600ms, object pooled
- [x] **FEEL-05**: Enemy knockback on damage: velocity impulse proportional to damage, heavy/boss enemies 0.2x knockback
- [x] **FEEL-06**: Boss camera zoom preserved from v2.0 (0.85 on spawn, 1.0 on death) + integrated with new shake/flash

### UI Polish

- [x] **UIPOL-01**: Kill combo counter: tracks kills within 1s, displays x2/x3/etc, color escalates (white→yellow→orange→red at x20+), scale-bounce on increment, resets after 1.5s
- [x] **UIPOL-02**: XP bar tween animation (200ms Power2 ease, not instant); level-up flash + scale-bounce + particle burst
- [x] **UIPOL-03**: Health bar damage ghost (red trail showing previous HP, fades 500ms); low HP pulse + vignette tie-in
- [x] **UIPOL-04**: Screen-edge enemy indicators: red arrows for nearest 5-8 off-screen enemies, boss indicator larger + gold/purple

### Totem UX Overhaul

- [x] **TOTEM-10**: Visible activation radius circle on ground (200px, semi-transparent ring)
- [x] **TOTEM-11**: Progress bar above totem during activation (fills over 9s)
- [x] **TOTEM-12**: Gradual decay when leaving range (not instant reset — Megabonk-style tension)
- [x] **TOTEM-13**: Ludo-generated totem art replacing procedural Graphics API visuals
- [x] **TOTEM-14**: Totem activation celebration: hitstop + shockwave + camera flash + particle burst + reward text popup

### Minimap Overhaul

- [x] **MAP-10**: Fog of war: only show explored area (player reveals map as they move)
- [x] **MAP-11**: Undiscovered totems shown as "?" markers, revealed on proximity
- [x] **MAP-12**: XP/drop indicators on minimap (or visual breadcrumbs showing loot left behind)

### Boss Arena

- [x] **ARENA-01**: Boss encounter creates containment boundary ring around combat area
- [x] **ARENA-02**: Boundary visible as energy wall/mine line
- [x] **ARENA-03**: Player takes damage if touching boundary (discourages fleeing)
- [x] **ARENA-04**: Camera zoom out to show full arena (integrated with existing 0.85 zoom)
- [x] **ARENA-05**: Arena dissolves when boss dies

### Art & Assets

- [x] **ART-01**: Ludo-generated totem sprites with idle animations
- [x] **ART-02**: Ludo-generated particle textures for key effects (explosions, shockwave, energy)
- [x] **ART-03**: Craftpix ship sprites utilized for enemy variety (unused assets in assets/craftpix-*)
- [x] **ART-04**: Ambient space effects: drifting semi-transparent nebula sprites at far layer, debris at mid layer

### Final Polish

- [x] **POLISH-01**: Weapon power-up visual feedback: glow pulse on icon + enhanced shots for 2s after level-up
- [x] **POLISH-02**: Player death animation: hitstop 120ms, large explosion, high shake, slow-mo 0.3x for 1s, shockwave, fade to black
- [x] **POLISH-03**: Scene dissolve transitions (menu→game, game→results)
- [x] **POLISH-04**: Game runs at 55+ FPS with 100+ enemies on screen (verified via game-metrics.json)

## v3.0 Requirements

Requirements for milestone v3.0 — Phase C: Innovative Gameplay Systems.

### Environmental Hazards (System 7)

- [x] **HAZ-01**: Solar flare wall sweeps across map with 5s warning, massive damage to all, directional indicator
- [x] **HAZ-02**: Asteroid storm: 8-15 asteroids over 10s, damage player + enemies, leave debris for crafting
- [x] **HAZ-03**: EMP pulse disables all weapons (player + enemy) for 3s with visual static overlay
- [x] **HAZ-04**: Black hole (15+ min): 2000px gravity pull, instant death at center, 12s duration
- [x] **HAZ-05**: Pacing: storms from min 3, flares from min 5, EMP from min 7, black holes from min 15
- [x] **HAZ-06**: Max 2 hazards active simultaneously, hazard events logged to DebugLogger

### Gravitational Slingshot (System 1)

- [x] **GRAV-01**: 8-12 gravity wells placed across world map as permanent features
- [x] **GRAV-02**: Detection radius 400px, slingshot sweet spot 150-250px, collision 80px
- [x] **GRAV-03**: Active slingshot: invulnerability, 3x weapon damage, intensified particle trail
- [x] **GRAV-04**: Slingshot exit: 2x speed in tangent direction, decays over 2s
- [x] **GRAV-05**: Visual: distortion rings, pulsing glow, particles pulled inward

### Ship Debris Crafting (System 2)

- [x] **DEBRIS-01**: 30% enemy death chance spawns debris fragment matching enemy type
- [x] **DEBRIS-02**: Debris persists 60s, 100px magnet radius, tracked per type in inventory
- [x] **DEBRIS-03**: 15 same-type fragments auto-assembles drone companion (construction animation)
- [x] **DEBRIS-04**: Drone orbits player at 150px, fires enemy weapon every 1-2s, lasts 60s, max 3
- [x] **DEBRIS-05**: Max 200 debris fragments in world (oldest despawn), logged to DebugLogger

### Shield Surfing (System 5)

- [x] **SHIELD-01**: Shield weapon 5-level upgrade path (block → contact damage → size → ram → shockwave)
- [x] **SHIELD-02**: Ram mode at 80% max speed: 3x damage, chains through up to 20 enemies
- [x] **SHIELD-03**: Ram visual: shield glows, energy builds, particle trail, shake on each ram kill
- [x] **SHIELD-04**: Synergy with slingshot: slingshot exit speed auto-triggers ram mode
- [x] **SHIELD-05**: 3s cooldown after 20-enemy chain, ram damage scales with speed

### Distress Signal / Escorts (System 6)

- [x] **DIST-01**: Timed distress events: NPC ship 2000-4000px from player, 45s window to arrive
- [x] **DIST-02**: Protection phase: 30s repair timer, 3x enemy spawn in area, NPC has health bar
- [x] **DIST-03**: Successful rescue: NPC joins as companion (auto-fires, follows at 200px offset)
- [x] **DIST-04**: Max 3 companions, each has own health, random weapon type, persist until destroyed
- [x] **DIST-05**: Pacing: first at ~90s, every 3-4min, max 5-6 per run

### Beacon Network (System 8)

- [x] **BEACON-01**: Beacon placement unlocks at level 5, 1 beacon every 3 levels, max 9 per run
- [x] **BEACON-02**: Individual beacon: 200px radius, -30% enemy spawn rate, +15% weapon damage
- [x] **BEACON-03**: Territory: 3 beacons within 3000px form triangle with passive XP gen + auto-turrets + HP regen
- [x] **BEACON-04**: Beacon health 500HP, enemies target beacons from wave 10+, player can repair (5s)
- [x] **BEACON-05**: Visual: energy beam connections, territory tint, turret sprites, attack warning

### Warp Rift Zones (System 3)

- [x] **WARP-01**: Random warp rifts spawn every 2-3min, active 30s, purple portal visual + minimap blip
- [x] **WARP-02**: Pocket dimension: 1920x1080 single-screen arena, 15s survival, elite enemies (2x HP, 1.5x speed)
- [x] **WARP-03**: Rewards: 5x XP gems + guaranteed weapon upgrade on survival
- [x] **WARP-04**: Death inside: lose a life, respawn normal map. 10s invulnerability on return
- [x] **WARP-05**: Late game (15+ min): pocket dimensions contain mini-boss

### Blackbox Bounty (System 9)

- [x] **BBOX-01**: Blackbox drops from boss (100%) and rare elite (10%), glowing cube at death position
- [x] **BBOX-02**: While carrying: doubled enemy aggro, +50% spawn rate per box, -10% speed per box, max 3
- [x] **BBOX-03**: 3-4 scan stations on map (blue minimap dots), 3s decode timer per box
- [x] **BBOX-04**: Rewards: permanent weapon skip, stat boost, unique ability, or bonus drone. Stacking multiplies options
- [x] **BBOX-05**: Dropped on death, 30s to recollect, logged to DebugLogger

### Weapon Fusion (System 4)

- [x] **FUSION-01**: When 2+ weapons at max level, "FUSION AVAILABLE" prompt appears
- [x] **FUSION-02**: Fusion algorithm: blended projectile type, averaged damage *1.3, faster fire rate, combined count + pattern
- [x] **FUSION-03**: Fused weapon replaces both parents, can level 3 more times, procedural name generation
- [x] **FUSION-04**: Max 2 fusions per run, dual-colour glow trail, logged to game-metrics.json
- [x] **FUSION-05**: Some fusions weak, some OP — emergent unpredictability is the design intent

### Time Dilation (System 10)

- [x] **TDIL-01**: Time Dilation is a totem subtype (2-3 per map), uses existing totem activation mechanic
- [x] **TDIL-02**: Active: 600px radius field, 20s duration, enemies 50% speed/fire, player unchanged, 2x XP inside
- [x] **TDIL-03**: Field attracts enemies from 3000px radius (temporal anomaly lure)
- [x] **TDIL-04**: Expiry: 3s flicker warning, bubble pops with shockwave, 2s player speed boost to escape
- [x] **TDIL-05**: Visual: shimmering dome boundary, blue/purple tint inside, bullets visibly slow at boundary

### Performance & Integration

- [x] **PERF-01**: All 10 systems log events to DebugLogger (slingshots, drones, rifts, fusions, etc.)
- [x] **PERF-02**: FPS stays above 50 after each system added (verified via game-metrics.json)
- [x] **PERF-03**: Entity budgets enforced: 200 debris, 15 asteroids, 100 time-dilated enemies, 500 total entities

## Future Requirements

Deferred beyond v3.0:

- Boss AI patterns overhaul (more attack variety, telegraphed patterns)
- Endless mode with scaling difficulty
- Achievement system
- Leaderboard improvements

## Out of Scope

| Feature | Reason |
|---------|--------|
| Multiplayer / co-op | Complexity too high, single-player focus |
| IAP / monetization | Gameplay-first, no paywall |
| Backend services | All local, seeded RNG for determinism |
| Native mobile build | Browser-based, responsive scaling via Phaser |
| CRT shader effect | Doesn't fit space aesthetic (per phase-b-prompt.md) |

## Traceability

### v2.0 (Complete)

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

### v2.1 (Complete)

| Requirement | Phase | Status |
|-------------|-------|--------|
| VFX-01 | Phase 23 | Complete |
| VFX-02 | Phase 23 | Complete |
| VFX-03 | Phase 23 | Complete |
| VFX-04 | Phase 23 | Complete |
| VFX-05 | Phase 23 | Complete |
| VFX-06 | Phase 24 | Complete |
| VFX-07 | Phase 24 | Complete |
| VFX-08 | Phase 24 | Complete |
| VFX-09 | Phase 24 | Complete |
| VFX-10 | Phase 24 | Complete |
| VFX-11 | Phase 24 | Complete |
| PART-01 | Phase 25 | Complete |
| PART-02 | Phase 25 | Complete |
| PART-03 | Phase 25 | Complete |
| PART-04 | Phase 25 | Complete |
| PART-05 | Phase 25 | Complete |
| PART-06 | Phase 25 | Complete |
| PART-07 | Phase 25 | Complete |
| PART-08 | Phase 25 | Complete |
| ART-02 | Phase 25 | Complete |
| FEEL-01 | Phase 26 | Complete |
| FEEL-02 | Phase 26 | Complete |
| FEEL-03 | Phase 26 | Complete |
| FEEL-04 | Phase 26 | Complete |
| FEEL-05 | Phase 26 | Complete |
| FEEL-06 | Phase 26 | Complete |
| UIPOL-01 | Phase 27 | Complete |
| UIPOL-02 | Phase 27 | Complete |
| UIPOL-03 | Phase 27 | Complete |
| UIPOL-04 | Phase 27 | Complete |
| ART-04 | Phase 27 | Complete |
| TOTEM-10 | Phase 28 | Complete |
| TOTEM-11 | Phase 28 | Complete |
| TOTEM-12 | Phase 28 | Complete |
| TOTEM-13 | Phase 28 | Complete |
| TOTEM-14 | Phase 28 | Complete |
| ART-01 | Phase 28 | Complete |
| MAP-10 | Phase 29 | Complete |
| MAP-11 | Phase 29 | Complete |
| MAP-12 | Phase 29 | Complete |
| ARENA-01 | Phase 29 | Complete |
| ARENA-02 | Phase 29 | Complete |
| ARENA-03 | Phase 29 | Complete |
| ARENA-04 | Phase 29 | Complete |
| ARENA-05 | Phase 29 | Complete |
| POLISH-01 | Phase 30 | Complete |
| POLISH-02 | Phase 30 | Complete |
| POLISH-03 | Phase 30 | Complete |
| POLISH-04 | Phase 30 | Complete |
| ART-03 | Phase 30 | Complete |

### v3.0 (Pending)

| Requirement | Phase | Status |
|-------------|-------|--------|
| HAZ-01 | Phase 31 | Complete |
| HAZ-02 | Phase 31 | Complete |
| HAZ-03 | Phase 31 | Complete |
| HAZ-04 | Phase 31 | Complete |
| HAZ-05 | Phase 31 | Complete |
| HAZ-06 | Phase 31 | Complete |
| GRAV-01 | Phase 32 | Complete |
| GRAV-02 | Phase 32 | Complete |
| GRAV-03 | Phase 32 | Complete |
| GRAV-04 | Phase 32 | Complete |
| GRAV-05 | Phase 32 | Complete |
| DEBRIS-01 | Phase 33 | Complete |
| DEBRIS-02 | Phase 33 | Complete |
| DEBRIS-03 | Phase 33 | Complete |
| DEBRIS-04 | Phase 33 | Complete |
| DEBRIS-05 | Phase 33 | Complete |
| SHIELD-01 | Phase 34 | Complete |
| SHIELD-02 | Phase 34 | Complete |
| SHIELD-03 | Phase 34 | Complete |
| SHIELD-04 | Phase 34 | Complete |
| SHIELD-05 | Phase 34 | Complete |
| DIST-01 | Phase 35 | Complete |
| DIST-02 | Phase 35 | Complete |
| DIST-03 | Phase 35 | Complete |
| DIST-04 | Phase 35 | Complete |
| DIST-05 | Phase 35 | Complete |
| BEACON-01 | Phase 36 | Complete |
| BEACON-02 | Phase 36 | Complete |
| BEACON-03 | Phase 36 | Complete |
| BEACON-04 | Phase 36 | Complete |
| BEACON-05 | Phase 36 | Complete |
| WARP-01 | Phase 37 | Complete |
| WARP-02 | Phase 37 | Complete |
| WARP-03 | Phase 37 | Complete |
| WARP-04 | Phase 37 | Complete |
| WARP-05 | Phase 37 | Complete |
| BBOX-01 | Phase 38 | Complete |
| BBOX-02 | Phase 38 | Complete |
| BBOX-03 | Phase 38 | Complete |
| BBOX-04 | Phase 38 | Complete |
| BBOX-05 | Phase 38 | Complete |
| FUSION-01 | Phase 39 | Complete |
| FUSION-02 | Phase 39 | Complete |
| FUSION-03 | Phase 39 | Complete |
| FUSION-04 | Phase 39 | Complete |
| FUSION-05 | Phase 39 | Complete |
| TDIL-01 | Phase 40 | Complete |
| TDIL-02 | Phase 40 | Complete |
| TDIL-03 | Phase 40 | Complete |
| TDIL-04 | Phase 40 | Complete |
| TDIL-05 | Phase 40 | Complete |
| PERF-01 | Phase 31-40 (cross-cutting) | Complete |
| PERF-02 | Phase 31-40 (cross-cutting) | Complete |
| PERF-03 | Phase 31-40 (cross-cutting) | Complete |

**Coverage:**
- v2.0 requirements: 45 total -- 45 mapped, 0 unmapped (Complete)
- v2.1 requirements: 50 total -- 50 mapped, 0 unmapped (Complete)
- v3.0 requirements: 53 total -- 53 mapped, 0 unmapped (Pending)
- Overall: 148 requirements, 148 mapped

---
*Requirements defined: 2026-03-28*
*Last updated: 2026-03-28 -- v3.0 traceability populated after roadmap creation*
