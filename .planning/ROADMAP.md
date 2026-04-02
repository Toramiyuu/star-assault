# Roadmap: Star Assault

## Milestones

- ✅ **v1.0 UX Overhaul** - Phases 1-13 (shipped 2026-03-28)
- ✅ **v2.0 Phaser 3 Migration & Architecture Overhaul** - Phases 14-22 (shipped 2026-03-28)
- ✅ **v2.1 Visual Polish & Game Feel** - Phases 23-30 (shipped 2026-03-28)
- 🚧 **v3.0 Phase C: Innovative Gameplay Systems** - Phases 31-40 (in progress)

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

<details>
<summary>✅ v2.0 Phaser 3 Migration & Architecture Overhaul (Phases 14-22) - SHIPPED 2026-03-28</summary>

**Milestone Goal:** Migrate from Phaser 4 RC to stable Phaser 3.90+, convert from portrait to 16:9 landscape, implement open world map with center-lock camera, add diagnostic logging for Claude Code self-diagnosis, and clean up the boss system for the new architecture.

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

</details>

---

<details>
<summary>✅ v2.1 Visual Polish & Game Feel (Phases 23-30) - SHIPPED 2026-03-28</summary>

**Milestone Goal:** Transform the game from "functionally correct" to "feels amazing to play" — every kill, hit, death, and interaction has satisfying visual and tactile feedback matching Survivor.io / Vampire Survivors quality.

### Phase 23: Additive Blending + Glow Foundation
**Goal**: All energy/luminous objects in the game (projectiles, particles, pickups, explosions) use additive blending, and the player, bullets, and XP gems have visible preFX glow effects that make them pop against the dark space background
**Depends on**: Phase 22 (v2.0 complete)
**Requirements**: VFX-01, VFX-02, VFX-03, VFX-04, VFX-05
**Success Criteria** (what must be TRUE):
  1. All projectiles, energy pickups, and explosions render with additive blending — overlapping bullets create visible light accumulation, while player ship, enemies, UI, and background remain normal blend
  2. The player ship has a subtle blue glow visible against the starfield; taking damage triggers a red flash for 300ms; invulnerability shows a distinct shine effect
  3. Each of the 9 weapon types fires bullets with a distinct glow color — a player can visually distinguish weapon types by bullet color alone
  4. XP gems and pickups pulse with glow intensity over time — they are visually magnetic and eye-catching, not flat static sprites
**Plans:** 3/3 plans complete
Plans:
- [x] 23-01-PLAN.md — Additive blending on explosions + XP/pickup pulsing glow (VFX-01, VFX-05)
- [x] 23-02-PLAN.md — Player ship glow + weapon-distinct bullet colors (VFX-02, VFX-03)
- [x] 23-03-PLAN.md — Enemy bullet danger glow + visual verification (VFX-04)

### Phase 24: Shaders + Camera Effects
**Goal**: Rexrainbow shader plugins add cinematic punch (shockwave, player outline, HUD shadows, scene transitions) and the camera provides constant atmospheric vignette plus dramatic bloom on high-impact events
**Depends on**: Phase 23
**Requirements**: VFX-06, VFX-07, VFX-08, VFX-09, VFX-10, VFX-11
**Success Criteria** (what must be TRUE):
  1. A subtle camera vignette is always visible during gameplay; when player HP drops below 25%, the vignette intensifies with a red tint — the player feels increasing danger without reading numbers
  2. Boss death and large group kills trigger a brief bright bloom effect (250ms) — the screen flashes with energy on significant kills
  3. Boss death and totem activation produce a visible expanding shockwave ring (600ms) via rexrainbow shader — a dramatic punctuation mark on major events
  4. The player ship has a persistent 2px cyan outline that keeps it readable even in heavy particle/explosion chaos
  5. Scene transitions between menu and game use a dissolve effect (800ms) instead of hard cuts — the game feels cohesive between screens
**Plans:** 3/3 plans complete
Plans:
- [x] 24-01-PLAN.md — Rex plugin registration + camera vignette/bloom (VFX-06, VFX-07)
- [x] 24-02-PLAN.md — Shockwave on boss/totem + player outline (VFX-08, VFX-09)
- [x] 24-03-PLAN.md — HUD drop shadows + dissolve scene transitions (VFX-10, VFX-11)

### Phase 25: Particle System
**Goal**: Every combat interaction and world object has appropriate particle feedback — enemies explode on death, bullets spark on impact, the player trails thrust particles, XP collection implodes, weapons leave trails, totems drift ambient particles, and boss warnings pulse expanding rings — all within a managed performance budget
**Depends on**: Phase 23
**Requirements**: PART-01, PART-02, PART-03, PART-04, PART-05, PART-06, PART-07, PART-08, ART-02
**Success Criteria** (what must be TRUE):
  1. Every enemy death produces a visible color-matched particle burst (8-15 particles, 300-500ms) — no enemy silently disappears; the player sees and feels every kill
  2. Bullet impacts produce fast tiny sparks (3-5 particles, 80-120ms) and weapons leave color-matched trails — combat has constant visual sizzle
  3. The player ship emits a continuous thrust trail that scales with movement speed — standing still shows minimal particles, moving shows a visible blue-to-white plume
  4. Totems emit slow drifting ambient particles visible from a distance, and boss spawn warnings show 3-4 expanding red particle rings over 2 seconds
  5. DebugLogger warns at 1000 active particles, alerts at 2000, and hard-caps at 3000 — particle effects degrade gracefully under load instead of crashing
