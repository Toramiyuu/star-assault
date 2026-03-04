# Phase 13: Survivor.io Weapon Overhaul - Context

**Gathered:** 2026-03-04
**Status:** Ready for planning

<domain>
## Phase Boundary

Replace the Phase 11 K/C/A 24-weapon system entirely with a Survivor.io-style auto-fire weapon system. All weapons fire automatically — no F button, no ACT button. Player only moves. Implement a 40-weapon pool, 5-slot cap, 5 levels per weapon with evolution at L5, facing-direction mechanic, and 360° enemy spawning from all screen edges. Delete all Phase 11 weapon code (K01-K08, C01-C08, A01-A08 classes, StarterSelectScene repurposed).

</domain>

<decisions>
## Implementation Decisions

### Weapon system core
- **No fire button at all** — all 40 weapons auto-fire on their own timers
- **5 weapon slots maximum** (same as Survivor.io), hard cap
- **5 levels per weapon** (not 3) — stats improve each level
- **Evolution at level 5** — weapon reaches L5 + matching support passive = evolved form with behavior change
- **6 support passive slots** (stat upgrades, not weapons) — 5 weapons + 6 passives = 11 total skills
- **Starter selection** — draw 3 random weapons from the full 40-weapon pool at run start, player picks 1

### Facing direction mechanic
- Directional weapons fire in **facing direction** — in our mobile portrait game, facing = movement joystick direction
- When stationary, facing defaults to **upward** (toward enemies)
- Weapons using facing direction: Spread Cannon (W11), Railgun (W10), Laser Cross (W12), Forward Beam (W13), Plasma Whip (W14), Plasma Torch (W15), Charged Bolt (W40)
- All other weapons are omnidirectional, auto-targeting, orbital, or zone-based

### Enemy spawning — all 4 edges
- Enemies must spawn from **all 4 screen edges** (top, bottom, left, right), not just top
- Player starts center-screen
- Creates 360° pressure — player must move and face threats from all directions
- Enemy density can reach hundreds on screen — needs culling/cap strategy

### Damage number display
- Follow Survivor.io style: floating numbers rise from hit point
- Crit numbers visually distinct (different color/size)
- Already have FloatingTextManager — adapt it to match Survivor.io hit feel

### Phase 11 code removal
- **Delete all K01-K08 weapon class files** (src/weapons/K*.js)
- **Delete all C01-C08 weapon class files** (src/weapons/C*.js)
- **Delete all A01-A08 weapon class files** (src/weapons/A*.js)
- **Repurpose StarterSelectScene** — keep the 3-card pick UI but simplify: draw 3 from all 40 weapons, no K/C/A categories
- **Remove ACT button and F key** from GameScene
- **Remove K/C/A slot cap logic** from UpgradeManager — replace with simple 5-weapon count cap

### Weapon roster — all 40 weapons
All sourced from real games, no originals invented. Full list:

**Omnidirectional/Aura (W01-W05)**
- W01 Pulse Ring — Lightchaser (SIO) — 360° bullet ring every 0.5s
- W02 Plasma Aura — Garlic (VS) — constant damage aura, no projectile
- W03 Ion Strike — Lightning Ring (VS/HoT) — random enemy hit every 4s
- W04 Extinction Pulse — Troll Bomb (VS) — full-screen area wipe, 12s cooldown
- W05 Repulsor — Seismic Repulsor (DRG) — knockback pulse every 2s

**Auto-targeting (W06-W09)**
- W06 Tracker Bolts — Kunai (SIO) — homing darts, auto-aim nearest
- W07 Smart Rifle — LOK-1 (DRG) — locks highest-HP enemy, burst fire
- W08 Seeker Wand — Magic Wand (VS) — constant homing fire, no cooldown gap
- W09 Phantom Needles — HoT — fast melee burst to nearby enemies

**Facing direction (W10-W15)**
- W10 Railgun — Revolver (SIO) — slow high-damage pierce shot
- W11 Spread Cannon — Shotgun (SIO) — 5-bullet fan
- W12 Laser Cross — Laser Launcher (SIO) — rotating dual beam X → spiral
- W13 Forward Beam — Vento Sacro (VS) — continuous narrow beam ahead
- W14 Plasma Whip — Whip (VS) — melee arc alternating L/R
- W15 Plasma Torch — Dragon's Breath (HoT) — continuous fire cone

