import { Scene } from "phaser";
import { GAME } from "../config/constants.js";
import { ArenaManager } from "../systems/ArenaManager.js";
import { SceneTransitionManager } from "../systems/SceneTransitionManager.js";

export class MenuScene extends Scene {
  constructor() {
    super("Menu");
  }

  create() {
    // Start menu music immediately — file loaded by PreloadScene
    if (this.cache.audio.exists('music_menu')) {
      this._menuMusic = this.sound.add('music_menu', { loop: true, volume: 0.7 });
      this._menuMusic.play();
    }

    this.arena = new ArenaManager();
    const params = new URLSearchParams(window.location.search);
    const devMode = params.get("dev") === "1";

    // Direct sandbox launch for automated testing: ?sandbox=1
    if (params.get("sandbox") === "1") {
      SceneTransitionManager.dissolveToScene(this, 'Sandbox');
      return;
    }
    const canPlay = this.arena.canPlay() || devMode;
    const weekDisplay = this.arena.getWeekDisplay();
    const attemptNum = this.arena.getAttemptNumber();
    const highScore = this.arena.getHighScore();
    const seed = this.arena.getSeed();

    // Centre background for landscape 1920x1080 viewport
    this.bg = this.add.image(GAME.WIDTH / 2, GAME.HEIGHT / 2, "bg_base");

    this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT * 0.12, "STAR ASSAULT", {
        fontFamily: "Arial",
        fontSize: "90px",
        color: "#ffffff",
        fontStyle: "bold",
        stroke: "#000000",
        strokeThickness: 6,
      })
      .setOrigin(0.5);

    this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT * 0.22, "Daily Arena Challenge", {
        fontFamily: "Arial",
        fontSize: "36px",
        color: "#ffffff",
        stroke: "#000000",
        strokeThickness: 3,
      })
      .setOrigin(0.5);

    this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT * 0.30, `Week: ${weekDisplay}`, {
        fontFamily: "Arial",
        fontSize: "30px",
        color: "#dddddd",
        stroke: "#000000",
        strokeThickness: 2,
      })
      .setOrigin(0.5);

    if (highScore > 0) {
      this.add
        .text(
          GAME.WIDTH / 2,
          GAME.HEIGHT * 0.38,
          `Best This Week: ${highScore.toLocaleString()}`,
          {
            fontFamily: "Arial",
            fontSize: "40px",
            color: "#ffcc00",
            fontStyle: "bold",
            stroke: "#000000",
            strokeThickness: 3,
          },
        )
        .setOrigin(0.5);
    }

    const attempts = this.arena.getAttemptsThisWeek();
    if (attempts.length > 0) {
      this.add
        .text(GAME.WIDTH / 2, GAME.HEIGHT * 0.48, `Attempts: ${attempts.length}`, {
          fontFamily: "Arial",
          fontSize: "28px",
          color: "#888888",
        })
        .setOrigin(0.5);
    }

    if (canPlay) {
      this.add
        .text(GAME.WIDTH / 2, GAME.HEIGHT * 0.55, `Attempt #${attemptNum}`, {
          fontFamily: "Arial",
          fontSize: "32px",
          color: "#88ff88",
        })
        .setOrigin(0.5);

      const playBtn = this.add
        .text(GAME.WIDTH / 2, GAME.HEIGHT * 0.68, "[ TAP TO PLAY ]", {
          fontFamily: "Arial",
          fontSize: "48px",
          color: "#ffcc00",
          fontStyle: "bold",
        })
        .setOrigin(0.5);

      this.tweens.add({
        targets: playBtn,
        alpha: { from: 1, to: 0.3 },
        duration: 800,
        yoyo: true,
        repeat: -1,
      });

      this.input.once("pointerdown", () => {
        // Store music reference so StarterSelectScene can stop it just before game starts
        if (this._menuMusic) this.game.registry.set('menuMusic', this._menuMusic);
        // Dissolve to Prologue, then weapon selection
        SceneTransitionManager.dissolveToScene(this, "Prologue", { seed, dev: devMode });
      });
    } else {
      this.add
        .text(GAME.WIDTH / 2, GAME.HEIGHT * 0.55, "Today's attempt complete!", {
          fontFamily: "Arial",
          fontSize: "36px",
          color: "#ff8844",
          fontStyle: "bold",
        })
        .setOrigin(0.5);

      this.add
        .text(GAME.WIDTH / 2, GAME.HEIGHT * 0.62, "Press D to play again (dev)", {
          fontFamily: "Arial",
          fontSize: "28px",
          color: "#888888",
        })
        .setOrigin(0.5);

      const lastAttempt = attempts[attempts.length - 1];
      if (lastAttempt) {
        this.add
          .text(
            GAME.WIDTH / 2,
            GAME.HEIGHT * 0.70,
            `Today's Score: ${lastAttempt.score.toLocaleString()}`,
            {
              fontFamily: "Arial",
              fontSize: "36px",
              color: "#ffffff",
              stroke: "#000000",
              strokeThickness: 3,
            },
          )
          .setOrigin(0.5);
      }

      this.input.keyboard.once("keydown-D", () => {
        if (this._menuMusic) this.game.registry.set('menuMusic', this._menuMusic);
        // Dissolve to Prologue, then weapon selection
        SceneTransitionManager.dissolveToScene(this, "Prologue", { seed, dev: devMode });
      });
      this.showLeaderboard(GAME.HEIGHT * 0.80);
    }

    if (canPlay && attempts.length > 0) {
      this.showLeaderboard(GAME.HEIGHT * 0.80);
    }

    // Dev: press S to open Sandbox testing studio
    if (devMode) {
      this.add
        .text(GAME.WIDTH - 10, GAME.HEIGHT - 10, '[DEV] S = Sandbox', {
          fontFamily: 'Arial',
          fontSize: '22px',
          color: '#ff8800',
        })
        .setOrigin(1, 1)
        .setDepth(100);

      this.input.keyboard.on('keydown-S', () => {
        if (this._menuMusic) this.game.registry.set('menuMusic', this._menuMusic);
        SceneTransitionManager.dissolveToScene(this, 'Sandbox');
      });
    }
  }

  showLeaderboard(startY) {
    const history = this.arena.getLeaderboardHistory();
    if (history.length === 0) return;

    this.add
      .text(GAME.WIDTH / 2, startY, "Past Weeks", {
        fontFamily: "Arial",
        fontSize: "28px",
        color: "#666666",
        fontStyle: "bold",
      })
      .setOrigin(0.5);

    const recent = history.slice(-5).reverse();
    for (let i = 0; i < recent.length; i++) {
      const entry = recent[i];
      this.add
        .text(
          GAME.WIDTH / 2,
          startY + 50 + i * 40,
          `${entry.week}  Score: ${entry.score.toLocaleString()}  (${entry.attempts} plays)`,
          {
            fontFamily: "Arial",
            fontSize: "24px",
            color: "#555555",
          },
        )
        .setOrigin(0.5);
    }
  }
}