**Plans:** 3/3 plans complete
Plans:
- [x] 25-01-PLAN.md — ParticleManager foundation + placeholder textures + performance budget (PART-08, ART-02)
- [x] 25-02-PLAN.md — Combat particles: death bursts, hit sparks, thrust trail (PART-01, PART-02, PART-03)
- [x] 25-03-PLAN.md — World particles: XP collection, bullet trails, totem ambient, boss warning rings (PART-04, PART-05, PART-06, PART-07)

### Phase 26: Game Feel
**Goal**: Every hit, kill, and major event produces satisfying screen shake, camera flash, and hitstop proportional to its magnitude — plus floating damage numbers and enemy knockback that make combat feel weighty and responsive
**Depends on**: Phase 24, Phase 25
**Requirements**: FEEL-01, FEEL-02, FEEL-03, FEEL-04, FEEL-05, FEEL-06
**Success Criteria** (what must be TRUE):
  1. Screen shake intensity scales with event magnitude — a single bullet hit produces barely perceptible shake, while a boss death produces dramatic shake that the player viscerally feels; shake values are tunable per event type
  2. Boss death (white 200ms), level-up (blue 150ms), and totem activation (green 150ms) each produce a distinct colored camera flash — the player knows what happened by flash color alone
  3. Boss kills, multi-kills (5+), player lethal damage, and totem activation trigger brief hitstop (50-120ms) — time freezes momentarily on impactful events, creating a "punch" sensation
  4. Damage numbers appear at hit positions with font size proportional to damage, yellow for crits (1.3x), tweening up 40px and fading over 600ms — the player sees exactly how much damage each hit deals
  5. Enemies visibly recoil on taking damage with velocity proportional to hit damage; heavy/boss enemies show reduced knockback (0.2x) — hits feel like they have physical impact
**Plans:** 2/2 plans complete
Plans:
- [x] 26-01-PLAN.md — CameraFXManager extensions: shake, flash, hitstop + combat/progression wiring (FEEL-01, FEEL-02, FEEL-03, FEEL-06)
- [x] 26-02-PLAN.md — Damage number refinement + velocity-based enemy knockback (FEEL-04, FEEL-05)

### Phase 27: UI Polish + Ambient Atmosphere
**Goal**: The HUD communicates game state through animation and juice — kill streaks show an escalating combo counter, the XP bar tweens smoothly, the health bar reveals damage with a ghost trail, off-screen enemies are tracked with edge indicators — and the world feels alive with drifting ambient space effects
**Depends on**: Phase 26
**Requirements**: UIPOL-01, UIPOL-02, UIPOL-03, UIPOL-04, ART-04
**Success Criteria** (what must be TRUE):
  1. Killing enemies within 1 second of each other builds a visible combo counter (x2, x3, etc.) that escalates in color from white to red at x20+ and scale-bounces on each increment — the player is motivated to maintain streaks
  2. The XP bar fills with a smooth 200ms tween (not instant jumps); level-up triggers a flash, scale-bounce, and particle burst on the XP bar — leveling up feels like an event
  3. The health bar shows a red ghost trail behind damage that fades over 500ms; below 25% HP, the health bar pulses and ties into the camera vignette — the player feels increasing urgency as health drops
  4. Red arrows at screen edges point toward the nearest 5-8 off-screen enemies; boss indicators are larger and gold/purple — the player always knows where threats are coming from
  5. Drifting semi-transparent nebula sprites float at the far parallax layer and small debris particles float at the mid layer — the space environment feels alive and atmospheric even when no enemies are present
**Plans:** 3/3 plans complete
Plans:
- [x] 27-01-PLAN.md — Kill combo counter + XP bar animation (UIPOL-01, UIPOL-02)
- [x] 27-02-PLAN.md — Health bar ghost + screen-edge indicators (UIPOL-03, UIPOL-04)
- [x] 27-03-PLAN.md — Ambient space nebula and debris (ART-04)

