import { PASSIVE_CC_ABILITIES } from './passiveCCAbilities.js';

/*
 * Phase 11 (11-01) weapon redesign:
 * - Old weapon cards (B01/B02/B03/B04/B07/P01/P02/P03/P08/R01/R02/R04) REMOVED.
 * - New 3-category architecture: Kill (K01-K08), Control (C01-C08), Assist (A01-A08).
 * - All retained passive stat cards gain `category: "assist"`.
 * - killSlots/controlSlots/assistSlots slot-cap enforced in UpgradeManager.
 * - Weapon behaviors are stub {} — wired in Plans 02-05.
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
  // ========== GREY — Common (Assist passive stat cards) ==========
  {
    id: 'G01', name: 'Thruster Tweak', rarity: 'GREY', type: 'passive', category: 'assist',
    isPercent: true, maxLevel: 3,
    levels: [
      { label: '+8% Speed', values: { playerSpeed: 0.08 } },
      { label: '+16% Speed', values: { playerSpeed: 0.16 } },
      { label: '+25% Speed', values: { playerSpeed: 0.25 } },
    ],
    description: 'Minor engine calibration. Dodge bullets just a bit easier.',
    pros: [], cons: [],
  },
  {
    id: 'G02', name: 'Targeting Lens', rarity: 'GREY', type: 'passive', category: 'assist',
    isPercent: false, maxLevel: 3,
    levels: [
      { label: '+1 DMG', values: { playerDamage: 1 } },
      { label: '+2 DMG', values: { playerDamage: 2 } },
      { label: '+4 DMG', values: { playerDamage: 4 } },
    ],
    description: 'Polished optics. Your shots land a little harder.',
    pros: [], cons: [],
  },
  {
    id: 'G03', name: 'Reactor Tick', rarity: 'GREY', type: 'passive', category: 'assist',
    isPercent: false, maxLevel: 3,
    levels: [
      { label: '-5% Cooldown', values: { playerCooldown: 0.05 } },
      { label: '-10% Cooldown', values: { playerCooldown: 0.10 } },
      { label: '-15% Cooldown', values: { playerCooldown: 0.15 } },
    ],
    description: 'Small reactor tweak lets weapons recycle slightly faster.',
    pros: [], cons: [],
  },
  {
    id: 'G04', name: 'Gravity Coil', rarity: 'GREY', type: 'passive', category: 'assist',
    isPercent: false, maxLevel: 3,
    levels: [
      { label: '+20 Magnet', values: { playerMagnet: 20 } },
      { label: '+40 Magnet', values: { playerMagnet: 40 } },
      { label: '+60 Magnet', values: { playerMagnet: 60 } },
    ],
    description: 'Increased magnetic field pulls XP orbs from further away.',
    pros: [], cons: [],
  },
  {
    id: 'G05', name: 'Hull Patch', rarity: 'GREY', type: 'utility', category: 'assist',
    isPercent: false, maxLevel: 3, special: 'heal',
    levels: [
      { label: 'Restore 1 HP', values: {} },
      { label: 'Restore 1 HP', values: {} },
      { label: 'Restore 1 HP', values: {} },
    ],
    description: 'Quick field repair. Each pick restores 1 HP up to current max.',
    pros: [], cons: [],
  },
  {
    id: 'G06', name: 'Lucky Charm', rarity: 'GREY', type: 'passive', category: 'assist',
    isPercent: false, maxLevel: 3,
    levels: [
      { label: '+2 Luck', values: { playerLuck: 2 } },
      { label: '+4 Luck', values: { playerLuck: 4 } },
      { label: '+7 Luck', values: { playerLuck: 7 } },
    ],
    description: 'Slightly weights the roll pool toward higher rarities.',
    pros: [], cons: [],
  },

  // ========== GREEN — Uncommon (Assist passive stat cards) ==========
  {
    id: 'Gn01', name: 'Dual Burner', rarity: 'GREEN', type: 'passive', category: 'assist',
    isPercent: false, maxLevel: 3,
    levels: [
      { label: '+1 Bullet (4-shot salvo)', values: { playerSpread: 1 } },
      { label: '+2 Bullets (5-shot salvo)', values: { playerSpread: 2 } },
      { label: '+3 Bullets (6-shot salvo)', values: { playerSpread: 3 } },
    ],
    // NOTE: spread_shot powerup is deprecated — base gun always fires 3-shot fan spread.
    // playerSpread values are cumulative totals: additional shots added on top of the 3-shot base.
    description: 'Additional nozzles extend your 3-shot fan salvo with extra spread bullets.',
    pros: [], cons: [],
  },
  {
    id: 'Gn02', name: 'Overcharged Cell', rarity: 'GREEN', type: 'passive', category: 'assist',
    isPercent: false, maxLevel: 3,
    levels: [
      { label: '+3 DMG', values: { playerDamage: 3 } },
      { label: '+6 DMG', values: { playerDamage: 6 } },
      { label: '+10 DMG', values: { playerDamage: 10 } },
    ],
    description: 'Hotter plasma, more kinetic force per round.',
    pros: [], cons: [],
  },
  {
    id: 'Gn03', name: 'Combat Stims', rarity: 'GREEN', type: 'passive', category: 'assist',
    isPercent: false, maxLevel: 3,
    levels: [
      { label: '+0.2 Fire Rate', values: { playerFireRate: 0.2 } },
      { label: '+0.4 Fire Rate', values: { playerFireRate: 0.4 } },
      { label: '+0.6 Fire Rate', values: { playerFireRate: 0.6 } },
    ],
    description: 'Neural combat protocols increase trigger response.',
    pros: [], cons: [],
  },
  {
    id: 'Gn04', name: 'Micro Shield', rarity: 'GREEN', type: 'defense', category: 'assist',
    isPercent: false, maxLevel: 3,
    levels: [
      { label: '+1 Shield', values: { playerShield: 1 } },
      { label: '+2 Shield', values: { playerShield: 3 } },
      { label: '+3 Shield', values: { playerShield: 6 } },
    ],
    description: 'Small energy barrier absorbs hits before hull damage.',
    pros: [], cons: [],
  },
  {
    id: 'Gn05', name: 'Lucky Stars', rarity: 'GREEN', type: 'passive', category: 'assist',
    isPercent: false, maxLevel: 3,
    levels: [
      { label: '+5% Crit', values: { playerCrit: 0.05 } },
      { label: '+10% Crit', values: { playerCrit: 0.10 } },
      { label: '+15% Crit', values: { playerCrit: 0.15 } },
    ],
    description: 'Random targeting glitches somehow result in critical strikes.',
    pros: [], cons: [],
  },
  {
    id: 'Gn06', name: 'Ion Refractor', rarity: 'GREEN', type: 'passive', category: 'assist',
    isPercent: false, maxLevel: 3,
    levels: [
      { label: '+1 Pierce', values: { playerPierce: 1 } },
      { label: '+2 Pierce', values: { playerPierce: 2 } },
      { label: '+3 Pierce', values: { playerPierce: 3 } },
    ],
    description: 'Shots now punch through one enemy to hit the next.',
    pros: [], cons: [],
  },
  {
    id: 'Gn07', name: 'Warp Boosters', rarity: 'GREEN', type: 'passive', category: 'assist',
    isPercent: true, maxLevel: 3,
    levels: [
      { label: '+15% Speed', values: { playerSpeed: 0.15 } },
      { label: '+25% Speed', values: { playerSpeed: 0.25 } },
      { label: '+40% Speed', values: { playerSpeed: 0.40 } },
    ],
    description: 'Experimental engine pods. You feel the difference immediately.',
    pros: [], cons: [],
  },
  {
    id: 'Gn08', name: 'Max HP Upgrade', rarity: 'GREEN', type: 'defense', category: 'assist',
    isPercent: false, maxLevel: 3, special: 'maxhp',
    levels: [
      { label: '+1 Max HP', values: { playerMaxHP: 1 } },
      { label: '+2 Max HP', values: { playerMaxHP: 2 } },
      { label: '+3 Max HP', values: { playerMaxHP: 3 } },
    ],
    description: 'Reinforced life support. Also heals 1 HP on pickup.',
    pros: [], cons: [],
  },

  // ========== BLUE — Rare (Assist passive non-weapon cards retained) ==========
  {
    id: 'B05', name: 'Chrono Capacitor', rarity: 'BLUE', type: 'passive', category: 'assist',
    isPercent: false, maxLevel: 3,
    levels: [
      { label: '-20% Cooldown', values: { playerCooldown: 0.20 } },
      { label: '-35% Cooldown', values: { playerCooldown: 0.35 } },
      { label: '-50% Cooldown', values: { playerCooldown: 0.50 } },
    ],
    description: 'Quantum timing chip. Everything fires faster.',
    pros: [], cons: [],
  },
  {
    id: 'B06', name: 'Void Shield', rarity: 'BLUE', type: 'defense', category: 'assist',
    isPercent: false, maxLevel: 3, special: 'voidShield',
    levels: [
      { label: '+2 Shield, recharge 8s', pros: ['+2 shield pips', 'Auto-recharges mid-wave'], cons: ['4s cooldown before regen starts'], values: { playerShield: 2 }, rechargeTime: 8000 },
      { label: '+3 Shield, recharge 6s', pros: ['+3 more shield pips', 'Faster recharge (6s)'], cons: [], values: { playerShield: 5 }, rechargeTime: 6000 },
      { label: '+4 Shield, recharge 4s', pros: ['+4 more shield pips', 'Fastest recharge (4s)'], cons: [], values: { playerShield: 9 }, rechargeTime: 4000 },
    ],
    description: 'Void-energy barrier. Recharges mid-wave, not just between waves.',
  },
  {
    id: 'B08', name: 'Targeting AI', rarity: 'BLUE', type: 'passive', category: 'assist',
    isPercent: false, maxLevel: 3, special: 'targetingAI',
    levels: [
      { label: '+20% Crit, +5 crit DMG', values: { playerCrit: 0.20 }, critDmgBonus: 5 },
      { label: '+30% Crit, +10 crit DMG', values: { playerCrit: 0.30 }, critDmgBonus: 10 },
      { label: '+40% Crit, +15 crit DMG', values: { playerCrit: 0.40 }, critDmgBonus: 15 },
    ],
    description: 'AI-assisted targeting drastically increases precision strikes.',
    pros: [], cons: [],
  },

  // ========== PURPLE — Epic (Assist non-weapon cards retained) ==========
  {
    id: 'P04', name: 'Quantum Phase', rarity: 'PURPLE', type: 'defense', category: 'assist',
    isPercent: false, maxLevel: 3, special: 'quantumPhase',
    levels: [
      { label: '0.5s invuln on hit', values: {}, invulnTime: 500 },
      { label: '0.8s invuln on hit', values: {}, invulnTime: 800 },
      { label: '1.2s invuln + speed burst', values: {}, invulnTime: 1200 },
    ],
    description: 'Ship briefly phases out of realspace when hit. Built-in parry.',
    pros: [], cons: [],
  },
  {
    id: 'P05', name: 'Crit Cascade', rarity: 'PURPLE', type: 'passive', category: 'assist',
    isPercent: false, maxLevel: 3, special: 'critCascade',
    levels: [
      { label: '+5% crit per chain', values: {}, chainBonus: 0.05 },
      { label: '+10% crit per chain', values: {}, chainBonus: 0.10 },
      { label: '+15% crit per chain', values: {}, chainBonus: 0.15 },
    ],
    description: 'Critical hits feed a momentum chain. Land enough and every shot crits.',
    pros: [], cons: [],
  },
  {
    // REDESIGN(07-07): Damage values reduced from 10/20/35 -> 5/10/15 (was 3.5x base at L3 alone,
    // near single-card DAMAGE_CAP violation). Fire rate reduced 0.5/1.0/1.5 -> 0.3/0.6/1.0 to prevent
    // combined P06+Gn03 fire rate stacking producing an I-win scenario at mid-game.
    id: 'P06', name: 'Dark Matter Core', rarity: 'PURPLE', type: 'passive', category: 'assist',
    isPercent: false, maxLevel: 3,
    levels: [
      { label: '+5 DMG, +0.3 Rate', values: { playerDamage: 5, playerFireRate: 0.3 } },
      { label: '+10 DMG, +0.6 Rate', values: { playerDamage: 10, playerFireRate: 0.6 } },
      { label: '+15 DMG, +1.0 Rate', values: { playerDamage: 15, playerFireRate: 1.0 } },
    ],
    description: 'Unstable dark matter power source. Raw performance upgrade.',
    pros: [], cons: [],
  },
  {
    id: 'P07', name: 'Pulsar Shield', rarity: 'PURPLE', type: 'defense', category: 'assist',
    isPercent: false, maxLevel: 3, special: 'pulsarShield',
    levels: [
      { label: 'Shield break: 20 DMG burst', values: {}, burstDamage: 20 },
      { label: 'Shield break: 40 DMG burst', values: {}, burstDamage: 40 },
      { label: 'Shield break: 80 DMG + stun', values: {}, burstDamage: 80 },
    ],
    description: 'When shield breaks, releases a damaging energy pulse outward.',
    pros: [], cons: [],
  },

  // ========== RED — Legendary (Assist non-weapon cards retained) ==========
  {
    id: 'R03', name: 'Undying Protocol', rarity: 'RED', type: 'defense', category: 'assist',
    isPercent: false, maxLevel: 3, special: 'undying',
    levels: [
      { label: 'Revive with 1 HP (once)', values: {}, reviveHP: 1 },
      { label: 'Revive with 2 HP', values: {}, reviveHP: 2 },
      { label: 'Revive with 3 HP + invuln', values: {}, reviveHP: 3 },
    ],
    description: 'Emergency resurrection software. One get-out-of-death-free card.',
    pros: [], cons: [],
  },
  {
    id: 'R05', name: 'Singularity Engine', rarity: 'RED', type: 'passive', category: 'assist',
    isPercent: false, maxLevel: 3, special: 'singularity',
    levels: [
      { label: 'All DMG x1.5', values: {}, dmgMultiplier: 1.5 },
      { label: 'All DMG x2.0', values: {}, dmgMultiplier: 2.0 },
      { label: 'All DMG x2.0, crits x3', values: {}, dmgMultiplier: 2.0 },
    ],
    description: 'Rewires your ship\'s power matrix. Everything hits harder.',
    pros: [], cons: [],
  },
  {
    id: 'R06', name: 'Death Nova', rarity: 'RED', type: 'passive', category: 'assist',
    isPercent: false, maxLevel: 3, special: 'deathNova',
    levels: [
      { label: '5% kill explosion (80 DMG)', values: {}, chance: 0.05, damage: 80 },
      { label: '10% kill explosion (120 DMG)', values: {}, chance: 0.10, damage: 120 },
      { label: '20% kill explosion (200 DMG)', values: {}, chance: 0.20, damage: 200 },
    ],
    description: 'Enemies randomly detonate on death, chaining into nearby foes.',
    pros: [], cons: [],
  },

  // ========== GOLD — Cosmic ==========
  {
    id: 'Au01', name: 'COSMIC REBIRTH', rarity: 'GOLD', type: 'cosmic', category: 'assist',
    maxLevel: 1, special: 'cosmicRebirth',
    levels: [
      { label: 'Full HP + 30% all stats', values: {} },
    ],
    description: 'The universe resets your ship to peak condition. One time.',
    pros: [], cons: [],
  },
  {
    id: 'Au02', name: 'SUPERNOVA FORM', rarity: 'GOLD', type: 'cosmic', category: 'assist',
    maxLevel: 1, special: 'supernova',
    levels: [
      { label: '20s invincible + 500% DMG', values: {} },
    ],
    description: 'Activates the moment you pick it. 20s of full invincibility and 500% damage.',
    pros: [], cons: [],
  },
  {
    id: 'Au03', name: 'GOD MODE CORE', rarity: 'GOLD', type: 'cosmic', category: 'assist',
    maxLevel: 1, special: 'godModeCore',
    levels: [
      { label: '+5 HP, +5 Shield, x2 DMG, -50% CD', values: {} },
    ],
    description: 'Pure cosmic energy reforges your entire ship. The complete package.',
    pros: [], cons: [],
  },
  {
    id: 'Au04', name: 'GALACTIC ARSENAL', rarity: 'GOLD', type: 'cosmic', category: 'assist',
    maxLevel: 1, special: 'arsenal',
    levels: [
      { label: 'Unlock ALL weapons', values: {} },
    ],
    description: 'Every weapon system activates at once. Beautiful chaos.',
    pros: [], cons: [],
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
    category: 'assist',
    maxLevel: 3,
    description: 'Your bombs pack a bigger punch.',
    pros: [], cons: [],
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

  // ========== KILL WEAPONS (K01–K08) — category: "kill" ==========
  // Behaviors are stub {} — wired in Plans 02-03.
  {
    id: 'K01',
    name: 'Debt Collector',
    category: 'kill',
    rarity: 'rare',
    type: 'weapon',
    weight: 4,
    maxLevel: 3,
    synergy: 'C01,C07',
    pros: [], cons: [],
    levels: [
      {
        label: 'Debt Collector I',
        description: 'Fires debt invoices; weapon hits collect debt as burst damage',
        effect: {},
      },
      {
        label: 'Debt Collector II',
        description: 'Debt invoices fire in a 3-way spread; collection radius +50%',
        effect: {},
      },
      {
        label: 'Debt Collector III',
        description: 'BANKRUPTCY: when debt exceeds 300% target max HP, triggers AoE wipe',
        effect: {},
      },
    ],
    description: 'Compound-interest debt invoices detonate when the debt is called in.',
  },
  {
    id: 'K02',
    name: 'Sympathetic Detonator',
    category: 'kill',
    rarity: 'rare',
    type: 'weapon',
    weight: 4,
    maxLevel: 3,
    synergy: 'C05',
    pros: [], cons: [],
    levels: [
      {
        label: 'Sympathetic Detonator I',
        description: 'Alternating red/blue frequency charges applied to enemies; killing one color detonates all same-frequency enemies',
        effect: {},
      },
      {
        label: 'Sympathetic Detonator II',
        description: 'Charges spread to nearby enemies on detonation; triple-frequency variant unlocked',
        effect: {},
      },
      {
        label: 'Sympathetic Detonator III',
        description: 'Resonance Overload: 3+ active charges = 2x radius detonation; chain kills re-apply charges',
        effect: {},
      },
    ],
    description: 'Tag enemies with resonant frequencies — killing one detonates all who share its color.',
  },
  {
    id: 'K03',
    name: 'Appetite',
    category: 'kill',
    rarity: 'rare',
    type: 'weapon',
    weight: 4,
    maxLevel: 3,
    synergy: 'C02,C04',
    pros: [], cons: [],
    levels: [
      {
        label: 'Appetite I',
        description: 'Slow orb absorbs enemy bullets to grow; move INTO enemy fire to feed it',
        effect: {},
      },
      {
        label: 'Appetite II',
        description: 'Orb absorbs small enemies as well as bullets; absorption radius +40%',
        effect: {},
      },
      {
        label: 'Appetite III',
        description: 'Critical Mass: 15+ absorptions triggers 3x radius burst, spawning 3 mini-orbs',
        effect: {},
      },
    ],
    description: 'Feed a slow orb by moving through enemy fire. The bigger it gets, the harder it hits.',
  },
  {
    id: 'K04',
    name: 'Turncoat Beam',
    category: 'kill',
    rarity: 'rare',
    type: 'weapon',
    weight: 4,
    maxLevel: 3,
    synergy: 'C06',
    pros: [], cons: [],
    levels: [
      {
        label: 'Turncoat Beam I',
        description: 'Converts highest-HP enemy into a guided missile aimed away from player; missile pierces allies',
        effect: {},
      },
      {
        label: 'Turncoat Beam II',
        description: 'Converted missile moves 40% faster; on-contact explosion deals 150% converted enemy HP',
        effect: {},
      },
      {
        label: 'Turncoat Beam III',
        description: 'Turncoat Swarm: 2 simultaneous missiles; mutual collision between two converted enemies = 300px AoE',
        effect: {},
      },
    ],
    description: 'Hijack the strongest enemy and aim it at its friends.',
  },
  {
    id: 'K05',
    name: 'Ripcord',
    category: 'kill',
    rarity: 'rare',
    type: 'weapon',
    weight: 4,
    maxLevel: 3,
    synergy: 'C03,C08',
    pros: [], cons: [],
    levels: [
      {
        label: 'Ripcord I',
        description: 'Plant anchor; tether line deals 12 DPS to enemies player weaves through; active button detonates stored charge',
        effect: {},
      },
      {
        label: 'Ripcord II',
        description: 'Tether line deals 18 DPS; detonation radius +50%; can plant 2 anchors simultaneously',
        effect: {},
      },
      {
        label: 'Ripcord III',
        description: "Dead Man's Switch: taking damage triggers instant 150% detonation; charge stores up to 200% over time",
        effect: {},
      },
    ],
    description: 'Plant an anchor, weave through enemies, then detonate the tether charge.',
  },
  {
    id: 'K06',
    name: 'Molt',
    category: 'kill',
    rarity: 'rare',
    type: 'weapon',
    weight: 4,
    maxLevel: 3,
    synergy: 'C01',
    pros: [], cons: [],
    levels: [
      {
        label: 'Molt I',
        description: 'Active button sheds ship as autonomous turret; turret power scales with HP lost; pilot fast unarmed form',
        effect: {},
      },
      {
        label: 'Molt II',
        description: 'Shed turret fires in 3-way spread; reform time -30%; turret lasts 5s longer',
        effect: {},
      },
      {
        label: 'Molt III',
        description: 'Metamorphosis: reforming grants +30% DMG and +20% SPD for 8s; at 1 HP turret fires at 3x rate',
        effect: {},
      },
    ],
    description: 'Shed your ship as a turret and pilot a fast unarmed form — power scales with sacrifice.',
  },
  {
    id: 'K07',
    name: 'Afterimage',
    category: 'kill',
    rarity: 'rare',
    type: 'weapon',
    weight: 4,
    maxLevel: 3,
    synergy: 'C08',
    pros: [], cons: [],
    levels: [
      {
        label: 'Afterimage I',
        description: 'Ghost ship follows your position from 3 seconds ago, firing independently; fire rate scales with ghost distance',
        effect: {},
      },
      {
        label: 'Afterimage II',
        description: 'Ghost fires at 1.4x speed; ghost bullets deal 120% damage; second ghost appears at 6s delay',
        effect: {},
      },
      {
        label: 'Afterimage III',
        description: 'Crossfire amplification: enemies targeted simultaneously by both player and ghost take +80% damage',
        effect: {},
      },
    ],
    description: 'A ghost of your past position fires independently — the farther apart, the faster it fires.',
  },
  {
    id: 'K08',
    name: 'Counterbattery',
    category: 'kill',
    rarity: 'rare',
    type: 'weapon',
    weight: 4,
    maxLevel: 3,
    synergy: 'C06',
    pros: [], cons: [],
    levels: [
      {
        label: 'Counterbattery I',
        description: 'Every 3s intercepts 3–5 nearest enemy projectiles, converts to homing counter-shots at 120% speed',
        effect: {},
      },
      {
        label: 'Counterbattery II',
        description: 'Intercepts 5–7 projectiles; counter-shots deal 150% original bullet damage; "Returned" debuff: hit enemies take +25% damage for 4s',
        effect: {},
      },
      {
        label: 'Counterbattery III',
        description: 'Saturation Fire: volley kills 3+ enemies = 1.5s intercept window opens, doubling interception rate',
        effect: {},
      },
    ],
    description: 'Intercept enemy bullets and fire them back at triple speed — their ammunition becomes yours.',
  },

  // ========== CONTROL WEAPONS (C01–C08) — category: "control" ==========
  // Behaviors are stub {} — wired in Plans 04-05.
  {
    id: 'C01',
    name: 'Tidal Lock',
    category: 'control',
    rarity: 'uncommon',
    type: 'weapon',
    weight: 6,
    maxLevel: 3,
    synergy: 'K01,K06',
    pros: [], cons: [],
    levels: [
      {
        label: 'Tidal Lock I',
        description: 'Tethers strongest enemy at 250px; player movement swings it as a wrecking ball; damage = speed × HP',
        effect: {},
      },
      {
        label: 'Tidal Lock II',
        description: 'Tether extends to 350px; wrecking ball impact radius +50%; secondary enemies in arc take 60% damage',
        effect: {},
      },
      {
        label: 'Tidal Lock III',
        description: 'Supermassive: tether TWO enemies simultaneously; mutual collision between them = both explode in 200px AoE',
        effect: {},
      },
    ],
    description: 'Lasso the strongest enemy and swing it through its allies.',
  },
  {
    id: 'C02',
    name: 'Parallax Drift',
    category: 'control',
    rarity: 'uncommon',
    type: 'weapon',
    weight: 6,
    maxLevel: 3,
    synergy: 'K03',
    pros: [], cons: [],
    levels: [
      {
        label: 'Parallax Drift I',
        description: 'Every 5s displaces all enemies 300px perpendicular to movement; targetable afterimages remain at original position; killing ghost kills real enemy',
        effect: {},
      },
      {
        label: 'Parallax Drift II',
        description: 'Displacement occurs every 3.5s; afterimage lasts 3s longer; displaced enemies are slowed 30%',
        effect: {},
      },
      {
        label: 'Parallax Drift III',
        description: 'Parallax Collapse: snap-back deals 1 damage per 10px displaced; collapse splash hits enemies in 100px',
        effect: {},
      },
    ],
    description: 'Shunt all enemies sideways — their afterimages are valid kill targets.',
  },
  {
    id: 'C03',
    name: 'Echo Chamber',
    category: 'control',
    rarity: 'uncommon',
    type: 'weapon',
    weight: 6,
    maxLevel: 3,
    synergy: 'K05',
    pros: [], cons: [],
    levels: [
      {
        label: 'Echo Chamber I',
        description: 'Active button places an amplifier zone; damage dealt inside zone echoes at 110%; cascades up to 4x',
        effect: {},
      },
      {
        label: 'Echo Chamber II',
        description: 'Zone radius +30%; echo amplification raised to 120%; can place 2 zones simultaneously',
        effect: {},
      },
      {
        label: 'Echo Chamber III',
        description: 'Feedback Loop: 6+ echoes within 3s = 200 damage AoE, zone radius doubles for 5s',
        effect: {},
      },
    ],
    description: 'Drop an amplifier zone — any damage inside echoes repeatedly at increasing strength.',
  },
  {
    id: 'C04',
    name: 'Undertow',
    category: 'control',
    rarity: 'uncommon',
    type: 'weapon',
    weight: 6,
    maxLevel: 3,
    synergy: 'K03',
    pros: [], cons: [],
    levels: [
      {
        label: 'Undertow I',
        description: 'Active button places an anchor; energy river flows from anchor toward player; enemies in current are dragged along',
        effect: {},
      },
      {
        label: 'Undertow II',
        description: 'River width +40%; current drag speed doubled; anchor persists 4s longer',
        effect: {},
      },
      {
        label: 'Undertow III',
        description: 'Maelstrom: player crossing own river creates a 250px whirlpool; enemies in whirlpool are frozen for 3s',
        effect: {},
      },
    ],
    description: 'Place an anchor and drag enemies through an energy river toward you.',
  },
  {
    id: 'C05',
    name: 'Gravity Stitch',
    category: 'control',
    rarity: 'uncommon',
    type: 'weapon',
    weight: 6,
    maxLevel: 3,
    synergy: 'K02',
    pros: [], cons: [],
    levels: [
      {
        label: 'Gravity Stitch I',
        description: 'Links 2 enemies in orbit around each other; killing one slingshots the other through allies; timing controls direction',
        effect: {},
      },
      {
        label: 'Gravity Stitch II',
        description: 'Can link up to 3 enemies; slingshot speed +50%; enemies in slingshot path take 80 damage on contact',
        effect: {},
      },
      {
        label: 'Gravity Stitch III',
        description: 'Gravity Cascade: slingshot kills trigger further slingshots; shots traveling 400px+ curve back toward enemy cluster',
        effect: {},
      },
    ],
    description: 'Link enemies in orbit — sacrificing one launches the other through the formation.',
  },
  {
    id: 'C06',
    name: 'Signal Scramble',
    category: 'control',
    rarity: 'uncommon',
    type: 'weapon',
    weight: 6,
    maxLevel: 3,
    synergy: 'K04,K08',
    pros: [], cons: [],
    levels: [
      {
        label: 'Signal Scramble I',
        description: 'Scrambles an enemy; scrambled enemies copy the last weapon hit they received and fire it at allies',
        effect: {},
      },
      {
        label: 'Signal Scramble II',
        description: 'Scramble duration +3s; scrambled enemies fire copied weapon 40% faster; scramble spreads to adjacent enemies on hit',
        effect: {},
      },
      {
        label: 'Signal Scramble III',
        description: 'Broadcast Jam: all scrambled enemies sync and simultaneously fire the strongest copy at 100% damage',
        effect: {},
      },
    ],
    description: 'Hack an enemy into firing your weapons at its allies.',
  },
  {
    id: 'C07',
    name: 'Behavioral Override',
    category: 'control',
    rarity: 'uncommon',
    type: 'weapon',
    weight: 6,
    maxLevel: 3,
    synergy: 'K01',
    pros: [], cons: [],
    levels: [
      {
        label: 'Behavioral Override I',
        description: 'Converts strongest enemy into an elite blue ally at 1.5x size and 2x HP; ally chain-recruits on kills; simultaneous self-destruct on recall',
        effect: {},
      },
      {
        label: 'Behavioral Override II',
        description: 'Can override up to 2 enemies; overridden allies deal 130% of original attack damage; recall explosion radius +40%',
        effect: {},
      },
      {
        label: 'Behavioral Override III',
        description: 'Command Chain: 3 total overridden simultaneously; 150px rally aura buffs allies; final simultaneous recall = 200px explosion each',
        effect: {},
      },
    ],
    description: 'Promote the strongest enemy to your blue elite ally — it recruits on every kill.',
  },
  {
    id: 'C08',
    name: 'Quarantine Buoy',
    category: 'control',
    rarity: 'uncommon',
    type: 'weapon',
    weight: 6,
    maxLevel: 3,
    synergy: 'K05,K07',
    pros: [], cons: [],
    levels: [
      {
        label: 'Quarantine Buoy I',
        description: 'Active button places a buoy that sticks enemies in place for 2s; buoy grows per enemy absorbed; 3 absorbed = impassable wall for 12s',
        effect: {},
      },
      {
        label: 'Quarantine Buoy II',
        description: 'Stick duration raised to 3.5s; wall persists 16s; can place 2 buoys simultaneously',
        effect: {},
      },
      {
        label: 'Quarantine Buoy III',
        description: 'Pandemic Protocol: wall expiry infects surrounding area; 10+ infected enemies = PANDEMIC pulse dealing 50 damage to all infected',
        effect: {},
      },
    ],
    description: 'Drop a buoy to pin enemies in place — 3 absorptions become an impassable wall.',
  },

  // ========== ASSIST WEAPONS (A01–A08) — category: "assist" ==========
  // Behaviors are stub {} — wired in later plans.
  {
    id: 'A01',
    name: 'Corrosion Index',
    category: 'assist',
    rarity: 'rare',
    type: 'weapon',
    weight: 3,
    maxLevel: 3,
    synergy: 'K03',
    pros: [], cons: [],
    levels: [
      {
        label: 'Corrosion Index I',
        description: 'Player leaves corrosive trail; stacks on revisit up to 5 times; stacked zones slow enemies 20%',
        effect: {},
      },
      {
        label: 'Corrosion Index II',
        description: 'Trail persists 2s longer; 3-stack zones deal 8 DPS; stacks expand on nearby enemy death',
        effect: {},
      },
      {
        label: 'Corrosion Index III',
        description: 'Toxic Bloom: 5-stack bloomed zones slow 40%; zones chain-expand on kills creating cascading acid fields',
        effect: {},
      },
    ],
    description: 'Leave corrosive zones wherever you fly — stacking them triggers toxic blooms.',
  },
  {
    id: 'A02',
    name: 'Quantum Tithe',
    category: 'assist',
    rarity: 'rare',
    type: 'weapon',
    weight: 3,
    maxLevel: 3,
    synergy: 'K01',
    pros: [], cons: [],
    levels: [
      {
        label: 'Quantum Tithe I',
        description: '35% of XP orbs become golden Quantum orbs (2x XP); missing a Quantum orb creates a Debt Orb (−XP)',
        effect: {},
      },
      {
        label: 'Quantum Tithe II',
        description: 'Quantum rate raised to 50%; Debt Orbs shrink from −XP to −30% of one orb; INFLATION trigger every 35s',
        effect: {},
      },
      {
        label: 'Quantum Tithe III',
        description: 'Market Crash: collect 5 Quantum in a row = ALL visible orbs go Quantum for 3s; INFLATION rate doubled',
        effect: {},
      },
    ],
    description: 'High-risk XP gambling — collect the golden orbs or pay the debt.',
  },
  {
    id: 'A03',
    name: 'Pressure Vessel',
    category: 'assist',
    rarity: 'rare',
    type: 'weapon',
    weight: 3,
    maxLevel: 3,
    synergy: 'K06',
    pros: [], cons: [],
    levels: [
      {
        label: 'Pressure Vessel I',
        description: 'Gauge fills from dealing damage; vent (active button) before 100% or take backfire; sweet-spot Meltdown at 95–99% vent',
        effect: {},
      },
      {
        label: 'Pressure Vessel II',
        description: 'Meltdown radius +30%; sweet-spot window expanded to 90–99%; backfire damage reduced 40%',
        effect: {},
      },
      {
        label: 'Pressure Vessel III',
        description: 'Meltdown at 95–99%: 2x radius, 2x damage, 3s invulnerability, and restore +1 HP',
        effect: {},
      },
    ],
    description: 'Build pressure through combat — vent at the sweet spot for a massive payoff.',
  },
  {
    id: 'A04',
    name: 'Tripwire Constellation',
    category: 'assist',
    rarity: 'rare',
    type: 'weapon',
    weight: 3,
    maxLevel: 3,
    synergy: 'K05',
    pros: [], cons: [],
    levels: [
      {
        label: 'Tripwire Constellation I',
        description: 'Drop beacons; tripwire network forms between them; Triangle pattern = +15% fire rate bonus',
        effect: {},
      },
      {
        label: 'Tripwire Constellation II',
        description: 'Square pattern = tripwires stun enemies 1s; Pentagon pattern = +25% damage inside perimeter',
        effect: {},
      },
      {
        label: 'Tripwire Constellation III',
        description: 'Hexagram: 6 beacons imprison ALL enemies inside for 8s (no movement, no firing, 15 DPS)',
        effect: {},
      },
    ],
    description: 'Drop beacons to form geometric tripwire networks — each shape grants a different bonus.',
  },
  {
    id: 'A05',
    name: 'Pyrrhic Engine',
    category: 'assist',
    rarity: 'rare',
    type: 'weapon',
    weight: 3,
    maxLevel: 3,
    synergy: 'K06',
    pros: [], cons: [],
    levels: [
      {
        label: 'Pyrrhic Engine I',
        description: 'Each level of this upgrade sacrifices 1 max HP to spawn an orbiting Ghost Heart turret; active button consumes a heart to heal (permanently lost)',
        effect: {},
      },
      {
        label: 'Pyrrhic Engine II',
        description: 'Ghost Hearts orbit faster and fire in 2-shot bursts; consuming a heart heals 2 HP instead of 1',
        effect: {},
      },
      {
        label: 'Pyrrhic Engine III',
        description: 'FURY at 1 HP: +50% fire rate, 80px splash on all attacks; 3 Hearts volley simultaneously',
        effect: {},
      },
    ],
    description: 'Trade max HP for orbiting turret hearts — consuming them heals but removes them forever.',
  },
  {
    id: 'A06',
    name: 'Guillotine Protocol',
    category: 'assist',
    rarity: 'rare',
    type: 'weapon',
    weight: 3,
    maxLevel: 3,
    synergy: 'K07',
    pros: [], cons: [],
    levels: [
      {
        label: 'Guillotine Protocol I',
        description: 'Execute threshold = kill streak × 2% (cap 50%); enemies below threshold are instantly killed; streak break resets threshold',
        effect: {},
      },
      {
        label: 'Guillotine Protocol II',
        description: 'Execute threshold cap raised to 65%; execution emits 60px burst of shrapnel; streak resets more slowly on damage',
        effect: {},
      },
      {
        label: 'Guillotine Protocol III',
        description: 'Death Sentence at streak 25: all enemies below 50% HP are auto-executed for 5s',
        effect: {},
      },
    ],
    description: 'Build a kill streak to raise your execution threshold — enough streak kills everything below it.',
  },
  {
    id: 'A07',
    name: 'Harmonic Relay',
    category: 'assist',
    rarity: 'rare',
    type: 'weapon',
    weight: 3,
    maxLevel: 3,
    synergy: 'K04',
    pros: [], cons: [],
    levels: [
      {
        label: 'Harmonic Relay I',
        description: 'Records full damage sequence per enemy; every 3rd kill replays that sequence at 6x speed on a new target',
        effect: {},
      },
      {
        label: 'Harmonic Relay II',
        description: 'Replay fires at 8x speed; best-of-last-5 sequences stored; replay triggers on every 2nd kill',
        effect: {},
      },
      {
        label: 'Harmonic Relay III',
        description: 'Mastercut: replays apply all status effects from original hits; kill via replay = instant chain replay ("ENCORE!")',
        effect: {},
      },
    ],
    description: 'Record your most devastating damage sequence and instantly replay it on the next target.',
  },
  {
    id: 'A08',
    name: 'Void Gate',
    category: 'assist',
    rarity: 'rare',
    type: 'weapon',
    weight: 3,
    maxLevel: 3,
    synergy: 'C02',
    pros: [], cons: [],
    levels: [
      {
        label: 'Void Gate I',
        description: 'Active button rewinds ALL enemies to positions and HP from 3–4 seconds ago; kills that happened in that window stay dead',
        effect: {},
      },
      {
        label: 'Void Gate II',
        description: 'Rewind window extended to 5s; rewind cooldown reduced from 20s to 14s; rewound enemies are briefly stunned',
        effect: {},
      },
      {
        label: 'Void Gate III',
        description: 'Full rewind: also undoes any player damage taken in that window, restoring HP to pre-window value',
        effect: {},
      },
    ],
    description: 'Rewind all enemies to where they were seconds ago — your kills stick, their progress does not.',
  },
];
