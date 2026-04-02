import { PLAYER } from '../config/constants.js';

const DEFAULTS = {
  playerDamage: 10,
  playerFireRate: 1.0,
  playerSpeed: 240,      // ~20% faster than basic enemies — can kite but not escape the horde
  playerShield: 50,      // Megabonk: 50 base shield, upgrades add more
  playerMaxHP: 100,      // Megabonk: 100 base HP
  playerHPRegen: 10,     // Megabonk: 10 HP per minute passive regen
  playerMagnet: 50,      // near-contact only — earn range via Magnet upgrade cards
  playerCrit: 0.05,
  playerCritMult: 1.5,
  playerPierce: 0,
  playerBoostMax: 100,
  playerBoostCooling: 0.4,
  playerBoostSpeed: 1.8,
  playerSpread: 0,  // 0 = 3-shot base only; upgrades add 1, 2, 3 additional shots
  playerCooldown: 0,
  playerBlastArea: 1.0,
  playerLifeSteal: 0,
  playerLuck: 0,         // Rarity draw bonus for upgrade cards
  playerArmor: 0,        // Damage reduction percentage (0.10 = 10% reduction)
};

const CAPS = {
  playerSpeed: 400,      // cap allows speed upgrades but never fully escapes
  playerFireRate: 8.0,
  playerShield: 500,
  playerMaxHP: 500,
  playerHPRegen: 120,    // 120 HP/min max
  playerMagnet: 250,     // max upgrade ~250px — large but not screen-wide vacuum
  playerCrit: 0.80,
  playerCritMult: 4.0,
  playerPierce: 5,
  playerBoostMax: 300,
  playerBoostCooling: 2.0,
  playerBoostSpeed: 2.5,
  playerSpread: 7,
  playerCooldown: 0.6,
  playerBlastArea: 2.5,
  playerLifeSteal: 0.15,
  playerLuck: 10,
  playerArmor: 0.50,     // Max 50% damage reduction
};

export class PlayerStats {
  constructor(scene) {
    this.scene = scene;
    this.defaults = { ...DEFAULTS };
    this.flatMods = {};
    this.percentMods = {};
    this.reset();
  }

  reset() {
    this.flatMods = {};
    this.percentMods = {};
    this.scene.playerShieldCurrent = this.defaults.playerShield;
    this.scene.playerCurrentHP = this.defaults.playerMaxHP;
    // Kill streak tracking
    this.scene.killStreak = 0;
    this.scene.killStreakBonus = 0;
    this.scene.nearMissCount = 0;
    // Life steal damage accumulator
    this.scene.lifeStealDmgAccum = 0;
    this._apply();
  }

  get(name) {
    return this.scene[name];
  }

  set(name, value) {
    this.scene[name] = value;
  }

  addFlat(stat, value) {
    this.flatMods[stat] = (this.flatMods[stat] || 0) + value;
    this._apply();
  }

  addPercent(stat, value) {
    this.percentMods[stat] = (this.percentMods[stat] || 0) + value;
    this._apply();
  }

  removeFlat(stat, value) {
    this.flatMods[stat] = (this.flatMods[stat] || 0) - value;
    this._apply();
  }

  removePercent(stat, value) {
    this.percentMods[stat] = (this.percentMods[stat] || 0) - value;
    this._apply();
  }

  modify(stat, delta, isPercent) {
    if (isPercent) {
      this.addPercent(stat, delta);
    } else {
      this.addFlat(stat, delta);
    }
  }

  _apply() {
    for (const [key, base] of Object.entries(this.defaults)) {
      const flat = this.flatMods[key] || 0;
      const pct = this.percentMods[key] || 0;
      let val = base * (1 + pct) + flat;
      // Apply stat caps (fire rate, speed, shield, etc. — NOT damage, cap removed in Phase 10)
      if (CAPS[key] !== undefined) {
        val = Math.min(val, CAPS[key]);
      }
      this.scene[key] = val;
    }
  }

  getDefault(stat) {
    return this.defaults[stat];
  }
}
