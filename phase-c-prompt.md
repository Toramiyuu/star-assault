# STAR ASSAULT: Phase C - Innovative Gameplay Systems PRD

## Context
Star Assault is a Vampire Survivors-style space horde-survival shooter built in Phaser 3. Phase A (migration, open world, center-lock camera, 1920x1080 landscape, totems, logging) and Phase B (visual polish, particles, shaders, screen shake, damage numbers, combo system) are complete. The game has 9 auto-fire weapons, an open world map (19200x10800), Megabonk-style totems, boss encounters, and full diagnostic logging.

This phase adds 10 innovative gameplay systems that differentiate Star Assault from standard VS clones by leveraging the space setting. Read phase-a-prompt.md and phase-b-prompt.md for full context on existing systems.

## Asset Generation: Ludo AI
For every new visual element described below, use the Ludo MCP to generate sprite assets and animations. The workflow for each asset:
1. Use Ludo's generateWithStyle tool to create the base sprite (provide clear description of what's needed, space/sci-fi art style consistent with existing game assets)
2. For animated elements, use Ludo's animation generation to create sprite sheets (idle pulses, activation sequences, destruction animations)
3. Save all generated assets to the `public/assets/` directory with clear naming: `gravityslingshot-asteroid.png`, `warprift-portal-spritesheet.png`, etc.
4. If Ludo returns an error or unusable result, create a simple placeholder using Phaser's graphics API (circles, rectangles with glow effects) and log a TODO to replace with proper art later
5. All generated sprites should target a consistent pixel-art or semi-stylised sci-fi look. Reference existing game sprites for style matching.

When generating assets with Ludo, use descriptive prompts like:
- "Sci-fi asteroid with visible gravity distortion rings, top-down view, dark space background, glowing blue gravitational field"
- "Spacetime warp rift portal, purple and blue energy tear, animated swirl, top-down 2D game sprite"
- "Damaged sci-fi spaceship emitting smoke, top-down view, distress signal beacon flashing red"
- "Solar flare wave, horizontal wall of orange-yellow energy, seamless tileable, side view for scrolling"

---

## PACING & FREQUENCY OVERVIEW

Not everything should happen at once. The run builds in complexity:

### Minutes 0-2 (Early Game: Learning the Map)
- Basic enemies only, low density
- 1-2 Gravitational Slingshot asteroids visible nearby (teaching the mechanic)
- Ship debris starts accumulating from kills
- First Distress Signal appears at ~90 seconds

### Minutes 2-5 (Mid-Early: Systems Activate)
- First Warp Rift appears at ~2:30
- Beacon placement unlocks at level 5
- Environmental hazards begin (minor asteroid showers)
- Enemy density ramping, debris crafting becomes viable
- Second Distress Signal at ~4:00
- First Blackbox elite spawns at ~3:30

### Minutes 5-10 (Mid Game: Full Systems Online)
- Solar Flare events begin (every 90-120 seconds)
- Warp Rifts appear every 2-3 minutes
- Time Dilation totem type becomes available
- Shield Surfing upgrade path available if shield weapon is equipped
- Weapon Fusion unlocks when first weapon hits max level
- Blackbox elites every 2-3 minutes
- Distress Signals every 3-4 minutes
- Beacon network becomes strategically important

### Minutes 10-15 (Late Game: Chaos)
- All systems active simultaneously
- Solar Flares more frequent (every 60-90 seconds)
- Multiple Warp Rifts can be open at once
- Environmental hazards stack (flare + asteroid storm)
- Beacon defence becomes critical as enemies target them
- Multiple companions from rescued ships

### Minutes 15+ (Endgame: Survival)
- Maximum chaos
- Boss + environmental hazard combos
- Warp Rift pocket dimensions contain mini-bosses
- Black hole environmental hazard introduced (pulls everything toward a point)
- EMP pulses disable weapons for 3 seconds

---

## SYSTEM 1: Gravitational Slingshot

### Concept
Planets and large asteroids scattered across the map have gravity wells. Flying close pulls the player into a curved trajectory. Executed correctly, the player slingshots around at high speed with boosted damage and invulnerability. Mistimed approach causes collision damage.

