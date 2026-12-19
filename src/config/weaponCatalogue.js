/**
 * Canonical weapon/progression catalogue.
 *
 * Runtime factories live in WeaponManager to avoid importing Phaser-dependent
 * classes into configuration. All selection, stats, synergy, evolution and UI
 * adapters are derived from this file.
 */

const weapon = (definition) => Object.freeze({
  maxLevel: 4,
  starterEligible: true,
  upgrade: Object.freeze({ type: 'weapon', category: 'weapon' }),
  ...definition,
  levels: Object.freeze(definition.levels.map((level) => Object.freeze(level))),
  ratings: Object.freeze(definition.ratings),
  evolution: Object.freeze(definition.evolution),
});

export const WEAPON_CATALOGUE = Object.freeze({
  W01: weapon({
    id: 'W01', runtimeClass: 'W01_PulseRing', name: 'Pulse Ring',
    category: 'omnidirectional', rarity: 'common', weight: 10,
    description: '360° ring with a 400px range limit.', glowColor: 0x44ddff,
    iconKey: 'wicon_W01', iconPath: 'assets/runtime/weapons/W01_Pulse_Ring.webp', animationKey: 'w01_pulse_ring', animationFrames: 36, evolutionPassive: 'STAT_DMG',
    ratings: { dmg: 2, spd: 3, rng: 2, aoe: 4 },
    evolution: { effects: { knockback: 200, knockbackRadius: 80 } },
    levels: [
      { dmg: 15, interval: 1.5, intervalMs: 1500, count: 4, speed: 300, pierce: 0, maxRange: 400, stat: '15 DMG × 4 bullets, 400px limit', special: '4 bullets, 400px limit' },
      { dmg: 15, interval: 1.3, intervalMs: 1300, count: 5, speed: 330, pierce: 0, maxRange: 400, stat: '15 DMG × 5 bullets, 400px limit', special: '5 bullets, 400px limit' },
      { dmg: 32, interval: 0.8, intervalMs: 800, count: 8, speed: 370, pierce: 0, maxRange: 400, stat: '32 DMG × 8 bullets, 400px limit', special: '8 bullets, 400px limit' },
      { dmg: 45, interval: 0.6, intervalMs: 600, count: 12, speed: 420, pierce: 0, maxRange: 400, splashRadius: 60, splashMultiplier: 0.5, stat: 'SUPERNOVA: 45 DMG × 12, splash', special: 'SUPERNOVA: 12 bullets, splash' },
    ],
  }),
  W06: weapon({
    id: 'W06', runtimeClass: 'W06_TrackerBolts', name: 'Tracker Bolts',
    category: 'auto-targeting', rarity: 'common', weight: 10,
    description: 'Rapid-fire homing darts that seek the nearest enemy.', glowColor: 0x44ff44,
    iconKey: 'wicon_W06', iconPath: 'assets/runtime/weapons/W06_Tracker_Bolts.webp', animationKey: 'w06_tracker_bolt', animationFrames: 16, evolutionPassive: 'STAT_CRIT',
    ratings: { dmg: 1, spd: 5, rng: 5, aoe: 1 },
    evolution: { effects: { ricochet: 1, ricochetRange: 520 } },
    levels: [
      { dmg: 4, interval: 0.95, intervalMs: 950, count: 2, speed: 320, stat: '4 DMG × 2 homing darts, 0.95s', special: '2 homing darts' },
      { dmg: 5, interval: 0.78, intervalMs: 780, count: 3, speed: 320, stat: '5 DMG × 3 homing darts, 0.78s', special: '3 homing darts' },
      { dmg: 7, interval: 0.62, intervalMs: 620, count: 4, speed: 320, stat: '7 DMG × 4 homing darts, 0.62s', special: '4 homing darts' },
      { dmg: 9, interval: 0.5, intervalMs: 500, count: 6, speed: 320, splitOnKill: true, stat: 'SWARM: 9 DMG × 6 darts, split on kill', special: 'SWARM: 6 darts, split on kill' },
    ],
  }),
  W10: weapon({
    id: 'W10', runtimeClass: 'W10_Railgun', name: 'Railgun',
    category: 'facing-direction', rarity: 'rare', weight: 6,
    description: 'Homing slugs that lock their vector and pierce targets.', glowColor: 0xffffff,
    iconKey: 'wicon_W10', iconPath: 'assets/runtime/weapons/W10_Railgun.webp', animationKey: 'w10_railgun', animationFrames: 16, evolutionPassive: 'STAT_DMG',
    ratings: { dmg: 5, spd: 1, rng: 5, aoe: 3 },
    evolution: { effects: { damageMultiplier: 2 } },
    levels: [
      { dmg: 30, interval: 3.4, intervalMs: 3400, count: 1, pierce: 1, speed: 320, turnRate: 0.04, stat: '30 DMG, 3.4s, lock-on and pierce', special: '1 beam, Lock-on' },
      { dmg: 48, interval: 2.6, intervalMs: 2600, count: 1, pierce: 1, speed: 320, turnRate: 0.04, stat: '48 DMG, 2.6s, lock-on and pierce', special: '1 beam, Lock-on' },
      { dmg: 72, interval: 1.9, intervalMs: 1900, count: 1, pierce: 2, speed: 320, turnRate: 0.04, stat: '72 DMG × 1 beam, 1.9s', special: '1 beam, Lock-on' },
      { dmg: 96, interval: 1.45, intervalMs: 1450, count: 2, delayedCount: 1, pierce: 3, speed: 320, turnRate: 0.04, stat: 'ORBITAL: 96 DMG × 2 + delayed beam', special: 'Twin beams + delayed third' },
    ],
  }),
  W14: weapon({
    id: 'W14', runtimeClass: 'W14_PlasmaWhip', name: 'Plasma Whip',
    category: 'facing-direction', rarity: 'common', weight: 10,
    description: 'Melee arc with shield-break and a tip damage bonus.', glowColor: 0xff44aa,
    iconKey: 'wicon_W14', iconPath: 'assets/runtime/weapons/W14_Plasma_Whip.webp', animationKey: 'w14_plasma_whip', animationFrames: 25, evolutionPassive: 'STAT_SPD',
    ratings: { dmg: 5, spd: 4, rng: 1, aoe: 3 },
    evolution: { effects: { damageMultiplier: 1.15, radius: 40 } },
    levels: [
      { dmg: 22, interval: 1.1, intervalMs: 1100, radius: 150, sides: 1, shieldMultiplier: 3, tipMultiplier: 2, stat: '22 DMG, 150px arc, 1.1s, shield break', special: '3x Shield DMG, Tip Bonus' },
      { dmg: 38, interval: 0.85, intervalMs: 850, radius: 175, sides: 1, shieldMultiplier: 3, tipMultiplier: 2, stat: '38 DMG, 175px arc, 0.85s, shield break', special: '3x Shield DMG, Tip Bonus' },
      { dmg: 60, interval: 0.65, intervalMs: 650, radius: 200, sides: 1, shieldMultiplier: 3, tipMultiplier: 2, stat: '60 DMG, 200px arc, 0.65s, shield break', special: '3x Shield DMG, Tip Bonus' },
      { dmg: 90, interval: 0.5, intervalMs: 500, radius: 230, sides: 2, shieldMultiplier: 3, tipMultiplier: 2, killSplashRadius: 50, killSplashMultiplier: 0.4, stat: 'STORM LASH: 90 DMG, 230px, both sides', special: 'Both sides, Tip Bonus' },
    ],
  }),
  W18: weapon({
    id: 'W18', runtimeClass: 'W18_RicochetRound', name: 'Ricochet Round',
    category: 'bounce', rarity: 'common', weight: 10,
    description: 'Wall-bounce slugs that gain damage on every bounce.', glowColor: 0xffaa44,
    iconKey: 'wicon_W18', iconPath: 'assets/runtime/weapons/W18_Ricochet_Round.webp', animationKey: 'w18_ricochet', animationFrames: 16, evolutionPassive: 'STAT_CRIT',
    ratings: { dmg: 4, spd: 3, rng: 5, aoe: 3 },
    evolution: { effects: { bounceDamageGrowth: 0.1 } },
    levels: [
      { dmg: 20, interval: 1.5, intervalMs: 1500, count: 1, lifetimeMs: 3000, speed: 550, pierce: 999, bounceDamageGrowth: 0.1, stat: '20 DMG × 1, 3s bounce, 1.5s', special: '+10% damage per bounce' },
      { dmg: 32, interval: 1.2, intervalMs: 1200, count: 1, lifetimeMs: 3500, speed: 550, pierce: 999, bounceDamageGrowth: 0.1, stat: '32 DMG × 1, 3.5s bounce, 1.2s', special: '+10% damage per bounce' },
      { dmg: 48, interval: 0.9, intervalMs: 900, count: 2, lifetimeMs: 4200, speed: 550, pierce: 999, bounceDamageGrowth: 0.1, stat: '48 DMG × 2, 4.2s bounce, 0.9s', special: '×2, +10% damage per bounce' },
      { dmg: 65, interval: 0.7, intervalMs: 700, count: 3, lifetimeMs: 5000, speed: 550, pierce: 999, bounceDamageGrowth: 0.1, fragmentCount: 1, fragmentDamageMultiplier: 0.3, stat: 'SHRAPNEL: 65 DMG × 3, 5s bounce', special: '×3, Wall fragments' },
    ],
  }),
  W20: weapon({
    id: 'W20', runtimeClass: 'W20_ArcDischarge', name: 'Arc Discharge',
    category: 'chain', rarity: 'rare', weight: 6,
    description: 'Chain lightning that jumps between nearby enemies.', glowColor: 0x4488ff,
    iconKey: 'wicon_W20', iconPath: 'assets/runtime/weapons/W20_Arc_Discharge.webp', animationKey: 'w20_arc_node', animationFrames: 25, evolutionPassive: 'STAT_SHIELD',
    ratings: { dmg: 1, spd: 2, rng: 4, aoe: 5 },
    evolution: { effects: { chains: 3 } },
    levels: [
      { dmg: 12, interval: 1.8, intervalMs: 1800, chains: 4, chainRange: 270, stunMs: 0, stat: '12 DMG × 4 chains, 1.8s', special: '4 chains' },
      { dmg: 20, interval: 1.45, intervalMs: 1450, chains: 5, chainRange: 270, stunMs: 0, stat: '20 DMG × 5 chains, 1.45s', special: '5 chains' },
      { dmg: 30, interval: 1.1, intervalMs: 1100, chains: 6, chainRange: 270, stunMs: 800, stat: '30 DMG × 6 chains, stun, 1.1s', special: '6 chains + stun' },
      { dmg: 40, interval: 0.85, intervalMs: 850, chains: 7, chainRange: 270, stunMs: 1200, arcsBack: true, backDamageMultiplier: 0.5, stat: 'TESLA: 40 DMG × 7 chains, 0.85s', special: '7 chains, arcs back' },
    ],
  }),
  W23: weapon({
    id: 'W23', runtimeClass: 'W23_OrbitalDrones', name: 'Orbital Drones',
    category: 'orbital', rarity: 'epic', weight: 3,
    description: 'Spinning drones orbit the ship and deal contact damage.', glowColor: 0x88ff44,
    iconKey: 'wicon_W23', iconPath: 'assets/runtime/weapons/W23_Orbital_Drones.webp', animationKey: 'w23_orbital_drone', animationFrames: 36, evolutionPassive: 'STAT_SHIELD',
    ratings: { dmg: 2, spd: 5, rng: 1, aoe: 3 },
    evolution: { effects: { orbitSpeedMultiplier: 1.25, hitRadius: 8 } },
    levels: [
      { dmg: 13, interval: 0.38, intervalMs: 380, count: 2, radius: 120, orbitSpeed: 1.8, hitRadius: 28, stat: '13 DMG/hit × 2 drones, 120px orbit', special: '2 drones, 120px orbit' },
      { dmg: 19, interval: 0.38, intervalMs: 380, count: 3, radius: 140, orbitSpeed: 2.2, hitRadius: 28, stat: '19 DMG/hit × 3 drones, 140px orbit', special: '3 drones, 140px orbit' },
      { dmg: 27, interval: 0.38, intervalMs: 380, count: 4, radius: 160, orbitSpeed: 2.7, hitRadius: 28, stat: '27 DMG/hit × 4 drones, 160px orbit', special: '4 drones, 160px orbit' },
      { dmg: 38, interval: 0.38, intervalMs: 380, count: 5, radius: 180, orbitSpeed: 3.1, hitRadius: 28, trail: true, stat: 'SENTINEL: 38 DMG/hit × 5, 180px orbit', special: '5 drones, 180px, trail' },
    ],
  }),
  W28: weapon({
    id: 'W28', runtimeClass: 'W28_NovaBomb', name: 'Nova Bomb',
    category: 'zone-denial', rarity: 'common', weight: 10,
    description: 'Thrown bombs create persistent burning zones.', glowColor: 0xff4444,
    iconKey: 'wicon_W28', iconPath: 'assets/runtime/weapons/W28_Nova_Bomb.webp', animationKey: 'w28_nova_bomb', animationFrames: 16, evolutionPassive: 'STAT_DMG',
    ratings: { dmg: 4, spd: 1, rng: 3, aoe: 4 },
    evolution: { effects: { radiusMultiplier: 1.25, maxZones: 2 } },
    levels: [
      { dmg: 10, interval: 3.5, intervalMs: 3500, radius: 90, durationMs: 2500, tickMs: 350, count: 1, maxZones: 3, throwDurationMs: 600, stat: '10 DMG/tick, 90px zone, 2.5s burn, 3.5s', special: '90px zone, 2.5s burn' },
      { dmg: 18, interval: 4.3, intervalMs: 4300, radius: 115, durationMs: 3000, tickMs: 350, count: 1, maxZones: 3, throwDurationMs: 600, stat: '18 DMG/tick, 115px zone, 3s burn, 4.3s', special: '115px zone, 3s burn' },
      { dmg: 28, interval: 3.4, intervalMs: 3400, radius: 145, durationMs: 3500, tickMs: 350, count: 1, maxZones: 3, throwDurationMs: 600, stat: '28 DMG/tick, 145px zone, 3.5s burn, 3.4s', special: '145px zone, 3.5s burn' },
      { dmg: 40, interval: 3.0, intervalMs: 3000, radius: 175, durationMs: 4000, tickMs: 350, count: 2, maxZones: 3, throwDurationMs: 600, stat: 'CARPET: 40 DMG/tick × 2, 175px, 4s', special: '×2 bombs, 175px, 4s burn' },
    ],
  }),
  W32: weapon({
    id: 'W32', runtimeClass: 'W32_FrostCross', name: 'Frost Pulse',
    category: 'zone-denial', rarity: 'epic', weight: 3,
    description: 'A frost aura slows, freezes and shatters nearby enemies.', glowColor: 0x44ffff,
    iconKey: 'wicon_W32', iconPath: 'assets/runtime/weapons/W32_Frost_Cross.webp', animationKey: 'w32_frost_cross', animationFrames: 36, evolutionPassive: 'STAT_SPD',
    ratings: { dmg: 3, spd: 5, rng: 2, aoe: 4 },
    evolution: { effects: { freezeDurationMs: 1000, boltDamageMultiplier: 1.25 } },
    levels: [
      { dmg: 5, interval: 0.5, intervalMs: 500, radius: 160, slow: 0.30, slowDurationMs: 1500, freezeStacks: 0, freezeDurationMs: 2000, boltIntervalMs: 1500, boltDamage: 8, boltSpeed: 520, stat: '5 aura DMG, 30% slow, 160px', special: '160px aura + frost bolt' },
      { dmg: 8, interval: 0.5, intervalMs: 500, radius: 200, slow: 0.50, slowDurationMs: 2000, freezeStacks: 0, freezeDurationMs: 2000, boltIntervalMs: 1200, boltDamage: 14, boltSpeed: 520, stat: '8 aura DMG, 50% slow, 200px', special: '200px aura + frost bolt' },
      { dmg: 14, interval: 0.5, intervalMs: 500, radius: 240, slow: 0.50, slowDurationMs: 2000, freezeStacks: 3, freezeDurationMs: 2000, boltIntervalMs: 1000, boltDamage: 22, boltSpeed: 520, stat: '14 aura DMG, freeze at 3 stacks, 240px', special: 'Freeze at 3 stacks' },
      { dmg: 22, interval: 0.5, intervalMs: 500, radius: 300, slow: 0.80, slowDurationMs: 2500, freezeStacks: 1, freezeDurationMs: 2000, boltIntervalMs: 800, boltDamage: 32, boltSpeed: 520, stat: 'ZERO: 22 aura DMG, instant freeze, 300px', special: 'Instant freeze + shatter' },
    ],
  }),
  W34: weapon({
    id: 'W34', runtimeClass: 'W34_InfernoTrail', name: 'Inferno Trail',
    category: 'zone-denial', rarity: 'epic', weight: 3,
    description: 'Enemy kills ignite persistent fire zones.', glowColor: 0xff6600,
    iconKey: 'wicon_W34', iconPath: 'assets/runtime/weapons/W34_Inferno_Trail.webp', animationKey: 'w34_inferno', animationFrames: 16, evolutionPassive: 'STAT_LIFESTEAL',
    ratings: { dmg: 3, spd: 3, rng: 2, aoe: 3 },
    evolution: { effects: { durationMs: 1500, maxZones: 4 } },
    levels: [
      { dmg: 10, interval: 0.3, intervalMs: 300, radius: 60, durationMs: 3000, tickMs: 300, maxZones: 8, stat: '10 DMG/tick, 60px fire zone, 3s', special: 'Fire zone on kill' },
      { dmg: 18, interval: 0.3, intervalMs: 300, radius: 70, durationMs: 4000, tickMs: 300, maxZones: 8, stat: '18 DMG/tick, 70px fire zone, 4s', special: 'Longer fire zones' },
      { dmg: 28, interval: 0.3, intervalMs: 300, radius: 90, durationMs: 5000, tickMs: 300, maxZones: 8, stat: '28 DMG/tick, 90px fire zone, 5s', special: 'Larger fire zones' },
      { dmg: 40, interval: 0.3, intervalMs: 300, radius: 110, durationMs: 6000, tickMs: 300, maxZones: 12, stat: 'WILDFIRE: 40 DMG/tick, 110px zone, 6s', special: 'Wildfire zones, cap 12' },
    ],
  }),
});