### Phase 28: Totem UX Overhaul
**Goal**: Totems communicate their state and activation mechanics through clear visual language — a visible radius circle, progress bar, gradual decay on exit, quality art sprites, and a celebratory multi-effect activation sequence
**Depends on**: Phase 26
**Requirements**: TOTEM-10, TOTEM-11, TOTEM-12, TOTEM-13, TOTEM-14, ART-01
**Success Criteria** (what must be TRUE):
  1. Each totem displays a semi-transparent 200px radius circle on the ground — the player can see exactly when they will enter/exit activation range without guessing
  2. A progress bar above the totem fills over 9 seconds during activation — the player knows exactly how close they are to completing the capture
  3. Leaving totem range starts gradual decay (not instant reset) — the player has a brief grace period to return, creating Megabonk-style tension about whether to flee or stay
  4. Totems use Ludo-generated sprite art with idle animations instead of procedural Graphics API circles — they look like real game objects, not programmer art
  5. Completing a totem activation triggers a combined celebration: hitstop + shockwave + camera flash + particle burst + reward text popup — the payoff feels proportional to the risk the player took
**Plans:** 2/2 plans complete
Plans:
- [x] 28-01-PLAN.md — Activation radius circle + progress bar + gradual decay (TOTEM-10, TOTEM-11, TOTEM-12)
- [x] 28-02-PLAN.md — Canvas totem art + activation celebration (TOTEM-13, ART-01, TOTEM-14)

### Phase 29: Minimap Overhaul + Boss Arena
**Goal**: The minimap rewards exploration with fog of war that reveals as the player moves, and boss encounters create a visible containment arena that traps the player in a Survivor.io-style fight-or-die boundary
**Depends on**: Phase 28
**Requirements**: MAP-10, MAP-11, MAP-12, ARENA-01, ARENA-02, ARENA-03, ARENA-04, ARENA-05
**Success Criteria** (what must be TRUE):
  1. The minimap starts mostly dark; explored areas remain visible as the player moves — returning to the minimap shows a clear record of where the player has been
  2. Undiscovered totems appear as "?" markers on the minimap; approaching within range reveals the actual totem icon — exploration has a discovery element
  3. XP drops and loot left behind show as indicators on the minimap — the player can navigate back to uncollected rewards
  4. When a boss spawns, a visible containment boundary ring forms around the combat area; the boundary appears as an energy wall or mine line that the player can see
  5. Touching the boss arena boundary damages the player — fleeing is punished, and the arena dissolves when the boss dies, freeing the player
**Plans:** 2/2 plans complete
Plans:
- [x] 29-01-PLAN.md — Minimap fog of war + totem discovery markers + loot indicators (MAP-10, MAP-11, MAP-12)
- [x] 29-02-PLAN.md — Boss arena containment ring with energy wall visuals and boundary damage (ARENA-01, ARENA-02, ARENA-03, ARENA-04, ARENA-05)

### Phase 30: Final Polish + Performance
**Goal**: The remaining visual polish items tie the whole experience together — weapon upgrades feel powerful, death is dramatic, scene transitions are smooth, enemy variety uses existing Craftpix assets, and the game runs at 55+ FPS with 100+ enemies verified by metrics
**Depends on**: Phase 29
**Requirements**: POLISH-01, POLISH-02, POLISH-03, POLISH-04, ART-03
**Success Criteria** (what must be TRUE):
  1. Leveling up a weapon triggers a visible glow pulse on the weapon icon and 2 seconds of enhanced shot visuals — the player sees and feels the power increase immediately
  2. Player death triggers a dramatic sequence: 120ms hitstop, large explosion, heavy screen shake, 1-second slow-mo at 0.3x, shockwave, and fade to black — dying feels cinematic, not abrupt
  3. Scene transitions between menu, game, and results use dissolve effects (800ms) — no hard cuts anywhere in the game flow
  4. Multiple distinct enemy ship sprites from the Craftpix asset pack appear in-game — enemies have visual variety instead of all looking the same
  5. game-metrics.json shows 55+ average FPS with 100+ enemies on screen — performance is verified by data, not assumption
**Plans:** 3/3 plans complete
Plans:
- [x] 30-01-PLAN.md — Weapon power-up feedback + cinematic death animation (POLISH-01, POLISH-02)
- [x] 30-02-PLAN.md — Scene dissolve transitions + Craftpix enemy variety (POLISH-03, ART-03)
- [x] 30-03-PLAN.md — Performance audit and optimization (POLISH-04)

</details>

---

## v3.0 Phase C: Innovative Gameplay Systems

**Milestone Goal:** Add 10 innovative gameplay systems that differentiate Star Assault from standard VS clones by leveraging the space setting. Each system introduces a new mechanic that interacts with existing systems and with other Phase C systems, creating emergent gameplay depth. Source of truth: `phase-c-prompt.md`.

**Cross-cutting:** PERF-01 (diagnostic logging), PERF-02 (50+ FPS), PERF-03 (entity budgets) apply to every phase. Each phase must log new system events to DebugLogger, verify FPS stays above 50 after implementation, and enforce relevant entity caps.

### Phase Overview

