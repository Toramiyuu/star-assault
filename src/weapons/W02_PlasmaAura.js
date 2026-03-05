import { WeaponSubsystem } from './WeaponSubsystem.js';

/**
 * W02 PlasmaAura — constant damage aura (Vampire Survivors Garlic-style).
 *
 * L1:  70px radius, 1000ms tick,  5 dmg  — small protective bubble
 * L2:  90px radius,  800ms tick,  8 dmg
 * L3: 115px radius,  600ms tick, 12 dmg  — clearly wider, faster
 * L4: 145px radius,  400ms tick, 16 dmg
 * L5: 180px radius,  200ms tick, 22 dmg  — large field, rapid ticks
 * Evolution: radius and damage doubled.
 */
export class W02_PlasmaAura extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this.evolved = false;
    this._damageAccum = 0;
    this._intervals = [1000, 800, 600, 400, 200];
    this._radii  = [70, 90, 115, 145, 180];
    this._damages = [5, 8, 12, 16, 22];
    // Visual pulse state
    this._pulseRadius = 0;
    this._pulsing = false;
  }

  getBaseInterval() {
    // Not used for firing — aura uses its own accumulator in update()
    return 99999;
  }

  update(time, delta) {
    if (!this.active) return;
    this._damageAccum += delta;

    const level = this.level;
    const interval = this._intervals[(level - 1)] ?? 1000;
    const radius = this._radii[(level - 1)] ?? 80;
    const dmg = this._damages[(level - 1)] ?? 5;

    const player = this.scene.player;
    if (!player?.active) return;

    if (this._damageAccum >= interval) {
      this._damageAccum = 0;

      const effectiveRadius = this.evolved ? radius * 2 : radius;
      const effectiveDmg = this.evolved ? dmg * 2 : dmg;

      this.manager.damageEnemiesInRadius(player.x, player.y, effectiveRadius, effectiveDmg);

      // Trigger visual pulse
      this._pulsing = true;
      this._pulseRadius = 0;
      this._pulseTargetRadius = effectiveRadius;
      this._pulseStartTime = time;
    }

    // Draw aura ring (always visible, pulsing on damage tick)
    this._drawAura(time);
  }

  _drawAura(time) {
    const player = this.scene.player;
    if (!player?.active) return;
    if (!this.manager.aoeGraphics) return;

    const level = this.level;
    const radius = this._radii[(level - 1)] ?? 80;
    const effectiveRadius = this.evolved ? radius * 2 : radius;

    const g = this.manager.aoeGraphics;

    // Ring thickness scales with level (L1=1px, L5=4px) for clear visual differentiation
    const lineW = Math.max(1, Math.round(this.level * 0.8));
    g.lineStyle(lineW, 0x00ffcc, 0.30);
    g.strokeCircle(player.x, player.y, effectiveRadius);

    // Pulse flash on damage tick
    if (this._pulsing) {
      const elapsed = this.scene.time.now - this._pulseStartTime;
      const duration = 200;
      const progress = Math.min(elapsed / duration, 1);
      const alpha = 0.7 * (1 - progress);
      g.lineStyle(2, 0x00ffff, alpha);
      g.strokeCircle(player.x, player.y, effectiveRadius * (0.8 + progress * 0.2));
      if (progress >= 1) this._pulsing = false;
    }
  }

  drawEffects(graphics, time) {
    // aura is drawn inside update() using manager.aoeGraphics directly
    // drawEffects is called after aoeGraphics.clear() so we re-draw here too
    const player = this.scene.player;
    if (!player?.active) return;

    const level = this.level;
    const radius = this._radii[(level - 1)] ?? 80;
    const effectiveRadius = this.evolved ? radius * 2 : radius;

    const lineW = Math.max(1, Math.round(this.level * 0.8));
    graphics.lineStyle(lineW, 0x00ffcc, 0.30);
    graphics.strokeCircle(player.x, player.y, effectiveRadius);
  }

  onEvolution() {
    this.evolved = true;
    console.log('[W02_PlasmaAura] Evolved — doubled radius and damage');
  }
}