export const WEAPON_IDS = Object.freeze(Object.keys(WEAPON_CATALOGUE));
export const PROGRESSION_PREREQUISITE_IDS = Object.freeze([
  'STAT_HP', 'STAT_DMG', 'STAT_SPD', 'STAT_SHIELD', 'STAT_CRIT', 'STAT_LIFESTEAL',
]);

/** Legacy/persisted IDs normalize at system boundaries, never inside storage. */
export const WEAPON_ID_ALIASES = Object.freeze({
  GN01: 'W01', B01: 'W18', B04: 'W06', P02: 'W23', B03: 'W28', P03: 'W20',
  P05: 'W32', R04: 'W01', P04: 'W32', P08: 'W14', P01: 'W10', P06: 'W20',
  R06: 'W34', R01: 'W28',
});

export function normalizeWeaponId(value) {
  if (typeof value !== 'string') return value;
  const normalized = value.trim().toUpperCase();
  return WEAPON_ID_ALIASES[normalized] || normalized;
}

export function getWeaponDefinition(id) {
  return WEAPON_CATALOGUE[normalizeWeaponId(id)] || null;
}

export function getWeaponMaxLevel(id) {
  return getWeaponDefinition(id)?.maxLevel ?? null;
}

export function getWeaponLevelMechanics(id, level) {
  const definition = getWeaponDefinition(id);
  if (!definition) return null;
  const index = Math.max(0, Math.min((Number(level) || 1) - 1, definition.maxLevel - 1));
  return definition.levels[index];
}

