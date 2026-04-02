import { Scene } from "phaser";
import { GAME } from "../config/constants.js";
import { ArenaManager } from "../systems/ArenaManager.js";
import { SceneTransitionManager } from "../systems/SceneTransitionManager.js";
import { TwinklingStars } from "../systems/TwinklingStars.js";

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

    // Animated tiled starfield background — slowly drifting for life
    const farKey = this.textures.exists('ludo_bg_far') ? 'ludo_bg_far' : 'bg_base';
    const midKey = this.textures.exists('ludo_bg_mid') ? 'ludo_bg_mid' : null;
    this._bgFar = this.add.tileSprite(GAME.WIDTH / 2, GAME.HEIGHT / 2, GAME.WIDTH, GAME.HEIGHT, farKey)
      .setOrigin(0.5).setScrollFactor(0).setDepth(-4).setTint(0x667799);
    if (midKey) {
      this._bgMid = this.add.tileSprite(GAME.WIDTH / 2, GAME.HEIGHT / 2, GAME.WIDTH, GAME.HEIGHT, midKey)
        .setOrigin(0.5).setScrollFactor(0).setDepth(-3)
        .setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.6);
    }
    // Twinkling individual star dots over the background tile layers
    this._twinklingStars = new TwinklingStars(this, -2);

    // Shooting stars on menu
    this._shootingStars = [];
    this._shootingStarTimer = 0;

    // ── Title block: upper area ──
    this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT * 0.18, "STAR ASSAULT", {
        fontFamily: "Arial",
        fontSize: "90px",
        color: "#ffffff",
        fontStyle: "bold",
        stroke: "#000000",
        strokeThickness: 6,
      })
      .setOrigin(0.5);

    this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT * 0.28, "Daily Arena Challenge", {
        fontFamily: "Arial",
        fontSize: "36px",
        color: "#ffffff",
        stroke: "#000000",
        strokeThickness: 3,
      })
      .setOrigin(0.5);

    this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT * 0.35, `Week: ${weekDisplay}`, {
        fontFamily: "Arial",
        fontSize: "30px",
        color: "#dddddd",
        stroke: "#000000",
        strokeThickness: 2,
      })
      .setOrigin(0.5);

    // ── Middle area: stats ──
    if (highScore > 0) {
      this.add
        .text(
          GAME.WIDTH / 2,
          GAME.HEIGHT * 0.45,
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
        .text(GAME.WIDTH / 2, GAME.HEIGHT * 0.53, `Attempts: ${attempts.length}`, {
          fontFamily: "Arial",
          fontSize: "28px",
          color: "#888888",
        })
        .setOrigin(0.5);
    }

    // ── Lower area: action ──
    if (canPlay) {
      this.add
        .text(GAME.WIDTH / 2, GAME.HEIGHT * 0.63, `Attempt #${attemptNum}`, {
          fontFamily: "Arial",
          fontSize: "32px",
          color: "#88ff88",
        })
        .setOrigin(0.5);

      const playBtn = this.add
        .text(GAME.WIDTH / 2, GAME.HEIGHT * 0.75, "[ TAP TO PLAY ]", {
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
        .text(GAME.WIDTH / 2, GAME.HEIGHT * 0.63, "Today's attempt complete!", {
          fontFamily: "Arial",
          fontSize: "36px",
          color: "#ff8844",
          fontStyle: "bold",
        })
        .setOrigin(0.5);

      this.add
        .text(GAME.WIDTH / 2, GAME.HEIGHT * 0.70, "Press D to play again (dev)", {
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
            GAME.HEIGHT * 0.78,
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
        SceneTransitionManager.dissolveToScene(this, "Prologue", { seed, dev: devMode });
      });
      this.showLeaderboard(GAME.HEIGHT * 0.87);
    }

    if (canPlay && attempts.length > 0) {
      this.showLeaderboard(GAME.HEIGHT * 0.87);
    }

    // ── Volume sliders (bottom-left, DOM-based) ──
    this._createVolumeSliders();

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

  _createVolumeSliders() {
    // Remove any existing slider container (scene restart)
    document.getElementById('menu-volume-panel')?.remove();

    const parse = (key, def) => { const v = localStorage.getItem(key); return v !== null ? parseFloat(v) : def; };
    let sfxVol = parse('sa_sfx_vol', 1.0);
    let musicVol = parse('sa_music_vol', 1.0);

    const panel = document.createElement('div');
    panel.id = 'menu-volume-panel';
    panel.style.cssText = `
      position: fixed; bottom: 20px; left: 20px; z-index: 200;
      background: rgba(0,0,0,0.6); border-radius: 10px; padding: 14px 20px;
      display: flex; flex-direction: column; gap: 8px;
      font-family: Arial, sans-serif; color: rgba(255,255,255,0.8); font-size: 13px;
      border: 1px solid rgba(255,255,255,0.1);
    `;

    const makeSlider = (label, value, onChange) => {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex; align-items:center; gap:10px;';
      const lbl = document.createElement('span');
      lbl.textContent = label;
      lbl.style.cssText = 'width:50px; text-align:right; flex-shrink:0;';
      const slider = document.createElement('input');
      slider.type = 'range'; slider.min = '0'; slider.max = '100'; slider.value = String(Math.round(value * 100));
      slider.style.cssText = 'width:120px; accent-color:#44ccff; cursor:pointer;';
      slider.addEventListener('input', () => onChange(parseInt(slider.value) / 100));
      row.appendChild(lbl);
      row.appendChild(slider);
      return row;
    };

    panel.appendChild(makeSlider('Music', musicVol, (v) => {
      localStorage.setItem('sa_music_vol', String(v));
      if (this._menuMusic) this._menuMusic.setVolume(v * 0.7); // menu music base is 0.7
    }));

    panel.appendChild(makeSlider('SFX', sfxVol, (v) => {
      localStorage.setItem('sa_sfx_vol', String(v));
    }));

    document.body.appendChild(panel);
    this._volumePanel = panel;

    // Clean up on scene shutdown
    this.events.once('shutdown', () => {
      panel.remove();
      this._volumePanel = null;
      this._twinklingStars?.destroy();
      this._twinklingStars = null;
    });
  }

  update(time, delta) {
    // Slowly drift the tiled starfield for visual life
    if (this._bgFar) {
      this._bgFar.tilePositionX += 0.15;
      this._bgFar.tilePositionY += 0.08;
    }
    if (this._bgMid) {
      this._bgMid.tilePositionX += 0.3;
      this._bgMid.tilePositionY += 0.15;
    }

    // Shooting stars — spawn every 3-6 seconds, trail matches direction
    this._shootingStarTimer += delta;
    if (this._shootingStarTimer > 3000 + Math.random() * 3000) {
      this._shootingStarTimer = 0;
      // Random diagonal angle — mostly downward-right or downward-left
      const angle = (Math.PI / 6) + Math.random() * (Math.PI / 3); // 30-90° downward
      const speed = 500;
      const moveX = Math.cos(angle) * speed * 0.6;
      const moveY = Math.sin(angle) * speed * 0.6;
      const trailLen = 50 + Math.random() * 30;
      // Trail points OPPOSITE to movement direction (behind the star)
      const tx = -Math.cos(angle) * trailLen;
      const ty = -Math.sin(angle) * trailLen;

      const sx = Math.random() * GAME.WIDTH;
      const sy = Math.random() * GAME.HEIGHT * 0.4;
      const star = this.add.graphics().setDepth(-1);
      star.lineStyle(2, 0xffffff, 0.8);
      star.lineBetween(0, 0, tx, ty);
      star.lineStyle(4, 0xaaccff, 0.3);
      star.lineBetween(0, 0, tx * 0.6, ty * 0.6);
      star.setPosition(sx, sy);
      this.tweens.add({
        targets: star,
        x: sx + moveX,
        y: sy + moveY,
        alpha: 0,
        duration: 600,
        ease: 'Linear',
        onComplete: () => star.destroy(),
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
