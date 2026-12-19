import { WEAPON_UPGRADES } from './weaponCatalogue.js';

export const RARITY_COLORS = {
  common: { border: '#4CAF50', banner: '#2E7D32' },
  rare: { border: '#2196F3', banner: '#1565C0' },
  epic: { border: '#9C27B0', banner: '#6A1B9A' },
};

export const RARITY_WEIGHTS = { common: 10, rare: 6, epic: 3 };

/** Ten weapon cards are derived from the canonical catalogue above. */
export const UPGRADES = [
  ...WEAPON_UPGRADES,
  {
    id: 'STAT_HP', name: '+Max HP', type: 'passive', category: 'defense',
    rarity: 'common', weight: 12, maxLevel: 3, isPercent: true,
    description: 'Increase maximum health',
    levels: [
      { stat: '+15% Max HP', values: { playerMaxHP: 0.15 } },
      { stat: '+15% Max HP', values: { playerMaxHP: 0.30 } },
      { stat: '+15% Max HP', values: { playerMaxHP: 0.45 } },
    ], pros: [], cons: [],
  },
  {
    id: 'STAT_DMG', name: '+Damage', type: 'passive', category: 'weapon',
    rarity: 'common', weight: 12, maxLevel: 3, isPercent: true,
    description: 'Increase base weapon damage',
    levels: [
      { stat: '+20% DMG', values: { playerDamage: 0.20 } },
      { stat: '+20% DMG', values: { playerDamage: 0.40 } },
      { stat: '+20% DMG', values: { playerDamage: 0.60 } },
    ], pros: [], cons: [],
  },
  {
    id: 'STAT_SPD', name: '+Speed', type: 'passive', category: 'utility',
    rarity: 'common', weight: 10, maxLevel: 3, isPercent: true,
    description: 'Move faster to dodge enemy fire',
    levels: [
      { stat: '+10% Speed', values: { playerSpeed: 0.10 } },
      { stat: '+10% Speed', values: { playerSpeed: 0.20 } },
      { stat: '+10% Speed', values: { playerSpeed: 0.30 } },
    ], pros: [], cons: [],
  },
  {
    id: 'STAT_SHIELD', name: '+Shield', type: 'passive', category: 'defense',
    rarity: 'rare', weight: 8, maxLevel: 3, isPercent: true,
    description: 'Increase maximum shield capacity',
    levels: [
      { stat: '+25% Shield', values: { playerShield: 0.25 } },
      { stat: '+25% Shield', values: { playerShield: 0.50 } },
      { stat: '+25% Shield', values: { playerShield: 0.75 } },
    ], pros: [], cons: [],
  },
  {
    id: 'STAT_CRIT', name: '+Crit Chance', type: 'passive', category: 'weapon',
    rarity: 'rare', weight: 8, maxLevel: 3,
    description: 'Higher chance for critical hits',
    levels: [
      { stat: '+8% Crit', values: { playerCrit: 0.08 } },
      { stat: '+8% Crit', values: { playerCrit: 0.16 } },
      { stat: '+8% Crit', values: { playerCrit: 0.24 } },
    ], pros: [], cons: [],
  },
  {
    id: 'STAT_LIFESTEAL', name: 'Life Steal', type: 'passive', category: 'defense',
    rarity: 'rare', weight: 8, maxLevel: 3,
    description: 'Heal HP for damage dealt',
    levels: [
      { stat: '+5% Life Steal', values: { playerLifeSteal: 0.05 } },
      { stat: '+5% Life Steal', values: { playerLifeSteal: 0.10 } },
      { stat: '+5% Life Steal', values: { playerLifeSteal: 0.15 } },
    ], pros: [], cons: [],
  },
];
