const TIMER_KEYS = Object.freeze([
  '_w01AnimTimer',
  '_w06AnimTimer',
  '_w06HomingTimer',
  '_w10HomingTimer',
  '_w10AnimTimer',
  '_w18AnimTimer',
  '_w18BounceTimer',
  '_w18LifetimeTimer',
  '_w32LifetimeTimer',
]);

export const POOLED_WEAPON_BULLET_DEFAULTS = Object.freeze({
  damage: 0,
  isCrit: false,
  pierce: 0,
  pierceCount: 0,
  weaponId: null,
  shotId: null,
  hitElement: null,
  slow: 0,
  freeze: 0,
  _hitBoss: false,
  _locked: false,
  splash: false,
  splashRadius: 0,
  splashDamage: 0,
  splitOnKill: false,
  splitWeaponId: null,
  ricochet: false,
  ricochetTarget: null,
  _w06RicochetUsed: false,
  _w06RicochetTarget: null,
  _w06HomingTarget: null,
  _w06SplitTarget: null,
  _frostBolt: false,
  homing: false,
  isHoming: false,
  bounce: false,
  chainCount: 0,
  freezeOnHit: false,
  burnOnHit: false,
  _tdSlowed: false,
  hasHit: false,
  _hasHit: false,
});

/** Reset every per-checkout state before a pooled player/weapon projectile is configured. */
export function resetPooledWeaponBullet(scene, bullet) {
  if (!bullet) return null;

  for (const key of TIMER_KEYS) {
    bullet.getData?.(key)?.remove?.(false);
    bullet.setData?.(key, null);
  }

  const trail = bullet.getData?.('_trailEmitter');
  if (trail?.scene) {
    trail.destroy?.();
    scene?.particles?._untrack?.(trail);
  }
  bullet.setData?.('_trailEmitter', null);

  for (const [key, value] of Object.entries(POOLED_WEAPON_BULLET_DEFAULTS)) {
    bullet.setData?.(key, value);
  }

  bullet.preFX?.clear?.();
  bullet.clearTint?.();
  bullet.setAlpha?.(1);
  bullet.setActive?.(true);
  bullet.setVisible?.(true);
  if (bullet.body) {
    bullet.body.enable = true;
    bullet.body.setVelocity?.(0, 0);
    bullet.body.setAngularVelocity?.(0);
  }
  return bullet;
}