- [x] **Phase 31: Environmental Hazards** - Solar flares, asteroid storms, EMP pulses, and black holes make space itself a threat to player and enemies alike (completed 2026-03-29)
- [x] **Phase 32: Gravitational Slingshot** - Permanent gravity wells across the map let players curve around asteroids for speed boosts, invulnerability, and damage multipliers (completed 2026-03-29)
- [x] **Phase 33: Ship Debris Crafting** - Enemy kills drop typed debris fragments that auto-assemble into orbiting drone companions (completed 2026-03-29)
- [x] **Phase 34: Shield Surfing** - Shield weapon upgrade path turns movement into offense with a ram-through-enemies playstyle (completed 2026-03-29)
- [x] **Phase 35: Distress Signal / Escorts** - Timed rescue events add permanent NPC companion ships to the player fleet (completed 2026-03-29)
- [x] **Phase 36: Beacon Network** - Player-placed beacons create safe zones and connected territories with passive benefits
 (completed 2026-03-29)
- [x] **Phase 37: Warp Rift Zones** - Portals teleport the player into pocket dimension arenas with elite enemies and premium rewards (completed 2026-03-29)
- [x] **Phase 38: Blackbox Bounty** - Boss/elite drops create a risk/reward delivery system with powerful scan station rewards (completed 2026-03-29)
- [x] **Phase 39: Weapon Fusion** - Max-level weapon pairs merge into procedurally generated hybrid weapons with blended properties (completed 2026-03-29)
- [x] **Phase 40: Time Dilation** - Totem subtype creates a localized slow-motion bubble that attracts a massive horde (completed 2026-03-29)

## Phase Details

### Phase 31: Environmental Hazards
**Goal**: The space environment itself is an active threat — solar flares sweep the map, asteroids rain down, EMP pulses disable weapons, and black holes pull everything inward — affecting both player and enemies equally and forcing constant repositioning
**Depends on**: Phase 30 (v2.1 complete)
**Requirements**: HAZ-01, HAZ-02, HAZ-03, HAZ-04, HAZ-05, HAZ-06, PERF-01, PERF-02, PERF-03
**Success Criteria** (what must be TRUE):
  1. A solar flare wall sweeps across the entire map with a 5-second directional warning — the player can see it coming and reposition, while enemies caught in its path are visibly destroyed
  2. Asteroid storms spawn 8-15 asteroids over 10 seconds that damage both player and enemies on contact, and destroyed asteroids leave debris fragments on the ground (feeding into the debris crafting system)
  3. An EMP pulse disables all weapons (player and enemy) for 3 seconds with a visible blue static overlay — the player must rely on movement alone during the blackout
  4. A black hole (appearing only after minute 15) pulls all entities within 2000px toward its center for 12 seconds — contact with the center is instant death for anything
  5. Hazard pacing follows the timeline: asteroid storms from minute 3, solar flares from minute 5, EMP from minute 7, black holes from minute 15 — never more than 2 hazards active simultaneously
**Plans:** 2/2 plans complete
Plans:
- [x] 31-01-PLAN.md -- HazardManager foundation + Solar Flare + Asteroid Storm (HAZ-01, HAZ-02, HAZ-05, HAZ-06, PERF-01, PERF-03)
- [x] 31-02-PLAN.md -- EMP Pulse + Black Hole + pacing verification (HAZ-03, HAZ-04, HAZ-05, HAZ-06, PERF-01, PERF-02, PERF-03)

### Phase 32: Gravitational Slingshot
**Goal**: Permanent gravity well objects scattered across the world map give players a high-skill traversal mechanic — fly close for a speed-boosted, invulnerable slingshot around the object, or fly too close and take collision damage
**Depends on**: Phase 31
**Requirements**: GRAV-01, GRAV-02, GRAV-03, GRAV-04, GRAV-05, PERF-01, PERF-02, PERF-03
**Success Criteria** (what must be TRUE):
  1. 8-12 gravity well objects are visible across the world map as permanent features with animated distortion rings and particles being pulled inward — they look like dangerous, attractive celestial objects
  2. Flying within 400px of a gravity well visibly curves the player's trajectory; the 150-250px sweet spot triggers invulnerability and a 3x damage multiplier with an intensified orange/yellow particle trail
  3. Exiting a slingshot launches the player at 2x normal speed in the tangent direction, with speed decaying back to normal over 2 seconds — the momentum feels powerful and earned
  4. Flying within 80px (collision radius) deals damage to the player — the mechanic has clear risk/reward that rewards skillful approach angles
  5. Each successful slingshot is logged to DebugLogger with entry speed, exit speed, damage dealt during, and duration
**Plans:** 2/2 plans complete
Plans:
- [x] 32-01-PLAN.md -- GravityWellManager + placement + visuals + detection zones + minimap (GRAV-01, GRAV-02, GRAV-05, PERF-01, PERF-03)
- [x] 32-02-PLAN.md -- Slingshot mechanic: invuln + 3x damage + particle trail + 2x exit boost + FPS verification (GRAV-03, GRAV-04, PERF-01, PERF-02, PERF-03)

