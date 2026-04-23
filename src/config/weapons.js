export const WEAPON_CONFIGS = {
  W01: {
    id: 'W01',
    name: 'Pulse Ring',
    category: 'omnidirectional',
    description: '360\u00b0 ring; 400px range limit',
    glowColor: 0x44ddff,
  },
  W06: {
    id: 'W06',
    name: 'Tracker Bolts',
    category: 'auto-targeting',
    description: 'Rapid-fire homing darts; auto-aims',
    glowColor: 0x44ff44,
  },
  W10: {
    id: 'W10',
    name: 'Railgun',
    category: 'facing-direction',
    description: 'Homing slug; locks vector & pierces all on first hit',
    glowColor: 0xffffff,
  },
  W14: {
    id: 'W14',
    name: 'Plasma Whip',
    category: 'facing-direction',
    description: 'Melee arc; 3x Shield DMG & 2x Tip Bonus',
    glowColor: 0xff44aa,
  },
  W18: {
    id: 'W18',
    name: 'Ricochet Round',
    category: 'bounce',
    description: 'Wall-bounce slug; +10% dmg per bounce',
    glowColor: 0xffaa44,
  },
  W20: {
    id: 'W20',
    name: 'Arc Discharge',
    category: 'chain',
    description: 'Chain lightning to nearest enemies',
    glowColor: 0x4488ff,
  },
  W23: {
    id: 'W23',
    name: 'Orbital Drones',
    category: 'orbital',
    description: 'Spinning orbs orbit player, contact damage',
    glowColor: 0x88ff44,
  },
  W28: {
    id: 'W28',
    name: 'Nova Bomb',
    category: 'zone-denial',
    description: 'Thrown bomb; creates 3s lingering fire zone',
    glowColor: 0xff4444,
  },
  W32: {
    id: 'W32',
    name: 'Frost Pulse',
    category: 'zone-denial',
    description: 'Frost aura; massive SHATTER damage on freeze',
    glowColor: 0x44ffff,
  },
};

export const WEAPON_STATS = {
  W01: { name: 'Pulse Ring', levels: [
    // L1 slight buff (15->18) + L2 nerf (25->18, 6->5 bullets, 1.1->1.3 interval)
    // keeps starter viable without making L2 pickup instantly dominate (playtest 2026-04-23)
    { dmg: 18, interval: 1.5, special: '4 bullets, 2 pierce, 400px limit' },
    { dmg: 18, interval: 1.3, special: '5 bullets, 2 pierce, 400px limit' },
    { dmg: 40, interval: 0.8, special: '8 bullets, 2 pierce, 400px limit' },
    { dmg: 55, interval: 0.6, special: 'SUPERNOVA: 12 bullets, splash' },
  ]},
  W06: { name: 'Tracker Bolts', levels: [
    // L1: 2 darts (was 1) — single-target tracker felt too slow as starter (playtest 2026-04-23)
    { dmg: 4, interval: 0.45, special: '2 homing darts, rapid-fire' },
    { dmg: 4, interval: 0.38, special: '3 homing darts' },
    { dmg: 5, interval: 0.3, special: '4 homing darts' },
    { dmg: 8, interval: 0.22, special: 'SWARM: 6 darts, split on kill' },
  ]},
  W10: { name: 'Railgun', levels: [
    { dmg: 30, interval: 2.8, special: 'Lock-on & Pierce first hit' },
    { dmg: 55, interval: 2.2, special: 'Lock-on & Pierce' },
    { dmg: 95, interval: 1.6, special: 'Twin beams, Lock-on' },
    { dmg: 140, interval: 1.2, special: 'Triple beams, Lock-on' },
  ]},
  W14: { name: 'Plasma Whip', levels: [
    { dmg: 22, interval: 1.1, special: '3x Shield DMG, Tip Bonus' },
    { dmg: 38, interval: 0.85, special: '3x Shield DMG, Tip Bonus' },
    { dmg: 60, interval: 0.65, special: '3x Shield DMG, Tip Bonus' },
    { dmg: 90, interval: 0.5, special: 'Both sides, Tip Bonus' },
  ]},
  W18: { name: 'Ricochet Round', levels: [
    { dmg: 20, interval: 1.5, special: '+10% dmg per bounce' },
    { dmg: 32, interval: 1.2, special: '+10% dmg per bounce' },
    { dmg: 48, interval: 0.9, special: '\u00d72, +10% dmg per bounce' },
    { dmg: 65, interval: 0.7, special: '\u00d73, Wall fragments' },
  ]},
  W20: { name: 'Arc Discharge', levels: [
    { dmg: 12, interval: 1.8, special: '4 chains' },
    { dmg: 20, interval: 1.45, special: '5 chains' },
    { dmg: 30, interval: 1.1, special: '6 chains + stun' },
    { dmg: 40, interval: 0.85, special: '7 chains, arcs back' },
  ]},
  W23: { name: 'Orbital Drones', levels: [
    { dmg: 13, interval: 0.38, special: '2 orbs, 120px orbit' },
    { dmg: 19, interval: 0.38, special: '3 orbs, 140px orbit' },
    { dmg: 27, interval: 0.38, special: '4 orbs, 160px orbit' },
    { dmg: 38, interval: 0.38, special: '5 orbs, 180px, trail' },
  ]},
  W28: { name: 'Nova Bomb', levels: [
    { dmg: 10, interval: 2.5, special: '10 DMG/tick, 90px, 2.5s burn' },
    { dmg: 18, interval: 2.0, special: '18 DMG/tick, 115px, 3s burn' },
    { dmg: 28, interval: 1.7, special: '28 DMG/tick, 145px, 3.5s burn' },
    { dmg: 40, interval: 1.5, special: '40 DMG/tick \u00d72 bombs, 175px, 4s' },
  ]},
  W32: { name: 'Frost Pulse', levels: [
    { dmg: 10, interval: 0.5, special: 'SHATTER (10 dmg), 30% slow' },
    { dmg: 15, interval: 0.5, special: 'SHATTER (15 dmg), 50% slow' },
    { dmg: 20, interval: 0.5, special: 'SHATTER (20 dmg), freeze @ 3' },
    { dmg: 25, interval: 0.35, special: 'SHATTER (25 dmg), instant freeze' },
  ]},
};

export const WEAPON_RATINGS = {
  W01: { dmg: 2, spd: 3, rng: 2, aoe: 4 },
  W06: { dmg: 1, spd: 5, rng: 5, aoe: 1 },
  W10: { dmg: 5, spd: 1, rng: 5, aoe: 3 },
  W14: { dmg: 5, spd: 4, rng: 1, aoe: 3 },
  W18: { dmg: 4, spd: 3, rng: 5, aoe: 3 },
  W20: { dmg: 1, spd: 2, rng: 4, aoe: 5 },
  W23: { dmg: 2, spd: 5, rng: 1, aoe: 3 },
  W28: { dmg: 4, spd: 1, rng: 3, aoe: 4 },
  W32: { dmg: 3, spd: 5, rng: 2, aoe: 4 },
  W34: { dmg: 3, spd: 3, rng: 2, aoe: 3 },
};
