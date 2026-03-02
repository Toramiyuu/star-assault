import { PASSIVE_CC_ABILITIES } from './passiveCCAbilities.js';

/*
 * Phase 7 (07-07) upgrade redesign summary:
 * - Cards changed: P06
 * - P06 (Dark Matter Core): damage values 10/20/35 -> 5/10/15 (was 3.5x base damage at L3 alone);
 *   fire rate values 0.5/1.0/1.5 -> 0.3/0.6/1.0 to reduce I-win stacking potential.
 * - Max combined damage increase (all damage cards max): G02(4) + Gn02(10) + P06(15) = 29
 *   Total with base 10 = 39 — well under DAMAGE_CAP=60. Previous: 4+10+35=49, total=59 (nearly cap).
 * - AoE cards weight increase: B03 +2 (22), B07 +2 (22), P03 +2 (10), R01 +2 (5)
 *   Added per-card `weight` override field; UpgradeManager uses u.weight ?? rarity weight.
 * - Synergy fixes: all 8 synergy pairs verified — all referenced IDs (Gn01,B01,B04,P02,B03,P03,
 *   P05,R04,P04,P08,P01,P06,R06,R01) exist in updated upgrades.js. No broken references.
 * - Cumulative-totals verified: all cards with isPercent or flat values use cumulative sums.
 * - R05 singularity dmgMultiplier L3 value kept at 2.5 in card data; UpgradeManager caps at
 *   PLAYER.DMG_MULT_CAP=2.0 in _applySpecialPassive (enforced in 07-07 Task 2).
 */

export const RARITY_COLORS = {
  GREY:   { border: '#9E9E9E', banner: '#757575' },
  GREEN:  { border: '#4CAF50', banner: '#2E7D32' },
  BLUE:   { border: '#2196F3', banner: '#1565C0' },
  PURPLE: { border: '#9C27B0', banner: '#6A1B9A' },
  RED:    { border: '#F44336', banner: '#B71C1C' },
  GOLD:   { border: '#FFC107', banner: '#F57F17' },
};

export const RARITY_WEIGHTS = {
  GREY: 100,
  GREEN: 50,
  BLUE: 20,
  PURPLE: 8,
  RED: 3,
  GOLD: 1,
};