### Phase 33: Ship Debris Crafting
**Goal**: Every enemy kill has a chance to drop a typed debris fragment; collecting enough fragments of the same type auto-assembles a temporary drone companion that orbits the player and fires the defeated enemy's weapon
**Depends on**: Phase 31
**Requirements**: DEBRIS-01, DEBRIS-02, DEBRIS-03, DEBRIS-04, DEBRIS-05, PERF-01, PERF-02, PERF-03
**Success Criteria** (what must be TRUE):
  1. Roughly 30% of enemy deaths spawn a small debris fragment at the death position matching the killed enemy's type — the player sees debris accumulating as they fight
  2. Debris fragments persist in world space for 60 seconds, have a 100px magnet radius for auto-collection, and the player's inventory tracks count per type — the player can see progress toward a drone
  3. Collecting 15 fragments of the same type triggers a visible construction animation (pieces fly together) and spawns an orbiting drone companion that fires the corresponding enemy weapon every 1-2 seconds
  4. Maximum 3 active drones orbit the player at 150px radius (evenly spaced), each lasting 60 seconds with a visible countdown — the player manages drone uptime as a resource
  5. Maximum 200 debris fragments exist in the world at once (oldest despawn first), enforced and logged to DebugLogger — no performance degradation from debris accumulation
**Plans:** 2/2 plans complete
Plans:
- [ ] 33-01-PLAN.md — DebrisManager foundation: spawn from kills + asteroid storms, 60s persist, magnet collection, per-type inventory, 200 cap (DEBRIS-01, DEBRIS-02, DEBRIS-05, PERF-01, PERF-03)
- [ ] 33-02-PLAN.md — DroneManager: assembly animation, orbital mechanics, weapon firing, 60s lifespan, max 3, FPS verification (DEBRIS-03, DEBRIS-04, PERF-01, PERF-02, PERF-03)

### Phase 34: Shield Surfing
**Goal**: The shield weapon gains a 5-level offensive upgrade path that turns high-speed movement into a devastating ram attack — the player can chain through groups of enemies, creating an entirely different playstyle where movement IS the weapon
**Depends on**: Phase 32
**Requirements**: SHIELD-01, SHIELD-02, SHIELD-03, SHIELD-04, SHIELD-05, PERF-01, PERF-02, PERF-03
**Success Criteria** (what must be TRUE):
  1. The shield weapon has 5 distinct upgrade levels visible in gameplay: block (L1), contact damage (L2), increased size + knockback (L3), ram-through at speed (L4), and AoE shockwave on ram impact (L5)
  2. Moving above 80% max speed with shield level 4+ activates ram mode — the shield glows bright, energy builds in front of the ship, and contacting enemies deals 3x damage while the player chains through without stopping (up to 20 enemies per charge)
  3. After ramming through 20 enemies, a 3-second cooldown activates before ram mode can trigger again — the player must manage charge timing
  4. Exiting a gravitational slingshot at 2x speed automatically triggers ram mode if the shield is level 4+ — the two systems combine for devastating slingshot-ram combos
  5. Each ram chain is logged to DebugLogger with enemies hit, total damage, and speed at impact
**Plans:** 2/2 plans complete
Plans:
- [ ] 34-01-PLAN.md — ShieldSurfManager foundation: 5-level upgrade path, contact damage, knockback, Graphics API shield arc (SHIELD-01, PERF-01)
- [ ] 34-02-PLAN.md — Ram mechanics: speed-threshold activation, 3x damage chaining, slingshot synergy, L5 shockwave, particles, FPS verification (SHIELD-02, SHIELD-03, SHIELD-04, SHIELD-05, PERF-01, PERF-02, PERF-03)

### Phase 35: Distress Signal / Escorts
**Goal**: NPC ships periodically send distress signals; the player can fly to the location, protect the damaged ship during repairs, and gain a permanent companion that follows and fights alongside them
**Depends on**: Phase 33
**Requirements**: DIST-01, DIST-02, DIST-03, DIST-04, DIST-05, PERF-01, PERF-02, PERF-03
**Success Criteria** (what must be TRUE):
  1. A "DISTRESS SIGNAL DETECTED" alert appears with a screen-edge indicator and minimap blip pointing to an NPC ship 2000-4000px from the player — the player has 45 seconds to reach it before the NPC is destroyed
  2. Arriving at the NPC triggers a 30-second protection phase: enemy spawn rate triples in the area, the NPC has a visible health bar, and the repair timer pauses if the player leaves the 500px protection radius
  3. Successfully protecting the NPC through 30 seconds of repair causes it to join the player fleet as a companion — it follows at 200px offset, auto-fires a random companion weapon at nearby enemies, and has its own health bar
  4. Maximum 3 companions active at once, each persisting until destroyed by boss AoE or accumulated damage — the player builds a fleet over the course of a run
  5. Distress events follow the pacing: first at ~90 seconds, every 3-4 minutes after, maximum 5-6 per run — each event is logged to DebugLogger (responded/ignored, success/fail, companion weapon type)