### Implementation
- Create a `GravityWell` class extending Phaser.GameObjects.Sprite
- Place 8-12 gravity wells across the 19200x10800 world map at fixed positions
- Detection radius: 400px (gravity starts pulling)
- Slingshot activation radius: 150-250px (the sweet spot, close enough for the curve but not collision)
- Collision radius: 80px (too close, take damage)
- When player enters detection radius, apply a perpendicular force vector that curves the player's trajectory around the object
- During active slingshot (player in sweet spot moving above threshold speed):
  - Player becomes invulnerable
  - All weapons deal 3x damage
  - Particle trail intensifies (orange/yellow energy streaks)
  - Screen subtly warps using barrel distortion postFX
  - Camera shake builds during the curve
- Slingshot exit: player launches at 2x normal speed in the tangent direction, speed decays back to normal over 2 seconds
- Visual: gravity well object has visible distortion rings (animated concentric circles), pulsing glow, particles being pulled inward
- Audio cue: rising pitch hum as player approaches, satisfying whoosh on slingshot exit

### Ludo Assets Needed
- Large asteroid/planet sprite (3-4 variants for visual variety)
- Gravity distortion ring animation (concentric circles expanding/contracting)
- Slingshot trail particle texture (elongated energy streak)

### Pacing
- 8-12 placed at map generation, always present
- Player discovers them naturally while exploring
- No respawn needed, they're permanent map features

---

## SYSTEM 2: Ship Debris Crafting

### Concept
Destroyed enemies leave behind floating debris fragments. Collecting enough matching debris auto-assembles a temporary drone companion that orbits the player and fires the defeated enemy type's weapon.

### Implementation
- Create a `Debris` class (small sprite, floats in place with gentle rotation)
- When any enemy dies, 30% chance to spawn 1 debris fragment at death position
- Debris has a `type` property matching the enemy type that spawned it
- Debris persists in world space for 60 seconds then fades out
- Debris has a small magnet radius (100px) so player collects by flying near
- Track debris collected per type in a `debrisInventory` object
- Thresholds to build a drone: 15 fragments of same type
- When threshold is met:
  - Drone auto-assembles with a satisfying construction animation (debris pieces fly together)
  - Camera flash, particle burst, hitstop 40ms
  - Drone sprite appears orbiting player at 150px radius
  - Drone fires the enemy type's weapon at nearest enemy every 1-2 seconds
  - Drone lasts 60 seconds, visual countdown (drone sprite fades as time runs out)
  - Maximum 3 active drones simultaneously
- Drone orbit: each drone offset by 120 degrees (if 3 active), smooth circular orbit
- Drones can be destroyed by boss attacks (adds risk to boss fights)

### Ludo Assets Needed
- Debris fragment sprites (one tinted variant per enemy type, small 16x16)
- Drone sprite per enemy type (small ship/turret, 32x32)
- Construction animation spritesheet (pieces assembling)

### Pacing
- Debris spawns from minute 0 (natural byproduct of killing)
- First drone realistically assembled around minute 2-3
- Becomes a core farming mechanic by mid-game
- Late game: player may have 3 drones orbiting at all times if farming efficiently

---

## SYSTEM 3: Warp Rift Zones

### Concept
Unstable warp rifts randomly tear open on the map. Flying into one teleports the player to a tiny pocket dimension arena packed with elite enemies and premium loot. Survive 15 seconds and return with massive rewards. Die inside and lose a life but respawn in the normal map.

### Implementation
- Create a `WarpRift` class with a dramatic visual (swirling portal, purple/blue energy, spacetime distortion)
- Rift spawns at random world position, announced by:
  - Screen-edge indicator (purple arrow) when within 2x camera viewport
  - Minimap blip (purple pulsing dot)
  - Subtle screen distortion in the rift's direction
