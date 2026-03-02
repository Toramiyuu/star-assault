/**
 * passiveCCAbilities.js — All 9 passive CC card definitions.
 *
 * type: 'passiveCC' distinguishes these from stat-based passive cards.
 * Values are cumulative totals (not deltas) — passives read current level
 * config directly, they do not use the remove-old-add-new stat path.
 */
export const PASSIVE_CC_ABILITIES = [
  {
    id: 'PA01', name: 'Proximity Aura', rarity: 'GREEN', type: 'passiveCC',
    maxLevel: 3,
    levels: [
      { label: 'Damage aura 120px, 8 DMG/s', auraRadius: 120, dps: 8 },
      { label: 'Damage aura 160px, 14 DMG/s', auraRadius: 160, dps: 14 },
      { label: 'Damage aura 200px, 22 DMG/s', auraRadius: 200, dps: 22 },
    ],
    description: 'A persistent energy field damages any enemy that enters your personal space.',
  },
  {
    id: 'PA02', name: 'Crystal Orbiters', rarity: 'GREEN', type: 'passiveCC',
    maxLevel: 3,
    levels: [
      { label: '2 crystal orbiters, 12 DMG/touch', orbCount: 2, damage: 12, orbitRadius: 110 },
      { label: '3 crystal orbiters, 16 DMG/touch', orbCount: 3, damage: 16, orbitRadius: 120 },
      { label: '3 crystal orbiters, 22 DMG/touch, faster spin', orbCount: 3, damage: 22, orbitRadius: 130, spinSpeed: 2.5 },
    ],
    description: 'Crystal shards orbit your ship and damage any enemy they contact.',
  },
  {
    id: 'PA03', name: 'Slow Field', rarity: 'GREEN', type: 'passiveCC',
    maxLevel: 3,
    levels: [
      { label: 'Slow enemies 40% in 150px', slowRadius: 150, slowFactor: 0.6 },
      { label: 'Slow enemies 50% in 180px', slowRadius: 180, slowFactor: 0.5 },
      { label: 'Slow enemies 60% in 220px', slowRadius: 220, slowFactor: 0.4 },
    ],
    description: 'An invisible drag field around your ship slows all enemies within range.',
  },
  {
    id: 'PA04', name: 'Repel Burst', rarity: 'BLUE', type: 'passiveCC',
    maxLevel: 3,
    levels: [
      { label: 'Repel burst every 6s, 120px range, 80px push', pulseInterval: 6000, repelRadius: 120, repelForce: 80 },
      { label: 'Repel burst every 5s, 160px range, 130px push', pulseInterval: 5000, repelRadius: 160, repelForce: 130 },
      { label: 'Repel burst every 4s, 200px range, 200px push', pulseInterval: 4000, repelRadius: 200, repelForce: 200 },
    ],
    description: 'Periodically releases a shockwave that pushes all nearby enemies outward.',
  },
  {
    id: 'PA05', name: 'Shock Ring', rarity: 'BLUE', type: 'passiveCC',
    maxLevel: 3,
    levels: [
      { label: 'Damage pulse every 4s, 150px, 15 DMG', pulseInterval: 4000, pulseRadius: 150, damage: 15 },
      { label: 'Damage pulse every 3s, 190px, 22 DMG', pulseInterval: 3000, pulseRadius: 190, damage: 22 },
      { label: 'Damage pulse every 2.5s, 240px, 32 DMG', pulseInterval: 2500, pulseRadius: 240, damage: 32 },
    ],
    description: 'Periodically unleashes an expanding energy ring that damages all enemies it passes through.',
  },
  {
    id: 'PA06', name: 'Void Tendrils', rarity: 'BLUE', type: 'passiveCC',
    maxLevel: 3,
    levels: [
      { label: 'Pull + 10 DMG/s in 180px every 5s', pulseInterval: 5000, pullRadius: 180, pullStrength: 150, dps: 10 },
      { label: 'Pull + 16 DMG/s in 220px every 4s', pulseInterval: 4000, pullRadius: 220, pullStrength: 200, dps: 16 },
      { label: 'Pull + 24 DMG/s in 260px every 3s', pulseInterval: 3000, pullRadius: 260, pullStrength: 260, dps: 24 },
    ],
    description: 'Gravity tendrils periodically drag nearby enemies toward your ship while dealing damage.',
  },
  {
    id: 'PA07', name: 'Frost Veil', rarity: 'PURPLE', type: 'passiveCC',
    maxLevel: 3,
    levels: [
      { label: 'Slow 50% in 160px', slowRadius: 160, slowFactor: 0.5 },
      { label: 'Slow 60% in 200px', slowRadius: 200, slowFactor: 0.4 },
      { label: 'Slow 70% in 240px + brief freeze every 8s', slowRadius: 240, slowFactor: 0.3, freezeInterval: 8000, freezeDuration: 500 },
    ],
    description: 'A crystalline ice field slows enemies. At max level, briefly freezes all enemies in range.',
  },
  {
    id: 'PA08', name: 'Arc Sentinels', rarity: 'PURPLE', type: 'passiveCC',
    maxLevel: 3,
    levels: [
      { label: '3 homing sparks every 5s, 18 DMG each', sparkCount: 3, interval: 5000, damage: 18 },
      { label: '4 homing sparks every 4s, 24 DMG each', sparkCount: 4, interval: 4000, damage: 24 },
      { label: '5 homing sparks every 3s, 32 DMG each', sparkCount: 5, interval: 3000, damage: 32 },
    ],
    description: 'Periodically fires homing electrical sparks at the nearest enemies.',
  },
  {
    id: 'PA09', name: 'Entropy Shield', rarity: 'RED', type: 'passiveCC',
    maxLevel: 3,
    levels: [
      { label: 'Retribution aura 100px, 20 DMG on player hit', retributionRadius: 100, retributionDamage: 20 },
      { label: 'Retribution aura 140px, 30 DMG on player hit', retributionRadius: 140, retributionDamage: 30 },
      { label: 'Retribution aura 180px, 45 DMG on player hit + visual shield glow', retributionRadius: 180, retributionDamage: 45 },
    ],
    description: 'An entropic field retaliates when you take damage, dealing damage to all nearby enemies.',
  },
];