**Plans:** 2/2 plans complete
Plans:
- [ ] 35-01-PLAN.md — DistressManager foundation: event scheduling, NPC ship spawn, 45s arrival window, 30s protection phase, NPC health bar, 3x spawn surge (DIST-01, DIST-02, DIST-05, PERF-01)
- [ ] 35-02-PLAN.md — CompanionManager: formation following, auto-fire, per-companion health, max 3, FPS verification (DIST-03, DIST-04, PERF-01, PERF-02, PERF-03)

### Phase 36: Beacon Network
**Goal**: Players place beacons at strategic locations to create safe zones; connecting 3 beacons forms a territory with passive XP generation, auto-turrets, and health regeneration — but enemies target beacons in later waves, forcing the player to defend their network
**Depends on**: Phase 35
**Requirements**: BEACON-01, BEACON-02, BEACON-03, BEACON-04, BEACON-05, PERF-01, PERF-02, PERF-03
**Success Criteria** (what must be TRUE):
  1. Beacon placement unlocks at player level 5, with 1 beacon earned every 3 levels (max 9 per run) — the player places beacons at their current position via a dedicated input
  2. Each beacon creates a visible 200px pulsing radius where enemy spawn rate drops 30% and player weapon damage increases 15% — the player can feel the difference fighting inside vs outside a beacon zone
  3. When 3 beacons are within 3000px of each other, they auto-connect with visible energy beam lines forming a territory — inside the triangle, the player gains passive XP (1/second), auto-turrets fire from beacon points, and HP regenerates (1 HP/3 seconds)
  4. From wave 10 onward, 20% of enemies specifically target the nearest beacon (500 HP each) — the player must choose between defending beacons and farming enemies, and can repair damaged beacons by standing near them for 5 seconds
  5. Beacon placement, territory formation, and beacon destruction events are all logged to DebugLogger
**Plans:** 2/2 plans complete
Plans:
- [ ] 36-01-PLAN.md — BeaconManager foundation: level-gated placement, zone effects, procedural visuals, minimap (BEACON-01, BEACON-02, BEACON-05, PERF-01)
- [ ] 36-02-PLAN.md — Territory system: triangle detection, energy beams, auto-turrets, XP/HP regen, beacon health, enemy targeting, repair (BEACON-03, BEACON-04, BEACON-05, PERF-01, PERF-02, PERF-03)

### Phase 37: Warp Rift Zones
**Goal**: Unstable warp rifts tear open on the map; flying into one teleports the player to a small pocket dimension arena packed with elite enemies — survive 15 seconds for massive XP and guaranteed weapon upgrades, or die and lose a life
**Depends on**: Phase 31
**Requirements**: WARP-01, WARP-02, WARP-03, WARP-04, WARP-05, PERF-01, PERF-02, PERF-03
**Success Criteria** (what must be TRUE):
  1. Warp rifts spawn at random world positions every 2-3 minutes with a dramatic swirling purple/blue portal visual, a minimap blip, and a screen-edge indicator — the rift stays open for 30 seconds before shrinking and closing
  2. Entering a rift triggers a dissolve transition to a 1920x1080 pocket dimension arena with a unique nebula background and a prominent 15-second survival timer — elite enemies (2x HP, 1.5x speed) spawn in rapid waves
  3. Surviving the 15 seconds awards 5x value XP gems and a guaranteed weapon upgrade — the player returns to the normal map at the same position with rewards kept
  4. Dying inside the rift costs a life and returns the player to the normal map with no rewards — plus 10 seconds of invulnerability on return (enemies may have swarmed the entry point)
  5. After minute 15, pocket dimensions contain a mini-boss — each rift entry is logged to DebugLogger (survival/death, time survived, enemies killed, rewards)
**Plans:** 2/2 plans complete
Plans:
- [ ] 37-01-PLAN.md — WarpRiftManager foundation: portal lifecycle, pacing, visuals, minimap/edge indicators + PocketDimensionScene skeleton with dissolve transitions (WARP-01, WARP-02, WARP-04, PERF-01, PERF-03)
- [ ] 37-02-PLAN.md — Pocket dimension combat: elite enemies, 15s timer, rewards (5x XP + weapon upgrade), death handling, mini-boss after 15min, FPS verification (WARP-02, WARP-03, WARP-04, WARP-05, PERF-01, PERF-02, PERF-03)

