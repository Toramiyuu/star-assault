import { GAME, APP_VERSION } from '../config/constants.js';

// ── DOM refs — grabbed once at module load ──────────────────────────────────
const elTimer    = document.getElementById('timer-text');
const elKills    = document.getElementById('kills-text');
const elCoins    = document.getElementById('coins-text');
const elXpFill   = document.getElementById('xp-fill');
const elXpLevel  = document.getElementById('xp-level');
const elWave     = document.getElementById('wave-text');

// Boss bar — clean rounded style, positioned below HUD top area
const BOSS_BAR_W = 700;
const BOSS_BAR_H = 24;
const BOSS_BAR_Y = 130; // well below XP bar + wave label
const BOSS_BAR_R = 12; // border radius

// Shadow config for rexDropShadowPipeline — subtle pop against dark starfield
const DROP_SHADOW_CFG = { distance: 3, angle: 45, shadowColor: 0x000000, alpha: 0.5, blur: 2 };

export class HUD {
    constructor(scene) {
        this.scene = scene;

        // Dirty-flag cache — skip DOM writes when nothing changed
        this._lastTimerStr   = '';
        this._lastKills      = -1;
        this._lastCoins      = -1;
        this._lastXpRatio    = -1;  // avoid redundant XP bar width writes
        this._lastXpLevel    = -1;  // avoid redundant level label writes

        // Boss bar (canvas Graphics — kept in-canvas)
        this.bossBarBg   = null;
        this.bossBarFill = null;
        this.bossLabel   = null;

        // rexDropShadowPipeline — applied to eligible Phaser Text objects for readability
        this._shadowPlugin = scene.plugins.get('rexDropShadowPipeline') || null;
        // Track pipeline refs for cleanup
        this._shadowPipelines = [];

        this._versionLabel = scene.add.text(GAME.WIDTH - 12, GAME.HEIGHT - 8, APP_VERSION, {
            fontFamily: 'Arial',
            fontSize: '12px',
            color: '#7f8aa5',
            stroke: '#000000',
            strokeThickness: 2,
        }).setOrigin(1, 1).setDepth(120).setScrollFactor(0).setAlpha(0.85);
    }

