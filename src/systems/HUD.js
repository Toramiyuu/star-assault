import { GAME } from '../config/constants.js';

// ── DOM refs — grabbed once at module load ──────────────────────────────────
const elShieldPips = document.getElementById('shield-pips');
const elHpPips     = document.getElementById('hp-pips');
const elScore      = document.getElementById('score-text');
const elWave       = document.getElementById('wave-text');
const elStreak     = document.getElementById('streak-text');
const elXpFill     = document.getElementById('xp-fill');
const elXpLevel    = document.getElementById('xp-level');

// Boss bar stays in-canvas (dynamic colors, appears/disappears during boss fight)
const BOSS_BAR_W = 700;
const BOSS_BAR_H = 28;
const BOSS_BAR_Y = 60;   // near top of clear canvas (no HTML HUD above)

export class HUD {
    constructor(scene) {
        this.scene = scene;

        // Dirty-flag cache — skip DOM writes when nothing changed
        this._lastScore           = -1;
        this._lastShieldCur       = -1;
        this._lastShieldMax       = -1;
        this._lastShieldRecharging = false;
        this._lastHpCur           = -1;
        this._lastHpMax           = -1;
        this._lastLowHp           = false;

        // Boss bar (canvas Graphics — kept in-canvas)
        this.bossBarBg   = null;
        this.bossBarFill = null;
        this.bossLabel   = null;

    }

    update(score, hp) {
        // Score
        if (score !== this._lastScore) {
            this._lastScore = score;
            elScore.textContent = score;
        }

        const scene = this.scene;

        // Shield pips
        const shieldMax = scene.playerShield || 3;
        const shieldCur = Math.max(0, Math.min(scene.playerShieldCurrent || 0, shieldMax));
        const isRecharging = scene.shieldRecharging === true && shieldCur < shieldMax;
        if (shieldCur !== this._lastShieldCur || shieldMax !== this._lastShieldMax || isRecharging !== this._lastShieldRecharging) {
            this._lastShieldCur = shieldCur;
            this._lastShieldMax = shieldMax;
            this._lastShieldRecharging = isRecharging;
            this._renderShieldPips(shieldCur, shieldMax, isRecharging);
        }

        // HP pips
        const hpMax = scene.playerMaxHP || 5;
        const hpCur = Math.max(0, Math.min(hp, hpMax));
        const lowHp = hpCur <= 1 && hpMax > 1;
        if (hpCur !== this._lastHpCur || hpMax !== this._lastHpMax || lowHp !== this._lastLowHp) {
            this._lastHpCur = hpCur;
            this._lastHpMax = hpMax;
            this._lastLowHp = lowHp;
            this._renderHpPips(hpCur, hpMax, lowHp);
        }
    }

    _renderShieldPips(cur, max, recharging) {
        let html = '';
        for (let i = 0; i < max; i++) {
            if (i < cur) {
                html += `<div class="pip filled-shield${recharging ? ' recharging' : ''}"></div>`;
            } else {
                html += '<div class="pip empty"></div>';
            }
        }
        elShieldPips.innerHTML = html;
    }

    _renderHpPips(cur, max, lowHp) {
        const color = this._getHealthColor(max > 0 ? cur / max : 0);
        let html = '';
        for (let i = 0; i < max; i++) {
            if (i < cur) {
                html += `<div class="pip filled-hp${lowHp ? ' low-hp' : ''}" style="background:${color}"></div>`;
            } else {
                html += '<div class="pip empty"></div>';
            }
        }
        elHpPips.innerHTML = html;
    }

    _getHealthColor(ratio) {
        if (ratio > 0.5) {
            const t = (ratio - 0.5) / 0.5;
            const r = Math.round(255 * (1 - t));
            return `rgb(${r},255,0)`;
        }
        if (ratio > 0.2) {
            const t = (ratio - 0.2) / 0.3;
            const g = Math.round(255 * t);
            return `rgb(255,${g},0)`;
        }
        return 'rgb(255,0,0)';
    }

    /**
     * Update the live score display in the HUD.
     * Uses the same DOM element as update() — formats with toLocaleString()
     * for comma-separated thousands (e.g. "12,500").
     * @param {number} score
     */
    setScore(score) {
        const formatted = Number(score).toLocaleString();
        if (formatted !== this._lastScoreFormatted) {
            this._lastScoreFormatted = formatted;
            if (elScore) elScore.textContent = formatted;
        }
    }