export const UPGRADES = [
  // ========== GREY — Common ==========
  {
    id: 'G01', name: 'Thruster Tweak', rarity: 'GREY', type: 'passive',
    isPercent: true, maxLevel: 3,
    levels: [
      { label: '+8% Speed', pros: ['+8% move speed'], cons: [], values: { playerSpeed: 0.08 } },
      { label: '+16% Speed', pros: ['+16% move speed'], cons: [], values: { playerSpeed: 0.16 } },
      { label: '+25% Speed', pros: ['+25% move speed'], cons: [], values: { playerSpeed: 0.25 } },
    ],
    description: 'Minor engine calibration. Dodge bullets just a bit easier.',
  },
  {
    id: 'G02', name: 'Targeting Lens', rarity: 'GREY', type: 'passive',
    isPercent: false, maxLevel: 3,
    levels: [
      { label: '+1 DMG', pros: ['+1 damage per bullet'], cons: [], values: { playerDamage: 1 } },
      { label: '+2 DMG', pros: ['+2 damage per bullet'], cons: [], values: { playerDamage: 2 } },
      { label: '+4 DMG', pros: ['+4 damage per bullet'], cons: [], values: { playerDamage: 4 } },
    ],
    description: 'Polished optics. Your shots land a little harder.',
  },
  {
    id: 'G03', name: 'Reactor Tick', rarity: 'GREY', type: 'passive',
    isPercent: false, maxLevel: 3,
    levels: [
      { label: '-5% Cooldown', pros: ['+5% fire rate'], cons: ['-5% damage per shot'], values: { playerCooldown: 0.05 } },
      { label: '-10% Cooldown', pros: ['+10% fire rate'], cons: ['-10% damage per shot'], values: { playerCooldown: 0.10 } },
      { label: '-15% Cooldown', pros: ['+15% fire rate'], cons: ['-15% damage per shot'], values: { playerCooldown: 0.15 } },
    ],
    description: 'Small reactor tweak lets weapons recycle slightly faster.',
  },
  {
    id: 'G04', name: 'Gravity Coil', rarity: 'GREY', type: 'passive',
    isPercent: false, maxLevel: 3,
    levels: [
      { label: '+20 Magnet', pros: ['+20px XP attract range'], cons: [], values: { playerMagnet: 20 } },
      { label: '+40 Magnet', pros: ['+40px XP attract range'], cons: [], values: { playerMagnet: 40 } },
      { label: '+60 Magnet', pros: ['+60px XP attract range'], cons: [], values: { playerMagnet: 60 } },
    ],
    description: 'Increased magnetic field pulls XP orbs from further away.',
  },
  {
    id: 'G05', name: 'Hull Patch', rarity: 'GREY', type: 'utility',
    isPercent: false, maxLevel: 3, special: 'heal',
    levels: [
      { label: 'Restore 1 HP', values: {} },
      { label: 'Restore 1 HP', values: {} },
      { label: 'Restore 1 HP', values: {} },
    ],
    description: 'Quick field repair. Each pick restores 1 HP up to current max.',
  },
  {
    id: 'G06', name: 'Lucky Charm', rarity: 'GREY', type: 'passive',
    isPercent: false, maxLevel: 3,
    levels: [
      { label: '+2 Luck', values: { playerLuck: 2 } },
      { label: '+4 Luck', values: { playerLuck: 4 } },
      { label: '+7 Luck', values: { playerLuck: 7 } },
    ],
    description: 'Slightly weights the roll pool toward higher rarities.',
  },

  // ========== GREEN — Uncommon ==========
  {
    id: 'Gn01', name: 'Dual Burner', rarity: 'GREEN', type: 'passive',
    isPercent: false, maxLevel: 3,
    levels: [
      { label: '+1 Bullet (4-shot salvo)', pros: ['+1 bullet per volley'], cons: [], values: { playerSpread: 1 } },
      { label: '+2 Bullets (5-shot salvo)', pros: ['+2 bullets per volley'], cons: [], values: { playerSpread: 2 } },
      { label: '+3 Bullets (6-shot salvo)', pros: ['+3 bullets per volley'], cons: [], values: { playerSpread: 3 } },
    ],
    // NOTE: spread_shot powerup is deprecated — base gun always fires 3-shot fan spread.
    // playerSpread values are cumulative totals: additional shots added on top of the 3-shot base.
    description: 'Additional nozzles extend your 3-shot fan salvo with extra spread bullets.',
  },
  {
    id: 'Gn02', name: 'Overcharged Cell', rarity: 'GREEN', type: 'passive',
    isPercent: false, maxLevel: 3,
    levels: [
      { label: '+3 DMG', pros: ['+3 damage per bullet'], cons: [], values: { playerDamage: 3 } },
      { label: '+6 DMG', pros: ['+6 damage per bullet'], cons: [], values: { playerDamage: 6 } },
      { label: '+10 DMG', pros: ['+10 damage per bullet'], cons: [], values: { playerDamage: 10 } },
    ],
    description: 'Hotter plasma, more kinetic force per round.',
  },
  {
    id: 'Gn03', name: 'Combat Stims', rarity: 'GREEN', type: 'passive',
    isPercent: false, maxLevel: 3,
    levels: [
      { label: '+0.2 Fire Rate', pros: ['+20% fire rate'], cons: [], values: { playerFireRate: 0.2 } },
      { label: '+0.4 Fire Rate', pros: ['+40% fire rate'], cons: [], values: { playerFireRate: 0.4 } },
      { label: '+0.6 Fire Rate', pros: ['+60% fire rate'], cons: [], values: { playerFireRate: 0.6 } },
    ],
    description: 'Neural combat protocols increase trigger response.',
  },
  {
    id: 'Gn04', name: 'Micro Shield', rarity: 'GREEN', type: 'defense',
    isPercent: false, maxLevel: 3,
    levels: [
      { label: '+1 Shield', pros: ['+1 shield pip'], cons: [], values: { playerShield: 1 } },
      { label: '+2 Shield', pros: ['+2 shield pips'], cons: [], values: { playerShield: 3 } },
      { label: '+3 Shield', pros: ['+3 shield pips'], cons: [], values: { playerShield: 6 } },
    ],
    description: 'Small energy barrier absorbs hits before hull damage.',
  },
  {
    id: 'Gn05', name: 'Lucky Stars', rarity: 'GREEN', type: 'passive',
    isPercent: false, maxLevel: 3,
    levels: [
      { label: '+5% Crit', pros: ['+5% crit chance'], cons: [], values: { playerCrit: 0.05 } },
      { label: '+10% Crit', pros: ['+10% crit chance'], cons: [], values: { playerCrit: 0.10 } },
      { label: '+15% Crit', pros: ['+15% crit chance'], cons: [], values: { playerCrit: 0.15 } },
    ],
    description: 'Random targeting glitches somehow result in critical strikes.',
  },
  {
    id: 'Gn06', name: 'Ion Refractor', rarity: 'GREEN', type: 'passive',
    isPercent: false, maxLevel: 3,
    levels: [
      { label: '+1 Pierce', values: { playerPierce: 1 } },
      { label: '+2 Pierce', values: { playerPierce: 2 } },
      { label: '+3 Pierce', values: { playerPierce: 3 } },
    ],
    description: 'Shots now punch through one enemy to hit the next.',
  },
  {
    id: 'Gn07', name: 'Warp Boosters', rarity: 'GREEN', type: 'passive',
    isPercent: true, maxLevel: 3,
    levels: [
      { label: '+15% Speed', values: { playerSpeed: 0.15 } },
      { label: '+25% Speed', values: { playerSpeed: 0.25 } },
      { label: '+40% Speed', values: { playerSpeed: 0.40 } },
    ],
    description: 'Experimental engine pods. You feel the difference immediately.',
  },
  {
    id: 'Gn08', name: 'Max HP Upgrade', rarity: 'GREEN', type: 'defense',
    isPercent: false, maxLevel: 3, special: 'maxhp',
    levels: [
      { label: '+1 Max HP', values: { playerMaxHP: 1 } },
      { label: '+2 Max HP', values: { playerMaxHP: 2 } },
      { label: '+3 Max HP', values: { playerMaxHP: 3 } },
    ],
    description: 'Reinforced life support. Also heals 1 HP on pickup.',
  },

  // ========== BLUE — Rare ==========
  {
    id: 'B01', name: 'Spread Cannon', rarity: 'BLUE', type: 'weapon',
    weaponId: 'B01', maxLevel: 3,
    levels: [
      { label: '3-shot spread', values: {} },
      { label: '5-shot spread', values: {} },
      { label: '7-shot spread +15% DMG', values: {} },
    ],
    description: 'Replaces single shot with a fanning spread of bolts.',
  },
  {
    id: 'B02', name: 'Rear Guard', rarity: 'BLUE', type: 'weapon',
    weaponId: 'B02', maxLevel: 3,
    levels: [
      { label: '1 shot backward', values: {} },
      { label: '2 shots backward', values: {} },
      { label: '3 shots backward +DMG', values: {} },
    ],
    description: 'Auto-turret fires behind you. No more running from Divers.',
  },
  {
    // REDESIGN(07-07): AoE card — weight bumped +2 to 22 so it surfaces more often at 20-30 enemy density
    id: 'B03', name: 'Plasma Burst', rarity: 'BLUE', type: 'weapon',
    weaponId: 'B03', maxLevel: 3, weight: 22,
    levels: [
      { label: 'AoE burst every 4s', values: {} },
      { label: 'AoE burst every 3s', values: {} },
      { label: 'AoE burst every 2s +50% radius', values: {} },
    ],
    description: 'Periodic expanding plasma ring damages all nearby enemies.',
  },
  {
    id: 'B04', name: 'Seeker Drone', rarity: 'BLUE', type: 'weapon',
    weaponId: 'B04', maxLevel: 3,
    levels: [
      { label: '1 homing missile per 5s', values: {} },
      { label: '1 homing missile per 3s', values: {} },
      { label: '2 homing missiles per 3s', values: {} },
    ],
    description: 'Deploys a mini-drone that targets the nearest enemy.',
  },
  {
    id: 'B05', name: 'Chrono Capacitor', rarity: 'BLUE', type: 'passive',
    isPercent: false, maxLevel: 3,
    levels: [
      { label: '-20% Cooldown', values: { playerCooldown: 0.20 } },
      { label: '-35% Cooldown', values: { playerCooldown: 0.35 } },
      { label: '-50% Cooldown', values: { playerCooldown: 0.50 } },
    ],
    description: 'Quantum timing chip. Everything fires faster.',
  },
  {
    id: 'B06', name: 'Void Shield', rarity: 'BLUE', type: 'defense',
    isPercent: false, maxLevel: 3, special: 'voidShield',
    levels: [
      { label: '+2 Shield, recharge 8s', pros: ['+2 shield pips', 'Auto-recharges mid-wave'], cons: ['4s cooldown before regen starts'], values: { playerShield: 2 }, rechargeTime: 8000 },
      { label: '+3 Shield, recharge 6s', pros: ['+3 more shield pips', 'Faster recharge (6s)'], cons: [], values: { playerShield: 5 }, rechargeTime: 6000 },
      { label: '+4 Shield, recharge 4s', pros: ['+4 more shield pips', 'Fastest recharge (4s)'], cons: [], values: { playerShield: 9 }, rechargeTime: 4000 },
    ],
    description: 'Void-energy barrier. Recharges mid-wave, not just between waves.',
  },
  {
    // REDESIGN(07-07): AoE card — weight bumped +2 to 22 so nebula clouds surface more in dense waves
    id: 'B07', name: 'Nebula Rounds', rarity: 'BLUE', type: 'weapon',
    weaponId: 'B07', maxLevel: 3, weight: 22,
    levels: [
      { label: 'Shots leave 1s damage cloud', values: {} },
      { label: '2s damage cloud', values: {} },
      { label: '3s damage cloud +DMG', values: {} },
    ],
    description: 'Bullets leave toxic nebula clouds that deal tick damage.',
  },
  {
    id: 'B08', name: 'Targeting AI', rarity: 'BLUE', type: 'passive',
    isPercent: false, maxLevel: 3, special: 'targetingAI',
    levels: [
      { label: '+20% Crit, +5 crit DMG', values: { playerCrit: 0.20 }, critDmgBonus: 5 },
      { label: '+30% Crit, +10 crit DMG', values: { playerCrit: 0.30 }, critDmgBonus: 10 },
      { label: '+40% Crit, +15 crit DMG', values: { playerCrit: 0.40 }, critDmgBonus: 15 },
    ],
    description: 'AI-assisted targeting drastically increases precision strikes.',
  },

  // ========== PURPLE — Epic ==========
  {
    id: 'P01', name: 'Twin Laser Array', rarity: 'PURPLE', type: 'weapon',
    weaponId: 'P01', maxLevel: 3,
    levels: [
      { label: 'Dual lasers replace cannon', values: {} },
      { label: '+30% laser DMG', values: {} },
      { label: '+60% DMG, beams widen', values: {} },
    ],
    description: 'Replaces your cannon with two continuous laser beams.',
  },
  {
    id: 'P02', name: 'Orbital Cannon', rarity: 'PURPLE', type: 'weapon',
    weaponId: 'P02', maxLevel: 3,
    levels: [
      { label: 'Satellite fires every 2s', values: {} },
      { label: 'Every 1.5s +DMG', values: {} },
      { label: 'Dual satellite, every 1s', values: {} },
    ],
    description: 'A weapons satellite orbits you, firing independently.',
  },
  {
    // REDESIGN(07-07): AoE card — weight bumped +2 to 10 (from rarity base 8) for dense wave viability
    id: 'P03', name: 'Black Hole Grenade', rarity: 'PURPLE', type: 'weapon',
    weaponId: 'P03', maxLevel: 3, weight: 10,
    levels: [
      { label: 'Grenade every 8s, pulls enemies', values: {} },
      { label: 'Every 6s, bigger pull', values: {} },
      { label: 'Every 4s, enemies take 50 DMG/s', values: {} },
    ],
    description: 'Creates a micro black hole that drags enemies toward center.',
  },
  {
    id: 'P04', name: 'Quantum Phase', rarity: 'PURPLE', type: 'defense',
    isPercent: false, maxLevel: 3, special: 'quantumPhase',
    levels: [
      { label: '0.5s invuln on hit', values: {}, invulnTime: 500 },
      { label: '0.8s invuln on hit', values: {}, invulnTime: 800 },
      { label: '1.2s invuln + speed burst', values: {}, invulnTime: 1200 },
    ],
    description: 'Ship briefly phases out of realspace when hit. Built-in parry.',
  },
  {
    id: 'P05', name: 'Crit Cascade', rarity: 'PURPLE', type: 'passive',
    isPercent: false, maxLevel: 3, special: 'critCascade',
    levels: [
      { label: '+5% crit per chain', values: {}, chainBonus: 0.05 },
      { label: '+10% crit per chain', values: {}, chainBonus: 0.10 },
      { label: '+15% crit per chain', values: {}, chainBonus: 0.15 },
    ],
    description: 'Critical hits feed a momentum chain. Land enough and every shot crits.',
  },
  {
    // REDESIGN(07-07): Damage values reduced from 10/20/35 -> 5/10/15 (was 3.5x base at L3 alone,
    // near single-card DAMAGE_CAP violation). Fire rate reduced 0.5/1.0/1.5 -> 0.3/0.6/1.0 to prevent
    // combined P06+Gn03 fire rate stacking producing an I-win scenario at mid-game.
    // Max combined damage (G02+Gn02+P06 all L3): 4+10+15=29 over base 10 = 39 total (vs DAMAGE_CAP=60).
    id: 'P06', name: 'Dark Matter Core', rarity: 'PURPLE', type: 'passive',
    isPercent: false, maxLevel: 3,
    levels: [
      { label: '+5 DMG, +0.3 Rate', values: { playerDamage: 5, playerFireRate: 0.3 } },
      { label: '+10 DMG, +0.6 Rate', values: { playerDamage: 10, playerFireRate: 0.6 } },
      { label: '+15 DMG, +1.0 Rate', values: { playerDamage: 15, playerFireRate: 1.0 } },
    ],
    description: 'Unstable dark matter power source. Raw performance upgrade.',
  },
  {
    id: 'P07', name: 'Pulsar Shield', rarity: 'PURPLE', type: 'defense',
    isPercent: false, maxLevel: 3, special: 'pulsarShield',
    levels: [
      { label: 'Shield break: 20 DMG burst', values: {}, burstDamage: 20 },
      { label: 'Shield break: 40 DMG burst', values: {}, burstDamage: 40 },
      { label: 'Shield break: 80 DMG + stun', values: {}, burstDamage: 80 },
    ],
    description: 'When shield breaks, releases a damaging energy pulse outward.',
  },
  {
    id: 'P08', name: 'Warp Strike', rarity: 'PURPLE', type: 'weapon',
    weaponId: 'P08', maxLevel: 3,
    levels: [
      { label: 'Teleport + 100 DMG every 10s', values: {} },
      { label: '150 DMG every 7s', values: {} },
      { label: '200 DMG + stun every 5s', values: {} },
    ],
    description: 'You blink to the nearest enemy cluster and detonate.',
  },

  // ========== RED — Legendary ==========
  {
    // REDESIGN(07-07): AoE card — weight bumped +2 to 5 (from rarity base 3) for better appearance at high waves
    id: 'R01', name: 'Event Horizon', rarity: 'RED', type: 'weapon',
    weaponId: 'R01', maxLevel: 3, weight: 5,
    levels: [
      { label: 'Permanent vortex pulls enemies', values: {} },
      { label: 'Bigger pull radius', values: {} },
      { label: 'Enemies take 50 DMG/s', values: {} },
    ],
    description: 'A permanent gravitational anomaly warps the battlefield.',
  },
  {
    id: 'R02', name: 'Photon Devastator', rarity: 'RED', type: 'weapon',
    weaponId: 'R02', maxLevel: 3,
    levels: [
      { label: 'Screen beam every 3s', values: {} },
      { label: 'Every 2.5s +50% DMG', values: {} },
      { label: 'Every 2s, full pierce', values: {} },
    ],
    description: 'Screen-wide beam fires periodically. Nothing survives it.',
  },
  {
    id: 'R03', name: 'Undying Protocol', rarity: 'RED', type: 'defense',
    isPercent: false, maxLevel: 3, special: 'undying',
    levels: [
      { label: 'Revive with 1 HP (once)', values: {}, reviveHP: 1 },
      { label: 'Revive with 2 HP', values: {}, reviveHP: 2 },
      { label: 'Revive with 3 HP + invuln', values: {}, reviveHP: 3 },
    ],
    description: 'Emergency resurrection software. One get-out-of-death-free card.',
  },
  {
    id: 'R04', name: 'Bullet Storm', rarity: 'RED', type: 'weapon',
    weaponId: 'R04', maxLevel: 3,
    levels: [
      { label: '3s of 10x fire every 12s', values: {} },
      { label: 'Every 10s', values: {} },
      { label: 'Every 8s + damage boost', values: {} },
    ],
    description: 'Systems briefly overload. Absolute carnage for 3 seconds.',
  },
  {
    id: 'R05', name: 'Singularity Engine', rarity: 'RED', type: 'passive',
    isPercent: false, maxLevel: 3, special: 'singularity',
    levels: [
      { label: 'All DMG x1.5', values: {}, dmgMultiplier: 1.5 },
      { label: 'All DMG x2.0', values: {}, dmgMultiplier: 2.0 },
      { label: 'All DMG x2.0, crits x3', values: {}, dmgMultiplier: 2.0 },
    ],
    description: 'Rewires your ship\'s power matrix. Everything hits harder.',
  },
  {
    id: 'R06', name: 'Death Nova', rarity: 'RED', type: 'passive',
    isPercent: false, maxLevel: 3, special: 'deathNova',
    levels: [
      { label: '5% kill explosion (80 DMG)', values: {}, chance: 0.05, damage: 80 },
      { label: '10% kill explosion (120 DMG)', values: {}, chance: 0.10, damage: 120 },
      { label: '20% kill explosion (200 DMG)', values: {}, chance: 0.20, damage: 200 },
    ],
    description: 'Enemies randomly detonate on death, chaining into nearby foes.',
  },

  // ========== GOLD — Cosmic ==========
  {
    id: 'Au01', name: 'COSMIC REBIRTH', rarity: 'GOLD', type: 'cosmic',
    maxLevel: 1, special: 'cosmicRebirth',
    levels: [
      { label: 'Full HP + 30% all stats', values: {} },
    ],
    description: 'The universe resets your ship to peak condition. One time.',
  },
  {
    id: 'Au02', name: 'SUPERNOVA FORM', rarity: 'GOLD', type: 'cosmic',
    maxLevel: 1, special: 'supernova',
    levels: [
      { label: '20s invincible + 500% DMG', values: {} },
    ],
    description: 'Activates the moment you pick it. 20s of full invincibility and 500% damage.',
  },
  {
    id: 'Au03', name: 'GOD MODE CORE', rarity: 'GOLD', type: 'cosmic',
    maxLevel: 1, special: 'godModeCore',
    levels: [
      { label: '+5 HP, +5 Shield, x2 DMG, -50% CD', values: {} },
    ],
    description: 'Pure cosmic energy reforges your entire ship. The complete package.',
  },
  {
    id: 'Au04', name: 'GALACTIC ARSENAL', rarity: 'GOLD', type: 'cosmic',
    maxLevel: 1, special: 'arsenal',
    levels: [
      { label: 'Unlock ALL weapons', values: {} },
    ],
    description: 'Every weapon system activates at once. Beautiful chaos.',
  },
  // PA01 is the starter — always at level 1 from game start (pre-owned via ownedUpgrades.set('PA01', 1)).
  // Selecting PA01 from cards upgrades it to L2/L3. PA02-PA09 are acquirable via normal draws.
  ...PASSIVE_CC_ABILITIES,

  // ── Demolitions Tree (Phase 10-03) ────────────────────────────────────────
  // Bomb radius/count scales with upgrade level. Level 3 = screen clear.
  // demoLevel stat is stored on UpgradeManager (not PlayerStats) via special handling in applyUpgrade().
  {
    id: 'DEMO-01',
    name: 'Demolitions',
    rarity: 'BLUE',
    type: 'demolitions',
    maxLevel: 3,
    description: 'Your bombs pack a bigger punch.',
    levels: [
      {
        label: 'DEMO I',
        description: 'Bomb kills 5–8 enemies in 250px radius',
        pros: ['+Bomb radius to 250px', '+Hits up to 8 enemies'],
        cons: [],
        values: { demoLevel: 1 },
      },
      {
        label: 'DEMO II',
        description: 'Bomb kills up to 20 enemies in 450px radius',
        pros: ['+Bomb radius to 450px', '+Hits up to 20 enemies'],
        cons: [],
        values: { demoLevel: 2 },
      },
      {
        label: 'DEMO III — SCREEN CLEAR',
        description: 'Bomb destroys every enemy on screen',
        pros: ['+Screen-clearing detonation'],
        cons: [],
        values: { demoLevel: 3 },
      },
    ],
  },
];
