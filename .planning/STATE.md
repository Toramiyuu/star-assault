---
gsd_state_version: 1.0
milestone: v3.0
milestone_name: "Phase C: Innovative Gameplay Systems"
status: defining-requirements
last_updated: "2026-03-28"
progress:
  total_phases: 0
  completed_phases: 0
  total_plans: 0
  completed_plans: 0
---

# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-03-28)

**Core value:** The game must feel polished and satisfying — clear visual feedback on every action, intuitive HUD at a glance, instantly recognizable power-ups without reading text
**Current focus:** Defining requirements for v3.0 — Innovative Gameplay Systems

## Current Position

Phase: Not started (defining requirements)
Plan: —
Status: Defining requirements
Last activity: 2026-03-28 — Milestone v3.0 started

Progress: Not started

## Performance Metrics

**Velocity:**
- Total plans completed: 19 (v2.0 milestone)
- Average duration: 7min
- Total execution time: 125min

**By Phase (v2.0):**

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

| 23 | 3/3 | 19min | 6.3min |
| 24 | 3/3 | 18min | 6min |

*Updated after each plan completion*
| Phase 25 P01 | 5min | 2 tasks | 4 files |
| Phase 25 P02 | 4min | 2 tasks | 2 files |
| Phase 25 P03 | 6min | 2 tasks | 6 files |
| Phase 26 P01 | 5min | 2 tasks | 9 files |
| Phase 26 P02 | 2min | 2 tasks | 2 files |
| Phase 27 P01 | 5min | 2 tasks | 6 files |
| Phase 27 P03 | 4min | 2 tasks | 2 files |
| Phase 27 P02 | 7min | 2 tasks | 3 files |
| Phase 28-01 P01 | 4min | 2 tasks | 2 files |
| Phase 28-02 P02 | 6min | 2 tasks | 3 files |
| Phase 29-01 P01 | 7min | 2 tasks | 2 files |
| Phase 29-02 P02 | 5min | 2 tasks | 6 files |
| Phase 30-01 P01 | 4min | 2 tasks | 3 files |
| Phase 30-02 P02 | 4min | 2 tasks | 5 files |
| Phase 30-03 P03 | 17min | 2 tasks | 4 files |

## Accumulated Context

### Decisions

