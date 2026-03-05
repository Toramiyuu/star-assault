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
    maxLevel: 3,
    description: '360° bullet ring fires in all directions',
    levels: [
      { stat: '6 bullets, 10 DMG (1s)' },
      { stat: '9 bullets, 14 DMG (0.75s)' },
      { stat: '12 bullets, 20 DMG (0.5s)' },
    ],
    pros: [], cons: [],
  },

  {
    id: 'W06', name: 'Tracker Bolts',
    type: 'weapon', category: 'weapon',
    rarity: 'common', weight: 10,
    maxLevel: 3,
    description: 'Homing darts auto-aim nearest enemy',
    levels: [
      { stat: '2 darts, 25 DMG (1.5s)' },
      { stat: '3 darts, 32 DMG (1.2s)' },
      { stat: '5 darts, 40 DMG (0.8s)' },
    ],
    pros: [], cons: [],
  },

  {
    id: 'W10', name: 'Railgun',
    type: 'weapon', category: 'weapon',
    rarity: 'rare', weight: 6,
    maxLevel: 3,
    description: 'Piercing shot in facing direction',
    levels: [
      { stat: '45 DMG, pierce-all (2s)' },
      { stat: '75 DMG, pierce-all (1.5s)' },
      { stat: '120 DMG, twin beams (1s)' },
    ],
    pros: [], cons: [],
  },

  {
    id: 'W14', name: 'Plasma Whip',
    type: 'weapon', category: 'weapon',
    rarity: 'common', weight: 10,
    maxLevel: 3,
    description: 'Alternating left/right melee arc',
    levels: [
      { stat: '45 DMG, 150px arc (0.9s)' },
      { stat: '70 DMG, 175px arc (0.7s)' },
      { stat: '110 DMG, 200px arc (0.5s)' },
    ],
    pros: [], cons: [],
  },

  {
    id: 'W18', name: 'Ricochet Round',
    type: 'weapon', category: 'weapon',
    rarity: 'common', weight: 10,
    maxLevel: 3,
    description: 'Wall-bounce projectile, infinite pierce',
    levels: [
      { stat: '30 DMG, 4 bounces (1.5s)' },
      { stat: '50 DMG, 6 bounces (1.2s)' },
      { stat: '75 DMG, 9 bounces (0.9s)' },
    ],
    pros: [], cons: [],
  },

  {
    id: 'W20', name: 'Arc Discharge',
    type: 'weapon', category: 'weapon',
    rarity: 'rare', weight: 6,
    maxLevel: 3,
    description: 'Chain lightning to nearest enemies',
    levels: [
      { stat: '50 DMG, 3 chains (2s)' },
      { stat: '80 DMG, 5 chains (1.6s)' },
      { stat: '120 DMG, 7 chains + stun (1.2s)' },
    ],
    pros: [], cons: [],
  },

  {
    id: 'W23', name: 'Orbital Drones',
    type: 'weapon', category: 'weapon',
    rarity: 'epic', weight: 3,
    maxLevel: 3,
    description: 'Drones orbit player and fire missiles',
    levels: [
      { stat: '2 drones, 35 DMG (2s)' },
      { stat: '2 drones, 55 DMG (1.4s)' },
      { stat: '3 drones, 75 DMG (1s)' },
    ],
    pros: [], cons: [],
  },

  {
    id: 'W28', name: 'Nova Bomb',
    type: 'weapon', category: 'weapon',
    rarity: 'common', weight: 10,
    maxLevel: 3,
    description: 'Thrown bomb creates 3s fire zone',
    levels: [
      { stat: '12 DPS, 100px zone (5s)' },
      { stat: '21 DPS, 130px zone (3.8s)' },
      { stat: '35 DPS, 165px zone (2.5s)' },
    ],
    pros: [], cons: [],
  },

  {
    id: 'W32', name: 'Frost Cross',
    type: 'weapon', category: 'weapon',
    rarity: 'epic', weight: 3,
    maxLevel: 3,
    description: '4 diagonal freeze shots',
    levels: [
      { stat: '40 DMG, slow 30% (2s)' },
      { stat: '64 DMG, slow 40% (1.6s)' },
      { stat: '95 DMG, freeze 1.5s (1.2s)' },
    ],
    pros: [], cons: [],
  },

  {
    id: 'W34', name: 'Inferno Trail',
    type: 'weapon', category: 'weapon',
    rarity: 'rare', weight: 6,
    maxLevel: 3,
    description: 'Killed enemies leave fire zones',
    levels: [
      { stat: '20 DPS fire zone, 3s life' },
      { stat: '36 DPS fire zone, 4s life' },
      { stat: '60 DPS fire zone, 5s + spread' },
    ],
    pros: [], cons: [],
  },

];