**Bounce/physics (W16-W19)**
- W16 Plasma Orb — Soccer Ball (SIO) — bouncing, splits on hit
- W17 Seeking Disk — Bananarang (Mega Bonk) — arc out + auto-return
- W18 Ricochet Round — Runetracer (VS) — wall-bounce infinite pierce
- W19 Beam Lancer — Breach Cutter (DRG) — 2 projectiles + damage beam between

**Chain/arc (W20-W22)**
- W20 Arc Discharge — Lightning Emitter (SIO) — chain lightning, boss priority
- W21 Shock Net — Voltaic Fence (DRG) — deploy 2 nodes, electricity arcs between
- W22 Explosive Chain — Combust (DMD) — killed enemies explode, cascades

**Orbital/summon (W23-W27)**
- W23 Orbital Drones — Type-A/B (SIO) — 2 drones orbit firing missiles
- W24 Shield Satellites — Guardian (SIO) — 3 panels intercept bullets
- W25 Gravity Well — Void Power (SIO) — black hole + shield gen
- W26 Soul Ring — King Bible (VS) — ring of blasts orbits clockwise
- W27 Drone Swarm — Shredder Swarm (DRG) — 5 attack drones, 8s lifetime

**Zone/area denial (W28-W33)**
- W28 Nova Bomb — Molotov (SIO) — thrown + 3s lingering fire zone
- W29 Space Mine — Modular Mine (SIO) — proximity mines every 3s
- W30 Rain Strike — Santa Water (VS) — shells fall from top of screen
- W31 Cryo Bolt — Cold (DRG) — pierce shot, freezes 1.5s
- W32 Frost Cross — Frost Avalanche (HoT) — 4 diagonal frost shots
- W33 Phase Trap — Arcane Rift (HoT) — deploys rift zone at current position

**Status/DoT (W34-W37)**
- W34 Inferno Trail — Combust (DMD) — fire zones linger at kill positions
- W35 Chakram — Ring Blades (HoT) — alternating L/R blades, physically return
- W36 EMP Burst — DRG — disables enemy bullets 3s, no damage
- W37 Poison Mist — Poison (DMD) — stacking DoT cloud

**Movement-interactive (W38-W40)**
- W38 Slipstream — Thousand Edge (VS) — fires in movement direction
- W39 Void Coil — Hailstorm (HoT) — builds power while moving, detonates when stopped
- W40 Charged Bolt — Crossbow (20MTD) — auto-charges 2s, fires massive pierce shot

### Claude's Discretion
- Exact evolution pairing (which support passive unlocks each weapon's evolution)
- Weapon fire timers and cooldown values (balance these during implementation)
- Visual appearance of each weapon (use CraftPix assets where available)
- Level-up card text for each weapon's 5 levels
- How many weapons to implement in Phase 13 vs later (recommended: implement all 40 skeletons with at least W01-W20 fully functional)

</decisions>

<specifics>
## Specific Ideas

- "Survivor.io one-for-one replicate exactly what they have, just visually different" — mechanics must match, visuals are space-themed
- Shotgun in Survivor.io fires in facing direction (where player is moving/dragging) — W11 Spread Cannon must do same
- Survivor.io has hundreds of enemies on screen at peak — enemy count system needs to scale to match
- 5 levels per weapon confirmed from Survivor.io research — current 3-level system must be expanded
- Evolution at L5 + support passive = behavioral change (not just stat increase)
- All 40 weapons sourced from: Survivor.io, Vampire Survivors, Deep Rock Galactic: Survivors, Mega Bonk, Death Must Die, Halls of Torment, 20 Minutes Till Dawn
- User explicitly said: "I don't want you to come up with anything original" — every weapon must have a real game source

</specifics>

<deferred>
## Deferred Ideas

- Boss audio (all 3 bosses have zero SFX) — separate phase after weapon overhaul
- Item drops scrolling downward jeopardy system — separate phase
- Full CraftPix asset audit (CP missiles, crystals, props, bonus icons) — separate phase
- Enemy variety (all 4 ship variants per faction, damaged sprites) — separate phase
- Boss 4 and 8 instant-death bug fix — separate phase (after weapons working)
- Weapon evolution UI (how player sees which support passive unlocks evolution) — implement in Phase 13 but UI design TBD
- Brotato tier-fusion system (two identical weapons merge into upgraded tier) — too complex, don't include
- Death Must Die blessing god system — too complex, different game
- Damage type stratification (attack vs spell vs summon damage) — too complex

</deferred>

---

*Phase: 13-survivor-weapon-overhaul*
*Context gathered: 2026-03-04*