    setWave(waveNum) {
        elWave.textContent = `WAVE ${waveNum}`;
    }

    updateXPBar(current, threshold, level) {
        const ratio = Math.min(current / Math.max(threshold, 1), 1);
        elXpFill.style.width = (ratio * 100) + '%';
        elXpLevel.textContent = `LV ${level}`;
    }

    updateStreak(streak) {
        if (streak <= 0) {
            elStreak.textContent = '';
            return;
        }
        if (streak >= 20) {
            elStreak.textContent = `x${streak} UNSTOPPABLE`;
            elStreak.style.color = '#ff4444';
        } else if (streak >= 10) {
            elStreak.textContent = `x${streak} ON FIRE`;
            elStreak.style.color = '#ff8800';
        } else {
            elStreak.textContent = `x${streak}`;
            elStreak.style.color = '#ffffff';
        }
    }

    /**
     * @param {number} current - current boss HP
     * @param {number} max     - max boss HP
     * @param {number} [phases=1] - number of phase segments (1=single bar, 2=two segments, etc.)
     */
    showBossHP(current, max, phases = 1) {
        const barX = (GAME.WIDTH - BOSS_BAR_W) / 2;

        if (!this.bossBarBg) {
            this.bossBarBg   = this.scene.add.graphics().setDepth(100).setScrollFactor(0);
            this.bossBarFill = this.scene.add.graphics().setDepth(101).setScrollFactor(0);
            this.bossLabel   = this.scene.add.text(GAME.WIDTH / 2, BOSS_BAR_Y - 22, 'BOSS', {
                fontFamily: 'Arial',
                fontSize: '26px',
                color: '#ff4444',
                fontStyle: 'bold',
                stroke: '#000000',
                strokeThickness: 3,
            }).setOrigin(0.5, 1).setDepth(101).setScrollFactor(0);
        }

        this.bossBarBg.clear();
        this.bossBarBg.fillStyle(0x333333, 0.8);
        this.bossBarBg.fillRect(barX, BOSS_BAR_Y, BOSS_BAR_W, BOSS_BAR_H);
        this.bossBarBg.lineStyle(2, 0xff4444, 1);
        this.bossBarBg.strokeRect(barX, BOSS_BAR_Y, BOSS_BAR_W, BOSS_BAR_H);

        this.bossBarFill.clear();
        const ratio = Math.max(0, current / max);

        if (phases <= 1) {
            // Original single fill
            const color = ratio > 0.5 ? 0xff4444 : ratio > 0.25 ? 0xff8800 : 0xffcc00;
            this.bossBarFill.fillStyle(color, 1);
            this.bossBarFill.fillRect(barX + 2, BOSS_BAR_Y + 2, (BOSS_BAR_W - 4) * ratio, BOSS_BAR_H - 4);
        } else {
            // Segmented fill — one segment per phase
            const innerW = BOSS_BAR_W - 4;
            const innerH = BOSS_BAR_H - 4;
            const segW = innerW / phases;

            for (let i = 0; i < phases; i++) {
                const segMin = i / phases;       // HP ratio at bottom of this segment
                const segMax = (i + 1) / phases; // HP ratio at top of this segment

                if (ratio >= segMax) {
                    // Segment fully filled (HP above this segment's top)
                    this.bossBarFill.fillStyle(0xff4444, 1);
                    this.bossBarFill.fillRect(barX + 2 + i * segW, BOSS_BAR_Y + 2, segW - 1, innerH);
                } else if (ratio > segMin) {
                    // Current segment — partially filled
                    const segRatio = (ratio - segMin) / (1 / phases);
                    this.bossBarFill.fillStyle(0xff6666, 1);
                    this.bossBarFill.fillRect(barX + 2 + i * segW, BOSS_BAR_Y + 2, (segW - 1) * segRatio, innerH);
                }
                // else: segment already depleted — leave dark background
            }

            // Hairline dividers between segments
            for (let i = 1; i < phases; i++) {
                this.bossBarFill.fillStyle(0x000000, 0.85);
                this.bossBarFill.fillRect(barX + 2 + i * segW - 1, BOSS_BAR_Y + 1, 2, BOSS_BAR_H - 2);
            }
        }
    }

