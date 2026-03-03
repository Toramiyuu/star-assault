# Phase 11: Weapon Redesign - Context

**Gathered:** 2026-03-03
**Status:** Ready for planning

<domain>
## Phase Boundary

Rebuild the upgrade card system with a structured 3-category weapon architecture (Kill / Control / Assist), each with 8 distinct weapon types and a 3-unique-slot cap per category. Replace the unstructured "stack everything" model with a system that forces meaningful choices and prevents trivializing encounters. Simple passive stat cards survive from the old system; weapon and CC cards are replaced.

</domain>

<decisions>
## Implementation Decisions

### Weapon Category Architecture
- **3 categories:** Kill (damage output), Control (changes enemy behavior), Assist (benefits the player)
- **8 distinct types per category** — designed holistically as a non-overlapping roster across all three categories
- **Slot cap:** Max 3 *unique* types active per category. Cannot fill all 3 Kill slots with the same weapon at different levels — must be 3 different Kill weapon types
- **Total max active:** 9 slots (3 Kill + 3 Control + 3 Assist)
- **Category definitions:**
  - Kill = damage is the primary output (projectile, burst, zone — any delivery, but killing is the purpose)
  - Control = changes enemy movement or behavior (slow, repel, freeze, attract, confuse, stun)
  - Assist = benefits the player (healing, shields, traps, damage amplification, XP utility, support)

### Pre-Run Starter Selection
- **Kill weapon only:** Pre-run card screen shows 3 RNG-drawn Kill weapon types; player picks 1 to start with
- **Control and Assist** unlock during the run via standard level-up card draws — no pre-run pick for these
- RNG draw ensures each run starts differently; no guarantee of seeing all 8 Kill types in one week

### Weapon Leveling
- **Behavior evolves per level, not just numbers:** Each upgrade level adds new behavior, not just stat boosts
  - Example: Chain Shot L1 bounces 3 times → L2 bounces 5 AND splits on the last bounce → L3 splits + each split bounces again
- Same card can reappear in future draws as the next level — occupies the same slot
- Max 3 levels per weapon type

### Weapon Type Design
- **8 Kill + 8 Control + 8 Assist types** must be designed as a unified, non-overlapping roster
- The researcher should design all 24 types together to prevent category bleed
- Attack differentiation is by **attack system architecture** (how/where damage distributes across a dense field), NOT by aim style — all weapons auto-aim in this game
- Reference: designer proposed archetypes like chain bounce, periodic ring, contact orbit, sweep beam — these are starting points for the Kill category
- Phase 9 auras (SlowField, RepelBurst, FrostVeil) are **retired** and replaced by the new Control-category system

### Card Transition from Old System
- **Weapon cards (BLUE/PURPLE/RED weapon cards) — fully replaced** by the new 8 Kill types
- **Simple passive stat cards (GREY/GREEN: speed, crit, magnet, damage flat, fire rate) — retained** as Assist-category cards
- Old card IDs G01–G06, Gn01–Gn08 (non-weapon passives) survive with minor tuning
- Old weapon cards B01/B02/B03/B04/B07/P01/P02/P03/P08/R01/R02/R04 are replaced

### Area Defense Synergy (Control → Kill Amplification)
- Control-category types conditionally amplify Kill weapon damage
  - Example: Chain Shot does +40% damage to Slowed enemies; FrostVeil-frozen enemies take double Sweep Beam hits
- This is the primary synergy mechanic — Control makes Kill more powerful on affected enemies
- At least 3 specific Control×Kill synergy pairs must be documented in the plan

### Balance Target
- **No hard damage cap number** — the 9-slot maximum IS the balance constraint
- Per-weapon budgets are set at design time so the theoretical max (3 Kill weapons all at L3) is beatable at wave 12 difficulty without trivializing it
- Old DAMAGE_CAP=60 guideline is retired; replaced by the slot limit + per-weapon design budgets
- If stacking all 3 Kill slots at L3 trivializes the game, the enemy scaling is tuned (not the weapons)

### Build Visibility
- **Pause screen** shows current active loadout: which 3 Kill / 3 Control / 3 Assist are active and at what level
- **Results screen** shows the final build so players can understand and recreate successful runs

</decisions>

<specifics>
## Specific Ideas

- The pre-run starter draw creates "what will I get today?" anticipation — intentionally daily-play-friendly
- "Every week they might get repeats" — 8 weapon types with RNG means some days will re-offer seen types. This is a feature, not a bug
- Level-up behavior evolution (not stat inflation) was explicitly emphasized: "each level feels like a meaningful unlock"
- The category definition principle: a weapon that does all three (damage + control + assist) is a Kill weapon if damage dominates

</specifics>

<deferred>
## Deferred Ideas

- None explicitly deferred — discussion stayed within Phase 11 scope
- Build screen UI design details (layout, icons, card display) → Phase 11 planning will specify, or can be a follow-on polish phase

</deferred>

---

*Phase: 11-weapon-redesign*
*Context gathered: 2026-03-03*
