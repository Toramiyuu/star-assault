import { Scene } from 'phaser';
import { GAME } from '../config/constants.js';
import { ArenaManager } from '../systems/ArenaManager.js';
import { ScoreManager } from '../systems/ScoreManager.js';

export class ResultsScene extends Scene {
    constructor() {
        super('Results');
    }

    create(data) {
        this.cameras.main.setBackgroundColor('#000000');

        // ── Resolve data from both sources: breakdown object OR flat data ─────
        // GameScenePlayer passes: { breakdown, victory, seed }
        // Smoke test passes:      { victory, score, kills, wavesCleared, timeSurvived }
        const breakdown = data?.breakdown;
        const victory = data?.victory || false;

        const finalScore = breakdown?.finalScore ?? data?.score ?? 0;
        const totalKills = breakdown?.totalKills ?? data?.kills ?? 0;
        const wavesCleared = breakdown?.wavesCleared ?? data?.wavesCleared ?? 0;
        const survivalSeconds = breakdown?.survivalSeconds ?? Math.floor((data?.timeSurvived ?? 0) / 1000);
        const accuracy = breakdown?.accuracy ?? 100;

        // ── Arena stats recording ─────────────────────────────────────────────
        if (breakdown) {
            const arena = new ArenaManager();
            arena.recordAttempt(breakdown);
        }

        // ── Letter grade ──────────────────────────────────────────────────────
        // Create a temporary ScoreManager to use getLetterGradeObj() logic cleanly.
        const tempSM = new ScoreManager();
        // S requires a win — cap losses at A
        const rawGrade = tempSM.getLetterGradeObj(finalScore);
        const grade = (!victory && rawGrade.grade === 'S') ? 'A' : rawGrade.grade;
        const gradeColor = (!victory && rawGrade.grade === 'S') ? '#44FF44' : rawGrade.color;

        // ── Craftpix panel background ─────────────────────────────────────────
        // Keys loaded by PreloadScene: gui_you_win_window / gui_you_lose_window
        const panelKey = victory ? 'gui_you_win_window' : 'gui_you_lose_window';
        const headerKey = victory ? 'gui_you_win_header' : 'gui_you_lose_header';

        if (this.textures.exists(panelKey)) {
            const panel = this.add.image(GAME.WIDTH / 2, 960, panelKey)
                .setDepth(10)
                .setOrigin(0.5);
            // Scale panel to fit width (1080px), maintain aspect ratio
            const scaleFit = Math.min(GAME.WIDTH / panel.width, GAME.HEIGHT / panel.height);
            panel.setScale(scaleFit);
        }

        if (this.textures.exists(headerKey)) {
            const header = this.add.image(GAME.WIDTH / 2, 160, headerKey)
                .setDepth(11)
                .setOrigin(0.5);
            const hScale = Math.min((GAME.WIDTH * 0.8) / header.width, 200 / header.height);
            header.setScale(hScale);
        }

        // ── Letter grade — most visually dominant element ─────────────────────
        this.add.text(GAME.WIDTH / 2, 480, grade, {
            fontFamily: 'Arial',
            fontSize: '240px',
            color: gradeColor,
            fontStyle: 'bold',
            stroke: '#000000',
            strokeThickness: 8,
        }).setOrigin(0.5).setDepth(20);

        // ── Score breakdown ───────────────────────────────────────────────────
        // Formatted time: mm:ss
        const mins = Math.floor(survivalSeconds / 60);
        const secs = survivalSeconds % 60;
        const timeStr = `${mins}:${String(secs).padStart(2, '0')}`;

        const lineStyle = {
            fontFamily: 'Arial',
            fontSize: '44px',
            color: '#FFFFFF',
            fontStyle: 'bold',
            stroke: '#000000',
            strokeThickness: 3,
        };

        const lines = [
            `Score: ${finalScore.toLocaleString()}`,
            `Waves Cleared: ${wavesCleared}/12`,
            `Kills: ${totalKills}`,
            `Time Survived: ${timeStr}`,
            `Accuracy: ${accuracy}%`,
        ];

        const LINE_SPACING = 70;
        let lineY = 800;
        for (const line of lines) {
            this.add.text(GAME.WIDTH / 2, lineY, line, lineStyle)
                .setOrigin(0.5)
                .setDepth(20);
            lineY += LINE_SPACING;
        }

        // ── YOUR BUILD — final weapon loadout summary ─────────────────────────
        // Prefer serialized loadout from data (passed by GameScenePlayer via getLoadout());
        // fall back to direct access if Game scene is still in the manager.
        const loadout = data?.loadout
          ?? this.scene.get('Game')?.upgradeManager?.getLoadout?.()
          ?? null;
        if (loadout) {
          const buildHeaderY = lineY + 30;
          this.add.text(GAME.WIDTH / 2, buildHeaderY, 'YOUR BUILD', {
            fontFamily: 'Arial Black, Arial',
            fontSize: '36px',
            color: '#FFD700',
            fontStyle: 'bold',
            stroke: '#000000',
            strokeThickness: 3,
          }).setOrigin(0.5, 0).setDepth(20);

          const CAT_COLORS = { kill: '#FF4444', control: '#44AAFF', assist: '#44BBAA' };
          const CAT_LABELS = { kill: 'KILL WEAPONS', control: 'CONTROL WEAPONS', assist: 'ASSIST WEAPONS' };
          const buildLineStyle = {
            fontFamily: 'Arial',
            fontSize: '28px',
            color: '#FFFFFF',
            stroke: '#000000',
            strokeThickness: 2,
            wordWrap: { width: 900 },
          };

          let buildY = buildHeaderY + 52;
          const BUILD_LINE_H = 54;

          for (const cat of ['kill', 'control', 'assist']) {
            const weapons = loadout[cat] || [];
            const labelTxt = CAT_LABELS[cat] + ':  ';
            const weaponTxt = weapons.length > 0
              ? weapons.map(w => `${w.name} L${w.level}`).join(' · ')
              : 'none';

            // Label (color-coded) + weapons (white) on same line using rich text simulation
            const catLabel = this.add.text(GAME.WIDTH / 2 - 440, buildY, labelTxt, {
              fontFamily: 'Arial Black, Arial',
              fontSize: '28px',
              color: CAT_COLORS[cat],
              fontStyle: 'bold',
              stroke: '#000000',
              strokeThickness: 2,
            }).setOrigin(0, 0).setDepth(20);

            const weaponLabel = this.add.text(GAME.WIDTH / 2 - 440 + catLabel.width, buildY, weaponTxt, {
              fontFamily: 'Arial',
              fontSize: '28px',
              color: '#CCCCCC',
              stroke: '#000000',
              strokeThickness: 2,
            }).setOrigin(0, 0).setDepth(20);

            buildY += BUILD_LINE_H;
          }
        }

        // ── "See you tomorrow!" messaging — NO Retry button ───────────────────
        this.add.text(GAME.WIDTH / 2, 1580, 'See you tomorrow!', {
            fontFamily: 'Arial',
            fontSize: '56px',
            color: '#FFFFFF',
            fontStyle: 'italic',
            stroke: '#000000',
            strokeThickness: 3,
        }).setOrigin(0.5).setDepth(20);

        this.add.text(GAME.WIDTH / 2, 1680, 'Tap anywhere to return to menu', {
            fontFamily: 'Arial',
            fontSize: '36px',
            color: '#AAAAAA',
            stroke: '#000000',
            strokeThickness: 2,
        }).setOrigin(0.5).setDepth(20);

        // ── Input: tap anywhere goes to MenuScene (no Retry) ─────────────────
        this.input.once('pointerdown', () => {
            this.scene.start('Menu');
        });
    }
}
