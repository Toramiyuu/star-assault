/**
 * PassiveCCManager.js — Manages active passive CC abilities.
 *
 * Responsibilities:
 * - Cap enforcement: max 3 passive CC abilities at once
 * - Per-frame update loop: delegates to each passive's update() and drawEffects()
 * - Starter registration: PA01 ProximityAura is always registered on init()
 * - Proxy methods: getEnemiesInRadius and damageEnemiesInRadius delegate to WeaponManager
 */

import { ProximityAura } from '../passives/ProximityAura.js';
import { CrystalOrbiters } from '../passives/CrystalOrbiters.js';
import { SlowField } from '../passives/SlowField.js';
import { RepelBurst } from '../passives/RepelBurst.js';
import { ShockRing } from '../passives/ShockRing.js';
import { GravityWell } from '../passives/GravityWell.js';
import { FrostVeil } from '../passives/FrostVeil.js';
import { ArcSentinels } from '../passives/ArcSentinels.js';
import { VoidShroud } from '../passives/VoidShroud.js';

const PASSIVE_CC_CLASSES = {
  PA01: ProximityAura,
  PA02: CrystalOrbiters,
  PA03: SlowField,
  PA04: RepelBurst,
  PA05: ShockRing,
  PA06: GravityWell,
  PA07: FrostVeil,
  PA08: ArcSentinels,
  PA09: VoidShroud,
};

export class PassiveCCManager {
  static MAX_PASSIVES = 3;

  constructor(scene) {
    this.scene = scene;
    this.passives = new Map(); // id -> PassiveCCBase instance
    this.graphics = null;
  }

  init() {
    // Dedicated graphics context for passive CC effects — below aoeGraphics (depth 15)
    this.graphics = this.scene.add.graphics().setDepth(14);
    // Starter passive always active from wave 1
    this.addPassive('PA01', 1);
  }

  hasCapacity() {
    return this.passives.size < PassiveCCManager.MAX_PASSIVES;
  }

  getActiveCount() {
    return this.passives.size;
  }

  addPassive(id, level) {
    if (this.passives.has(id)) {
      // Upgrade existing passive to new level
      this.passives.get(id).setLevel(level);
      return;
    }
    if (!this.hasCapacity()) return; // hard cap at 3
    const Cls = PASSIVE_CC_CLASSES[id];
    if (!Cls) {
      console.warn(`[PassiveCCManager] Unknown passive id: ${id}`);
      return;
    }
    const p = new Cls(this.scene, this);
    p.id = id;
    p.setLevel(level);
    p.onCreate();
    this.passives.set(id, p);
  }

  update(time, delta) {
    if (!this.graphics) return;
    this.graphics.clear(); // Single clear at top — individual passives only draw, never clear
    for (const p of this.passives.values()) {
      if (p.active) {
        p.update(time, delta);
        p.drawEffects(this.graphics, time);
      }
    }
  }

  // Called by GameScene when player takes HP damage (not shield damage)
  notifyPlayerDamaged() {
    for (const p of this.passives.values()) {
      if (p.onPlayerDamaged) p.onPlayerDamaged();
    }
  }

  // Called by SlowField.onDestroy() to reset enemy slowFactors
  resetAllSlowFactors() {
    const enemies = this.scene.enemies?.getChildren?.() || [];
    for (const e of enemies) {
      if (e.active) e.setData('slowFactor', 1.0);
    }
  }

  // Proxy to WeaponManager radius query (boss-aware)
  getEnemiesInRadius(cx, cy, radius) {
    return this.scene.weaponManager?.getEnemiesInRadius(cx, cy, radius) || [];
  }

  // Proxy to WeaponManager radius damage (triggers kill streak, XP orbs, drops)
  damageEnemiesInRadius(cx, cy, radius, dmg, context) {
    return this.scene.weaponManager?.damageEnemiesInRadius(cx, cy, radius, dmg, context);
  }

  beginAttack(weaponId, attackId) { return this.scene.weaponManager?.beginAttack(weaponId, attackId); }
  resolveDamage(target, context) { return this.scene.weaponManager?.resolveDamage(target, context); }

  destroy() {
    for (const p of this.passives.values()) p.onDestroy();
    this.passives.clear();
    this.graphics?.destroy();
    this.graphics = null;
  }
}
