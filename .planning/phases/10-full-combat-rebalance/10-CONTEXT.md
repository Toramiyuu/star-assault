# Phase 10: Full Combat Rebalance - Context

**Gathered:** 2026-03-02
**Status:** Ready for planning

<domain>
## Phase Boundary

Full combat rebalance covering: boss fight redesign with phase mechanics (absorbing Phase 12 scope), bomb drop system redesign with a new Demolitions upgrade tree, enemy HP and density calibration (driven by density benchmarking, not arbitrary caps), upgrade balance philosophy shift (no hard stat caps — balance via enemy scaling), Phase 9 CC passive review, scoring system foundation, visual feedback system (HP bars, damage numbers, death animations, bullet variety), and sound design for high-density combat.

**Note:** Phase 10 absorbs Phase 12 ("Boss Battle Redesign"). Phase 12 slot should be removed or re-scoped after this phase completes.

</domain>

<decisions>
## Implementation Decisions

### Boss Fight Design (Phase 10 absorbs Phase 12 — implement real mechanics, not placeholders)

- **Stage 4 boss:** 2 HP phases
- **Stage 8 boss:** 3 HP phases
- **Final boss (wave 12):** 4 HP phases
- Each phase introduces genuinely NEW mechanics — not just speed increases. Researcher must analyze FromSoftware games (Elden Ring, Dark Souls, Demon's Souls) and design appropriate mobile analogs for each phase shift. No "just faster" transitions.
- Fixed HP per boss — no adaptive scaling. Player power doesn't affect boss HP.
- Boss HP bar: segmented display at top of screen, each segment represents one phase
- Each boss has a unique visual identity (stage 4, 8, 12 have completely different sprites — not just tint changes). Researcher audits available assets.
- Final boss final phase: high damage output per hit, shield provides minimal protection. Not one-shot lethal, but punishing.
- Boss death: dramatic death sequence + reward screen (brief screen pause, reward drops spawn, then wave clears)
- Boss phase transition visual: Claude's discretion
- Boss archetype personalities per stage: Claude's discretion after FromSoftware research

### Bomb Drop Redesign

- Drop chance reduced from 5% — exact % is Claude's discretion via balance tuning
- Ground drops **persist until picked up or wave ends** — no 10-second lifetime timer
- New "**Demolitions**" upgrade card category, available in level-up pool from wave 1 (no unlock gate)
- 3-level cap for Demolitions tree:
  - Level 1 (base): kills a cluster of 5–8 enemies
  - Level 2 (improved): kills ~15–20 enemies, larger radius
  - Level 3 (max): screen-clearing detonation
- Bomb detonation drama: keep full effects (slowmo, flash, shake, ring). Rarer bombs = more special, not less dramatic.
- Ground drop visual: pulsing glow ring + icon label per drop type (heart, bomb, shield, magnet, boost visible at a glance)
- Bomb detonation audio: big boom + brief audio duck on all other sounds

### Enemy HP Curve and Density

- **HP curve shape:** Gentle early (waves 1–4), steep late (waves 8–12). Enemies become genuinely tanky in later waves.
- **HP values must be calibrated by density research** — researcher benchmarks Survivor.io, Vampire Survivors, and Death Must Die to determine enemy count per screen, then tune HP per enemy type to match that density target at each wave.
- **Target direction:** Skew toward higher enemy density. More enemies on screen = more intense, more satisfying to mow down with strong upgrades.
- **Fixed wave composition** — same enemy types and counts per wave for ALL players every run. No adaptive scaling. Score comparisons are fair because everyone faces identical challenges.
- **Per-type HP philosophy:**
  - Grunts: low HP, horde fodder — satisfying to mow down
  - Elites/leaders: tank — deliberate threats requiring targeting
  - Elite multiplier: 2.5x base HP of their type
- **Enemy mix shifts across waves:**
  - Waves 1–3: mostly grunts
  - Waves 4–7: grunts + zigzaggers + some formation leaders
  - Waves 8–12: dense mix including formation leaders, divers, bombers, elites
- **HP bars:** Float above ALL enemy sprites (not just elites/leaders)
- **Floating damage numbers:** Each hit shows its own number. Numbers get bigger and redder with sustained rapid-fire hits (reflects DPS escalation visually).
- **Death animations:** Use sprite sheet death animations from the asset pack for all enemy types. Researcher audits available death frames per type.
- **Movement animations:** Use fly/movement animations from the asset pack for all enemies. Researcher audits available frames.
- **Bullet variety:** Each enemy type fires a visually distinct bullet sprite from the asset pack (currently all enemies use the same banana-shaped yellow bullet). Researcher audits all available bullet sprites in the pack. All bullets get a glow/stroke for readability.
- **CC visual indicators:** Color tint + particle effect on affected enemies (e.g., blue tint for slowed, push trail for repelled)

### Upgrade Balance Philosophy

- **No hard damage caps** — remove DAMAGE_CAP=60 enforcement. The power fantasy of strong upgrades must be real. Balance comes from enemy HP and density scaling, not from clamping player stats.
- **All stat caps removed** — enemies scale in HP/density to match the player's power level per wave (within fixed wave composition).
- **Upgrade cards show explicit trade-offs:** Green (+) and red (-) indicators with specific numbers. E.g., "+40% fire rate" in green, "-20% damage per hit" in red. Side-by-side pros/cons format.
- **Level pips:** Show current and maximum level. e.g., ●●○ = level 2 of 3. Player knows investment ceiling.
- **Maxed upgrades removed from pool:** Once an upgrade reaches max level, it no longer appears in future level-up selections during that run.
- **Post-max offerings:** When most/all upgrades are maxed, the level-up pool offers meta rewards. Decision deferred — researcher benchmarks Survivor.io, Death Must Die, Vampire Survivors behavior in this state first.
- **Synergy discovery is organic:** No archetype labels on cards. Players discover which CC/weapon/passive combos work through play.

### Phase 9 CC Passive Review

- **Attract-toward-player passive:** Keep, but flag as contextual for aura/melee builds. Researcher must define at least 6 distinct build archetypes (sniper, shotgun, machine gun, aura/melee, mage/auto-heal, hybrid) to determine which CC passives pair with which playstyles.
- **Slow CC:** Keep. Max slow % = Claude's discretion after researching CC in reference games.
- **CC visual feedback on affected enemies:** Color tint + particle effect (blue/ice for slowed; wind/whoosh trail for pushed).

### Scoring System

- **Primary scoring model:** Researcher benchmarks Survivor.io, Death Must Die, Vampire Survivors scoring formulas. Do not guess — base design on what works in reference games.
- **Live score counter:** Visible during waves, updating in real time.
- **Leaderboard rank:** Shown only at the end screen, not during a run.
- **Boss damage counts toward score** even without killing the boss (rewarding effort on hard encounters).

### Sound Design

- **Audio priority mixing:** Boss events, player hit, level-up always heard at full volume. Enemy death sounds volume-duck during mass kills in dense waves.
- **Enemy death sounds per tier:** Grunt = light pop, elite = crash, boss = major explosion
- **Boss phase transitions:** Each phase has its own music track. Music switches when the boss crosses an HP threshold.
- **Weapon audio scales with upgrades:** Higher fire rate upgrade = faster-sounding weapon. Audio reflects current power state.
- **Bomb detonation audio:** Massive distinct blast + brief audio duck on all other sounds. Unmistakable even in chaotic combat.
- **Pickup sounds:** Distinct per item type. XP orb = chime, heart = soft pulse, bomb = menacing clink, magnet = whoosh. Player knows what they collected by sound alone.

### Claude's Discretion

- Boss phase transition visual design
- Boss archetype personalities per stage (based on FromSoftware research)
- Exact bomb base drop chance (% via playtesting)
- Demolitions level 2 intermediate stats
- Max slow % for CC slow passive
- Post-max level-up pool contents (pending research)

</decisions>

<specifics>
## Specific Ideas

- "Dark Souls / Elden Ring" boss philosophy: each phase introduces genuinely new mechanics, not just stat increases. User explicitly rejected "just faster movement" as a phase shift.
- Stage 4 boss = 2 phases, Stage 8 = 3 phases, Final boss = 4 phases. Escalating complexity per encounter.
- Bomb max investment should feel like a "screen clear" moment — the payoff for committing 3 cards.
- Enemy density: user wants it to "skew more towards more enemies on screen" — screen should feel crowded at wave 12 peak.
- Fixed wave composition is non-negotiable for fairness of high score comparison. Every player faces the same challenge.
- Upgrade cards: green (+) and red (-) pros/cons format side by side, with explicit numbers.
- Weapon sound evolves with upgrades — machine gun sounds different at max fire rate vs base fire rate.
- "You should be using all the bullet sprites from the asset pack" — variety is a readability tool.
- User referenced Survivor.io, Vampire Survivors, Death Must Die, Mega Bonk as research targets.

</specifics>

<deferred>
## Deferred Ideas

- **Phase 12 "Boss Battle Redesign" slot** — redundant if Phase 10 implements full boss mechanics. Remove or re-scope Phase 12 after Phase 10 completes.
- **Weapon archetype system** (laser, shotgun, sniper, rocket/missile, aura/melee, mage branches) — Phase 11 scope. Phase 11 is "Weapon Redesign" — the archetype framework belongs there.
- **6 build archetype definitions** (sniper, shotgun, machine gun, aura/melee, mage/auto-heal, hybrid) — research task for Phase 11 planning, informed by Phase 10's upgrade system decisions.
- **Endless mode** — user mentioned it in context of post-max upgrades. Belongs in its own phase after core loop is complete.
- **Player sprite/movement animations** using asset pack — not discussed for Phase 10.
- **Near-miss / dodge meter** (PRD Chunk E) — still TODO from v4 expansion, separate scope.

</deferred>

---

*Phase: 10-full-combat-rebalance*
*Context gathered: 2026-03-02*