- Rift is active for 30 seconds before closing. Visual countdown (rift shrinks as time runs out)
- On player contact with rift:
  - Screen wipe transition (dissolve effect from rexrainbow)
  - Teleport to pocket dimension: a small arena (1920x1080, single screen, no scrolling)
  - Arena has unique background (nebula, different colour palette)
  - 15-second survival timer prominently displayed
  - Elite enemies spawn in rapid waves (2x health, 1.5x speed, 1.5x damage of normal enemies)
  - Premium XP gems (5x value) drop from elite kills
  - Rare weapon upgrade drops guaranteed if player survives
- Survival: dissolve transition back to normal map at same position, rewards kept
- Death: lose one life, respawn in normal map, no rewards kept
- Post-rift: 10-second invulnerability buffer on return (enemies may have swarmed the entry point)
- Late game (15+ minutes): pocket dimensions contain a mini-boss

### Ludo Assets Needed
- Warp rift portal sprite with animation (swirling energy, 128x128)
- Pocket dimension background (nebula/alternate space, 1920x1080 tileable)
- Elite enemy variants (recoloured versions of existing enemies with visual "corrupted" effect)
- Rift closing animation

### Pacing
- First rift: ~2:30 into run
- Frequency: every 2-3 minutes
- Active window: 30 seconds before closing
- Maximum 1 rift open at a time (in normal game), 2 in late game (15+ min)

---

## SYSTEM 4: Weapon Fusion System

### Concept
When any two weapons reach max level, the player can fuse them into a procedurally generated hybrid weapon with blended properties from both parents. Unpredictable, emergent, and unique every run.

### Implementation
- Trigger: when player has 2+ max-level weapons, a "FUSION AVAILABLE" prompt appears
- UI: show the two weapon icons with a merge animation, player confirms or skips
- Fusion algorithm:
  - `projectileType`: inherit from weapon with higher fire rate
  - `damagePerHit`: average of both weapons * 1.3 (fusion bonus)
  - `fireRate`: faster of the two * 0.9
  - `projectileCount`: sum of both (spread + missile = spread missiles)
  - `projectilePattern`: blend (orbital + straight = spiral outward)
  - `specialEffect`: randomly pick one from either parent weapon's effect list, or combine (freeze + burn = "thermal shock" that slows then explodes)
  - `visualColour`: blend both weapon glow colours
- Fused weapon replaces both parent weapons in the weapon slot
- Fused weapon can be levelled further (3 additional levels beyond fusion)
- Name generation: combine both weapon names procedurally ("Laser" + "Spread" = "Laser Spread" or "Scatter Beam")
- Visual: fused projectiles should have a dual-colour glow trail (both parent colours)
- Maximum 2 fusions per run (to prevent getting too broken too fast)
- Some fusions will be weak, some will be overpowered. That's the fun. Log fusion outcomes in game-metrics.json for balancing data.

### Ludo Assets Needed
- Fusion animation spritesheet (two weapon icons merging, energy burst)
- Generic "fused projectile" sprites may not be needed if we blend colours programmatically via tint

### Pacing
- Available once any 2 weapons hit max level (typically around minute 5-8)
- Player can choose to fuse immediately or wait for better weapon combo
- Maximum 2 fusions per run
- Second fusion available when another pair hits max level post-first-fusion

---

## SYSTEM 5: Shield Surfing / Ramming Build

### Concept
The ship's forward shield can be upgraded into an offensive weapon. Ramming enemies at speed deals massive damage and chains through groups. Creates an entirely different playstyle where movement IS the weapon.