export const WEAPON_UPGRADES = Object.freeze(WEAPON_IDS.map((id) => {
  const entry = WEAPON_CATALOGUE[id];
  return Object.freeze({
    id, name: entry.name,
    ...entry.upgrade,
    rarity: entry.rarity,
    weight: entry.weight,
    maxLevel: entry.maxLevel,
    description: entry.description,
    levels: entry.levels,
    pros: [], cons: [],
  });
}));

export const WEAPON_SYNERGIES = Object.freeze([
  { id: 'GALAXY_SPRAY', pair: ['W01', 'W18'], legacyPair: ['Gn01', 'B01'], effects: [{ count: 2 }, { count: 1 }], name: 'Galaxy Spray', description: 'Pulse Ring gains 2 shots; Ricochet Round gains 1 projectile.' },
  { id: 'SWARM_PROTOCOL', pair: ['W06', 'W23'], legacyPair: ['B04', 'P02'], effects: [{ count: 1 }, { orbitSpeedMultiplier: 1.15 }], name: 'Swarm Protocol', description: 'Tracker Bolts gains 1 dart; Orbital Drones orbit 15% faster.' },
  { id: 'SINGULARITY_PULSE', pair: ['W28', 'W20'], legacyPair: ['B03', 'P03'], effects: [{ radiusMultiplier: 1.2 }, { chainRangeMultiplier: 1.2 }], name: 'Singularity Pulse', description: 'Nova zones and Arc Discharge chain range grow by 20%.' },
  { id: 'NOVA_STRIKE', pair: ['W32', 'W01'], legacyPair: ['P05', 'R04'], effects: [{ boltDamageMultiplier: 1.15 }, { damageMultiplier: 1.15 }], name: 'Nova Strike', description: 'Frost bolts and Pulse Ring deal 15% more damage.' },
  { id: 'GHOST_BLADE', pair: ['W32', 'W14'], legacyPair: ['P04', 'P08'], effects: [{ radius: 30 }, { radius: 30 }], name: 'Ghost Blade', description: 'Frost Pulse and Plasma Whip gain 30px range.' },
  { id: 'ANNIHILATOR_BEAM', pair: ['W10', 'W20'], legacyPair: ['P01', 'P06'], effects: [{ pierce: 1 }, { chains: 1 }], name: 'Annihilator Beam', description: 'Railgun gains 1 pierce; Arc Discharge gains 1 chain.' },
  { id: 'HEAT_DEATH', pair: ['W34', 'W28'], legacyPair: ['R06', 'R01'], effects: [{ durationMs: 1000 }, { durationMs: 1000 }], name: 'Heat Death', description: 'Inferno Trail and Nova Bomb fire zones last 1s longer.' },
  { id: 'TRANSCENDENCE', pair: ['_ANY_EPIC', '_ANY_RARE'], legacyPair: ['_ANY_RED', '_ANY_GOLD'], effects: [{ damageMultiplier: 1.15 }, { damageMultiplier: 1.15 }], name: 'Transcendence', description: 'One owned epic and one distinct rare weapon deal 15% more damage.' },
].map((synergy) => Object.freeze({ ...synergy, minLevels: Object.freeze([1, 1]) })));

