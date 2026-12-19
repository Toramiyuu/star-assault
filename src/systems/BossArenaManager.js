import { BOSS_ARENA } from '../config/constants.js';

const RECT_WIDTH = 1800;
const RECT_HEIGHT = 1012;
const EDGE_MARGIN = 20;

export class BossArenaManager {
  constructor(scene) {
    this.scene = scene;
    this.active = false;
    this.centerX = 0;
    this.centerY = 0;
    this.progress = 0;
    this.targetWidth = RECT_WIDTH;
    this.targetHeight = RECT_HEIGHT;
    this.gfx = null;
    this._lastDamageTime = 0;
    this._dissolving = false;
  }

  activate(centerX, centerY) {
    this.centerX = centerX;
    this.centerY = centerY;
    this.progress = 0;
    this.active = true;
    this._dissolving = false;
    this._lastDamageTime = 0;

    if (this.gfx?.active) this.gfx.destroy();
    this.gfx = this.scene.add.graphics();
    this.gfx.setDepth(BOSS_ARENA.DEPTH);

    this.scene.tweens.add({
      targets: this,
      progress: 1,
      duration: BOSS_ARENA.FORM_DURATION,
      ease: 'Back.easeOut',
    });
  }

  update(time, _delta) {
    if (!this.active || !this.gfx) return;
    this.gfx.clear();
    this._drawFrame(time);
    this._drawMines(time);
    this._checkPlayerBoundary(time);
  }

  _currentHalfWidth() {
    return (this.targetWidth * this.progress) / 2;
  }

  _currentHalfHeight() {
    return (this.targetHeight * this.progress) / 2;
  }

  _drawFrame(time) {
    const pulse = 0.5 + 0.5 * Math.sin(time * BOSS_ARENA.WALL_PULSE_SPEED);
    const halfW = this._currentHalfWidth();
    const halfH = this._currentHalfHeight();
    const left = this.centerX - halfW;
    const top = this.centerY - halfH;
    const width = halfW * 2;
    const height = halfH * 2;

    this.gfx.fillStyle(0x070b16, 0.42 * this.progress);
    this.gfx.fillRect(left, top, width, height);

    this.gfx.lineStyle(1, 0x2b5f7e, 0.10 * this.progress);
    const gridStep = 120;
    for (let x = left + gridStep; x < left + width; x += gridStep) {
      this.gfx.beginPath();
      this.gfx.moveTo(x, top);
      this.gfx.lineTo(x, top + height);
      this.gfx.strokePath();
    }
    for (let y = top + gridStep; y < top + height; y += gridStep) {
      this.gfx.beginPath();
      this.gfx.moveTo(left, y);
      this.gfx.lineTo(left + width, y);
      this.gfx.strokePath();
    }

    this.gfx.lineStyle(
      BOSS_ARENA.WALL_GLOW_THICKNESS,
      BOSS_ARENA.WALL_GLOW_COLOR,
      BOSS_ARENA.WALL_GLOW_ALPHA * (0.7 + 0.3 * pulse),
    );
    this.gfx.strokeRect(left, top, width, height);

    this.gfx.lineStyle(
      BOSS_ARENA.WALL_THICKNESS,
      BOSS_ARENA.WALL_COLOR,
      BOSS_ARENA.WALL_ALPHA * (0.8 + 0.2 * pulse),
    );
    this.gfx.strokeRect(left, top, width, height);
  }

  _drawMines(time) {
    const halfW = this._currentHalfWidth();
    const halfH = this._currentHalfHeight();
    const count = BOSS_ARENA.MINE_COUNT;
    const perimeter = 2 * (halfW * 2 + halfH * 2);

    for (let i = 0; i < count; i++) {
      const pulse = 0.6 + 0.4 * Math.sin(time * 0.004 + i);
      const d = ((i / count) * perimeter + time * 0.12) % perimeter;
      let x = this.centerX - halfW;
      let y = this.centerY - halfH;

      if (d < halfW * 2) {
        x += d;
      } else if (d < halfW * 2 + halfH * 2) {
        x += halfW * 2;
        y += d - halfW * 2;
      } else if (d < halfW * 4 + halfH * 2) {
        x += halfW * 2 - (d - (halfW * 2 + halfH * 2));
        y += halfH * 2;
      } else {
        y += halfH * 2 - (d - (halfW * 4 + halfH * 2));
      }

      this.gfx.fillStyle(BOSS_ARENA.MINE_COLOR, pulse);
      this.gfx.fillCircle(x, y, BOSS_ARENA.MINE_RADIUS);
    }
  }

  _checkPlayerBoundary(time) {
    if (this._dissolving) return;
    const player = this.scene.player;
    if (!player?.active) return;

    const halfW = this._currentHalfWidth() - 25;
    const halfH = this._currentHalfHeight() - 25;
    const minX = this.centerX - halfW;
    const maxX = this.centerX + halfW;
    const minY = this.centerY - halfH;
    const maxY = this.centerY + halfH;

    const clampedX = Phaser.Math.Clamp(player.x, minX, maxX);
    const clampedY = Phaser.Math.Clamp(player.y, minY, maxY);
    const outside = player.x < minX || player.x > maxX || player.y < minY || player.y > maxY;

    if (outside) {
      player.x = clampedX;
      player.y = clampedY;

      if (time - this._lastDamageTime >= BOSS_ARENA.DAMAGE_COOLDOWN) {
        this._lastDamageTime = time;
        const dmgPerTick = Math.ceil(
          BOSS_ARENA.DAMAGE_PER_SECOND * (BOSS_ARENA.DAMAGE_COOLDOWN / 1000),
        );
        this.scene.damagePlayer(dmgPerTick, 'arena_boundary');
      }
    }
  }

  dissolve() {
    if (!this.active) return;
    this._dissolving = true;

    this.scene.tweens.add({
      targets: this,
      progress: 0,
      duration: BOSS_ARENA.DISSOLVE_DURATION,
      ease: 'Sine.easeIn',
      onComplete: () => {
        this.active = false;
        if (this.gfx) {
          this.gfx.destroy();
          this.gfx = null;
        }
      },
    });
  }

  getBounds() {
    const halfW = this.targetWidth / 2;
    const halfH = this.targetHeight / 2;
    return {
      left: this.centerX - halfW,
      right: this.centerX + halfW,
      top: this.centerY - halfH,
      bottom: this.centerY + halfH,
      width: this.targetWidth,
      height: this.targetHeight,
    };
  }

  clampSprite(sprite, marginX = EDGE_MARGIN, marginY = EDGE_MARGIN) {
    if (!this.active || !sprite?.active) return;
    const bounds = this.getBounds();
    sprite.x = Phaser.Math.Clamp(sprite.x, bounds.left + marginX, bounds.right - marginX);
    sprite.y = Phaser.Math.Clamp(sprite.y, bounds.top + marginY, bounds.bottom - marginY);
  }

  destroy() {
    this.active = false;
    if (this.gfx) {
      this.gfx.destroy();
      this.gfx = null;
    }
  }
}
