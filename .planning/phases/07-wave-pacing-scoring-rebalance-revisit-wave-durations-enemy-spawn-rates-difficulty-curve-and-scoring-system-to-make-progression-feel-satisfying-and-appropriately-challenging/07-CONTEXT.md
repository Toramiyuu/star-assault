# Phase 7: Wave Pacing & Scoring Rebalance - Context

**Gathered:** 2026-03-01
**Status:** Ready for planning

<domain>
## Phase Boundary

Rebalance the complete game loop: 12-wave arc with 3 area bosses, Survivor.io-style enemy density, a base weapon that handles swarms from wave 1, a fully overhauled upgrade system with hard damage caps, craftpix painted backgrounds replacing the current procedural tint system, a scoring system with letter grades, and a results screen appropriate for the FiGGYZ World daily-play engagement model.

This phase does NOT include: FiGGYZ World backend/leaderboard API integration (Phase 8), custom art for area bosses (user-supplied later), ship selection screen.

</domain>

<decisions>
## Implementation Decisions

### Wave Structure
- **12 waves total**: waves 1-3 (Area 1), wave 4 (Area Boss 1), waves 5-7 (Area 2), wave 8 (Area Boss 2), waves 9-11 (Area 3), wave 12 (Final Boss Alex)
- **Duration**: all normal waves are ~75 seconds (consistent, not escalating)
- **End condition**: timer-based — wave ends at 75s regardless of kill count; no penalty for not meeting any quota
- **Internal escalation**: spawn rate increases within a wave (slow start → swarm by end — crescendo effect)
- **Boss waves (4, 8, 12)**: solo duel — screen clears before boss arrives, no regular enemies spawn alongside
- **Between waves**: brief "Wave X Clear!" text + 2-3 second pause (collect drops, breathe), then new wave announces
- **Wave announcement**: simple "Wave X" text fades in/out — no full-screen overlay
- **Wave timer HUD**: visible countdown/progress bar in HUD during normal waves
- **WaveManager overhaul**: rewrite as explicit state machine — states: `ANNOUNCE → ACTIVE → ESCALATE → CLEAR → BOSS → VICTORY`

### Difficulty Curve
- **Shape**: linear ramp across all 12 waves — no stepped plateaus, no exponential spike
- **Primary drivers**: both enemy count AND composition scale together wave-to-wave
- **Wave 1**: no special onboarding treatment — same as any early wave in the balanced linear curve
- **Target feel at wave 12 approach**: challenging but fair — skilled players with good upgrades should reach the final boss intact
- **Bullet speed**: stays constant throughout all waves (no late-game bullet speed increase); difficulty comes from enemy count
- **All 3 bosses fully designed**: unique attack patterns, not just HP multipliers

### Background Zone System (full replacement)
- **Replace** the current procedural tint-based ScrollingBackground entirely
- **Three craftpix packs used together** (all are in assets/craftpix-981156-space-shooter-game-kit/):
  - `Space-shooter-game-level-map-pack/PNG/Maps/Map_0X/Layers/BG_1080x3000.png` — slow-scrolling base layer (3000px tall = natural parallax over 1920 canvas)
  - `Space-vertical-game-backgrounds/PNG/Space_BG_0X/Layers/` — Planets + Stars + Meteors as mid/fast overlay layers
  - `Space-shooter-2d-game-backgrounds/PNG/Space_BG_0X/Layers/` — additional overlay variety
- **Area → Map assignment**:
  - Area 1 (waves 1-3): Map_01 base + BG pack 1 overlays
  - Area Boss wave 4: Map_04 base (distinct from Area 3 boss) + darker overlay tint
  - Area 2 (waves 5-7): Map_02 base + BG pack 2 overlays
  - Area Boss wave 8: Map_04 base + different tint/color treatment to distinguish from wave 4 boss
  - Area 3 (waves 9-11): Map_03 base + BG pack 3 overlays
  - Final Boss wave 12: Map_04 base + dramatic red/dark tint treatment — visually distinct from wave 4 and 8 boss backgrounds
- **Boss wave background variation**: waves 4, 8, and 12 share the same base map but MUST be visually distinct — achieved via different tint color, overlay layer opacity, or particle effects layered on top
- **Zone transition**: crossfade (~1 second fade) during the wave-clear pause — outgoing background fades to 0 while incoming fades in
- **Bullet readability fix**: BOTH enemy bullet color AND backgrounds — change enemy bullets from red to a non-conflicting color (e.g., orange-yellow or acid green); remove any red-dominant background configurations
- **Craftpix You_Win panel**: adopt from `Space-shooter-game-gui/PNG/You_Win/` on the results/victory screen if low implementation effort

### Enemy Composition by Wave
- **Introduction schedule**: waves 1-2 grunts only; wave 3 + zigzaggers; wave 4 area boss; wave 5 + divers; wave 6 + leaders; wave 7 + bombers; waves 7-12 all 5 types in mix
- **Late wave composition (8-11)**: dominated by Formation Leaders + Bombers; grunts still appear but are filler
- **Elite variants**: keep existing 8% seeded random rate — no change to elite timing
- **Scripted wave-entry formations**: from wave 5+ — enemies enter in choreographed patterns (arrow V-shapes, flanking pairs, L-shapes); from wave 5 because that's when all types are introduced; researcher designs specific formation scripts
- **Target enemy density**: 20-30 enemies simultaneously on screen in mid/late waves (Survivor.io style); current ~8 max is insufficient
- **Contact-damage rushers**: tune existing grunts to have a variant with `fireRate=0` — they rush straight at the player; pure swarm filler; no new enemy class needed

