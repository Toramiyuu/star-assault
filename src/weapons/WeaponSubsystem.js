export class WeaponSubsystem {
  constructor(scene, manager, id) {
    this.scene = scene;
    this.manager = manager;
    this.id = id;
    this.level = 0;
    this.lastFireTime = 0;
    this.active = true;
  }

  getBaseInterval() {
    return 1000; // Override per weapon
  }

  getInterval() {
    return this.getBaseInterval() * this.manager.getCooldownMultiplier();
  }

  setLevel(level) {
    this.level = level;
    this.onLevelChanged(level);
  }

  onLevelChanged(level) {
    // Override per weapon
  }

  update(time, delta) {
    if (!this.active) return;
    const interval = this.getInterval();
    if (time - this.lastFireTime >= interval) {
      // Skip firing when there are no enemies nearby — saves bullets + SFX in
      // empty space (playtest 2026-04-24). Weapons that intentionally fire
      // without targets (auras, zone-denial traps) can override
      // _firesWithoutTarget() to return true.
      if (!this._firesWithoutTarget() && !this._anyEnemyInViewport()) {
        return;
      }
      this.lastFireTime = time;
      this.fire(time);
    }
  }

  // Override to return true if this weapon should fire even with no enemies
  // present (e.g. persistent aura-style weapons where the aura exists regardless).
  _firesWithoutTarget() { return false; }

  _anyEnemyInViewport(margin = 250) {
    const cam = this.scene?.cameras?.main;
    const enemies = this.scene?.enemies?.getChildren?.();
    if (!cam || !enemies) return true; // fail-open — preserve current behavior
    const wv = cam.worldView;
    const minX = wv.x - margin, maxX = wv.x + wv.width + margin;
    const minY = wv.y - margin, maxY = wv.y + wv.height + margin;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.active) continue;
      if (e.x >= minX && e.x <= maxX && e.y >= minY && e.y <= maxY) return true;
    }
    // Also count active bosses as valid targets even if they're partially off-screen
    const boss = this.scene.boss;
    if (boss?.aaxBoss?.sprite?.active) return true;
    if (boss?._activeAreaBoss?.sprite?.active) return true;
    return false;
  }

  fire(time) {
    // Override per weapon
  }

  drawEffects(graphics, time) {
    // Override for continuous rendering (lasers, vortexes)
  }

  /** Ratio of current playerDamage to base (10). Used to scale weapon damage. */
  getDamageMultiplier() {
    return (this.scene.playerDamage || 10) / 10;
  }

  spawnBullet(x, y, vx, vy, opts = {}) {
    // Auto-tag bullets with weapon ID for per-weapon damage tracking
    if (!opts.weaponId) opts.weaponId = this.id;
    return this.manager.spawnBullet(x, y, vx, vy, opts);
  }

  getEnemiesInRadius(cx, cy, radius) {
    return this.manager.getEnemiesInRadius(cx, cy, radius);
  }

  getClosestEnemy() {
    const player = this.scene.player;
    if (!player?.active) return null;
    let closest = null;
    let minDist = Infinity;
    this.scene.enemies.getChildren().forEach((e) => {
      if (!e.active) return;
      const d = Math.abs(e.x - player.x) + Math.abs(e.y - player.y);
      if (d < minDist) { minDist = d; closest = e; }
    });
    const boss = this.scene.boss;
    if (boss?.active && boss.aaxBoss?.sprite?.active) {
      const d = Math.abs(boss.aaxBoss.sprite.x - player.x) + Math.abs(boss.aaxBoss.sprite.y - player.y);
      if (d < minDist) { minDist = d; closest = boss.aaxBoss.sprite; }
    }
    // Area bosses (boss_01, boss_02, boss_03)
    const areaBoss = boss?._activeAreaBoss;
    if (areaBoss && !areaBoss._isDead && areaBoss.sprite?.active) {
      const d = Math.abs(areaBoss.sprite.x - player.x) + Math.abs(areaBoss.sprite.y - player.y);
      if (d < minDist) { minDist = d; closest = areaBoss.sprite; }
    }
    return closest;
  }

  onCreate() {
    // Override
  }

  onDestroy() {
    // Override
  }
}
