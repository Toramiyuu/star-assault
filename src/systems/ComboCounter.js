import { GAME } from '../config/constants.js';

/**
 * ComboCounter — tracks rapid kills and displays an escalating combo counter.
 *
 * When the player kills enemies within a 1s window of each other, the combo
 * increments (x2, x3, ...). Color escalates from white through yellow/orange/red
 * at x20+. Each increment triggers a scale-bounce tween. After 1.5s of no kills
 * the counter fades out and resets.
 *
 * Uses Phaser.Text (not DOM) so the counter lives in the game world pinned to camera.
 */
export class ComboCounter {
    constructor(scene) {
        this.scene = scene;

        // ── State tracking ──────────────────────────────────────────────────
        this.count = 0;
        this._lastKillTime = 0;         // Phaser time of last recorded kill
        this._comboWindow = 1000;       // 1s between kills to maintain combo
        this._resetDelay = 1500;        // 1.5s inactivity before fade-out
        this._resetTimer = null;        // Phaser delayed call ref

        // ── Display — Phaser Text pinned to camera ──────────────────────────
        this._text = scene.add.text(GAME.WIDTH - 140, 120, '', {
            fontFamily: 'Arial Black, Arial',
            fontSize: '28px',
            fontStyle: 'bold',
            color: '#ffffff',
            stroke: '#000000',
            strokeThickness: 3,
        })
            .setScrollFactor(0)     // pin to camera viewport
            .setDepth(102)          // above HUD layer
            .setOrigin(0.5)
            .setAlpha(0);           // hidden until combo >= 2
    }

    /**
     * Record a kill — called from CombatUtils.killEnemy().
     * Increments combo if within the combo window, otherwise resets to 1.
     */
    recordKill() {
        const now = this.scene.time.now;

        if (now - this._lastKillTime <= this._comboWindow) {
            this.count++;
        } else {
            this.count = 1;
        }

        this._lastKillTime = now;

        if (this.count >= 2) {
            // Update text and apply color based on combo tier
            this._text.setText(`x${this.count}`);
            this._text.setColor(this._getColor());
            this._text.setAlpha(1);

            // Scale-bounce tween — cancel any in-flight bounce first
            this.scene.tweens.killTweensOf(this._text);
            this._text.setScale(1); // reset before bounce
            this.scene.tweens.add({
                targets: this._text,
                scale: 1.3,
                duration: 80,
                yoyo: true,
                ease: 'Back.easeOut',
            });
        }

        // Cancel and restart the reset timer so the counter stays alive
        // while kills keep coming in
        if (this._resetTimer) {
            this._resetTimer.remove(false);
            this._resetTimer = null;
        }
        this._resetTimer = this.scene.time.delayedCall(this._resetDelay, () => {
            this._fadeOut();
        });
    }

    // ── Color escalation ────────────────────────────────────────────────────

    /**
     * Return the combo color based on the current count tier.
     *   x2-x4:   white   #ffffff
     *   x5-x9:   yellow  #ffff00
     *   x10-x19: orange  #ff8800
     *   x20+:    red     #ff4444
     */
    _getColor() {
        if (this.count >= 20) return '#ff4444';
        if (this.count >= 10) return '#ff8800';
        if (this.count >= 5)  return '#ffff00';
        return '#ffffff';
    }

    // ── Fade-out & reset ────────────────────────────────────────────────────

    /**
     * Tween the counter to invisible over 400ms, then reset state.
     */
    _fadeOut() {
        this.scene.tweens.killTweensOf(this._text);
        this.scene.tweens.add({
            targets: this._text,
            alpha: 0,
            duration: 400,
            ease: 'Power2',
            onComplete: () => {
                this.count = 0;
            },
        });
        this._resetTimer = null;
    }

    // ── Cleanup ─────────────────────────────────────────────────────────────

    /**
     * Destroy all resources — called on scene shutdown / restart.
     */
    destroy() {
        if (this._resetTimer) {
            this._resetTimer.remove(false);
            this._resetTimer = null;
        }
        this.scene.tweens.killTweensOf(this._text);
        if (this._text) {
            this._text.destroy();
            this._text = null;
        }
    }
}