function normalizedOwnership(owned) {
  const result = new Map();
  for (const [rawId, rawLevel] of owned?.entries?.() || []) {
    const id = normalizeWeaponId(rawId);
    result.set(id, Math.max(result.get(id) || 0, Number(rawLevel) || 0));
  }
  return result;
}

function ingredientStatus(ingredient, minLevel, owned) {
  if (ingredient.startsWith('_ANY_')) {
    const rarity = ingredient.slice(5).toLowerCase();
    const match = WEAPON_IDS.find((id) => WEAPON_CATALOGUE[id].rarity === rarity && (owned.get(id) || 0) >= minLevel);
    return { complete: Boolean(match), ownedId: match || null, label: `Any ${rarity} weapon` };
  }
  const id = normalizeWeaponId(ingredient);
  return { complete: (owned.get(id) || 0) >= minLevel, ownedId: (owned.get(id) || 0) ? id : null, label: WEAPON_CATALOGUE[id]?.name || id };
}

export function getSynergyProgress(ownedUpgrades) {
  const owned = normalizedOwnership(ownedUpgrades);
  return WEAPON_SYNERGIES.map((synergy) => {
    const ingredients = synergy.pair.map((ingredient, index) => ingredientStatus(ingredient, synergy.minLevels[index], owned));
    const completed = ingredients.filter((item) => item.complete).length;
    return { id: synergy.id, name: synergy.name, ready: completed === ingredients.length, completed, total: ingredients.length, ingredients };
  });
}