    hideBossHP() {
        if (this.bossBarBg)   { this.bossBarBg.destroy();   this.bossBarBg   = null; }
        if (this.bossBarFill) { this.bossBarFill.destroy(); this.bossBarFill = null; }
        if (this.bossLabel)   { this.bossLabel.destroy();   this.bossLabel   = null; }
    }

    // ── Wave timer progress bar ───────────────────────────────────────────────
    // Lazy-initialised in-canvas bar below boss bar area.
    // Color: cyan (0s) -> yellow (50s) -> orange (75s)

    setWaveTimer(elapsed, duration) {
        if (!elapsed || !duration || elapsed <= 0) return;

        const BAR_W = 320;
        const BAR_H = 8;
        const BAR_X = (GAME.WIDTH - BAR_W) / 2;
        const BAR_Y = 100; // below boss bar at BOSS_BAR_Y=60+28=88, small gap

        // Lazy init
        if (!this._waveTimerBg) {
            this._waveTimerBg   = this.scene.add.graphics().setDepth(100).setScrollFactor(0);
            this._waveTimerFill = this.scene.add.graphics().setDepth(101).setScrollFactor(0);
        }

        this._waveTimerBg.setVisible(true);
        this._waveTimerFill.setVisible(true);

        // Background
        this._waveTimerBg.clear();
        this._waveTimerBg.fillStyle(0x222222, 0.7);
        this._waveTimerBg.fillRect(BAR_X, BAR_Y, BAR_W, BAR_H);

        // Fill — color interpolated: cyan->yellow at 50s, yellow->orange at 75s
        const ratio = Math.min(elapsed / duration, 1);
        const fillW = BAR_W * ratio;
        const fillColor = this._waveTimerColor(elapsed, duration);

        this._waveTimerFill.clear();
        this._waveTimerFill.fillStyle(fillColor, 1);
        this._waveTimerFill.fillRect(BAR_X, BAR_Y, fillW, BAR_H);
    }

    hideWaveTimer() {
        if (this._waveTimerBg)   this._waveTimerBg.setVisible(false);
        if (this._waveTimerFill) this._waveTimerFill.setVisible(false);
    }

    _waveTimerColor(elapsed, duration) {
        // 0->50s: cyan (0x00FFFF) -> yellow (0xFFFF00)
        // 50s->75s: yellow (0xFFFF00) -> orange (0xFF6600)
        const CRESCENDO = 50000;
        if (elapsed <= CRESCENDO) {
            const t = elapsed / CRESCENDO;
            // cyan: r=0,g=255,b=255 -> yellow: r=255,g=255,b=0
            const r = Math.round(255 * t);
            const g = 255;
            const b = Math.round(255 * (1 - t));
            return (r << 16) | (g << 8) | b;
        } else {
            const t = (elapsed - CRESCENDO) / (duration - CRESCENDO);
            // yellow: r=255,g=255,b=0 -> orange: r=255,g=102,b=0
            const r = 255;
            const g = Math.round(255 - 153 * t); // 255->102
            const b = 0;
            return (r << 16) | (g << 8) | b;
        }
    }

    // ── Wave announce text ────────────────────────────────────────────────────
    // Brief "WAVE N" or "BOSS WAVE" label at a fixed in-canvas position.

    setWaveAnnounce(waveNum) {
        // Reuse a pooled text object (create once, reset alpha each call)
        if (!this._waveAnnounceText) {
            this._waveAnnounceText = this.scene.add.text(
                GAME.WIDTH / 2, 140,
                '',
                {
                    fontFamily: 'Arial',
                    fontSize: '40px',
                    color: '#ffffff',
                    fontStyle: 'bold',
                    stroke: '#000000',
                    strokeThickness: 4,
                },
            ).setOrigin(0.5).setDepth(102).setScrollFactor(0).setAlpha(0);
        }

        this._waveAnnounceText.setText(`WAVE ${waveNum}`);
        this._waveAnnounceText.setAlpha(1);

        // Stop any running tween on it
        this.scene.tweens.killTweensOf(this._waveAnnounceText);

        // Fade out over announce duration
        this.scene.tweens.add({
            targets: this._waveAnnounceText,
            alpha: 0,
            duration: 2000,
            delay: 500,
        });
    }
}
