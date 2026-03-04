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

### Approved Weapon Roster (LOCKED — all 24 at 8/8 originality + 8/8 fun)

All weapons auto-aim. Player movement IS targeting. Active button priority queue: Kill > Control > Assist.
Auto-targeting rules: "nearest" = Euclidean distance, "strongest" = highest current HP, "densest" = most neighbours within 150px.

**KILL WEAPONS (K01–K08)**
| ID | Name | Core Mechanic (one line) | Active Button | L3 Climax |
|----|------|--------------------------|--------------|-----------|
| K01 | Debt Collector | Fires compound-interest debt invoices; any other weapon hit collects all debt as burst damage | No | BANKRUPTCY AoE when debt > 300% target max HP |
| K02 | Sympathetic Detonator | Alternating red/blue frequency charges; killing one color detonates all same-frequency enemies | No | Resonance Overload: 3+ charges = 2x radius detonation |
| K03 | Appetite | Slow orb absorbs enemy bullets to grow; player moves INTO fire to feed it | No | Critical Mass: 15+ absorptions = 3x radius, spawns 3 mini-orbs |
| K04 | Turncoat Beam | Converts highest-HP enemy into guided missile (direction = away from player), pierces allies | No | Turncoat Swarm: 2 simultaneous missiles, mutual collision = 300px AoE |
| K05 | Ripcord | Plant anchor; tether LINE damages enemies player weaves through (12 DPS); stored detonation | Yes (plant/detonate) | Dead Man's Switch: taking damage = instant 150% detonation |
| K06 | Molt | Active button sheds ship as autonomous turret (power scales with HP lost); pilot fast unarmed form | Yes (trigger molt) | Metamorphosis: re-form gains +30% dmg/+20% spd; 1 HP = 3x fire rate |
| K07 | Afterimage | Ghost ship follows 3s-ago position, fires independently; fire rate scales with ghost distance | No | Crossfire amplification when player + ghost both target same enemy |
| K08 | Counterbattery | Every 3s intercepts 3-7 nearest enemy projectiles, converts to homing counter-shots at 120% speed; "Returned" status on hit enemies | No | Saturation Fire: volley kills 3+ = 1.5s intercept window, double volleys |

**CONTROL WEAPONS (C01–C08)**
| ID | Name | Core Mechanic (one line) | Active Button | L3 Climax |
|----|------|--------------------------|--------------|-----------|
| C01 | Tidal Lock | Tethers strongest enemy at 250px; player movement swings it as wrecking ball; damage = speed × HP | No | Supermassive: tether TWO enemies, mutual collision = both explode 200px |
| C02 | Parallax Drift | Every 5s displaces all enemies 300px perpendicular to movement; targetable afterimages remain; kill ghost = kill real | No | Parallax Collapse: snap-back deals 1 dmg per 10px displacement, splash |
| C03 | Echo Chamber | Placed zone where damage echoes at 110% (amplifier); cascades up to 4× | Yes (place zone) | Feedback Loop: 6+ echoes in 3s = 200 dmg AoE, zone radius doubles |
| C04 | Undertow | Placed anchor; energy river flows anchor→player; enemies in current dragged along | Yes (place anchor) | Maelstrom: player crosses own river = 250px whirlpool, enemies freeze 3s |
| C05 | Gravity Stitch | Links 2 enemies in orbit; killing one slingshots the other through allies; TIMING = direction | No | Gravity Cascade: slingshot kills trigger further slingshots; 400px+ shots curve back |
| C06 | Signal Scramble | Scrambled enemies copy the last weapon hit they received and fire it at allies | No | Broadcast Jam: scrambled sync and fire strongest copy simultaneously at 100% |
| C07 | Behavioral Override | Promotes strongest enemy to elite ally (1.5× size, 2× HP, blue); chain recruits on kill; simultaneous self-destruct | No | Command Chain: 3 total overridden; 150px rally aura; final simultaneous 200px explosion |
| C08 | Quarantine Buoy | Placed buoy sticks enemies (2s); grows per enemy; 3 absorbed = impassable wall (12s) | Yes (place buoy) | Pandemic Protocol: wall expiry infects area; 10+ infected = PANDEMIC pulse 50 dmg |

**ASSIST WEAPONS (A01–A08)**
| ID | Name | Core Mechanic (one line) | Active Button | L3 Climax |
|----|------|--------------------------|--------------|-----------|
| A01 | Corrosion Index | Player leaves corrosive trail; stacks on revisit (max 5); Toxic Bloom expands zones on enemy death | No | Toxic Bloom: 5-stack bloomed zones slow 40%; zones chain-expand on kills |
| A02 | Quantum Tithe | 35% XP orbs become golden Quantum (2× XP, 2s window); miss = Debt Orb (−XP); INFLATION every 45s | No | Market Crash: collect 5 Quantum in a row = ALL visible orbs go Quantum 3s |
| A03 | Pressure Vessel | Gauge fills from dealing damage; vent (button) before 100% or take backfire; sweet-spot Meltdown at 95–99% | Yes (vent) | Meltdown at 95–99%: 2× radius, 2× dmg, 3s invulnerability, +1 HP |
| A04 | Tripwire Constellation | Drop beacons → tripwire network; geometric patterns grant bonuses: Triangle/Square/Pentagon/Hexagram | No | Hexagram: 6 beacons imprisons ALL enemies inside (no move/fire, 15 DPS, 8s) |
| A05 | Pyrrhic Engine | Each level sacrifices 1 max HP for orbiting Ghost Heart turrets; consume heart = heal (permanent loss) | Yes (consume heart) | FURY at 1 HP: +50% fire rate, 80px splash on all attacks; 3 Hearts volley |
| A06 | Guillotine Protocol | Execute threshold = kill streak × 2% (cap 50%); streak break resets; instant kills below threshold | No | Death Sentence at streak 25: all enemies below 50% HP auto-execute for 5s |
| A07 | Harmonic Relay | Records full damage sequence per enemy; every 3rd kill replays best at 6× speed on new target | No | Mastercut: replays apply status effects; kill via replay = instant chain replay ("ENCORE!") |
| A08 | Void Gate | Active button rewinds ALL enemies to positions + HP from 3–4s ago; kills in window stay dead | Yes (rewind) | L3: also undoes player damage taken in that window |

**Active button weapons (6 total, priority order):** K05 Ripcord → A08 Void Gate → K06 Molt → A03 Pressure Vessel → C03 Echo Chamber → C04 Undertow → C08 Quarantine Buoy
*(A05 Pyrrhic Engine consume-heart is a secondary reactive input, not counted against the 6-button cap)*

**Premium Control×Kill pairs (one per control weapon):**
C01+K01 · C02+K03 · C03+K05 · C04+K03 · C05+K02 · C06+K08 · C07+K01 · C08+K05

**9 Three-Way Archetypes:** The Banker (K01+C07+A02) · The Demolisher (K02+C05+A03) · The Glutton (K03+C04+A01) · The Puppeteer (K04+C06+A07) · The Wire Dancer (K05+C03+A04) · The Berserker (K06+C01+A05) · The Executioner (K07+C08+A06) · The Time Lord (A08+C02+A03) · The Reflector (K08+C06+A03)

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
