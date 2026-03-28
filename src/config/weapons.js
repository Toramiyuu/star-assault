/**
 * Phase 13: 40-weapon config registry for Survivor.io-style auto-fire system.
 *
 * Each entry: id, name, category, evolutionPassive
 *
 * Categories:
 *   omnidirectional  — fires in all directions simultaneously
 *   auto-targeting   — seeks nearest/highest-HP enemy automatically
 *   facing-direction — fires where player is moving (stationary = upward)
 *   bounce           — projectiles bounce off walls or enemies
 *   chain            — damage chains between enemies
 *   orbital          — weapons orbit or are placed around the player
 *   zone-denial      — creates persistent damage zones on the ground
 *   status           — applies DoT, freeze, slow, or other status effects
 *   movement         — weapon behavior depends on player movement
 *
 * evolutionPassive: the support passive ID that unlocks L5 evolution for this weapon.
 *   null = evolution deferred to a future phase (per CONTEXT.md deferred list).
 *
 * Support passives (defined in plan 13-02):
 *   PS01 — Speed passive (evolves Pulse Ring)
 *   PS02 — Defense passive (evolves Plasma Aura)
 *   PS03 — Fire Rate passive (evolves Tracker Bolts)
 *   PS04 — Damage passive (evolves Railgun, Arc Discharge)
 */