### Phase 38: Blackbox Bounty
**Goal**: Bosses and rare elites drop glowing blackbox data cores; carrying them to scan stations unlocks powerful rewards — but while carrying, the player is marked with doubled aggro, increased spawns, and reduced speed, creating a tense delivery run
**Depends on**: Phase 37
**Requirements**: BBOX-01, BBOX-02, BBOX-03, BBOX-04, BBOX-05, PERF-01, PERF-02, PERF-03
**Success Criteria** (what must be TRUE):
  1. Every boss kill drops a blackbox (100%) and rare elite enemies have a 10% drop chance — the blackbox appears as a glowing cube at the death position that the player picks up by flying over it
  2. While carrying blackboxes, the player's ship has a bright glowing indicator, enemy aggro radius doubles, spawn rate increases by 50% per box, and ship speed decreases by 10% per box — carrying 3 boxes simultaneously is visibly dangerous
  3. 3-4 scan stations are placed at fixed map positions (shown as blue dots on the minimap from the start) — flying to one triggers a 3-second decode timer per blackbox
  4. Decoding a blackbox presents a choice of powerful rewards (permanent weapon skip, stat boost, unique ability, or bonus drone); stacking multiple boxes multiplies reward options (2 boxes = 5 options, 3 boxes = 7 options + guaranteed legendary)
  5. Blackboxes drop at the player's death position with 30 seconds to recollect — all pickups, deliveries, rewards chosen, and deaths while carrying are logged to DebugLogger
**Plans:** 2/2 plans complete
Plans:
- [ ] 38-01-PLAN.md — BlackboxManager foundation: drops from boss/elite, pickup, carrying penalties, scan stations, decode timer, death drop, minimap (BBOX-01, BBOX-02, BBOX-03, BBOX-05, PERF-01, PERF-03)
- [ ] 38-02-PLAN.md — Reward system: stacking multiplier, selection UI, weapon skip/stat boost/ability/drone rewards, visual verification (BBOX-04, BBOX-05, PERF-01, PERF-02, PERF-03)

### Phase 39: Weapon Fusion
**Goal**: When two weapons reach max level, the player can fuse them into a procedurally generated hybrid weapon with blended properties — creating unpredictable, emergent combinations unique to every run
**Depends on**: Phase 38
**Requirements**: FUSION-01, FUSION-02, FUSION-03, FUSION-04, FUSION-05, PERF-01, PERF-02, PERF-03
**Success Criteria** (what must be TRUE):
  1. When 2+ weapons are at max level, a "FUSION AVAILABLE" prompt appears with a merge animation showing both weapon icons — the player can confirm or skip the fusion
  2. The fusion algorithm blends both weapons: projectile type from the faster weapon, averaged damage with 1.3x bonus, combined projectile count and pattern, randomly selected or combined special effect, and blended glow colors — the result is visibly different from either parent
  3. The fused weapon replaces both parents, can be leveled 3 more times, and has a procedurally generated name (combining both parent weapon names) with a dual-colour glow trail
  4. Maximum 2 fusions per run — the player must choose which weapon pairs to combine strategically
  5. Every fusion is logged to game-metrics.json with parent weapons, resulting stats, fusion name, and whether it was strong or weak — balancing data accumulates over multiple runs
**Plans:** 2/2 plans complete
Plans:
- [ ] 39-01-PLAN.md — WeaponFusionManager foundation: max-level detection, fusion UI, algorithm, procedural naming, FusedWeapon class (FUSION-01, FUSION-02, FUSION-03, FUSION-04, FUSION-05, PERF-01)
- [ ] 39-02-PLAN.md — Dual-colour glow trails, game-metrics.json logging, balance assessment, FPS verification (FUSION-04, FUSION-05, PERF-01, PERF-02, PERF-03)

### Phase 40: Time Dilation
**Goal**: A special totem subtype creates a localized time bubble where everything moves at half speed except the player — attracting a massive enemy horde from across the map that converges during the bubble, creating an "oh shit" moment when it expires
**Depends on**: Phase 36
**Requirements**: TDIL-01, TDIL-02, TDIL-03, TDIL-04, TDIL-05, PERF-01, PERF-02, PERF-03
**Success Criteria** (what must be TRUE):
  1. 2-3 totems on the map are visually distinct Time Dilation variants that use the existing totem activation mechanic (approach, survive increased spawns for 8-10 seconds) — the player recognizes them as a different totem type
  2. Once activated, a 600px radius shimmering dome appears for 20 seconds — inside, enemies move/fire at 50% speed while the player moves and fires at full speed, and XP earned from kills inside is worth 2x
  3. The field attracts enemies from 3000px radius toward the bubble — by second 15-18, the player can see a massive horde converging on the dome boundary
  4. Three seconds before expiry, the bubble flickers with a warning; when it pops (shockwave effect), all slowed enemies instantly return to full speed and the player gets a 2-second speed boost to escape — the transition from safety to danger is dramatic and memorable
  5. Enemy bullets visibly decelerate when crossing the dome boundary from outside — the visual contrast between slow-inside and normal-outside is immediately readable