    /**
     * Update the run timer display.
     * @param {number} elapsedMs - Total run elapsed time in ms
     */
    updateTimer(elapsedMs) {
        const totalSec = Math.floor(elapsedMs / 1000);
        const min = Math.floor(totalSec / 60);
        const sec = totalSec % 60;
        const str = `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
        if (str !== this._lastTimerStr) {
            this._lastTimerStr = str;
            if (elTimer) elTimer.textContent = str;
        }
    }

    /**
     * Update the kill counter display.
     * @param {number} count
     */
    updateKills(count) {
        if (count !== this._lastKills) {
            this._lastKills = count;
            if (elKills) elKills.textContent = `${count}`;
        }
    }

    /**
     * Update coins/credits display.
     * @param {number} credits
     */
    updateCredits(credits) {
        if (credits !== this._lastCoins) {
            this._lastCoins = credits;
            if (elCoins) {
                elCoins.textContent = credits > 0 ? `${credits} CR` : '';
            }
        }
    }

    /**
     * Update XP bar fill and level label.
     * Dirty-flag tracking avoids redundant DOM writes every frame.
     * The 200ms smooth fill is handled by CSS `transition: width 0.2s ease-out` on #xp-fill.
     */
    updateXPBar(current, threshold, level) {
        const ratio = Math.min(current / Math.max(threshold, 1), 1);
        // Only update width when ratio actually changes (avoid per-frame DOM write)
        if (ratio !== this._lastXpRatio) {
            this._lastXpRatio = ratio;
            if (elXpFill) {
                elXpFill.style.width = (ratio * 100) + '%';
                // Pulse glow when XP bar is 75%+ full — signals imminent level-up
                elXpFill.classList.toggle('xp-near-full', ratio >= 0.75);
            }
        }
        // Only update level text when level changes
        if (level !== this._lastXpLevel) {
            this._lastXpLevel = level;
            if (elXpLevel) elXpLevel.textContent = `Lv.${level + 1}`;
        }
    }

    /**
     * Level-up celebration — flash, bounce, and particle burst on the XP bar.
     * Called from XPManager.onLevelUp() to make progression feel rewarding.
     */
    levelUpCelebration() {
        if (this.scene?.reducedMotion) return;
        // 1. White flash on XP fill bar via CSS animation class
        if (elXpFill) {
            elXpFill.classList.remove('xp-levelup');
            // Force reflow so re-adding the class restarts the animation
            void elXpFill.offsetWidth;
            elXpFill.classList.add('xp-levelup');
            const onFlashEnd = () => {
                elXpFill.classList.remove('xp-levelup');
                elXpFill.removeEventListener('animationend', onFlashEnd);
            };
            elXpFill.addEventListener('animationend', onFlashEnd);
        }

        // 2. Scale-bounce on XP track via CSS animation class
        const elXpTrack = document.getElementById('xp-track');
        if (elXpTrack) {
            elXpTrack.classList.remove('xp-bounce');
            void elXpTrack.offsetWidth;
            elXpTrack.classList.add('xp-bounce');
            const onBounceEnd = () => {
                elXpTrack.classList.remove('xp-bounce');
                elXpTrack.removeEventListener('animationend', onBounceEnd);
            };
            elXpTrack.addEventListener('animationend', onBounceEnd);
        }

        // 3. Particle burst — small green/white circles bursting upward from XP bar area
        //    Using Phaser Graphics circles since DOM particles are heavier.
        //    Y ~55 places particles just below the hud-top bar (~62px tall).
        const scene = this.scene;
        if (!scene?.add) return;
        const particleCount = 10;
        const barY = 55; // screen-space Y (below DOM hud-top)
        const colors = [0x22CC44, 0x44EE66, 0x66FF88, 0xAAFF44, 0xffffff];

        for (let i = 0; i < particleCount; i++) {
            const x = 100 + Math.random() * (GAME.WIDTH - 200); // spread across bar width
            const color = colors[Math.floor(Math.random() * colors.length)];
            const size = 3 + Math.random() * 4;
            const particle = scene.add.circle(x, barY, size, color, 1)
                .setScrollFactor(0)
                .setDepth(103)
                .setBlendMode(Phaser.BlendModes.ADD);

            // Burst upward with slight x drift, fade over 400ms
            scene.tweens.add({
                targets: particle,
                y: barY - 30 - Math.random() * 50,
                x: x + (Math.random() - 0.5) * 80,
                alpha: 0,
                scale: 0,
                duration: 300 + Math.random() * 200,
                ease: 'Quad.easeOut',
                onComplete: () => particle.destroy(),
            });
        }
    }

    // Kept for back-compat but now no-ops since HP/shield moved to canvas bars
    update(score, hp) {}
    setScore(score) {}
    updateStreak(streak) {}

    showControlsHint(isMobile = false) {
        this._controlsHint?.destroy?.();
        const message = isMobile
            ? 'AUTO-FIRE ACTIVE  ·  MOVE: LEFT JOYSTICK  ·  ABILITIES: RIGHT BUTTONS'
            : 'AUTO-FIRE ACTIVE  ·  MOVE: WASD / ARROWS  ·  PAUSE: P / ESC';
        this._controlsHint = this.scene.add.text(GAME.WIDTH / 2, 190, message, {
            fontFamily: 'Arial Black, Arial', fontSize: '22px', color: '#bfeeff',
            stroke: '#001522', strokeThickness: 5,
        }).setOrigin(0.5).setDepth(160).setScrollFactor(0);
        const remove = () => {
            this._controlsHint?.destroy?.();
            this._controlsHint = null;
        };
        if (this.scene.reducedMotion) this.scene.resources?.timeout?.(remove, 3500, 'ui');
        else this.scene.tweens.add({
            targets: this._controlsHint, alpha: 0, y: 175,
            delay: 2600, duration: 700, onComplete: remove,
        });
    }

    /**
     * Show persistent wave indicator in the DOM HUD bar (left of timer).
     * Called by WaveManager on every wave start.
     */
    setWave(waveNum) {
        if (elWave) {
            elWave.textContent = `W${waveNum}/12`;
            // Brief flash on wave change
            elWave.style.color = '#ffffff';
            if (!this.scene.resources?.cancel?.(this._waveFlashTimer)) clearTimeout(this._waveFlashTimer);
            this._waveFlashTimer = this.scene.resources?.timeout?.(() => {
                if (elWave) elWave.style.color = 'rgba(170,187,204,0.9)';
            }, 800, 'ui') ?? setTimeout(() => {
                if (elWave) elWave.style.color = 'rgba(170,187,204,0.9)';
            }, 800);
        }
    }

    /**
     * @param {number} current - current boss HP
     * @param {number} max     - max boss HP
     * @param {number} [_phases] - ignored (kept for call-site compat)
     * @param {string} [bossName] - display name (e.g. 'FiGGY-KUN')
     */
    showBossHP(current, max, _phases, bossName) {
        const barX = (GAME.WIDTH - BOSS_BAR_W) / 2;

        if (!this.bossBarBg) {
            this.bossBarBg   = this.scene.add.graphics().setDepth(100).setScrollFactor(0);
            this.bossBarFill = this.scene.add.graphics().setDepth(101).setScrollFactor(0);
            this.bossLabel   = this.scene.add.text(GAME.WIDTH / 2, BOSS_BAR_Y - 4, bossName || 'BOSS', {
                fontFamily: 'Arial Black, Arial',
                fontSize: '20px',
                color: '#ff6666',
                fontStyle: 'bold',
                stroke: '#000000',
                strokeThickness: 3,
            }).setOrigin(0.5, 1).setDepth(101).setScrollFactor(0);

            // Apply drop shadow to boss label for readability against starfield
            this._applyDropShadow(this.bossLabel);

            // Hide wave label during boss fight
            if (elWave) elWave.style.display = 'none';
        }
        // Update label text if name changes (e.g. phase transitions re-calling showBossHP)
        if (bossName && this.bossLabel) this.bossLabel.setText(bossName);

        // Background track — dark rounded
        this.bossBarBg.clear();
        this.bossBarBg.fillStyle(0x1a1a2a, 0.85);
        this.bossBarBg.fillRoundedRect(barX, BOSS_BAR_Y, BOSS_BAR_W, BOSS_BAR_H, BOSS_BAR_R);
        this.bossBarBg.lineStyle(1, 0xff4444, 0.4);
        this.bossBarBg.strokeRoundedRect(barX, BOSS_BAR_Y, BOSS_BAR_W, BOSS_BAR_H, BOSS_BAR_R);

        // Single continuous bar — no phase segments visible
        this.bossBarFill.clear();
        const ratio = Math.max(0, current / max);
        const color = ratio > 0.5 ? 0xff4444 : ratio > 0.25 ? 0xff8800 : 0xffcc00;
        this.bossBarFill.fillStyle(color, 1);
        if (ratio > 0.02) {
            this.bossBarFill.fillRoundedRect(
                barX + 2, BOSS_BAR_Y + 2,
                (BOSS_BAR_W - 4) * ratio, BOSS_BAR_H - 4,
                BOSS_BAR_R - 2
            );
        }
    }

    hideBossHP() {
        if (this.bossBarBg)   { this.bossBarBg.destroy();   this.bossBarBg   = null; }
        if (this.bossBarFill) { this.bossBarFill.destroy(); this.bossBarFill = null; }
        if (this.bossLabel)   { this.bossLabel.destroy();   this.bossLabel   = null; }
        // Restore wave label after boss fight
        if (elWave) elWave.style.display = '';
    }

    // ── Wave timer progress bar ───────────────────────────────────────────────

    setWaveTimer(elapsed, duration) {
        if (!elapsed || !duration || elapsed <= 0) return;

        const BAR_W = 320;
        const BAR_H = 6;
        const BAR_R = 3;
        const BAR_X = (GAME.WIDTH - BAR_W) / 2;
        const BAR_Y = 100;

        if (!this._waveTimerBg) {
            this._waveTimerBg   = this.scene.add.graphics().setDepth(100).setScrollFactor(0);
            this._waveTimerFill = this.scene.add.graphics().setDepth(101).setScrollFactor(0);
        }

        this._waveTimerBg.setVisible(true);
        this._waveTimerFill.setVisible(true);

        this._waveTimerBg.clear();
        this._waveTimerBg.fillStyle(0x1a1a2a, 0.6);
        this._waveTimerBg.fillRoundedRect(BAR_X, BAR_Y, BAR_W, BAR_H, BAR_R);

        const ratio = Math.min(elapsed / duration, 1);
        const fillW = BAR_W * ratio;
        const fillColor = this._waveTimerColor(elapsed, duration);

        this._waveTimerFill.clear();
        this._waveTimerFill.fillStyle(fillColor, 1);
        if (ratio > 0.02) this._waveTimerFill.fillRoundedRect(BAR_X, BAR_Y, fillW, BAR_H, BAR_R);
    }

    hideWaveTimer() {
        if (this._waveTimerBg)   this._waveTimerBg.setVisible(false);
        if (this._waveTimerFill) this._waveTimerFill.setVisible(false);
    }

    _waveTimerColor(elapsed, duration) {
        const CRESCENDO = 50000;
        if (elapsed <= CRESCENDO) {
            const t = elapsed / CRESCENDO;
            const r = Math.round(255 * t);
            const g = 255;
            const b = Math.round(255 * (1 - t));
            return (r << 16) | (g << 8) | b;
        } else {
            const t = (elapsed - CRESCENDO) / (duration - CRESCENDO);
            const r = 255;
            const g = Math.round(255 - 153 * t);
            const b = 0;
            return (r << 16) | (g << 8) | b;
        }
    }

    // ── Wave announce text ────────────────────────────────────────────────────

    setWaveAnnounce(waveNum) {
        if (!this._waveAnnounceText) {
            this._waveAnnounceText = this.scene.add.text(
                GAME.WIDTH / 2, 140,
                '',
                {
                    fontFamily: 'Arial',
                    fontSize: '36px',
                    color: '#ffffff',
                    fontStyle: 'bold',
                    stroke: '#000000',
                    strokeThickness: 3,
                },
            ).setOrigin(0.5).setDepth(102).setScrollFactor(0).setAlpha(0);

            // Apply drop shadow to wave announce text for readability
            this._applyDropShadow(this._waveAnnounceText);
        }

        this._waveAnnounceText.setText(`WAVE ${waveNum}`);
        this._waveAnnounceText.setAlpha(1);

        this.scene.tweens.killTweensOf(this._waveAnnounceText);

        this.scene.tweens.add({
            targets: this._waveAnnounceText,
            alpha: 0,
            duration: 2000,
            delay: 500,
        });
    }

    // ── Drop shadow helpers ──────────────────────────────────────────────────

    /**
     * Apply rexDropShadowPipeline to a Phaser GameObject.
     * Gracefully no-ops when the plugin is unavailable (CSS shadows cover DOM HUD).
     */
    _applyDropShadow(gameObject) {
        if (!this._shadowPlugin || !gameObject) return;
        try {
            const pipeline = this._shadowPlugin.add(gameObject, DROP_SHADOW_CFG);
            this._shadowPipelines.push(pipeline);
        } catch (e) {
            // Graceful fallback — drop shadow is cosmetic, not critical
            console.warn('[HUD] Drop shadow failed for', gameObject.type, e.message);
        }
    }

    // ── Rift encounter message ────────────────────────────────────────────────

    /**
     * Show a persistent rift status message in the HUD centre-top.
     * @param {string} text
     */
    showRiftMessage(text) {
        let el = document.getElementById('rift-message');
        if (!el) {
            el = document.createElement('div');
            el.id = 'rift-message';
            el.style.cssText = [
                'position:fixed', 'top:70px', 'left:50%', 'transform:translateX(-50%)',
                'font-family:"Arial Black",Arial,sans-serif', 'font-size:22px',
                'color:#ff3300', 'font-weight:bold', 'text-shadow:0 0 10px #ff0000',
                'letter-spacing:3px', 'pointer-events:none', 'z-index:9999',
                'animation:rift-pulse 1s ease-in-out infinite alternate',
            ].join(';');
            // Inject keyframe if not present
            if (!document.getElementById('rift-msg-style')) {
                const s = document.createElement('style');
                s.id = 'rift-msg-style';
                s.textContent = '@keyframes rift-pulse{from{opacity:0.7}to{opacity:1}}';
                document.head.appendChild(s);
            }
            document.body.appendChild(el);
        }
        el.textContent = text;
        el.style.display = 'block';
    }

    hideRiftMessage() {
        const el = document.getElementById('rift-message');
        if (el) el.style.display = 'none';
    }

    // ── Weapon Amplifier timer bar ────────────────────────────────────────────

    /**
     * Show the Weapon Amplifier countdown bar.
     * @param {number} durationSec
     */
    showAmplifierTimer(durationSec) {
        let bar = document.getElementById('amplifier-bar');
        if (!bar) {
            bar = document.createElement('div');
            bar.id = 'amplifier-bar';
            bar.style.cssText = [
                'position:fixed', 'top:108px', 'left:50%', 'transform:translateX(-50%)',
                'width:280px', 'background:rgba(0,0,0,0.6)',
                'border:1px solid #44ccff', 'border-radius:4px',
                'box-shadow:0 0 8px #44ccff', 'padding:3px 6px',
                'pointer-events:none', 'z-index:9999',
            ].join(';');
            bar.innerHTML = `
              <div style="font-family:'Arial Black',Arial;font-size:11px;color:#44ccff;letter-spacing:1px;margin-bottom:2px">⚡ WEAPON AMPLIFIER</div>
              <div style="background:#113344;border-radius:3px;height:6px;overflow:hidden">
                <div id="amplifier-fill" style="height:100%;width:100%;background:#44ccff;transition:width 0.1s linear;box-shadow:0 0 4px #44ccff"></div>
              </div>`;
            document.body.appendChild(bar);
        }
        bar.style.display = 'block';
        const fill = document.getElementById('amplifier-fill');
        if (fill) fill.style.width = '100%';
        this._amplifierDuration = durationSec * 1000;
    }

    /**
     * Update amplifier bar fill. Called each frame by WarpRiftManager.
     * @param {number} remainingMs
     */
    updateAmplifierTimer(remainingMs) {
        const fill = document.getElementById('amplifier-fill');
        if (fill && this._amplifierDuration) {
            fill.style.width = Math.max(0, (remainingMs / this._amplifierDuration) * 100) + '%';
        }
    }

    hideAmplifierTimer() {
        const bar = document.getElementById('amplifier-bar');
        if (bar) bar.style.display = 'none';
        this._amplifierDuration = 0;
    }

    /**
     * Clean up all tracked drop shadow pipelines to prevent leaks on scene restart.
     */
    destroy() {
        if (!this.scene?.resources?.cancel?.(this._waveFlashTimer)) clearTimeout(this._waveFlashTimer);
        this._waveFlashTimer = null;
        this._shadowPipelines = [];
        this._shadowPlugin = null;
        this.hideRiftMessage();
        this.hideAmplifierTimer();
        if (this._versionLabel) { this._versionLabel.destroy(); this._versionLabel = null; }
        if (this._controlsHint) { this._controlsHint.destroy(); this._controlsHint = null; }
    }
}