export const WEAPON_CONFIGS = {
  // ─── Omnidirectional / Aura (W01–W05) ────────────────────────────────────
  W01: {
    id: 'W01',
    name: 'Pulse Ring',
    category: 'omnidirectional',
    evolutionPassive: 'PS01', // Speed passive
    source: 'Lightchaser (Survivor.io)',
    description: '360° bullet ring every 0.5s',
    glowColor: 0x44ddff, // cyan — rings of energy (VFX-03)
  },
  W02: {
    id: 'W02',
    name: 'Plasma Aura',
    category: 'omnidirectional',
    evolutionPassive: 'PS02', // Defense passive
    source: 'Garlic (Vampire Survivors)',
    description: 'Constant damage aura, no projectile',
    starterEligible: false, // support weapon — pairs with a damage dealer
    glowColor: 0xff44ff, // magenta — aura energy (VFX-03)
  },
  W03: {
    id: 'W03',
    name: 'Ion Strike',
    category: 'omnidirectional',
    evolutionPassive: null,
    source: 'Lightning Ring (VS / Halls of Torment)',
    description: 'Random enemy hit every 4s',
    starterEligible: false, // too slow and unreliable solo at L1
    glowColor: 0xffff44, // yellow — lightning (VFX-03)
  },
  W04: {
    id: 'W04',
    name: 'Extinction Pulse',
    category: 'omnidirectional',
    evolutionPassive: null,
    source: 'Troll Bomb (Vampire Survivors)',
    description: 'Full-screen area wipe, 12s cooldown',
    starterEligible: false, // 12s cooldown, nothing happens in first 12s
    glowColor: 0xff2200, // deep red — destruction (VFX-03)
  },
  W05: {
    id: 'W05',
    name: 'Repulsor',
    category: 'omnidirectional',
    evolutionPassive: null,
    source: 'Seismic Repulsor (Deep Rock Galactic: Survivors)',
    description: 'Knockback pulse every 2s',
    starterEligible: false, // no damage, only pushes
    glowColor: 0x88ffaa, // mint green — force push (VFX-03)
  },

  // ─── Auto-targeting (W06–W09) ─────────────────────────────────────────────
  W06: {
    id: 'W06',
    name: 'Tracker Bolts',
    category: 'auto-targeting',
    evolutionPassive: 'PS03', // Fire Rate passive
    source: 'Kunai (Survivor.io)',
    description: 'Homing darts, auto-aim nearest enemy',
    glowColor: 0x44ff44, // green — homing trackers (VFX-03)
  },
  W07: {
    id: 'W07',
    name: 'Smart Rifle',
    category: 'auto-targeting',
    evolutionPassive: null,
    source: 'LOK-1 (Deep Rock Galactic: Survivors)',
    description: 'Locks highest-HP enemy, burst fire',
    glowColor: 0xff8800, // orange — burst fire (VFX-03)
  },
  W08: {
    id: 'W08',
    name: 'Seeker Wand',
    category: 'auto-targeting',
    evolutionPassive: null,
    source: 'Magic Wand (Vampire Survivors)',
    description: 'Constant homing fire, no cooldown gap',
    glowColor: 0xcc88ff, // lavender — magic homing (VFX-03)
  },
  W09: {
    id: 'W09',
    name: 'Phantom Needles',
    category: 'auto-targeting',
    evolutionPassive: null,
    source: 'Phantom Needles (Halls of Torment)',
    description: 'Fast melee burst to nearby enemies',
    glowColor: 0xddddff, // ghost white — phantom (VFX-03)
  },

  // ─── Facing direction (W10–W15) ───────────────────────────────────────────
  W10: {
    id: 'W10',
    name: 'Railgun',
    category: 'facing-direction',
    evolutionPassive: 'PS04', // Damage passive
    source: 'Revolver (Survivor.io)',
    description: 'Slow high-damage pierce shot in facing direction',
    glowColor: 0xffffff, // white — high energy beam (VFX-03)
  },
  W11: {
    id: 'W11',
    name: 'Spread Cannon',
    category: 'facing-direction',
    evolutionPassive: null,
    source: 'Shotgun (Survivor.io)',
    description: '5-bullet fan in facing direction',
    glowColor: 0xffcc44, // gold — shotgun scatter (VFX-03)
  },
  W12: {
    id: 'W12',
    name: 'Laser Cross',
    category: 'facing-direction',
    evolutionPassive: null,
    source: 'Laser Launcher (Survivor.io)',
    description: 'Rotating dual beam X → spiral in facing direction',
    glowColor: 0xff4488, // crimson pink — laser (VFX-03)
  },
  W13: {
    id: 'W13',
    name: 'Forward Beam',
    category: 'facing-direction',
    evolutionPassive: null,
    source: 'Vento Sacro (Vampire Survivors)',
    description: 'Continuous narrow beam ahead',
    glowColor: 0x44ffdd, // teal — focused beam (VFX-03)
  },
  W14: {
    id: 'W14',
    name: 'Plasma Whip',
    category: 'facing-direction',
    evolutionPassive: null,
    source: 'Whip (Vampire Survivors)',
    description: 'Melee arc alternating left/right',
    glowColor: 0xff44aa, // hot pink — plasma (VFX-03)
  },
  W15: {
    id: 'W15',
    name: 'Plasma Torch',
    category: 'facing-direction',
    evolutionPassive: null,
    source: "Dragon's Breath (Halls of Torment)",
    description: 'Continuous fire cone in facing direction',
    glowColor: 0xff9922, // deep orange — flame torch (VFX-03)
  },

  // ─── Bounce / physics (W16–W19) ───────────────────────────────────────────
  W16: {
    id: 'W16',
    name: 'Plasma Orb',
    category: 'bounce',
    evolutionPassive: null,
    source: 'Soccer Ball (Survivor.io)',
    description: 'Bouncing orb, splits on hit',
    glowColor: 0xdd66ff, // violet — plasma orb (VFX-03)
  },
  W17: {
    id: 'W17',
    name: 'Seeking Disk',
    category: 'bounce',
    evolutionPassive: null,
    source: 'Bananarang (Mega Bonk)',
    description: 'Arcs out + auto-returns to player',
    glowColor: 0x88ddff, // sky blue — seeking disk (VFX-03)
  },
  W18: {
    id: 'W18',
    name: 'Ricochet Round',
    category: 'bounce',
    evolutionPassive: null,
    source: 'Runetracer (Vampire Survivors)',
    description: 'Wall-bounce infinite pierce',
    glowColor: 0xffaa44, // amber — ricocheting (VFX-03)
  },
  W19: {
    id: 'W19',
    name: 'Beam Lancer',
    category: 'bounce',
    evolutionPassive: null,
    source: 'Breach Cutter (Deep Rock Galactic: Survivors)',
    description: '2 projectiles + damage beam between them',
    glowColor: 0x66ff88, // spring green — beam lancer (VFX-03)
  },

  // ─── Chain / arc (W20–W22) ────────────────────────────────────────────────
  W20: {
    id: 'W20',
    name: 'Arc Discharge',
    category: 'chain',
    evolutionPassive: 'PS04', // Damage passive
    source: 'Lightning Emitter (Survivor.io)',
    description: 'Chain lightning, boss priority',
    glowColor: 0x4488ff, // electric blue — arcs (VFX-03)
  },
  W21: {
    id: 'W21',
    name: 'Shock Net',
    category: 'chain',
    evolutionPassive: null,
    source: 'Voltaic Fence (Deep Rock Galactic: Survivors)',
    description: 'Deploy 2 nodes, electricity arcs between',
    glowColor: 0x88aaff, // periwinkle — electric net (VFX-03)
  },
  W22: {
    id: 'W22',
    name: 'Explosive Chain',
    category: 'chain',
    evolutionPassive: null,
    source: 'Combust (Death Must Die)',
    description: 'Killed enemies explode, cascades to nearby',
    starterEligible: false, // needs kills to trigger — useless until you already have a damage weapon
    glowColor: 0xff6644, // coral — explosion chain (VFX-03)
  },

  // ─── Orbital / summon (W23–W27) ───────────────────────────────────────────
  W23: {
    id: 'W23',
    name: 'Orbital Drones',
    category: 'orbital',
    evolutionPassive: null,
    source: 'King Bible (Vampire Survivors)',
    description: 'Spinning orbs orbit player, contact damage',
    glowColor: 0x88ff44, // lime — orbital (VFX-03)
  },
  W24: {
    id: 'W24',
    name: 'Shield Satellites',
    category: 'orbital',
    evolutionPassive: null,
    source: 'Guardian (Survivor.io)',
    description: '3 panels orbit player, intercept bullets',
    starterEligible: false, // pure defense, useless vs melee grunts
    glowColor: 0x44ccff, // cerulean — shield (VFX-03)
  },
  W25: {
    id: 'W25',
    name: 'Gravity Well',
    category: 'orbital',
    evolutionPassive: null,
    source: 'Void Power (Survivor.io)',
    description: 'Black hole + shield generator orbiting player',
    starterEligible: false, // no direct damage solo
    glowColor: 0x6622cc, // deep purple — gravity (VFX-03)
  },
  W26: {
    id: 'W26',
    name: 'Soul Ring',
    category: 'orbital',
    evolutionPassive: null,
    source: 'King Bible (Vampire Survivors)',
    description: 'Ring of blasts orbits player clockwise',
    glowColor: 0xaaffcc, // seafoam — soul (VFX-03)
  },
  W27: {
    id: 'W27',
    name: 'Drone Swarm',
    category: 'orbital',
    evolutionPassive: null,
    source: 'Shredder Swarm (Deep Rock Galactic: Survivors)',
    description: '5 attack drones, 8s lifetime each',
    glowColor: 0xffdd44, // bright gold — drone swarm (VFX-03)
  },

  // ─── Zone / area denial (W28–W33) ─────────────────────────────────────────
  W28: {
    id: 'W28',
    name: 'Nova Bomb',
    category: 'zone-denial',
    evolutionPassive: null,
    source: 'Molotov (Survivor.io)',
    description: 'Thrown + 3s lingering fire zone',
    glowColor: 0xff4444, // red — explosive (VFX-03)
  },
  W29: {
    id: 'W29',
    name: 'Space Mine',
    category: 'zone-denial',
    evolutionPassive: null,
    source: 'Modular Mine (Survivor.io)',
    description: 'Proximity mines deployed every 3s',
    starterEligible: false, // 1s arm delay + 3s deploy, dead in wave 1 before first mine activates
    glowColor: 0xaaaa44, // olive — mine caution (VFX-03)
  },
  W30: {
    id: 'W30',
    name: 'Rain Strike',
    category: 'zone-denial',
    evolutionPassive: null,
    source: 'Santa Water (Vampire Survivors)',
    description: 'Shells fall from top of screen',
    glowColor: 0x77bbff, // steel blue — rain shells (VFX-03)
  },
  W31: {
    id: 'W31',
    name: 'Cryo Bolt',
    category: 'zone-denial',
    evolutionPassive: null,
    source: 'Cold (Deep Rock Galactic: Survivors)',
    description: 'Pierce shot, freezes target 1.5s',
    glowColor: 0x88eeff, // ice teal — cryo (VFX-03)
  },
  W32: {
    id: 'W32',
    name: 'Frost Pulse',
    category: 'zone-denial',
    evolutionPassive: null,
    source: 'Clock Lancet (Vampire Survivors) + Frost (Halls of Torment)',
    description: 'Expanding frost ring, slows and freezes enemies',
    glowColor: 0x44ffff, // ice blue — frost (VFX-03)
  },
  W33: {
    id: 'W33',
    name: 'Phase Trap',
    category: 'zone-denial',
    evolutionPassive: null,
    source: 'Arcane Rift (Halls of Torment)',
    description: 'Deploys rift zone at current player position',
    starterEligible: false, // slow DoT, enemies walk through before significant damage
    glowColor: 0xbb44ff, // arcane purple — phase rift (VFX-03)
  },

  // ─── Status / DoT (W34–W37) ───────────────────────────────────────────────
  W34: {
    id: 'W34',
    name: 'Inferno Trail',
    category: 'status',
    evolutionPassive: null,
    source: 'Combust (Death Must Die)',
    description: 'Fire zones linger at kill positions',
    starterEligible: false, // triggered on kills — needs another weapon to get first kill
    glowColor: 0xff6600, // fire orange — flames (VFX-03)
  },
  W35: {
    id: 'W35',
    name: 'Chakram',
    category: 'status',
    evolutionPassive: null,
    source: 'Ring Blades (Halls of Torment)',
    description: 'Alternating left/right blades, physically return',
    glowColor: 0xddaa44, // bronze — spinning blade (VFX-03)
  },
  W36: {
    id: 'W36',
    name: 'EMP Burst',
    category: 'status',
    evolutionPassive: null,
    source: 'EMP (Deep Rock Galactic: Survivors)',
    description: 'Disables enemy bullets 3s, no direct damage',
    starterEligible: false, // zero damage — useless vs melee enemies in early waves
    glowColor: 0x44ddcc, // electric teal — EMP (VFX-03)
  },
  W37: {
    id: 'W37',
    name: 'Poison Mist',
    category: 'status',
    evolutionPassive: null,
    source: 'Poison (Death Must Die)',
    description: 'Stacking DoT cloud',
    starterEligible: false, // DoT too weak at L1, dies before stacks build
    glowColor: 0x66cc22, // toxic green — poison (VFX-03)
  },

  // ─── Movement-interactive (W38–W40) ───────────────────────────────────────
  W38: {
    id: 'W38',
    name: 'Slipstream',
    category: 'movement',
    evolutionPassive: null,
    source: 'Thousand Edge (Vampire Survivors)',
    description: 'Fires in movement direction',
    starterEligible: false, // fires only while moving — confusing mechanic as first weapon
    glowColor: 0x44ffaa, // aquamarine — slipstream (VFX-03)
  },
  W39: {
    id: 'W39',
    name: 'Void Coil',
    category: 'movement',
    evolutionPassive: null,
    source: 'Hailstorm (Halls of Torment)',
    description: 'Builds power while moving, detonates when stopped',
    starterEligible: false, // requires learning charge mechanic, bad first impression
    glowColor: 0x9944ff, // void purple — charged coil (VFX-03)
  },
  W40: {
    id: 'W40',
    name: 'Charged Bolt',
    category: 'facing-direction',
    evolutionPassive: null,
    source: 'Crossbow (20 Minutes Till Dawn)',
    description: 'Auto-charges 2s, fires massive pierce shot',
    glowColor: 0xffee88, // warm yellow — charged shot (VFX-03)
  },
};

