# Phase 9: Area Defense Mechanics - Context

**Gathered:** 2026-03-02
**Status:** Ready for planning

<domain>
## Phase Boundary

Introduce a new category of survivor-genre **passive crowd control abilities** that deal with 30-enemy rushes. These are passive abilities (always on, no player input required) that protect the player through damage, slowing, pushing, orbiting, or other crowd control mechanics. Players can have 3 active simultaneously. Ability design, names, and visual presentation are determined by research into Vampire Survivors, Survivor.io, Death Must Die, and similar games.

This phase does NOT redesign weapons or existing upgrade cards — that is Phase 11. Phase 9 only adds the new passive CC category.

</domain>

<decisions>
## Implementation Decisions

### Activation model
- All passive CC abilities are **purely passive — always running** with no resource cost, no player input, no cooldown bar
- Some abilities may have an internal pulse cycle (e.g. fires every 3 seconds) but this is a design property of the ability, not a player-managed resource
- Enemy hit feedback: clear visual reaction on enemy when hit by a passive (flash, brief knockback visual) — player must be able to see the passive working

### Ability pool
- **8–10 total passive CC abilities** in the pool — researcher determines specific abilities based on survivor-genre survey
- Abilities should cover different CC archetypes: area damage, slowing, pushing/repelling, orbiting objects, etc. — variety of how they work
- **Full pool available every run** — variety comes from random draw order, not per-run subset locks
- Visual presentation is ability-specific and determined by research — do not assume "ring" visuals; orbiting objects, zone effects, pulses are all valid

### Ability acquisition
- **One starter passive always active from wave 1** — same every run (not randomised). Researcher/planner chooses which archetype works best as a universal starter
- Starter counts toward the 3-passive cap (player starts with 1 slot used)
- Remaining passives are acquired via upgrade cards drawn at level-up — **random draw, same pool as other upgrades**
- Same levelling model as existing cards: L1/L2/L3, same card appearance removes lower level from draw pool
- **Cap at 3 active passives simultaneously** — once capped, passive cards stop appearing in draws (no swap mechanic)

### Multi-passive interaction
- When multiple passives are active, **all effects apply simultaneously** to enemies in range
- All passive effects (including slow, push, damage) apply to **bosses as well as regular enemies** — no boss immunity
- Visual layering of multiple active passives: determined by researcher/planner based on what is readable at 1080x1920 with 30 enemies on screen. Clarity is the priority.

### Claude's Discretion
- Which specific ability is the starter (researcher recommends, planner implements)
- Exact passive ability names and mechanics (researcher determines from genre survey)
- How passive cards are visually distinguished in the upgrade card UI (can add category label or colour)
- Internal pulse rates if abilities use them
- Exact aura sizes and visual styling

</decisions>

<specifics>
## Specific Ideas

- Reference games for research: **Vampire Survivors, Survivor.io, Death Must Die** — researcher should survey these specifically for passive CC ability archetypes
- Survivor.io examples mentioned: Durian (orbiting object), area damage passives, missile-style passives — variety of form, not just ring auras
- The goal is run variety: with 8–10 passives in the pool and cap at 3, each run should feel meaningfully different from the last
- Phase 11 (Weapon Redesign) will redesign weapons and the full upgrade card pool for coherence with this system — researcher for Phase 11 should be instructed to treat it as a full redesign accounting for passive CC abilities introduced here

</specifics>

<deferred>
## Deferred Ideas

- **Full upgrade card pool overhaul** (all 40 existing cards) — explicitly Phase 11. Researcher for Phase 11 must treat this as a ground-up redesign to ensure coherence with passive CC abilities, attack weapons, and 30-enemy density gameplay.
- **Weapon attack variety** (shotgun-style, short-range, single powerful shots, etc.) — Phase 11 scope. Researcher for Phase 11 should design weapon archetypes for run variety alongside the passive CC system.
- **Swap mechanic** (trading one passive for another when capped) — deferred, simpler to filter passives from draw once capped.

</deferred>

---

*Phase: 09-area-defense-mechanics*
*Context gathered: 2026-03-02*
