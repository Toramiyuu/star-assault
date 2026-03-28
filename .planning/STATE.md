---
gsd_state_version: 1.0
milestone: v2.0
milestone_name: "Phaser 3 Migration & Architecture Overhaul"
status: executing
last_updated: "2026-03-28"
progress:
  total_phases: 9
  completed_phases: 0
  total_plans: 14
  completed_plans: 15
---

# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-03-28)

**Core value:** The game must feel polished and satisfying — clear visual feedback on every action, intuitive HUD at a glance, instantly recognizable power-ups without reading text
**Current focus:** Phase 22 — Boss World-Space + Virtual Joystick

## Current Position

Phase: 22 of 22 (Boss World-Space + Virtual Joystick)
Plan: 3 of 3 (COMPLETE)
Status: phase-complete
Last activity: 2026-03-28 — Completed 22-03-PLAN.md (Boss world-space smoke tests)

Progress: [████████████] 100% (19/19 plans completed)

## Performance Metrics

**Velocity:**
- Total plans completed: 19 (v2.0 milestone)
- Average duration: 7min
- Total execution time: 125min

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| 14 | 2/2 | 11min | 5.5min |
| 15 | 2/2 | 12min | 6min |
| 16 | 3/3 | 20min | 6.7min |
| 17 | 1/1 | 5min | 5min |
| 18 | 2/2 | 11min | 5.5min |
| 19 | 2/2 | 6min | 3min |
| 20 | 3/3 | 31min | 10min |
| 21 | 2/2 | 6min | 3min |
| 22 | 3/3 | 33min | 11min |

*Updated after each plan completion*

## Accumulated Context

### Decisions

- Phaser 4 → Phaser 3: v4 RC removed preFX/postFX, broke rexrainbow ecosystem; Phase B requires heavy FX usage
- Portrait → 16:9 landscape: VS-style open world needs landscape; matches Vampire Survivors reference
- Open world 19200x10800: center-lock camera, world-space spawning, player starts at (9600,5400)
- Megabonk-style totems: risk/reward power-up system scattered across world map
- Diagnostic logging first: DebugLogger instantiated before all other managers to capture startup errors
- Phase A/B split: v2.0 (migration+architecture) now, v2.1 (visual polish+FX) next milestone
- Pin exact Phaser versions (3.90.0, 1.80.19) for migration stability — no caret ranges
- VirtualJoystick registered as global plugin — all scenes access via this.plugins.get()

- Orientation lock: CSS media query overlay (portrait+mobile) + best-effort lockOrientation API call
- All Phaser 4 setTimeout workarounds reverted to scene.time.delayedCall() — proper scene lifecycle integration
- WORLD constant coexists with GAME: GAME for viewport/HUD (1920x1080), WORLD for open-world (19200x10800)
- Camera lerp 0.08 for smooth follow — not instant lock
- Touch input uses p.worldX/p.worldY when camera follows player
- Bullet cleanup bounds migrated from GAME to camera.worldView in Phase 18-02 — all bullets/orbs/drops now use camera-relative cleanup
- Card height 420px (StarterSelect) / 400px (UpgradeCard) — fits 1080px landscape height with ship, title, and buttons
- Font sizes reduced ~20-30% across menu/UI scenes for landscape viewport readability
- setScrollFactor(0) required on ALL standalone Phaser objects at depth >= 99 (containers propagate to children)
- FURY MODE text positions use GAME.HEIGHT fractions, not hardcoded pixel values
- VirtualJoystick at 15% width / 70% height — Survivor.io left-third thumb zone for landscape mobile
- Tap-to-move disabled on mobile when joystick active — prevents conflicting input paths
- Joystick uses analog force normalization (not 8-dir snapping) for smooth proportional movement
- Enemy spawn ring uses camera.worldView — adapts to zoom, works at any player position
- Out-of-bounds cleanup: 600px padding beyond camera.worldView (not fixed GAME bounds)
- showFloatingText is world-space; HUD overlays use setScrollFactor(0) on scene.add.text directly
- Bullet cleanup: camera.worldView + 200px padding (all weapon types, enemy bullets, player bullets)
- XP orb cleanup: camera.worldView + 300px padding (orbs drift slowly, need extra margin)
- GroundDropManager spawn clamping removed — drops spawn at exact enemy death positions in world space
- EventHorizon vortex follows player (100px above) — player-relative weapon, not screen-center
- TotemManager uses single Graphics object batch-draw (no per-totem GameObjects) — GPU efficient, matches XPManager pattern
- Totem Graphics layers: gfx at depth 5 (bodies), progressGfx at depth 15 (progress bars above enemies, below HUD)
- Totem spawn surge only affects regular interval spawn path (not crescendo or minAlive enforcement)
- weapon_upgrade and new_weapon rewards both call triggerWeaponOnlySelection() — pool filtering handled by UpgradeManager
- Headless smoke tests require Object.defineProperty locks on WaveManager.state, cutscenePlaying, upgradePaused to prevent game systems from overriding test state
- Player teleportation in tests needs body.reset() + tweens.killTweensOf() — fly-in tween and physics body velocity both override direct position assignment
- [Phase 21-minimap]: MinimapManager depth 95: above game objects and HP bars, below HUD text -- 16:9 aspect (160x90) matches WORLD for distortion-free mapping
- [Phase 22-boss]: Boss spawn uses 400px offset beyond camera.worldView edge, clamped to WORLD bounds -- camera zooms 0.85x on spawn, 1.0x on death
- [Phase 22-boss]: Camera zoom resets in both create() and shutdown() for belt-and-suspenders safety against stale state
- [Phase 22-boss]: Boss homeYOffset pattern: store Y offset from camera top, compute wv.y + homeYOffset each frame (never cache at spawn time)
- [Phase 22-boss]: Telegraph graphics use world-space (no setScrollFactor(0)) when referencing boss sprite.y; screen-space overlays use cam.width/height
- [Phase 22-boss]: All boss bullet cleanup uses camera.worldView + 300px padding (consistent with Phase 18 enemy bullet cleanup)
- [Phase 22-boss]: Boss defeat handlers trigger BossManager._zoomRestore() and ._logBossDefeat() for camera zoom restore and debug logging
- [Phase 22-boss]: Smoke test uses boss_02 (AreaBoss) for headless testing -- simpler init than FiggyKunBoss or AAXBoss
- [Phase 22-boss]: Camera zoom headless test uses < 0.95 threshold (not exact 0.85) due to Phaser tween timing in headless Puppeteer

### Pending Todos

None

### Blockers/Concerns

- rexrainbow 1.80.x + Phaser 3.90 runtime compatibility is MEDIUM confidence — smoke-test VirtualJoystick immediately after npm install before any other work
- Portrait constants cascade: 305+ references to GAME.WIDTH=1080, GAME.HEIGHT=1920 throughout codebase — fix incrementally per subsystem, not all at once
- setScrollFactor(0) audit: every HUD/UI element needs this after center-lock camera enabled — missing it makes elements invisible at world center
- TileSprite parallax: use setScrollFactor(0) + manual tilePositionX/Y update, NOT setScrollFactor(0.05) — see Phaser issue #6128
- Procedural 512x512 POT canvas textures for parallax starfield — tex.refresh() mandatory for WebGL upload
- ParallaxBackground depths: far=-4, mid=-3, near=-2 — all behind game objects at 0+

## Session Continuity

Last session: 2026-03-28
Stopped at: Completed 22-03-PLAN.md (Boss world-space smoke tests - Phase 22 COMPLETE)
Resume file: None