/**
 * Per-level stats for pause screen & upgrade card display.
 * Mirrors actual weapon LEVEL_DATA values.
 */
export const WEAPON_STATS = {
  W01: { name: 'Pulse Ring', levels: [
    { dmg: 12, interval: 1.5, special: '4 bullets, 2 pierce, 360\u00b0' },
    { dmg: 20, interval: 1.1, special: '6 bullets, 2 pierce, 360\u00b0' },
    { dmg: 32, interval: 0.8, special: '8 bullets, 2 pierce, 360\u00b0' },
    { dmg: 45, interval: 0.6, special: '12 bullets, 2 pierce, splash' },
  ]},
  W06: { name: 'Tracker Bolts', levels: [
    { dmg: 18, interval: 1.4, special: '1 homing dart' },
    { dmg: 24, interval: 1.0, special: '2 homing darts' },
    { dmg: 32, interval: 0.7, special: '3 homing darts' },
    { dmg: 45, interval: 0.5, special: '5 darts, split on kill' },
  ]},
  W10: { name: 'Railgun', levels: [
    { dmg: 50, interval: 2.5, special: 'Pierce-all' },
    { dmg: 85, interval: 2.0, special: 'Pierce-all' },
    { dmg: 130, interval: 1.5, special: 'Twin beams, pierce-all' },
    { dmg: 180, interval: 1.2, special: 'Triple beams, pierce-all' },
  ]},
  W14: { name: 'Plasma Whip', levels: [
    { dmg: 22, interval: 1.1, special: '150px arc' },
    { dmg: 38, interval: 0.85, special: '175px arc' },
    { dmg: 60, interval: 0.65, special: '200px arc' },
    { dmg: 90, interval: 0.5, special: 'Both sides, kills explode' },
  ]},
  W18: { name: 'Ricochet Round', levels: [
    { dmg: 20, interval: 1.5, special: '3s bounce' },
    { dmg: 32, interval: 1.2, special: '3.5s bounce' },
    { dmg: 48, interval: 0.9, special: '\u00d72, 4.2s bounce' },
    { dmg: 65, interval: 0.7, special: '\u00d73, 5s, wall fragments' },
  ]},
  W20: { name: 'Arc Discharge', levels: [
    { dmg: 8, interval: 2.0, special: '3 chains' },
    { dmg: 15, interval: 1.6, special: '4 chains' },
    { dmg: 22, interval: 1.2, special: '5 chains + stun' },
    { dmg: 30, interval: 0.9, special: '6 chains, arcs back' },
  ]},
  W23: { name: 'Orbital Drones', levels: [
    { dmg: 18, interval: 0.3, special: '2 orbs, 130px orbit' },
    { dmg: 26, interval: 0.3, special: '3 orbs, 150px orbit' },
    { dmg: 36, interval: 0.3, special: '4 orbs, 170px orbit' },
    { dmg: 50, interval: 0.3, special: '5 orbs, 190px, trail' },
  ]},
  W28: { name: 'Nova Bomb', levels: [
    { dmg: 8, interval: 6.0, special: '8 DMG/tick, 80px, 2.5s burn' },
    { dmg: 14, interval: 5.0, special: '14 DMG/tick, 100px, 3s burn' },
    { dmg: 22, interval: 4.0, special: '22 DMG/tick, 130px, 3.5s burn' },
    { dmg: 32, interval: 3.5, special: '32 DMG/tick \u00d72 bombs, 160px, 4s' },
  ]},
  W32: { name: 'Frost Pulse', levels: [
    { dmg: 5, interval: 0.5, special: '160px aura, 30% slow' },
    { dmg: 8, interval: 0.5, special: '200px aura, 50% slow' },
    { dmg: 14, interval: 0.5, special: '240px aura, freeze on 3 stacks' },
    { dmg: 22, interval: 0.5, special: '300px aura, instant freeze + shatter' },
  ]},
  W34: { name: 'Inferno Trail', levels: [
    { dmg: 10, interval: 0, special: '10 DMG/0.3s, 60px zone, 3s' },
    { dmg: 18, interval: 0, special: '18 DMG/0.3s, 70px zone, 4s' },
    { dmg: 28, interval: 0, special: '28 DMG/0.3s, 90px zone, 5s' },
    { dmg: 40, interval: 0, special: '40 DMG/0.3s, 110px wildfire, 6s' },
  ]},
};

