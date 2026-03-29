/*
 * Weapon system redesign:
 * - 10 weapons only: W01, W06, W10, W14, W18, W20, W23, W28, W32, W34
 * - Each weapon has exactly 3 levels (maxLevel: 3), stackable 3 times
 * - All passive entries PS01-PS06 removed
 * - No evolution system
 *
 * NOTE: HEAL, META-SCORE, META-SHIELD, META-HP cards are injected at runtime
 * by UpgradeManager.drawCards() — do NOT define them here.
 */

export const RARITY_COLORS = {
  GREY:   { border: '#9E9E9E', banner: '#757575' },
  GREEN:  { border: '#4CAF50', banner: '#2E7D32' },
  BLUE:   { border: '#2196F3', banner: '#1565C0' },
  PURPLE: { border: '#9C27B0', banner: '#6A1B9A' },
  RED:    { border: '#F44336', banner: '#B71C1C' },
  GOLD:   { border: '#FFC107', banner: '#F57F17' },
  common: { border: '#4CAF50', banner: '#2E7D32' },
  rare:   { border: '#2196F3', banner: '#1565C0' },
  epic:   { border: '#9C27B0', banner: '#6A1B9A' },
};

export const RARITY_WEIGHTS = {
  GREY: 100,
  GREEN: 50,
  BLUE: 20,
  PURPLE: 8,
  RED: 3,
  GOLD: 1,
  common: 10,
  rare: 6,
  epic: 3,
};