export function getEvolutionProgress(weaponId, ownedUpgrades, evolved = false) {
  const definition = getWeaponDefinition(weaponId);
  if (!definition) return null;
  const owned = normalizedOwnership(ownedUpgrades);
  const level = owned.get(definition.id) || 0;
  const passive = definition.evolutionPassive;
  const hasPassive = Boolean(passive && (owned.get(passive) || 0) > 0);
  const atMax = level >= definition.maxLevel;
  return {
    weaponId: definition.id,
    level,
    maxLevel: definition.maxLevel,
    passiveId: passive,
    passiveName: passive || null,
    hasPassive,
    atMax,
    ready: !evolved && atMax && hasPassive,
    evolved: Boolean(evolved),
  };
}

export function validateWeaponCatalogue({ runtimeIds = null, upgradeEntries = WEAPON_UPGRADES, throwOnFatal = false } = {}) {
  const errors = [];
  const warnings = [];
  const ids = new Set();
  for (const [key, entry] of Object.entries(WEAPON_CATALOGUE)) {
    if (key !== entry.id) errors.push(`${key}: key/id mismatch (${entry.id})`);
    if (ids.has(entry.id)) errors.push(`${entry.id}: duplicate canonical ID`);
    ids.add(entry.id);
    if (!entry.runtimeClass) errors.push(`${entry.id}: missing runtime class name`);
    if (!Number.isInteger(entry.maxLevel) || entry.maxLevel < 1) errors.push(`${entry.id}: invalid maxLevel`);
    if (entry.levels.length !== entry.maxLevel) errors.push(`${entry.id}: ${entry.levels.length} levels for maxLevel ${entry.maxLevel}`);
    if (!entry.iconKey || !entry.iconPath || !entry.animationKey || !entry.animationFrames) warnings.push(`${entry.id}: incomplete UI metadata`);
    if (entry.evolutionPassive && !PROGRESSION_PREREQUISITE_IDS.includes(entry.evolutionPassive)) errors.push(`${entry.id}: invalid evolution prerequisite ${entry.evolutionPassive}`);
    if (!entry.evolution?.effects || Object.keys(entry.evolution.effects).length === 0) errors.push(`${entry.id}: missing mechanical evolution effects`);
    for (const [index, level] of entry.levels.entries()) {
      if (!Number.isFinite(level.dmg) || !Number.isFinite(level.intervalMs)) errors.push(`${entry.id} L${index + 1}: missing runtime damage/cadence mechanics`);
    }
  }
  const upgradeIds = new Set();
  for (const entry of upgradeEntries) {
    const id = normalizeWeaponId(entry.id);
    if (upgradeIds.has(id)) errors.push(`${id}: duplicate weapon upgrade entry`);
    upgradeIds.add(id);
    if (!ids.has(id)) errors.push(`${id}: ghost weapon upgrade entry`);
    if (entry.maxLevel !== WEAPON_CATALOGUE[id]?.maxLevel) errors.push(`${id}: upgrade maxLevel disagrees with catalogue`);
  }
  for (const id of ids) if (!upgradeIds.has(id)) errors.push(`${id}: missing weapon upgrade entry`);
  if (runtimeIds) {
    const runtime = new Set([...runtimeIds].map(normalizeWeaponId));
    for (const id of ids) if (!runtime.has(id)) errors.push(`${id}: missing runtime factory`);
    for (const id of runtime) if (id.startsWith('W') && !ids.has(id)) errors.push(`${id}: runtime factory has no catalogue entry`);
  }
  for (const [alias, target] of Object.entries(WEAPON_ID_ALIASES)) {
    if (!ids.has(target)) errors.push(`${alias}: alias points to missing ${target}`);
  }
  const supportedWildcards = new Set(['_ANY_COMMON', '_ANY_RARE', '_ANY_EPIC']);
  for (const synergy of WEAPON_SYNERGIES) {
    if (!synergy.pair?.length || synergy.pair.length !== synergy.minLevels?.length) errors.push(`${synergy.id}: invalid ingredient levels`);
    if (synergy.effects?.length !== synergy.pair?.length) errors.push(`${synergy.id}: missing pair-aligned runtime effects`);
    for (const ingredient of synergy.pair || []) {
      if (ingredient.startsWith('_ANY_') && !supportedWildcards.has(ingredient)) errors.push(`${synergy.id}: unsupported wildcard ${ingredient}`);
      else if (!ingredient.startsWith('_ANY_') && !ids.has(normalizeWeaponId(ingredient))) errors.push(`${synergy.id}: missing ingredient ${ingredient}`);
    }
  }
  const report = { valid: errors.length === 0, errors, warnings };
  if (throwOnFatal && errors.length) throw new Error(`[WeaponCatalogue] ${errors.join('; ')}`);
  return report;
}