### Base Weapon — Density Fix
- **3-shot spread from wave 1**: main gun always fires 3 bullets in a slight fan spread as the default; single pew-pew is removed
- **Spread angle**: enough to cover a reasonable horizontal arc but not so wide that aimed shots are impossible
- **Consistent across all runs**: no ship selection; every run starts with this same spread; differentiation comes from upgrade choices only
- **Ship selection (deferred)**: noted as a great future idea — 3 ships with different starter weapons is Phase 8+

### Upgrade System Overhaul
- **Full redesign** of all 40 upgrade cards — not just XP threshold tweak
- **Power ceiling**: upgrades should NEVER trivialize the game — damage caps so no single upgrade combination can one-shot bosses; no "I win" states even with perfect upgrades
- **XP/leveling frequency**: researcher benchmarks Survivor.io's leveling cadence — design thresholds to match that "frequent but not spammy" feel given 20-30 enemy density
- **Damage cap approach**: hard caps on playerDamage multiplier; boss HP floors that prevent sub-10-second kills; balance tested against wave 12 final boss
- **AoE upgrades**: naturally become more valuable at higher density — no explicit buff needed; density does the balancing work

### Boss Design

#### Area Boss 1 — Wave 4
- **Sprite**: craftpix Boss_01 (placeholder until user provides custom art)
- **Difficulty**: manageable — first boss encounter; 2-3 distinct attack patterns
- **Unique attacks**: to be designed by researcher/planner — should feel like a genuine test of the skills learned in waves 1-3

#### Area Boss 2 — Wave 8
- **Sprite**: craftpix Boss_02 (placeholder until user provides custom art)
- **Difficulty**: harder than wave 4 boss — 2-3 attack patterns, more complex than area boss 1
- **Unique attacks**: to be designed by researcher/planner — should feel like a step up that requires the upgrades earned in waves 5-7

#### Final Boss — Wave 12: Alex
- **Sprite**: `assets/boss-aax.png` (1696x2496 — the custom character asset)
- **Phase structure** (Dark Souls inspired):
  - Phase 1 (100% → 25% HP): intentional, readable attack sequences (not random sprays) — researcher proposes 2-3 specific attack patterns inspired by Dark Souls boss design
  - Phase 2 trigger: at 25% HP, boss HP bar refills to full and Alex "transforms" — dramatic phase transition moment
  - Phase 2 (full HP again → 0): all attacks enhanced + at least one new/more intense pattern; visually distinct from phase 1
- **Visual transformation**: Claude's discretion — must feel like a Dark Souls Phase 2 moment; screen impact, color shift, particle burst — something memorable
- **Current problem being fixed**: existing random laser/bullet spray is not engaging; redesign with intentional attack choreography

### Scoring System
- **Tracks**: kills, time survived, boss damage dealt, wave clears reached
- **Live display**: small score counter in HUD corner (always visible during play)
- **Streak multiplier**: kill streak boosts score per kill — e.g., 5-streak = 1.5x, 10-streak = 2x; streak reset on damage resets multiplier
- **Results screen**: score breakdown + letter grade (S/A/B/C) — grade shown prominently, breakdown underneath; uses craftpix You_Win/You_Lose panels
- **Death behavior**: permadeath — dying ends the run immediately; score is final
- **Score ceiling**: open-ended — no target maximum; community leaderboard reveals the ceiling organically
- **FiGGYZ World context**: game is a daily community engagement tool — one run per player per day, weekly leaderboard; results screen ends with "See you tomorrow" (no replay button today)
- **Backend integration**: Phase 7 builds score calculation + display only; FiGGYZ World API submission is Phase 8

</decisions>

<specifics>
## Specific Ideas

- **Dark Souls Phase 2 inspiration for Alex**: the HP bar refilling (resurrection to demon form) already exists in the current implementation — the goal is to redesign the attack PATTERNS to be intentional and readable, not random. Reference: Dark Souls boss telegraphing, readable wind-ups, pattern repetition with variation.
- **Survivor.io density reference**: researcher should analyze Survivor.io's enemy density, weapon starting state, and leveling cadence to inform the balancing targets for Phase 7.
- **Background layer parallax**: level maps at 1080x3000 scroll at a slow base speed; planets layer scrolls at medium speed; stars/meteors layer scrolls fastest — classic three-layer parallax depth.
- **Boss wave background distinction**: waves 4, 8, 12 use the same base map but must look different. Suggested approaches: wave 4 = neutral tint, wave 8 = blue-shifted cold tint, wave 12 = dark red/purple dramatic tint for Alex's arena.
- **Craftpix background files**: `Space-shooter-game-level-map-pack/PNG/Maps/Map_0X/Layers/BG_1080x3000.png` for vertical fit (1080 matches game width exactly); `BG_1536x2048.png` files in same folder are alternate resolution — use the 1080x3000 version.
- **FiGGYZ World**: community-level daily engagement game — results screen is the emotional endpoint of the experience. "See you tomorrow" message is intentional — creates daily habit loop.

</specifics>

<deferred>
## Deferred Ideas

- **Ship selection screen** (3 ships with different starter weapons: Spread, Laser, Missile) — great idea, deferred to Phase 8+
- **FiGGYZ World backend API integration** (score submission, global leaderboard, daily play enforcement) — Phase 8
- **Custom art for area bosses** (waves 4 and 8) — user will provide custom assets later to replace craftpix placeholders; Phase 7 builds the attack system with placeholder sprites
- **Practice mode** (unlimited replays after daily run, score not counted) — future enhancement
- **Online persistent high score** visible to the player across sessions — Phase 8 concern (tied to backend)

</deferred>

---

*Phase: 07-wave-pacing-scoring-rebalance*
*Context gathered: 2026-03-01*
