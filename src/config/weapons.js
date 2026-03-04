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
  },
  W02: {
    id: 'W02',
    name: 'Plasma Aura',
    category: 'omnidirectional',
    evolutionPassive: 'PS02', // Defense passive
    source: 'Garlic (Vampire Survivors)',
    description: 'Constant damage aura, no projectile',
    starterEligible: false, // support weapon — pairs with a damage dealer
  },
  W03: {
    id: 'W03',
    name: 'Ion Strike',
    category: 'omnidirectional',
    evolutionPassive: null,
    source: 'Lightning Ring (VS / Halls of Torment)',
    description: 'Random enemy hit every 4s',
    starterEligible: false, // too slow and unreliable solo at L1
  },
  W04: {
    id: 'W04',
    name: 'Extinction Pulse',
    category: 'omnidirectional',
    evolutionPassive: null,
    source: 'Troll Bomb (Vampire Survivors)',
    description: 'Full-screen area wipe, 12s cooldown',
    starterEligible: false, // 12s cooldown, nothing happens in first 12s
  },
  W05: {
    id: 'W05',
    name: 'Repulsor',
    category: 'omnidirectional',
    evolutionPassive: null,
    source: 'Seismic Repulsor (Deep Rock Galactic: Survivors)',
    description: 'Knockback pulse every 2s',
    starterEligible: false, // no damage, only pushes
  },

  // ─── Auto-targeting (W06–W09) ─────────────────────────────────────────────
  W06: {
    id: 'W06',
    name: 'Tracker Bolts',
    category: 'auto-targeting',
    evolutionPassive: 'PS03', // Fire Rate passive
    source: 'Kunai (Survivor.io)',
    description: 'Homing darts, auto-aim nearest enemy',
  },
  W07: {
    id: 'W07',
    name: 'Smart Rifle',
    category: 'auto-targeting',
    evolutionPassive: null,
    source: 'LOK-1 (Deep Rock Galactic: Survivors)',
    description: 'Locks highest-HP enemy, burst fire',
  },
  W08: {
    id: 'W08',
    name: 'Seeker Wand',
    category: 'auto-targeting',
    evolutionPassive: null,
    source: 'Magic Wand (Vampire Survivors)',
    description: 'Constant homing fire, no cooldown gap',
  },
  W09: {
    id: 'W09',
    name: 'Phantom Needles',
    category: 'auto-targeting',
    evolutionPassive: null,
    source: 'Phantom Needles (Halls of Torment)',
    description: 'Fast melee burst to nearby enemies',
  },

  // ─── Facing direction (W10–W15) ───────────────────────────────────────────
  W10: {
    id: 'W10',
    name: 'Railgun',
    category: 'facing-direction',
    evolutionPassive: 'PS04', // Damage passive
    source: 'Revolver (Survivor.io)',
    description: 'Slow high-damage pierce shot in facing direction',
  },
  W11: {
    id: 'W11',
    name: 'Spread Cannon',
    category: 'facing-direction',
    evolutionPassive: null,
    source: 'Shotgun (Survivor.io)',
    description: '5-bullet fan in facing direction',
  },
  W12: {
    id: 'W12',
    name: 'Laser Cross',
    category: 'facing-direction',
    evolutionPassive: null,
    source: 'Laser Launcher (Survivor.io)',
    description: 'Rotating dual beam X → spiral in facing direction',
  },
  W13: {
    id: 'W13',
    name: 'Forward Beam',
    category: 'facing-direction',
    evolutionPassive: null,
    source: 'Vento Sacro (Vampire Survivors)',
    description: 'Continuous narrow beam ahead',
  },
  W14: {
    id: 'W14',
    name: 'Plasma Whip',
    category: 'facing-direction',
    evolutionPassive: null,
    source: 'Whip (Vampire Survivors)',
    description: 'Melee arc alternating left/right',
  },
  W15: {
    id: 'W15',
    name: 'Plasma Torch',
    category: 'facing-direction',
    evolutionPassive: null,
    source: "Dragon's Breath (Halls of Torment)",
    description: 'Continuous fire cone in facing direction',
  },

  // ─── Bounce / physics (W16–W19) ───────────────────────────────────────────
  W16: {
    id: 'W16',
    name: 'Plasma Orb',
    category: 'bounce',
    evolutionPassive: null,
    source: 'Soccer Ball (Survivor.io)',
    description: 'Bouncing orb, splits on hit',
  },
  W17: {
    id: 'W17',
    name: 'Seeking Disk',
    category: 'bounce',
    evolutionPassive: null,
    source: 'Bananarang (Mega Bonk)',
    description: 'Arcs out + auto-returns to player',
  },
  W18: {
    id: 'W18',
    name: 'Ricochet Round',
    category: 'bounce',
    evolutionPassive: null,
    source: 'Runetracer (Vampire Survivors)',
    description: 'Wall-bounce infinite pierce',
  },
  W19: {
    id: 'W19',
    name: 'Beam Lancer',
    category: 'bounce',
    evolutionPassive: null,
    source: 'Breach Cutter (Deep Rock Galactic: Survivors)',
    description: '2 projectiles + damage beam between them',
  },

  // ─── Chain / arc (W20–W22) ────────────────────────────────────────────────
  W20: {
    id: 'W20',
    name: 'Arc Discharge',
    category: 'chain',
    evolutionPassive: 'PS04', // Damage passive
    source: 'Lightning Emitter (Survivor.io)',
    description: 'Chain lightning, boss priority',
  },
  W21: {
    id: 'W21',
    name: 'Shock Net',
    category: 'chain',
    evolutionPassive: null,
    source: 'Voltaic Fence (Deep Rock Galactic: Survivors)',
    description: 'Deploy 2 nodes, electricity arcs between',
  },
  W22: {
    id: 'W22',
    name: 'Explosive Chain',
    category: 'chain',
    evolutionPassive: null,
    source: 'Combust (Death Must Die)',
    description: 'Killed enemies explode, cascades to nearby',
    starterEligible: false, // needs kills to trigger — useless until you already have a damage weapon
  },

  // ─── Orbital / summon (W23–W27) ───────────────────────────────────────────
  W23: {
    id: 'W23',
    name: 'Orbital Drones',
    category: 'orbital',
    evolutionPassive: null,
    source: 'Type-A/B Drones (Survivor.io)',
    description: '2 drones orbit player, firing missiles',
  },
  W24: {
    id: 'W24',
    name: 'Shield Satellites',
    category: 'orbital',
    evolutionPassive: null,
    source: 'Guardian (Survivor.io)',
    description: '3 panels orbit player, intercept bullets',
    starterEligible: false, // pure defense, useless vs melee grunts
  },
  W25: {
    id: 'W25',
    name: 'Gravity Well',
    category: 'orbital',
    evolutionPassive: null,
    source: 'Void Power (Survivor.io)',
    description: 'Black hole + shield generator orbiting player',
    starterEligible: false, // no direct damage solo
  },
  W26: {
    id: 'W26',
    name: 'Soul Ring',
    category: 'orbital',
    evolutionPassive: null,
    source: 'King Bible (Vampire Survivors)',
    description: 'Ring of blasts orbits player clockwise',
  },
  W27: {
    id: 'W27',
    name: 'Drone Swarm',
    category: 'orbital',
    evolutionPassive: null,
    source: 'Shredder Swarm (Deep Rock Galactic: Survivors)',
    description: '5 attack drones, 8s lifetime each',
  },

  // ─── Zone / area denial (W28–W33) ─────────────────────────────────────────
  W28: {
    id: 'W28',
    name: 'Nova Bomb',
    category: 'zone-denial',
    evolutionPassive: null,
    source: 'Molotov (Survivor.io)',
    description: 'Thrown + 3s lingering fire zone',
  },
  W29: {
    id: 'W29',
    name: 'Space Mine',
    category: 'zone-denial',
    evolutionPassive: null,
    source: 'Modular Mine (Survivor.io)',
    description: 'Proximity mines deployed every 3s',
    starterEligible: false, // 1s arm delay + 3s deploy, dead in wave 1 before first mine activates
  },
  W30: {
    id: 'W30',
    name: 'Rain Strike',
    category: 'zone-denial',
    evolutionPassive: null,
    source: 'Santa Water (Vampire Survivors)',
    description: 'Shells fall from top of screen',
  },
  W31: {
    id: 'W31',
    name: 'Cryo Bolt',
    category: 'zone-denial',
    evolutionPassive: null,
    source: 'Cold (Deep Rock Galactic: Survivors)',
    description: 'Pierce shot, freezes target 1.5s',
  },
  W32: {
    id: 'W32',
    name: 'Frost Cross',
    category: 'zone-denial',
    evolutionPassive: null,
    source: 'Frost Avalanche (Halls of Torment)',
    description: '4 diagonal frost shots',
  },
  W33: {
    id: 'W33',
    name: 'Phase Trap',
    category: 'zone-denial',
    evolutionPassive: null,
    source: 'Arcane Rift (Halls of Torment)',
    description: 'Deploys rift zone at current player position',
    starterEligible: false, // slow DoT, enemies walk through before significant damage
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
  },
  W35: {
    id: 'W35',
    name: 'Chakram',
    category: 'status',
    evolutionPassive: null,
    source: 'Ring Blades (Halls of Torment)',
    description: 'Alternating left/right blades, physically return',
  },
  W36: {
    id: 'W36',
    name: 'EMP Burst',
    category: 'status',
    evolutionPassive: null,
    source: 'EMP (Deep Rock Galactic: Survivors)',
    description: 'Disables enemy bullets 3s, no direct damage',
    starterEligible: false, // zero damage — useless vs melee enemies in early waves
  },
  W37: {
    id: 'W37',
    name: 'Poison Mist',
    category: 'status',
    evolutionPassive: null,
    source: 'Poison (Death Must Die)',
    description: 'Stacking DoT cloud',
    starterEligible: false, // DoT too weak at L1, dies before stacks build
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
  },
  W39: {
    id: 'W39',
    name: 'Void Coil',
    category: 'movement',
    evolutionPassive: null,
    source: 'Hailstorm (Halls of Torment)',
    description: 'Builds power while moving, detonates when stopped',
    starterEligible: false, // requires learning charge mechanic, bad first impression
  },
  W40: {
    id: 'W40',
    name: 'Charged Bolt',
    category: 'facing-direction',
    evolutionPassive: null,
    source: 'Crossbow (20 Minutes Till Dawn)',
    description: 'Auto-charges 2s, fires massive pierce shot',
  },
};