Recent decisions affecting current work:
- Phaser 4 -> Phaser 3: v4 RC removed preFX/postFX, broke rexrainbow ecosystem; Phase B requires heavy FX usage
- Phase A/B split: v2.0 (migration+architecture) shipped, v2.1 (visual polish+FX) starts now
- Pin exact Phaser versions (3.90.0, 1.80.19) for stability
- ART requirements distributed to consuming phases (particle textures with particles, totem art with totem UX, Craftpix with final polish)
- Ambient space effects (ART-04) grouped with UI Polish — both are atmosphere/polish layer
- Boss arena and minimap overhaul combined — both are spatial/world-level features
- Phase 26 (Game Feel) depends on both Phase 24 (shaders) AND Phase 25 (particles) — shake/flash/hitstop integrate with both
- preFX glow pattern: addGlow() + tween outerStrength with yoyo for breathing; guard with if (sprite.preFX) for WebGL safety; store fx ref on game object
- Weapon glowColor in WEAPON_CONFIGS auto-resolved in WeaponManager.spawnBullet() — weapons don't need to explicitly pass it
- Recycled bullets: preFX.clear() before re-applying glow to prevent shader stacking (critical for 180 pooled bullets)
- Enemy bullet glow: shared applyEnemyBulletGlow() helper in CombatUtils.js — 0xff2200 red/orange, 11 call sites across 6 files
- CameraFXManager pattern: centralized postFX manager (vignette, bloom, health tint) accessed via scene.cameraFX
- Camera effects use Phaser built-in postFX (addVignette/addBloom/addColorMatrix), not rexrainbow — rexrainbow reserved for sprite-level effects
- All 4 rexrainbow pipeline plugins (shockwave, outline, drop-shadow, dissolve) validated at build time on Phaser 3.90
- [Phase 24]: Shockwave uses waveRadius tween (0 to viewport max) over 600ms with Sine.easeOut
- [Phase 24]: Player outline via rexOutlinePipeline — applied once at createPlayer(), persists automatically
- [Phase 24-03]: DOM HUD elements use CSS text-shadow (not rexDropShadowPipeline) because HUD is HTML-based
- [Phase 24-03]: SceneTransitionManager.dissolveToScene() is the standard utility for all gameplay scene transitions (800ms dissolve)
- [Phase 25]: Canvas-based texture generation for particle placeholders — radial gradients for smooth alpha falloff
- [Phase 25]: ParticleManager: soft degradation for continuous emitters (reduced frequency) vs hard block for burst emitters when budget capped
- [Phase 25]: Thrust trail uses position-delta speed detection (not physics velocity) — works for keyboard, touch, and joystick input
- [Phase 25]: Hit spark particles share existing 120ms throttle gate in flashEnemy() — avoids visual spam without extra bookkeeping
- [Phase 25]: Bullet trails: maxParticles: 8 cap per emitter (50 bullets x 8 = 400 max trail particles within 3000 budget)
- [Phase 25]: Totem ambient particles start at placement (not lazily) for immediate visual presence; destroyed on DORMANT transition
- [Phase 26]: hitStop uses scene.time.delayedCall (not setTimeout) for Phaser time-scale compatibility
- [Phase 26]: Boss attack-specific shakes left as raw camera.shake() — intentional per-attack tuning, not centralized
- [Phase 26]: CameraFXManager static presets pattern: all FX call sites use CameraFXManager.SHAKE/FLASH/HITSTOP constants
- [Phase 26]: Velocity impulse knockback: damage * 0.8 base force, 0.2x for heavy/boss, capped at 300; enemy AI overcomes on next tick
- [Phase 26]: Damage numbers FEEL-04: 600ms fade, 40px rise, random x drift, spawnHitStaggered() for AOE with 35ms per-index delay
- [Phase 27]: ComboCounter uses Phaser.Text (not DOM) — game-world feedback respects camera scroll and depth sorting
- [Phase 27]: XP bar 200ms smooth fill already handled by CSS transition — no JS tween needed
- [Phase 27]: Level-up particles use lightweight Phaser Graphics circles with ADD blend (not ParticleManager) to avoid budget impact
- [Phase 27]: CSS animation class pattern: add class, animationend listener removes class — prevents stale animation state
- [Phase 27]: Ambient Image sprites use setScrollFactor(PARALLAX.FAR/MID) — works fine unlike TileSprites (Phaser #6128)
- [Phase 27]: 17 total ambient sprites (5 nebulae + 12 debris) under 20-sprite performance budget; additive blend for nebulae
- [Phase 27]: Ghost bar drawn BEFORE current HP fill — red trail shows behind green bar
- [Phase 27]: EdgeIndicatorManager: single Graphics redraw per frame, 8 max arrows, 1.5x viewport range
- [Phase 28]: Decay uses _decaying flag on ACTIVATING state instead of new enum value -- simpler, progress bar already renders during ACTIVATING
- [Phase 28]: Radius circle drawn before glow circles on same Graphics object for correct layering
- [Phase 28]: Canvas-generated 64x64 obelisk shape with layered geometry for totem sprites; idle animation via Phaser tween staggered by pulsePhase
- [Phase 28]: Scale-bounce reward text popup (0->1.3->1.0->hold->fadeUp) replaces small showFloatingText; particle burst uses 20 particles in reward color
- [Phase 29]: Fog of war uses 400px grid cells (48x27=1296 cells Uint8Array) — balances precision vs iteration cost; squared distance for totem discovery (no sqrt)
- [Phase 29]: Totem discovery uses lazy Phaser.Text pool for "?" markers — only allocated when totems are in explored-but-undiscovered state
- [Phase 29]: BossArenaManager: world-space Graphics ring (no setScrollFactor), centered on player at spawn, dissolve before zoom restore for simultaneous visual collapse
- [Phase 29]: Arena containment: 900px radius at 0.85x zoom = ring edges near viewport edges; 15 DPS boundary damage with 500ms cooldown; single spawnBoss() activation covers all boss types
- [Phase 30]: Slow-mo pattern: scene.time.timeScale=0.3 + physics.world.timeScale=1/0.3; 150ms delay before slow-mo to let hitStop complete at normal speed
- [Phase 30]: Camera fadeOut + camerafadeoutcomplete event for staged death→Results transition (replaces hardcoded 2s delay)
- [Phase 30]: Weapon _enhancedUntil timestamp pattern: zero per-frame cost, simple expiry check in spawnBullet()
- [Phase 30]: Only bootstrap scenes (Boot->Preload, Preload->Menu) keep raw scene.start — all player-facing transitions use dissolveToScene
- [Phase 30]: Enemy ships 05/06 split one per type (05=formation_leader, 06=bomber) for balanced 3-variant visual variety
- [Phase 30]: No particle optimizations needed: 57 FPS with 170 enemies, well above 55 target
- [Phase 30]: DebugLogger.instance?.log() pattern: always use optional chaining for safe singleton access (CameraFXManager fixed)
- [Phase 30]: Phaser 3.90 emitter.setAngle() replaces non-existent setParticleAngle() for particle emission angle

### Pending Todos

None

### Blockers/Concerns

- ~rexrainbow shader plugins validated on Phaser 3.90 (resolved in 24-01)~
- Particle performance budget (PART-08) is a cross-cutting concern — cap at 3000 must be enforced across all particle emitters from Phase 25 onward
- Ludo-generated art (ART-01, ART-02) requires explicit user trigger ("call Ludo now") — cannot be automated
- preFX/postFX availability: must confirm preFX.addGlow() works on sprites, Graphics objects, and containers in Phaser 3.90

## Session Continuity

Last session: 2026-03-28
Stopped at: Completed 30-03-PLAN.md — v2.1 milestone complete
Resume file: None