/**
 * Stat ratings (1-5) for weapon comparison on cards.
 * DMG = damage per hit, SPD = fire rate, RNG = range, AOE = targets/area
 */
export const WEAPON_RATINGS = {
  W01: { dmg: 2, spd: 3, rng: 3, aoe: 4 },  // 360° ring, moderate all-round
  W06: { dmg: 2, spd: 3, rng: 5, aoe: 1 },  // Homing, reliable single-target
  W10: { dmg: 5, spd: 1, rng: 5, aoe: 2 },  // Sniper, huge dmg, slow, pierces line
  W14: { dmg: 5, spd: 4, rng: 1, aoe: 2 },  // Melee, devastating up close
  W18: { dmg: 3, spd: 3, rng: 4, aoe: 3 },  // Bouncing chaos coverage
  W20: { dmg: 1, spd: 2, rng: 4, aoe: 5 },  // Tags many, low damage each
  W23: { dmg: 2, spd: 5, rng: 1, aoe: 3 },  // Constant passive orbit
  W28: { dmg: 4, spd: 1, rng: 3, aoe: 4 },  // Big burst + burn zone
  W32: { dmg: 1, spd: 5, rng: 2, aoe: 4 },  // Crowd control, freeze utility
  W34: { dmg: 3, spd: 3, rng: 2, aoe: 3 },  // Fire zones on kills
};