export const UPGRADES = [

  // ══════════════════════════════════════════════════════════════════
  // WEAPON ENTRIES  W01, W06, W10, W14, W18, W20, W23, W28, W32, W34
  // Each weapon: type: 'weapon', maxLevel: 3
  // ══════════════════════════════════════════════════════════════════

  {
    id: 'W01', name: 'Pulse Ring',
    type: 'weapon', category: 'weapon',
    rarity: 'common', weight: 10,
    maxLevel: 4,
    description: '360° bullet ring fires in all directions',
    levels: [
      { stat: '12 DMG × 4 bullets, 2 pierce, 1.5s' },
      { stat: '20 DMG × 6 bullets, 2 pierce, 1.1s' },
      { stat: '32 DMG × 8 bullets, 2 pierce, 0.8s' },
      { stat: 'SUPERNOVA: 45 DMG × 12, 2 pierce, splash' },
    ],
    pros: [], cons: [],
  },

  {
    id: 'W06', name: 'Tracker Bolts',
    type: 'weapon', category: 'weapon',
    rarity: 'common', weight: 10,
    maxLevel: 4,
    description: 'Homing darts auto-aim nearest enemy',
    levels: [
      { stat: '18 DMG × 1 dart, homing, 1.4s' },
      { stat: '24 DMG × 2 darts, homing, 1.0s' },
      { stat: '32 DMG × 3 darts, homing, 0.7s' },
      { stat: 'SWARM: 45 DMG × 5 darts, split on kill' },
    ],
    pros: [], cons: [],
  },

  {
    id: 'W10', name: 'Railgun',
    type: 'weapon', category: 'weapon',
    rarity: 'rare', weight: 6,
    maxLevel: 4,
    description: 'Piercing shot in facing direction',
    levels: [
      { stat: '50 DMG × 1 beam, pierce-all, 2.5s' },
      { stat: '85 DMG × 1 beam, pierce-all, 2.0s' },
      { stat: '130 DMG × 2 beams, pierce-all, 1.5s' },
      { stat: 'ORBITAL: 180 DMG × 3 beams, pierce-all' },
    ],
    pros: [], cons: [],
  },

  {
    id: 'W14', name: 'Plasma Whip',
    type: 'weapon', category: 'weapon',
    rarity: 'common', weight: 10,
    maxLevel: 4,
    description: 'Alternating left/right melee arc',
    levels: [
      { stat: '22 DMG, 150px arc, 1.1s' },
      { stat: '38 DMG, 175px arc, 0.85s' },
      { stat: '60 DMG, 200px arc, 0.65s' },
      { stat: 'STORM LASH: 90 DMG, 230px, both sides' },
    ],
    pros: [], cons: [],
  },

  {
    id: 'W18', name: 'Ricochet Round',
    type: 'weapon', category: 'weapon',
    rarity: 'common', weight: 10,
    maxLevel: 4,
    description: 'Wall-bounce projectile, infinite pierce',
    levels: [
      { stat: '20 DMG × 1, bounce 3s, pierce-all, 1.5s' },
      { stat: '32 DMG × 1, bounce 3.5s, pierce-all, 1.2s' },
      { stat: '48 DMG × 2, bounce 4.2s, pierce-all, 0.9s' },
      { stat: 'SHRAPNEL: 65 DMG × 3, 5s bounce, fragments' },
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
      { stat: '8 DMG × 3 chains, 2.0s' },
      { stat: '15 DMG × 4 chains, 1.6s' },
      { stat: '22 DMG × 5 chains, stun 0.8s, 1.2s' },
      { stat: 'TESLA: 30 DMG × 6 chains, stun, arcs back' },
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
      { stat: '18 DMG/hit × 2 orbs, 130px orbit' },
      { stat: '26 DMG/hit × 3 orbs, 150px orbit' },
      { stat: '36 DMG/hit × 4 orbs, 170px orbit' },
      { stat: 'SENTINEL: 50 DMG/hit × 5 orbs, trail' },
    ],
    pros: [], cons: [],
  },

  {
    id: 'W28', name: 'Nova Bomb',
    type: 'weapon', category: 'weapon',
    rarity: 'common', weight: 10,
    maxLevel: 4,
    description: 'Thrown bomb burns area for 3 seconds',
    levels: [
      { stat: '8 DMG/tick, 80px zone, 2.5s burn, 6s cd' },
      { stat: '14 DMG/tick, 100px zone, 3s burn, 5s cd' },
      { stat: '22 DMG/tick, 130px zone, 3.5s burn, 4s cd' },
      { stat: 'CARPET: 32 DMG/tick × 2 bombs, 160px, 4s' },
    ],
    pros: [], cons: [],
  },

  {
    id: 'W32', name: 'Frost Pulse',
    type: 'weapon', category: 'weapon',
    rarity: 'epic', weight: 3,
    maxLevel: 4,
    description: 'Expanding frost ring slows and freezes nearby enemies',
    levels: [
      { stat: '5 DMG/0.5s, 30% slow, 160px aura' },
      { stat: '8 DMG/0.5s, 50% slow, 200px aura' },
      { stat: '14 DMG/0.5s, freeze at 3 stacks, 240px' },
      { stat: 'ZERO: 22 DMG/0.5s, instant freeze, 300px' },
    ],
    pros: [], cons: [],
  },

  // ══════════════════════════════════════════════════════════════════
  // PASSIVE STAT UPGRADES — survivor.io style power-ups
  // Values are CUMULATIVE (see MEMORY.md bug pattern)
  // ══════════════════════════════════════════════════════════════════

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
    description: 'Higher chance for double-damage crits',
    // Only useful for weapons that fire projectiles with crit rolls
    needsWeapon: ['W01', 'W06', 'W10', 'W18'],
    levels: [
      { stat: '+5% Crit', values: { playerCrit: 0.05 } },
      { stat: '+5% Crit', values: { playerCrit: 0.10 } },
      { stat: '+5% Crit', values: { playerCrit: 0.15 } },
    ],
    pros: [], cons: [],
  },

  {
    id: 'STAT_LIFESTEAL', name: 'Life Steal',
    type: 'passive', category: 'defense',
    rarity: 'epic', weight: 4,
    maxLevel: 3,
    description: 'Heal HP for damage dealt (1.5s cooldown)',
    levels: [
      { stat: '+2% Life Steal', values: { playerLifeSteal: 0.02 } },
      { stat: '+2% Life Steal', values: { playerLifeSteal: 0.04 } },
      { stat: '+2% Life Steal', values: { playerLifeSteal: 0.06 } },
    ],
    pros: [], cons: [],
  },

  {
    id: 'STAT_FIRERATE', name: 'Fire Rate+',
    type: 'passive', category: 'weapon',
    rarity: 'common', weight: 10,
    maxLevel: 3,
    description: 'Weapons fire faster (cooldown reduction)',
    // Useful for all cooldown-based weapons + orbital drones (orbit speed)
    // NOT useful for: W32 (persistent aura), W34 (kill-triggered)
    needsWeapon: ['W01', 'W06', 'W10', 'W14', 'W18', 'W20', 'W23', 'W28'],
    levels: [
      { stat: '+7% Fire Rate', values: { playerCooldown: 0.07 } },
      { stat: '+7% Fire Rate', values: { playerCooldown: 0.14 } },
      { stat: '+7% Fire Rate', values: { playerCooldown: 0.21 } },
    ],
    pros: [], cons: [],
  },

  {
    id: 'STAT_MAGNET', name: 'XP Magnet',
    type: 'passive', category: 'utility',
    rarity: 'common', weight: 10,
    maxLevel: 3, isPercent: true,
    description: 'Increase XP pickup range',
    levels: [
      { stat: '+20% Magnet Range', values: { playerMagnet: 0.20 } },
      { stat: '+20% Magnet Range', values: { playerMagnet: 0.40 } },
      { stat: '+20% Magnet Range', values: { playerMagnet: 0.60 } },
    ],
    pros: [], cons: [],
  },

  {
    id: 'STAT_ARMOR', name: 'Armor',
    type: 'passive', category: 'defense',
    rarity: 'common', weight: 10,
    maxLevel: 3,
    description: 'Reduce incoming damage',
    levels: [
      { stat: '-10% Damage Taken', values: { playerArmor: 0.10 } },
      { stat: '-10% Damage Taken', values: { playerArmor: 0.20 } },
      { stat: '-10% Damage Taken', values: { playerArmor: 0.30 } },
    ],
    pros: [], cons: [],
  },

  {
    id: 'STAT_LUCK', name: 'Lucky Star',
    type: 'passive', category: 'utility',
    rarity: 'rare', weight: 8,
    maxLevel: 3,
    description: 'Better chance for rare upgrade cards',
    levels: [
      { stat: '+1 Luck', values: { playerLuck: 1 } },
      { stat: '+1 Luck', values: { playerLuck: 2 } },
      { stat: '+1 Luck', values: { playerLuck: 3 } },
    ],
    pros: [], cons: [],
  },

  {
    id: 'STAT_RECHARGE', name: 'Quick Recharge',
    type: 'passive', category: 'defense',
    rarity: 'rare', weight: 8,
    maxLevel: 3, isPercent: true,
    description: 'Boost HP regeneration speed',
    levels: [
      { stat: '+50% HP Regen', values: { playerHPRegen: 0.50 } },
      { stat: '+50% HP Regen', values: { playerHPRegen: 1.00 } },
      { stat: '+50% HP Regen', values: { playerHPRegen: 1.50 } },
    ],
    pros: [], cons: [],
  },

  {
    id: 'STAT_PIERCE', name: 'Piercing Rounds',
    type: 'passive', category: 'weapon',
    rarity: 'rare', weight: 8,
    maxLevel: 3,
    description: 'Bullets pierce through extra enemies',
    // Only useful for projectile weapons that don't already have infinite pierce
    // W10 (pierce 99), W18 (pierce 999) already pierce everything
    needsWeapon: ['W01', 'W06'],
    levels: [
      { stat: '+1 Pierce', values: { playerPierce: 1 } },
      { stat: '+1 Pierce', values: { playerPierce: 2 } },
      { stat: '+1 Pierce', values: { playerPierce: 3 } },
    ],
    pros: [], cons: [],
  },

  // ══════════════════════════════════════════════════════════════════
  // SHIELD SURF — offensive shield upgrade (Phase 34 System 5)
  // Standalone system, NOT a weapon subsystem; 5-level path turns defense → offense
  // ══════════════════════════════════════════════════════════════════

  {
    id: 'SHIELD_SURF', name: 'Shield Surf',
    type: 'passive', category: 'defense',
    rarity: 'rare', weight: 6,
    maxLevel: 5, isPercent: false,
    description: 'Upgrade shield into offensive weapon',
    levels: [
      { stat: 'Shield Block',        values: { shieldSurfLevel: 1 } },
      { stat: '+Contact Damage',     values: { shieldSurfLevel: 2 } },
      { stat: '+Size & Knockback',   values: { shieldSurfLevel: 3 } },
      { stat: '+Ram Through',        values: { shieldSurfLevel: 4 } },
      { stat: '+Shockwave',          values: { shieldSurfLevel: 5 } },
    ],
    pros: ['Movement becomes weapon at L4+'],
    cons: ['Requires speed to ram'],
  },

  // ══════════════════════════════════════════════════════════════════

  {
    id: 'W34', name: 'Inferno Trail',
    type: 'weapon', category: 'weapon',
    rarity: 'rare', weight: 6,
    maxLevel: 4,
    disabled: true, // removed from draw pool — visual not ready
    description: 'Killed enemies leave fire zones',
    levels: [
      { stat: '10 DMG/0.3s, 60px zone, 3s life' },
      { stat: '18 DMG/0.3s, 70px zone, 4s life' },
      { stat: '28 DMG/0.3s, 90px zone, 5s life' },
      { stat: 'WILDFIRE: 40 DMG/0.3s, 110px, 6s life' },
    ],
    pros: [], cons: [],
  },

];
