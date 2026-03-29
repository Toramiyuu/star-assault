# Star Assault

## What This Is

A Vampire Survivors-style space shooter with auto-firing weapons, built with Phaser 3. The player fights waves of enemies, collects XP orbs to level up, chooses from a 40-weapon pool (auto-fire, 5 slots, 5 levels), and battles redesigned bosses. Currently portrait (1080x1920), migrating to 16:9 landscape with open world map and center-lock camera.

## Core Value

The game must feel polished and satisfying to play — clear visual feedback on every action, intuitive HUD that communicates game state at a glance, and power-ups/drops that are instantly recognizable without reading text.

## Previous Milestone: v2.0 — Phaser 3 Migration & Architecture Overhaul (SHIPPED)

Phases 14-22 complete. Phaser 3.90, 1920x1080 landscape, open world (19200x10800), camera follow, world-space spawning, parallax background, totems, minimap, boss world-space, diagnostic logger.

## Previous Milestone: v2.1 — Phase B: Visual Polish & Game Feel (SHIPPED)

Phases 23-30 complete. Additive blending, preFX glow, rexrainbow shaders, particles, screen shake, hitstop, damage numbers, knockback, combo counter, totem UX, fog of war minimap, boss arena, dissolve transitions, 57 FPS verified.

## Current Milestone: v3.0 — Phase C: Innovative Gameplay Systems

**Goal:** Add 10 innovative gameplay systems that differentiate Star Assault from standard VS clones by leveraging the space setting — gravity slingshots, debris crafting, warp rifts, weapon fusion, shield ramming, distress escorts, environmental hazards, beacon networks, blackbox bounties, and time dilation fields.

**Target features:**
- Additive blending on all energy/luminous objects (bullets, particles, pickups, explosions)
- Built-in Phaser 3 FX (preFX/postFX): glow on player/bullets/gems, vignette, bloom on big kills
- Rexrainbow shader plugins: shockwave (boss/totem), player outline, UI drop shadow, dissolve transitions
- Particle effects: enemy death explosions, hit sparks, player thrust, XP collection, bullet trails, totem ambient
- Screen shake scaled to event magnitude + camera flash on boss/levelup/totem
- Hitstop/freeze frames on significant kills
- Damage numbers with scaling and drift
- Enemy knockback on hit
- UI juice: kill combo counter, XP bar animation, health bar damage ghost, screen-edge enemy indicators
- Totem UX overhaul: visible activation radius, progress bar, gradual decay on exit (Megabonk-style)
- Fog of war minimap: only show explored area, totems as "?" until discovered
- Boss arena containment ring with boundary damage (Survivor.io-style)
- Craftpix asset utilization (unused ship sprites, UI elements)
- Weapon power-up visual feedback, death animation with slow-mo, totem activation celebration
- Ambient space effects (drifting nebula, debris at parallax layer)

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

<!-- Current scope: v2.1 — Phase B: Visual Polish & Game Feel -->

- [ ] Additive blending on all energy/luminous objects
- [ ] Phaser 3 preFX/postFX: glow, vignette, bloom
- [ ] Rexrainbow shaders: shockwave, outline, drop shadow, dissolve
- [ ] Particle effects: death explosions, hit sparks, thrust, XP collect, bullet trails, totem ambient
- [ ] Screen shake + camera flash (scaled to event)
- [ ] Hitstop/freeze frames on significant kills
- [ ] Damage numbers with scaling/drift
- [ ] Enemy knockback on hit
- [ ] Kill combo counter + UI juice (XP bar, health ghost, edge indicators)
- [ ] Totem UX overhaul (visible radius, progress bar, gradual decay)
- [ ] Fog of war minimap (explored area only, "?" for undiscovered)
- [ ] Boss arena containment ring with boundary damage
- [ ] Craftpix asset utilization
- [ ] Death animation with slow-mo + totem activation celebration
- [ ] Ambient space effects (nebula, debris)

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
*Last updated: 2026-03-28 after milestone v2.1 initialization*
