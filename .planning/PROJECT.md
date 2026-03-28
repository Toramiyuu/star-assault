# Star Assault

## What This Is

A Vampire Survivors-style space shooter with auto-firing weapons, built with Phaser 3. The player fights waves of enemies, collects XP orbs to level up, chooses from a 40-weapon pool (auto-fire, 5 slots, 5 levels), and battles redesigned bosses. Currently portrait (1080x1920), migrating to 16:9 landscape with open world map and center-lock camera.

## Core Value

The game must feel polished and satisfying to play — clear visual feedback on every action, intuitive HUD that communicates game state at a glance, and power-ups/drops that are instantly recognizable without reading text.

## Current Milestone: v2.0 — Phaser 3 Migration & Architecture Overhaul

**Goal:** Migrate from Phaser 4 RC to stable Phaser 3.86+, convert from portrait to 16:9 landscape, implement open world map with center-lock camera, add diagnostic logging for Claude Code self-diagnosis, and clean up the boss system for the new architecture.

**Target features:**
- Phaser 4 → Phaser 3 migration (preFX/postFX + rexrainbow plugin ecosystem)
- 16:9 landscape orientation (1920x1080 base, orientation lock, UI redesign)
- Open world map (19200x10800) with center-lock camera and world-space spawning
- Parallax starfield background (3-layer, procedurally generated)
- Megabonk-style totem/station risk-reward power-up system
- Minimap showing player, totems, bosses, world bounds
- Diagnostic logging system (debug.log + game-metrics.json for machine-readable diagnostics)
- Boss system cleanup (world-space spawning, camera zoom, warning indicators)

## Requirements

### Validated

<!-- Shipped and confirmed valuable. Inferred from existing codebase. -->

- ✓ Core gameplay loop: player movement, shooting, enemy waves, scoring — existing
- ✓ Roguelite upgrade system: 40 upgrades, synergies, weighted draw, card UI — existing
- ✓ Boss fight system: AAX boss with phases, horn mode, death animation — existing
- ✓ Wave management: 13 wave configs + infinite escalation, 5 enemy types — existing
- ✓ XP orb collection and level-up trigger — existing
- ✓ Ground drops: 6 types with bomb drama sequence — existing
- ✓ Halo-style shield/health system with auto-recharge — existing
- ✓ Procedural music engine: 3 phases (cruise/combat/boss) — existing
- ✓ Background zone system: 6 zones with crossfade transitions — existing
- ✓ Weekly seeded arena system with leaderboards — existing
- ✓ Kill streak system with fire rate bonus — existing
- ✓ Elite enemy system: 8% chance, golden tint, boosted stats — existing
- ✓ Dev tools: god mode, boss skip, wave skip, XP inject — existing

### Active

<!-- Current scope: v2.0 — Phaser 3 Migration & Architecture Overhaul -->

- [ ] Phaser 4 RC → Phaser 3.86+ migration (all source files audited, game runs)
- [ ] rexrainbow plugin ecosystem installed and available (phaser3-rex-plugins)
- [ ] 16:9 landscape mode (1920x1080 base) with orientation lock for mobile
- [ ] All UI elements redesigned for landscape layout (percentage-based positioning)
- [ ] Open world map (19200x10800) with physics world bounds
- [ ] Center-lock camera with smooth lerp follow (player always at screen center)
- [ ] Enemy spawning converted to world-space (ring outside camera viewport)
- [ ] 3-layer parallax starfield (procedurally generated, different scroll factors)
- [ ] Megabonk-style totems (8-12 per map, risk/reward activation, upgrade rewards)
- [ ] Minimap (player position, totem locations, boss indicator, world bounds)
- [ ] Diagnostic logging system (DebugLogger singleton, debug.log output)
- [ ] Game metrics JSON (session summary on death/quit/crash)
- [ ] Performance monitor (FPS tracking, entity counts, auto-warn on drops)
- [ ] Boss system adapted for open world (world-space spawn, camera zoom, warning indicators)
- [ ] Mobile touch input adapted for landscape (left-third movement zone, virtual joystick)

### Out of Scope

- Multiplayer / co-op — complexity too high, single-player focus
- IAP / monetization — gameplay-first, no paywall
- Backend services — all local, seeded RNG for determinism
- Native mobile build — browser-based, responsive scaling via Phaser

## Context

- **Tech:** Migrating from Phaser 4.0.0-rc.6 → Phaser 3.86+ (ES modules), Vite 7.3.1, pure JavaScript, Web Audio API for procedural SFX/music
- **Why Phaser 3:** v4 RC removed preFX/postFX system, broke all rexrainbow plugins (shockwave, outline, drop-shadow, dissolve, CRT, 15+ shader effects). rexrainbow ecosystem not ported to v4. Phase B requires heavy FX usage. Phaser 3.86+ is actively maintained and stable.
- **Target:** Mobile + desktop browsers in 16:9 landscape, WebGL with Canvas fallback
- **Playtesting approach:** User tests on `localhost:5181/?dev=1`, provides verbal feedback, iterate
- **Reference games:** Survivor.io (UX/weapon systems), Vampire Survivors (open world/center-lock camera), Megabonk (totem risk/reward system)
- **Phase A spec:** `phase-a-prompt.md` — migration, architecture, foundation
- **Phase B spec:** `phase-b-prompt.md` — visual polish, effects, game feel (separate milestone v2.1)
- **Pattern:** GameScene is central hub with ~12 manager/system objects, config-driven design, seeded RNG throughout
- **Assets:** Mix of loaded sprites and procedurally drawn graphics (XP orbs, drop icons, HUD elements)

## Constraints

- **Tech stack**: Phaser 3.86+ + Vite + vanilla JS + phaser3-rex-plugins — no framework changes
- **Resolution**: 1920x1080 landscape (16:9), must look good on mobile and desktop
- **No test framework**: Verification is manual playtesting via `?dev=1`
- **No external assets CDN**: All assets bundled locally
- **Performance**: Must run 60fps on mobile browsers with dozens of enemies + projectiles on screen
- **Procedural audio**: All SFX are Web Audio oscillators/noise — no audio file dependencies for new sounds

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| XP orbs use Graphics API (not sprites) | Avoids physics group overhead, custom glow rendering | ✓ Good |
| Shield default 1 (was 3) | Player was never dying, no tension | ✓ Good |
| XP thresholds 50/90/140/200 | Was leveling every 3 seconds, too fast | ✓ Good |
| Enemy scales reduced ~20% | Better visual clarity on mobile | ✓ Good |
| Survivor.io as UX reference | User explicitly requested this benchmark | — Pending |
| Orange XP orbs (not green) | Green blends with nebula zone backgrounds | — Pending |
| Icons for ground drops (not text) | Text too small to read on mobile | — Pending |
| Phaser 4 → Phaser 3 downgrade | v4 RC broke preFX/postFX + all rexrainbow plugins; Phase B requires heavy FX | — Pending |
| Portrait → 16:9 landscape | VS-style open world needs landscape; matches reference games | — Pending |
| Open world (19200x10800) + center-lock | VS-style exploration with totems; fixed screen too limiting | — Pending |
| Diagnostic logging for Claude Code | Machine-readable debug.log + game-metrics.json so Claude can self-diagnose | — Pending |
| Phase A/B split into v2.0/v2.1 | Sequential milestones with verification between them | — Pending |

---
*Last updated: 2026-03-28 after milestone v2.0 initialization*