### Implementation
- Shield is one of the 9 weapon types (or a new 10th weapon)
- Base shield: blocks 1 hit of damage every 10 seconds (passive defensive)
- Shield upgrade path (5 levels):
  - Level 1: Shield blocks damage (base)
  - Level 2: Shield deals contact damage to enemies (50% of base weapon damage)
  - Level 3: Shield size increases 50%, knockback on contact
  - Level 4: Ramming at speed (above velocity threshold) deals 3x damage and chains through enemies (doesn't stop on contact)
  - Level 5: Ram impact creates a shockwave (AoE damage around impact point, rexrainbow shockwave effect)
- Ram mechanics:
  - Velocity threshold: player must be moving above 80% max speed to trigger ram mode
  - Ram mode visual: shield glows bright, energy builds in front of ship, particle trail intensifies
  - On enemy contact during ram: enemy takes ram damage, player continues through (no collision stop)
  - Chain limit: can ram through maximum 20 enemies per charge before shield needs 3-second cooldown
  - Ram damage scales with speed: faster = more damage
- Synergy with Gravitational Slingshot: slingshot exit speed triggers ram mode automatically, combining the two mechanics
- Visual feedback: screen shake on each ram kill, satisfying crunch, enemy debris sprays in movement direction

### Ludo Assets Needed
- Shield energy effect sprites (front-facing arc, 3-4 colour variants for upgrade levels)
- Ram charge-up animation (energy building in front of ship)
- Shield shockwave impact sprite

### Pacing
- Shield available from weapon pool at any time
- Ram build becomes viable at shield level 3-4 (typically minute 4-6)
- Fully online at level 5 (minute 7-10)
- Becomes dominant playstyle if player commits to shield upgrades

---

## SYSTEM 6: Distress Signal / Escort Events

### Concept
NPC ships send distress signals. Fly to the location, protect the damaged ship while it repairs, and it joins your fleet as a permanent companion with its own weapon.

### Implementation
- Create a `DistressEvent` manager that triggers on a timer
- When triggered:
  - Pick a random world position 2000-4000px from player
  - Show "DISTRESS SIGNAL DETECTED" text with screen-edge indicator (yellow arrow)
  - Minimap shows yellow pulsing dot
  - Distress signal has a 45-second window before the NPC ship is destroyed (if player doesn't arrive)
- On player arrival (within 300px of NPC ship):
  - NPC ship is visually damaged (smoke particles, flickering lights)
  - "PROTECT WHILE REPAIRING" text appears with 30-second countdown bar
  - Enemy spawn rate in the area triples (the danger)
  - NPC ship has a health bar. If enemies destroy it before repairs complete, event fails
  - Player must stay within 500px of NPC (leaving the radius pauses the repair timer)
- On successful protection:
  - NPC ship repair animation (sparks stop, lights stabilise)
  - Ship joins player fleet as a companion
  - Companion follows player at 200px offset, auto-fires its own weapon
  - Each companion has a random weapon type from a pool of 4-5 companion weapons (different from player weapons for variety)
  - Companions have their own health (displayed as small health pips near the companion)
  - Companions can be healed at totems
  - Maximum 3 companions at once
  - Companions persist until destroyed (by boss AoE, environmental hazards, or accumulated damage)
- Companion AI: follow player, maintain formation offset, fire at nearest enemy within range, avoid environmental hazards if possible

### Ludo Assets Needed
- Damaged NPC ship sprites (3-4 variants: cargo ship, fighter, science vessel, transport)
- Repair animation spritesheet (sparks, welding, lights coming online)
- Companion ship sprites (smaller than player ship, distinct designs per weapon type)
- Distress signal beacon sprite (flashing red light)

### Pacing
- First distress signal: ~90 seconds into run
- Frequency: every 3-4 minutes
- Maximum events: 5-6 per run (player won't save all of them)
- Maximum active companions: 3
- Late game: rescued companions are stronger variants

---

## SYSTEM 7: Solar Flare / Environmental Hazard Waves

### Concept
The space environment itself attacks. Solar flares sweep across the map, asteroid storms rain down, EMP pulses disable weapons, and black holes pull everything toward a point. Affects enemies AND player equally.

### Implementation

### 7a. Solar Flare
- Warning: 5-second countdown, screen tints orange/red on the incoming side, directional arrow indicator
- Flare: a wall of fire/energy that sweeps across the entire map width (or height) in one direction
- Speed: crosses the full map in ~4 seconds (fast enough to be threatening, slow enough to dodge with movement)
- Damage: massive (70% player health, instant-kills most normal enemies, 30% boss health)
- Visual: full-width TileSprite with animated fire/plasma texture, bloom effect, screen distortion as it passes
- Smart players position so the flare wipes out enemy clusters behind/beside them
- Flare direction: random (left-to-right, right-to-left, top-to-bottom, bottom-to-top)

### 7b. Asteroid Storm
- Warning: 3-second countdown, "INCOMING ASTEROIDS" text
- Duration: 10 seconds
- Random asteroid sprites fall from random directions, each dealing moderate damage on contact
- Asteroids affect both player and enemies
- Asteroids leave small debris fields (feeds into debris crafting system)
- 8-15 asteroids over the 10-second duration

### 7c. EMP Pulse
- Warning: 2-second countdown, blue electrical crackle across screen edges
- Effect: all weapons (player AND enemy) disabled for 3 seconds
- Player must rely on movement/shield/ram during EMP
- Visual: blue static overlay, weapon icons greyed out, electrical particle effects
- Does NOT disable companions (they use independent systems)

### 7d. Black Hole (Late Game Only, 15+ minutes)
- Warning: 5-second countdown, spacetime distortion visual at spawn point
- Duration: 12 seconds
- Everything within 2000px radius gets pulled toward the center (enemies, projectiles, debris, XP gems, the player)
- Pull strength increases closer to center
- Center contact = instant death (player and enemies)
- Strategic: can be used to cluster enemies for AoE weapons if player stays at the edge of pull
- Visual: dark circle with accretion disk, light bending effect, particles spiraling inward

### Ludo Assets Needed
- Solar flare wall texture (tileable, animated plasma/fire, full screen width)
- Asteroid sprites (4-5 variants, various sizes, rocky/metallic)
- EMP pulse effect overlay
- Black hole sprite with accretion disk animation
- Warning indicator icons per hazard type

### Pacing
- Asteroid storms: start at minute 3, every 2-3 minutes
- Solar flares: start at minute 5, every 90-120 seconds, frequency increases to every 60-90s after minute 10
- EMP pulses: start at minute 7, every 3-4 minutes
- Black holes: start at minute 15, every 4-5 minutes
- Multiple hazard types can overlap in late game (flare + asteroid storm = chaos)
- Never more than 2 hazards active simultaneously

---

## SYSTEM 8: Territory Control / Beacon Network

### Concept
Players place beacons at cleared locations. Beacons create safe zones, and connecting 3 beacons in a triangle creates a territory with passive benefits. Enemies target beacons in later waves.

### Implementation
- Beacon placement unlocks at player level 5
- Player receives 1 beacon every 3 levels after unlock (max 9 beacons per run)
- Placement: dedicated button/input. Places beacon at current player position.
- Individual beacon effects (200px radius):
  - Enemy spawn rate reduced by 30% within radius
  - Player weapon damage +15% within radius
  - Visual: pulsing circle on ground, beacon sprite with light beam upward
- Territory (3 beacons connected):
  - System auto-detects when 3 beacons form a triangle (all within 3000px of each other)
  - Area inside triangle becomes "territory"
  - Territory effects: passive XP generation (1 XP/second), auto-turrets spawn on each beacon point (fires at nearby enemies), player health regen within territory (1 HP/3 seconds)
  - Visual: lines connecting the 3 beacons (energy beams), filled area has a subtle colour tint
- Beacon health: each beacon has 500 HP
- Enemy targeting: from wave 10 onward, 20% of enemies specifically path toward nearest beacon to destroy it
- Destroyed beacon: explosion, territory collapses if triangle broken, beacon is lost permanently
- Beacon repair: player can stand near damaged beacon to repair it (similar to totem activation mechanic, 5 seconds)
- Strategic decisions: cluster beacons for strong territory vs spread for map control

### Ludo Assets Needed
- Beacon sprite (sci-fi pylon/transmitter, top-down, with light beam animation)
- Beacon placement animation (deploying from ship)
- Territory boundary effect (energy line connecting beacons)
- Beacon under attack warning sprite
- Auto-turret sprite (small rotating turret on beacon)

### Pacing
- Unlock: player level 5 (~minute 2-3)
- First beacon placed: ~minute 2-3
- First territory possible: ~minute 5-6 (need 3 beacons, earned every 3 levels)
- Enemy beacon targeting: starts wave 10 (~minute 6-7)
- Late game: managing beacon network is a core strategic layer

---

## SYSTEM 9: Blackbox Bounty System

### Concept
Boss enemies and rare elites drop a "blackbox" data core. Carry it to a scan station to decode it for powerful rewards. While carrying, you're marked and enemies swarm harder. Stack multiple blackboxes for multiplied risk and reward.

### Implementation
- Blackbox drops from: every boss kill (100%), rare elite enemies (10% chance)
- Create a `Blackbox` class (small glowing cube sprite, sits at death position)
- Pickup: player flies over it, blackbox attaches to ship
- While carrying blackbox:
  - Ship has a bright glowing indicator (visible beacon effect)
  - Enemy aggro radius doubles (enemies detect you from further away)
  - Enemy spawn rate +50% per blackbox carried
  - Ship speed reduced by 10% per blackbox (encumbered)
  - Blackbox count shown in UI (glowing cube icons)
  - Player can carry maximum 3 blackboxes simultaneously
- Scan stations: 3-4 fixed positions on the map (different from totems)
  - Shown on minimap as blue dots
  - Visual: tech station/satellite dish sprite
- Delivery: fly to scan station, 3-second decode timer
  - Per blackbox decoded: choice of 3 powerful rewards from a premium pool:
    - Permanent weapon upgrade (skip a level)
    - Permanent stat boost (+20% damage, +15% speed, +25% health)
    - Unique ability unlock (time slow on demand, area nuke cooldown, magnetic pull range doubled)
    - Bonus companion drone
  - Multiple blackboxes decoded at once: rewards multiply (2 boxes = choose from 5 options, 3 boxes = choose from 7 options + guaranteed legendary)
- Dropping blackboxes: if player dies while carrying, blackboxes drop at death position. Can be recollected on respawn if within 30 seconds, otherwise lost.

### Ludo Assets Needed
- Blackbox sprite (glowing data cube, sci-fi, small 24x24 with pulsing animation)
- Scan station sprite (satellite dish/tech terminal, top-down)
- Decode animation (holographic scanning effect)
- "Carrying blackbox" ship glow overlay

### Pacing
- First blackbox: from first boss or elite kill (~minute 3-4)
- Scan station locations revealed on minimap from start
- Typical delivery: 1-2 minutes between pickup and reaching a scan station
- Risk/reward decision every time: deliver 1 quickly and safely, or hold and stack for better rewards
- Late game: carrying 3 blackboxes is extremely dangerous but the legendary reward is worth it

---

## SYSTEM 10: Time Dilation Field

### Concept
A totem/station type that creates a localised time bubble. Inside the bubble, everything moves at 50% speed except the player. Attracts enemies from across the map. When it expires, player is surrounded.

### Implementation
- Time Dilation is a totem subtype (uses the existing totem activation mechanic from Phase A)
- Activation: same as other totems (approach, survive increased spawns for 8-10 seconds)
- Once activated:
  - Circular field appears centered on totem position (radius: 600px)
  - Duration: 20 seconds
  - Inside the field:
    - All enemy movement speed: 50%
    - All enemy bullet speed: 50%
    - All enemy fire rate: 50%
    - Player speed: unchanged (100%)
    - Player fire rate: unchanged (100%)
    - XP value of enemies killed inside field: 2x
  - Visual: the bubble has a visible boundary (shimmering edge, like a soap bubble or energy dome)
    - Inside the bubble: slight blue/purple colour tint, particles move slowly
    - Outside: normal
    - Enemy bullets visibly slow down when entering the field (satisfying visual)
  - Enemies are attracted to the field from 3000px radius (temporal anomaly draws them in)
  - This means by second 15-18, a massive horde is converging on the bubble
- Bubble expiry:
  - 3-second warning (bubble flickers, warning sound)
  - Bubble pops (shockwave effect)
  - All slowed enemies instantly return to normal speed
  - Player has a 2-second speed boost to escape the swarm
  - This creates the "oh shit" moment that makes it memorable
- Strategic: use the 20 seconds of slow-mo to farm XP (2x value), clear as many as possible, then escape before the horde hits full speed

### Ludo Assets Needed
- Time dilation field dome/bubble sprite (shimmering energy boundary, circular)
- Time distortion particle effects (slow-moving sparkles inside field)
- Totem variant sprite (clock/temporal themed, distinct from other totems)
- Bubble pop/collapse animation

### Pacing
- Time Dilation totems appear among the regular totem set
- 2-3 per map (out of the 8-12 total totems)
- Available from minute 5 onward (mid-game, when player is strong enough to handle the post-bubble swarm)
- Once used, totem goes dormant like all other totems

---

## INTEGRATION NOTES

### System Interactions (Emergent Gameplay)
These systems are designed to interact with each other. Some key synergies to ensure work:

- **Slingshot + Shield Ram**: exiting a slingshot at high speed automatically triggers ram mode if shield is levelled. Player can slingshot into an enemy cluster for devastating ram chains.
- **Debris + Warp Rift**: elite enemies in warp rift pocket dimensions drop debris too. Farming a rift can fast-track drone assembly.
- **Solar Flare + Beacon Territory**: beacons within territory are shielded from environmental damage (flares, asteroids). Incentivises territory building for protection.
- **Time Dilation + Blackbox Delivery**: activating a time bubble near a scan station lets you decode blackboxes in safety while enemies approach in slow motion.
- **Companions + Beacon Defence**: companion ships help defend beacons from targeted enemy attacks. More companions = better beacon survival.
- **Black Hole + Gravitational Slingshot**: a black hole near a gravity well creates interesting physics interactions. The pull combines with the slingshot curve.

### Performance Budgets
With all systems active, entity counts will be high. Enforce these limits:
- Maximum debris fragments in world: 200 (oldest despawn first)
- Maximum asteroids active during storm: 15
- Maximum enemies affected by time dilation field: 100 (cull furthest)
- Companion fire rate capped to prevent particle explosion
- Log all entity counts via the diagnostic system. Flag if total entities exceed 500.

### Data Logging
All new systems should log to the existing diagnostic system:
- Slingshot: log each successful slingshot (entry speed, exit speed, damage dealt during, duration)
- Debris: log drone assemblies (type, time, fragments collected)
- Warp Rift: log each rift entered (survival/death, time survived, rewards gained, enemies killed inside)
- Fusion: log each fusion (parent weapons, resulting stats, fusion name)
- Shield Ram: log ram chains (enemies hit per chain, total damage, speed at impact)
- Distress: log each event (responded/ignored, success/fail, companion type gained)
- Hazards: log each hazard (type, enemies killed by hazard, player damage taken)
- Beacons: log placement, territory formation, beacon destruction events
- Blackbox: log pickups, deliveries, rewards chosen, deaths while carrying
- Time Dilation: log activations, enemies killed during, XP earned, survival after expiry

This data feeds back into balancing. After playtesting, review game-metrics.json to identify:
- Which systems are underused (need better visibility/rewards)
- Which systems are overpowered (need tuning)
- Which system combinations create degenerate strategies

### Build Order
Implement in this order (dependencies flow downward):
1. Environmental Hazards (System 7) - foundation for world-feels-alive
2. Gravitational Slingshot (System 1) - map feature, no dependencies
3. Ship Debris Crafting (System 2) - depends on enemy deaths existing
4. Shield Surfing (System 5) - weapon system extension
5. Distress Signal / Escorts (System 6) - companion system
6. Beacon Network (System 8) - territory control
7. Warp Rift Zones (System 3) - pocket dimension, complex but self-contained
8. Blackbox Bounty (System 9) - needs scan stations + elite enemies
9. Weapon Fusion (System 4) - needs max-level weapons
10. Time Dilation (System 10) - totem variant, integrate last

---

## MILESTONE SETUP
When creating this milestone in GSD:
- Milestone name: "Phase C - Innovative Gameplay Systems"
- Version: v3.0
- Each of the 10 systems should be its own phase (following the build order above)
- Each phase should reference this document as source of truth
- Use Ludo MCP for all asset generation within each phase
- Run verification after each system is implemented (does it work, does it interact with existing systems correctly, does FPS stay above 50)
