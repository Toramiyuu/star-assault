---
gsd_state_version: 1.0
milestone: v2.0
milestone_name: "Phaser 3 Migration & Architecture Overhaul"
status: executing
last_updated: "2026-03-28"
progress:
  total_phases: 9
  completed_phases: 0
  total_plans: 3
  completed_plans: 6
---

# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-03-28)

**Core value:** The game must feel polished and satisfying — clear visual feedback on every action, intuitive HUD at a glance, instantly recognizable power-ups without reading text
**Current focus:** Phase 17 — Parallax Starfield Background

## Current Position

Phase: 17 of 22 (Parallax Starfield Background)
Plan: 1 of 1 (Phase 17 complete)
Status: Phase 17 Complete
Last activity: 2026-03-28 — Completed 17-01-PLAN.md (3-layer parallax starfield background)

Progress: [███████░░░] 77% (7/9 plans completed)

## Performance Metrics

**Velocity:**
- Total plans completed: 7 (v2.0 milestone)
- Average duration: 6min
- Total execution time: 41min

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| 14 | 2/2 | 11min | 5.5min |
| 15 | 2/2 | 12min | 6min |
| 16 | 3/3 | 20min | 6.7min |
| 17 | 1/1 | 5min | 5min |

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
- Bullet cleanup bounds (GAME vs WORLD) deferred to Phase 18 — enemy bullets at world center would be instantly recycled with current GAME bounds
- Card height 420px (StarterSelect) / 400px (UpgradeCard) — fits 1080px landscape height with ship, title, and buttons
- Font sizes reduced ~20-30% across menu/UI scenes for landscape viewport readability
- setScrollFactor(0) required on ALL standalone Phaser objects at depth >= 99 (containers propagate to children)
- FURY MODE text positions use GAME.HEIGHT fractions, not hardcoded pixel values
- VirtualJoystick at 15% width / 70% height — Survivor.io left-third thumb zone for landscape mobile
- Tap-to-move disabled on mobile when joystick active — prevents conflicting input paths
- Joystick uses analog force normalization (not 8-dir snapping) for smooth proportional movement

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
Stopped at: Completed 17-01-PLAN.md (3-layer parallax starfield background) — Phase 17 complete
Resume file: None