**Plans:** 2/2 plans complete
Plans:
- [ ] 40-01-PLAN.md — TimeDilationManager foundation: totem subtype, field lifecycle, 50% enemy speed/fire, 3000px attraction, 2x XP, 100-enemy cap, bullet deceleration (TDIL-01, TDIL-02, TDIL-03, TDIL-05, PERF-01, PERF-03)
- [ ] 40-02-PLAN.md — Expiry sequence polish: 3s flicker warning, bubble pop shockwave, particles, player speed boost, game-metrics.json, FPS verification (TDIL-04, TDIL-05, PERF-02)

---

### Phase 41: Rift Redesign — In-World Encounter
**Goal**: Kill PocketDimensionScene entirely; rift encounter happens fully inside GameScene as a red zone with a Void Walker mini-boss, XP burst, Weapon Amplifier buff, and credits
**Depends on**: Phase 37 (Warp Rift Zones complete)
**Plans:** 0/1 plans complete
Plans:
- [ ] 41-01-PLAN.md — Delete PocketDimensionScene, in-world red zone, Void Walker (electric blue/white), rewards, 60s HUD amplifier timer

### Phase 42: Scrapyard Audit
**Goal**: Wire ScrapyardPanel.open() to wave-end events (currently dead code), fix item effects, tune prices vs credit earn rate, add Weapon Amplifier item, extend shop timer
**Depends on**: Phase 41 (Void Walker credits established)
**Plans:** 0/1 plans complete
Plans:
- [ ] 42-01-PLAN.md — Wire open() trigger, raise Void Walker reward to 50cr, add Weapon Amplifier item (150cr), fix Ammo Dump cleanup bug, verify all 9 items

### Phase 43: Atmosphere Pass
**Goal**: Add comet streaks (world-crossing every 4-7min), aurora ribbons (viewport sine waves), and ion storm flashes (deep background lightning) to make the world feel alive
**Depends on**: Phase 30 (visual polish baseline)
**Plans:** 0/1 plans complete
Plans:
- [ ] 43-01-PLAN.md — Comet, aurora ribbons, ion storm in ParallaxBackground; verify asteroid storm damages enemies

### Phase 44: Beacon System Audit
**Goal**: Audit the fully-built BeaconManager (1103 lines) — run it in-game, test placement/territory/turrets/repair/defense, fix what's broken, tune underperforming constants
**Depends on**: Phase 36 (BeaconManager built)
**Plans:** 0/1 plans complete
Plans:
- [ ] 44-01-PLAN.md — Investigate-first audit: placement UX, turret bullets, enemy beacon targeting, zone effects tuning

---

## Progress

**Execution Order:**
Phases execute in numeric order: 31 -> 32 -> 33 -> 34 -> 35 -> 36 -> 37 -> 38 -> 39 -> 40 -> 41 -> 42 -> 43 -> 44

| Phase | Milestone | Plans Complete | Status | Completed |
|-------|-----------|----------------|--------|-----------|
| 1-13. v1.0 UX Overhaul | v1.0 | see details | Complete | 2026-03-28 |
| 14-22. v2.0 Migration | v2.0 | 19/19 | Complete | 2026-03-28 |
| 23. Additive Blending + Glow | v2.1 | 3/3 | Complete | 2026-03-28 |
| 24. Shaders + Camera Effects | v2.1 | 3/3 | Complete | 2026-03-28 |
| 25. Particle System | v2.1 | 3/3 | Complete | 2026-03-28 |
| 26. Game Feel | v2.1 | 2/2 | Complete | 2026-03-28 |
| 27. UI Polish + Ambient | v2.1 | 3/3 | Complete | 2026-03-28 |
| 28. Totem UX Overhaul | v2.1 | 2/2 | Complete | 2026-03-28 |
| 29. Minimap + Boss Arena | v2.1 | 2/2 | Complete | 2026-03-28 |
| 30. Final Polish + Performance | v2.1 | 3/3 | Complete | 2026-03-28 |
| 31. Environmental Hazards | v3.0 | 2/2 | Complete | 2026-03-29 |
| 32. Gravitational Slingshot | v3.0 | 2/2 | Complete | 2026-03-29 |
| 33. Ship Debris Crafting | 2/2 | Complete    | 2026-03-29 | - |
| 34. Shield Surfing | 2/2 | Complete    | 2026-03-29 | - |
| 35. Distress Signal / Escorts | 2/2 | Complete    | 2026-03-29 | - |
| 36. Beacon Network | 2/2 | Complete    | 2026-03-29 | - |
| 37. Warp Rift Zones | 2/2 | Complete    | 2026-03-29 | - |
| 38. Blackbox Bounty | 2/2 | Complete    | 2026-03-29 | - |
| 39. Weapon Fusion | 2/2 | Complete    | 2026-03-29 | - |
| 40. Time Dilation | 2/2 | Complete    | 2026-03-29 | - |
| 41. Rift Redesign | 0/1 | Planned     | - | - |
| 42. Scrapyard Audit | 0/1 | Planned   | - | - |
| 43. Atmosphere Pass | 0/1 | Planned   | - | - |
| 44. Beacon Audit | 0/1 | Planned     | - | - |
