/*
 * Weapon system redesign:
 * - 10 weapons only: W01, W06, W10, W14, W18, W20, W23, W28, W32, W34
 * - Each weapon has exactly 4 levels (maxLevel: 4)
 * - All passive entries PS01-PS06 removed
 */

export const RARITY_COLORS = {
  common: { border: '#4CAF50', banner: '#2E7D32' },
  rare:   { border: '#2196F3', banner: '#1565C0' },
  epic:   { border: '#9C27B0', banner: '#6A1B9A' },
};

export const RARITY_WEIGHTS = {
  common: 10,
  rare: 6,
  epic: 3,
};

export const UPGRADES = [
  {
    id: 'W01', name: 'Pulse Ring',
    type: 'weapon', category: 'weapon',
    rarity: 'common', weight: 10,
    maxLevel: 4,
    description: '360\u00b0 ring; 400px range limit',
    levels: [
      { stat: '12 DMG \u00d7 4 bullets, 2 pierce, 1.5s, 400px limit' },
      { stat: '20 DMG \u00d7 6 bullets, 2 pierce, 1.1s, 400px limit' },
      { stat: '32 DMG \u00d7 8 bullets, 2 pierce, 0.8s, 400px limit' },
      { stat: 'SUPERNOVA: 45 DMG \u00d7 12, 2 pierce, splash' },
    ],
    pros: [], cons: [],
  },
  {
    id: 'W06', name: 'Tracker Bolts',
    type: 'weapon', category: 'weapon',
    rarity: 'common', weight: 10,
    maxLevel: 4,
    description: 'Rapid-fire homing darts; auto-aims nearest enemy',
    levels: [
      { stat: '4 DMG, rapid-fire (0.3s)' },
      { stat: '6 DMG \u00d7 2 darts, 0.25s' },
      { stat: '8 DMG \u00d7 3 darts, 0.2s' },
      { stat: 'SWARM: 12 DMG \u00d7 5 darts, split on kill, 0.15s' },
    ],
    pros: [], cons: [],
  },
  {
    id: 'W10', name: 'Railgun',
    type: 'weapon', category: 'weapon',
    rarity: 'rare', weight: 6,
    maxLevel: 4,
    description: 'Homing slug; locks vector & pierces all on first hit',
    levels: [
      { stat: '50 DMG, 2.5s, Lock-on & Pierce' },
      { stat: '85 DMG, 2.0s, Lock-on & Pierce' },
      { stat: '130 DMG \u00d7 2 beams, 1.5s, Lock-on' },
      { stat: 'ORBITAL: 180 DMG \u00d7 3 beams, Lock-on' },
    ],
    pros: [], cons: [],
  },
  {
    id: 'W14', name: 'Plasma Whip',
    type: 'weapon', category: 'weapon',
    rarity: 'common', weight: 10,
    maxLevel: 4,
    description: 'Melee arc; 3x Shield DMG & 2x Tip Bonus',
    levels: [
      { stat: '22 DMG, 150px arc, 1.1s, Shield Break' },
      { stat: '38 DMG, 175px arc, 0.85s, Shield Break' },
      { stat: '60 DMG, 200px arc, 0.65s, Shield Break' },
      { stat: 'STORM LASH: 90 DMG, 230px, both sides' },
    ],
    pros: [], cons: [],
  },
  {
    id: 'W18', name: 'Ricochet Round',
    type: 'weapon', category: 'weapon',
    rarity: 'common', weight: 10,
    maxLevel: 4,
    description: 'Wall-bounce slug; +10% damage per bounce',
    levels: [
      { stat: '20 DMG \u00d7 1, bounce 3s, pierce-all, 1.5s, Momentum' },
      { stat: '32 DMG \u00d7 1, bounce 3.5s, pierce-all, 1.2s, Momentum' },
      { stat: '48 DMG \u00d7 2, bounce 4.2s, pierce-all, 0.9s, Momentum' },
      { stat: 'SHRAPNEL: 65 DMG \u00d7 3, 5s bounce, fragments' },
    ],
    pros: [], cons: [],
  },
  {
    id: 'W20', name: 'Arc Discharge',
    type: 'weapon', category: 'weapon',
    rarity: 'rare', weight: 6,
    maxLevel: 4,
    description: 'Chain lightning to nearest enemies',
    levels: [
      { stat: '12 DMG \u00d7 4 chains, 1.8s' },
      { stat: '20 DMG \u00d7 5 chains, 1.45s' },
      { stat: '30 DMG \u00d7 6 chains, stun 0.8s, 1.1s' },
      { stat: 'TESLA: 40 DMG \u00d7 7 chains, stun, arcs back' },
    ],
    pros: [], cons: [],
  },
  {
    id: 'W23', name: 'Orbital Drones',
    type: 'weapon', category: 'weapon',
    rarity: 'epic', weight: 3,
    maxLevel: 4,
    description: 'Spinning orbs orbit you, damaging anything they touch',
    levels: [
      { stat: '13 DMG/hit \u00d7 2 orbs, 120px orbit' },
      { stat: '19 DMG/hit \u00d7 3 orbs, 140px orbit' },
      { stat: '27 DMG/hit \u00d7 4 orbs, 160px orbit' },
      { stat: 'SENTINEL: 38 DMG/hit \u00d7 5 orbs, trail' },
    ],
    pros: [], cons: [],
  },
  {
    id: 'W28', name: 'Nova Bomb',
    type: 'weapon', category: 'weapon',
    rarity: 'common', weight: 10,
    maxLevel: 4,
    description: 'Thrown bomb; creates 3s lingering fire zone',
    levels: [
      { stat: '10 DMG/tick, 90px zone, 2.5s burn, 5.2s cd' },
      { stat: '18 DMG/tick, 115px zone, 3s burn, 4.3s cd' },
      { stat: '28 DMG/tick, 145px zone, 3.5s burn, 3.4s cd' },
      { stat: 'CARPET: 40 DMG/tick \u00d7 2 bombs, 175px, 4s' },
    ],
    pros: [], cons: [],
  },
  {
    id: 'W32', name: 'Frost Pulse',
    type: 'weapon', category: 'weapon',
    rarity: 'epic', weight: 3,
    maxLevel: 4,
    description: 'Frost aura; massive SHATTER damage on freeze',
    levels: [
      { stat: 'SHATTER (10 dmg), 30% slow, 160px' },
      { stat: 'SHATTER (15 dmg), 50% slow, 200px' },
      { stat: 'SHATTER (20 dmg), freeze @ 3 stacks, 240px' },
      { stat: 'ZERO: SHATTER (25 dmg), instant freeze, 300px' },
    ],
    pros: [], cons: [],
  },
  {
    id: 'STAT_HP', name: '+Max HP',
    type: 'passive', category: 'defense',
    rarity: 'common', weight: 12,
    maxLevel: 3, isPercent: true,
    description: 'Increase maximum health',
    levels: [
      { stat: '+15% Max HP', values: { playerMaxHP: 0.15 } },
      { stat: '+15% Max HP', values: { playerMaxHP: 0.30 } },
      { stat: '+15% Max HP', values: { playerMaxHP: 0.45 } },
    ],
    pros: [], cons: [],
  },
  {
    id: 'STAT_DMG', name: '+Damage',
    type: 'passive', category: 'weapon',
    rarity: 'common', weight: 12,
    maxLevel: 3, isPercent: true,
    description: 'Increase base weapon damage',
    levels: [
      { stat: '+20% DMG', values: { playerDamage: 0.20 } },
      { stat: '+20% DMG', values: { playerDamage: 0.40 } },
      { stat: '+20% DMG', values: { playerDamage: 0.60 } },
    ],
    pros: [], cons: [],
  },
  {
    id: 'STAT_SPD', name: '+Speed',
    type: 'passive', category: 'utility',
    rarity: 'common', weight: 10,
    maxLevel: 3, isPercent: true,
    description: 'Move faster to dodge enemy fire',
    levels: [
      { stat: '+10% Speed', values: { playerSpeed: 0.10 } },
      { stat: '+10% Speed', values: { playerSpeed: 0.20 } },
      { stat: '+10% Speed', values: { playerSpeed: 0.30 } },
    ],
    pros: [], cons: [],
  },
  {
    id: 'STAT_SHIELD', name: '+Shield',
    type: 'passive', category: 'defense',
    rarity: 'rare', weight: 8,
    maxLevel: 3, isPercent: true,
    description: 'Increase maximum shield capacity',
    levels: [
      { stat: '+25% Shield', values: { playerShield: 0.25 } },
      { stat: '+25% Shield', values: { playerShield: 0.50 } },
      { stat: '+25% Shield', values: { playerShield: 0.75 } },
    ],
    pros: [], cons: [],
  },
  {
    id: 'STAT_CRIT', name: '+Crit Chance',
    type: 'passive', category: 'weapon',
    rarity: 'rare', weight: 8,
    maxLevel: 3,
    description: 'Higher chance for critical hits',
    // needsWeapon gate removed — made this a dead card for 55% of weapons (balance audit §9)
    levels: [
      { stat: '+8% Crit', values: { playerCrit: 0.08 } },
      { stat: '+8% Crit', values: { playerCrit: 0.16 } },
      { stat: '+8% Crit', values: { playerCrit: 0.24 } },
    ],
    pros: [], cons: [],
  },
  {
    id: 'STAT_LIFESTEAL', name: 'Life Steal',
    type: 'passive', category: 'defense',
    rarity: 'rare', weight: 8, // was epic/4 — dominated by common STAT_HP at 3.3x lower rarity (balance audit §6)
    maxLevel: 3,
    description: 'Heal HP for damage dealt',
    levels: [
      { stat: '+5% Life Steal', values: { playerLifeSteal: 0.05 } },
      { stat: '+5% Life Steal', values: { playerLifeSteal: 0.10 } },
      { stat: '+5% Life Steal', values: { playerLifeSteal: 0.15 } },
    ],
    pros: [], cons: [],
  },
];
