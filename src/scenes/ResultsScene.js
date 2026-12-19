import { Scene } from 'phaser';
import { GAME } from '../config/constants.js';
import { ArenaManager } from '../systems/ArenaManager.js';
import { ScoreManager } from '../systems/ScoreManager.js';
import { SceneTransitionManager } from '../systems/SceneTransitionManager.js';
import { announceGameStatus, getReducedMotion } from '../systems/AccessibilitySettings.js';

export class ResultsScene extends Scene {
    constructor() {
        super('Results');
    }

    create(data) {
        this.cameras.main.setBackgroundColor('#000000');

        // ── Animated starfield background ────────────────────────────────────
        const farKey = this.textures.exists('ludo_bg_far') ? 'ludo_bg_far' : null;
        if (farKey) {
            this._bgFar = this.add.tileSprite(GAME.WIDTH / 2, GAME.HEIGHT / 2, GAME.WIDTH, GAME.HEIGHT, farKey)
                .setOrigin(0.5).setDepth(0).setTint(0x334455).setAlpha(0.6);
        }

        // ── Resolve data ─────────────────────────────────────────────────────
        const breakdown = data?.breakdown;
        const victory = data?.victory || false;
        const ranked = data?.ranked === true;
        this.reducedMotion = getReducedMotion();

        const finalScore = breakdown?.finalScore ?? data?.score ?? 0;
        const totalKills = breakdown?.totalKills ?? data?.kills ?? 0;
        const wavesCleared = breakdown?.wavesCleared ?? data?.wavesCleared ?? 0;
        const survivalSeconds = breakdown?.survivalSeconds ?? Math.floor((data?.timeSurvived ?? 0) / 1000);
        const accuracy = breakdown?.accuracy ?? 100;

        // ── Arena stats recording ────────────────────────────────────────────
        let arenaRecord = null;
        if (breakdown && ranked) {
            const arena = new ArenaManager();
            arenaRecord = arena.recordAttempt(breakdown, {
                ranked: true,
                attemptId: data?.rankedAttemptId || null,
            });
        }

        // ── Letter grade ─────────────────────────────────────────────────────
        const tempSM = new ScoreManager();
        const gradeObj = tempSM.getLetterGradeObj(wavesCleared);
        const grade = gradeObj.grade;
        const gradeColor = gradeObj.color;

        // ── Craftpix panel background ────────────────────────────────────────
        const panelKey = victory ? 'gui_you_win_window' : 'gui_you_lose_window';
        const headerKey = victory ? 'gui_you_win_header' : 'gui_you_lose_header';

        if (this.textures.exists(panelKey)) {
            const panel = this.add.image(GAME.WIDTH / 2, GAME.HEIGHT / 2, panelKey)
                .setDepth(10).setOrigin(0.5);
            const scaleFit = Math.min((GAME.WIDTH * 0.6) / panel.width, (GAME.HEIGHT * 0.85) / panel.height);
            panel.setScale(scaleFit);
        }

        // ── Title ────────────────────────────────────────────────────────────
        const titleText = victory ? 'VICTORY!' : 'GAME OVER';
        const titleColor = victory ? '#44ff88' : '#ff4444';

        if (this.textures.exists(headerKey)) {
            this.add.image(GAME.WIDTH / 2, GAME.HEIGHT * 0.08, headerKey)
                .setDepth(11).setOrigin(0.5)
                .setScale(Math.min((GAME.WIDTH * 0.5) / 600, 0.8));
        }

        this.add.text(GAME.WIDTH / 2, GAME.HEIGHT * 0.15, titleText, {
            fontFamily: 'Arial Black, Arial',
            fontSize: '72px',
            color: titleColor,
            fontStyle: 'bold',
            stroke: '#000000',
            strokeThickness: 6,
        }).setOrigin(0.5).setDepth(20);

        // ── Letter grade ─────────────────────────────────────────────────────
        const gradeText = this.add.text(GAME.WIDTH / 2, GAME.HEIGHT * 0.27, grade, {
            fontFamily: 'Arial Black, Arial',
            fontSize: '120px',
            color: gradeColor,
            fontStyle: 'bold',
            stroke: '#000000',
            strokeThickness: 8,
        }).setOrigin(0.5).setDepth(20);

        // Pulsing grade
        if (!this.reducedMotion) {
            this.tweens.add({
                targets: gradeText,
                scale: { from: 1, to: 1.05 },
                yoyo: true, repeat: -1, duration: 800,
                ease: 'Sine.easeInOut',
            });
        }

        // ── Score breakdown ──────────────────────────────────────────────────
        const mins = Math.floor(survivalSeconds / 60);
        const secs = survivalSeconds % 60;
        const timeStr = `${mins}:${String(secs).padStart(2, '0')}`;

        const statStyle = {
            fontFamily: 'Arial',
            fontSize: '28px',
            color: '#FFFFFF',
            fontStyle: 'bold',
            stroke: '#000000',
            strokeThickness: 3,
        };

        const stats = [
            { label: 'SCORE', value: finalScore.toLocaleString(), color: '#ffcc00' },
            { label: 'WAVES', value: `${wavesCleared}/12`, color: '#44ccff' },
            { label: 'KILLS', value: `${totalKills}`, color: '#ff6644' },
            { label: 'TIME', value: timeStr, color: '#88ff88' },
            { label: 'ACCURACY', value: `${accuracy}%`, color: '#dddddd' },
        ];

        let statY = GAME.HEIGHT * 0.40;
        const STAT_GAP = 38;
        for (const stat of stats) {
            this.add.text(GAME.WIDTH / 2 - 180, statY, stat.label, {
                ...statStyle, fontSize: '24px', color: '#888888',
            }).setOrigin(0, 0.5).setDepth(20);

            this.add.text(GAME.WIDTH / 2 + 180, statY, stat.value, {
                ...statStyle, fontSize: '28px', color: stat.color,
            }).setOrigin(1, 0.5).setDepth(20);

            statY += STAT_GAP;
        }

        // ── Weapon loadout summary ───────────────────────────────────────────
        const loadout = data?.loadout
            ?? this.scene.get('Game')?.upgradeManager?.getLoadout?.()
            ?? null;
        if (loadout) {
            statY += 10;
            this.add.text(GAME.WIDTH / 2, statY, 'YOUR BUILD', {
                fontFamily: 'Arial Black, Arial',
                fontSize: '28px',
                color: '#FFD700',
                fontStyle: 'bold',
                stroke: '#000000',
                strokeThickness: 3,
            }).setOrigin(0.5, 0).setDepth(20);

            statY += 36;
            const CAT_COLORS = { kill: '#FF4444', control: '#44AAFF', assist: '#44BBAA' };
            for (const cat of ['kill', 'control', 'assist']) {
                const weapons = loadout[cat] || [];
                if (weapons.length === 0) continue;
                const weaponStr = weapons.map(w => `${w.name} L${w.level}`).join(' · ');
                this.add.text(GAME.WIDTH / 2, statY, weaponStr, {
                    fontFamily: 'Arial',
                    fontSize: '22px',
                    color: CAT_COLORS[cat],
                    stroke: '#000000',
                    strokeThickness: 2,
                }).setOrigin(0.5, 0).setDepth(20);
                statY += 30;
            }
        }

        // ── Action buttons ───────────────────────────────────────────────────
        const btnY = GAME.HEIGHT * 0.85;

        if (ranked) {
            this.add.text(GAME.WIDTH / 2, btnY - 46,
                arenaRecord?.recorded ? 'DAILY SCORE RECORDED · PLAY AGAIN ANYTIME' : 'RUN SCORE ALREADY RECORDED', {
                    fontFamily: 'Arial Black, Arial', fontSize: '18px', color: '#88CCEE',
                    stroke: '#000000', strokeThickness: 2,
                }).setOrigin(0.5).setDepth(20);
        }

        // Return button
        const retryBtn = this.add.text(GAME.WIDTH / 2, btnY, '[ PLAY AGAIN ]', {
            fontFamily: 'Arial Black, Arial',
            fontSize: '36px',
            color: '#ffcc00',
            fontStyle: 'bold',
            stroke: '#000000',
            strokeThickness: 4,
        }).setOrigin(0.5).setDepth(20).setInteractive({ useHandCursor: true });

        retryBtn.setText('[ RETURN TO MENU ]');
        if (!this.reducedMotion) {
            this.tweens.add({
                targets: retryBtn,
                alpha: { from: 1, to: 0.4 },
                yoyo: true, repeat: -1, duration: 700,
            });
        }

        this._returnToMenu = () => {
            if (this._returning) return;
            this._returning = true;
            SceneTransitionManager.dissolveToScene(this, 'Menu');
        };
        retryBtn.on('pointerdown', this._returnToMenu);

        const mobilePanel = document.getElementById('mobile-results-panel');
        const mobileSummary = document.getElementById('mobile-results-summary');
        const mobileReturn = document.getElementById('mobile-results-return');
        if (mobilePanel && mobileSummary && mobileReturn) {
            mobileSummary.textContent = `${titleText} · Score ${finalScore.toLocaleString()} · Grade ${grade} · Waves ${wavesCleared}/12`;
            mobileReturn.textContent = 'RETURN TO MENU';
            this._onMobileResultsReturn = this._returnToMenu;
            mobileReturn.addEventListener('click', this._onMobileResultsReturn);
            mobilePanel.hidden = false;
            this._mobileResultsPanel = mobilePanel;
            this._mobileResultsReturn = mobileReturn;
        }

        // MENU text below
        this.add.text(GAME.WIDTH / 2, btnY + 50, 'Tap or press Enter to return to menu', {
            fontFamily: 'Arial',
            fontSize: '22px',
            color: '#666666',
            stroke: '#000000',
            strokeThickness: 2,
        }).setOrigin(0.5).setDepth(20);

        // Tap anywhere also returns to menu (after short delay to prevent accidental tap)
        this.time.delayedCall(1500, () => this.input.once('pointerdown', this._returnToMenu));
        this._onResultsKey = (event) => {
            if (event.code === 'Enter' || event.code === 'Space' || event.code === 'Escape') this._returnToMenu();
        };
        this.input.keyboard.on('keydown', this._onResultsKey);
        this.events.once('shutdown', () => {
            this.input.keyboard?.off?.('keydown', this._onResultsKey);
            if (this._mobileResultsReturn && this._onMobileResultsReturn) {
                this._mobileResultsReturn.removeEventListener('click', this._onMobileResultsReturn);
            }
            if (this._mobileResultsPanel) this._mobileResultsPanel.hidden = true;
            this._mobileResultsPanel = null;
            this._mobileResultsReturn = null;
            this._onMobileResultsReturn = null;
        });
        announceGameStatus(`${victory ? 'Victory' : 'Game over'}. Score ${finalScore}. Grade ${grade}. ${ranked ? 'Daily score recorded. ' : ''}Press Enter to return to menu.`);
    }

    update() {
        if (this.reducedMotion) return;
        // Drift background
        if (this._bgFar) {
            this._bgFar.tilePositionX += 0.1;
            this._bgFar.tilePositionY += 0.05;
        }
    }
}
