import { GAME } from '../config/constants.js';
import { DebugLogger } from '../systems/DebugLogger.js';

// ─── Tier-based Arden dialogue ────────────────────────────────────────────────
const ABILITY_DIALOGUE = {
  4: {
    line: "Well done, pilot! That boss dropped something special. A Boost Module! It'll give your engines a kick when you need it most. Try pressing Space!",
    ability: 'boost'
  },
  8: {
    line: "Impressive, captain! More boss salvage here. This Drift Stabilizer will let you slide through enemy fire with ease. Hold Shift to drift!",
    ability: 'drift'
  },
  10: {
    line: "You're becoming a legend! This last boss left behind a Blink Device. Tap Shift twice to teleport a short distance. A true game-changer!",
    ability: 'blink'
  },
};

const GREETINGS = {
  M1: [
    "Hey there! Basic kit, fair price!",
    "Just stocked up — take a look!",
    "Arden's open for business!",
  ],
  M2: [
    "Business is boomin'!",
    "Got some upgrades worth your credits!",
    "Mid-range goodies today!",
  ],
  M3: [
    "Premium stock this run, captain!",
    "Some serious kit aboard!",
    "Arden's back with quality!",
  ],
  M4: [
    "Rare finds for the right price!",
    "Top-shelf today, pilot!",
    "Hand-picked for a survivor like you!",
  ],
  M5: [
    "Apex-grade equipment — nothing less!",
    "The finest gear in the sector!",
    "You've earned the good stuff!",
  ],
};

const FAREWELLS = [
  "Safe travels, captain!",
  "Come back soon!",
  "Stay alive out there!",
  "Good luck, pilot!",
  "Until next time!",
];

function getTierKey(wave) {
  if (wave <= 4)  return 'M1';
  if (wave <= 8)  return 'M2';
  if (wave <= 13) return 'M3';
  if (wave <= 18) return 'M4';
  return 'M5';
}

/**
 * MerchantShip — Arden the friendly trader.
 *
 * Full sequence:
 *   1. Fly in from below the screen
 *   2. Show greeting speech bubble (tier-appropriate)
 *   3. Transition to idle loop while shop panel is open
 *   4. Shop closes → show farewell bubble
 *   5. Rotate 180° (turning tail)
 *   6. Fly back off-screen below
 *   7. Call onComplete
 *
 * Usage:
 *   const ship = new MerchantShip(scene);
 *   ship.enter(currentWave, () => doNextThing());
 *
 * The class calls scene.scrapyard.open() internally — callers do NOT call it.
 */
export class MerchantShip {
  constructor(scene) {
    this.scene   = scene;
    this._sprite = null;
    this._bubble = null;
    this._active = false;
  }

  /**
   * Begin the full merchant sequence.
   * @param {number}   wave       - Current wave number (used for tier dialogue)
   * @param {Function} onComplete - Called after the ship exits the screen
   */
  enter(wave, onComplete) {
    if (this._active) {
      DebugLogger.instance?.log('WARN', `MerchantShip.enter() blocked — _active=true (already in sequence)`);
      return;
    }
    this._active = true;

    const scene   = this.scene;
    const tierKey = getTierKey(wave);

    // If the spritesheets didn't load (large PNGs can fail silently), skip the
    // ship animation and open the shop directly so the game doesn't crash.
    const enterExists = scene.textures.exists('merchant_enter_ss');
    const enterFrames = enterExists ? scene.textures.get('merchant_enter_ss').frameTotal : 0;
    const texturesLoaded = enterExists && enterFrames > 1;

    DebugLogger.instance?.log('GAME', `MerchantShip.enter wave=${wave} tier=${tierKey} texturesLoaded=${texturesLoaded} enterExists=${enterExists} enterFrames=${enterFrames}`);

    if (!texturesLoaded) {
      const scrapyard = scene.scrapyard;
      DebugLogger.instance?.log('WARN', `Merchant textures NOT loaded — fallback: scrapyardExists=${!!scrapyard} scrapyardActive=${scrapyard?.active}`);
      if (scrapyard && !scrapyard.active) {
        scrapyard.open(true, () => {
          this._active = false;
          if (onComplete) onComplete();
        });
      } else {
        this._active = false;
        if (onComplete) onComplete();
      }
      return;
    }

    this._ensureAnims();

    // Park position: upper-right quadrant, well above the shop panel (600px tall)
    const parkX = GAME.WIDTH * 0.72;
    const parkY = GAME.HEIGHT * 0.28;

    // Start off-screen below
    this._sprite = scene.add.sprite(parkX, GAME.HEIGHT + 220, 'merchant_enter_ss')
      .setScale(0.28)
      .setDepth(300)
      .setScrollFactor(0);

    // Play enter animation during the fly-in
    this._sprite.play('merchant_enter');

    // Fly in
    scene.tweens.add({
      targets: this._sprite,
      y: parkY,
      duration: 1000,
      ease: 'Sine.easeOut',
      onComplete: () => this._onArrived(tierKey, parkX, parkY, onComplete),
    });
  }

  // ─── Private ────────────────────────────────────────────────────────────────

  _onArrived(tierKey, parkX, parkY, onComplete) {
    const scene = this.scene;
    DebugLogger.instance?.log('GAME', `MerchantShip ARRIVED parkX=${parkX} parkY=${parkY} tier=${tierKey}`);

    // Crossfade game music → Arden's shopkeeper music
    this._prevMusicKey = scene.audio?._currentMusicKey ?? null;
    scene.audio?.playMusic('music_arden', 1500);

    // Switch to idle loop
    this._sprite.play('merchant_idle');

    // Check for ability unlock waves
    const abilityUnlockInfo = ABILITY_DIALOGUE[scene.waveManager.currentWave];
    if (abilityUnlockInfo) {
      // Show ability unlock dialogue
      this._showBubble(abilityUnlockInfo.line, parkX, parkY);
      scene.time.delayedCall(4000, () => { // Show for 4 seconds
        this._destroyBubble();
        scene.events.emit('ability_unlocked', abilityUnlockInfo.ability); // Trigger unlock
        // After dialogue, proceed to scrapyard
        this._openScrapyardOrAdvance(parkX, parkY, onComplete);
      });
    } else {
      // Show generic greeting
      const lines = GREETINGS[tierKey];
      const line  = lines[Math.floor(Math.random() * lines.length)];
      this._showBubble(line, parkX, parkY);

      scene.time.delayedCall(2000, () => {
        this._destroyBubble();
        this._openScrapyardOrAdvance(parkX, parkY, onComplete);
      });
    }
  }

  // Helper function to manage scrapyard opening or direct advance
  _openScrapyardOrAdvance(parkX, parkY, onComplete) {
    const scene = this.scene;
    const scrapyard = scene.scrapyard;
    if (!scrapyard || scrapyard.active) { // Should not happen if merchant is eligible
      this._showFarewell(parkX, parkY, onComplete);
      return;
    }
    scrapyard.open(true, () => {
      this._showFarewell(parkX, parkY, onComplete);
    });
  }

  _showFarewell(parkX, parkY, onComplete) {
    const scene = this.scene;
    const line  = FAREWELLS[Math.floor(Math.random() * FAREWELLS.length)];
    DebugLogger.instance?.log('GAME', `MerchantShip FAREWELL "${line}"`);
    this._showBubble(line, parkX, parkY);

    scene.time.delayedCall(1500, () => {
      this._destroyBubble();
      this._exitFlight(onComplete);
    });
  }

  _exitFlight(onComplete) {
    const scene  = this.scene;
    const sprite = this._sprite;
    DebugLogger.instance?.log('GAME', 'MerchantShip EXIT FLIGHT starting');

    // Crossfade Arden's music → previous game music
    if (this._prevMusicKey) {
      scene.audio?.playMusic(this._prevMusicKey, 1500);
    }

    // Rotate 180° to face downward (turning tail to fly out)
    scene.tweens.add({
      targets: sprite,
      angle: 180,
      duration: 500,
      ease: 'Sine.easeInOut',
      onComplete: () => {
        // Reuse enter animation — ship is now rotated so the motion reads as flying away
        sprite.play('merchant_enter');

        scene.tweens.add({
          targets: sprite,
          y: GAME.HEIGHT + 280,
          duration: 900,
          ease: 'Sine.easeIn',
          onComplete: () => {
            DebugLogger.instance?.log('GAME', 'MerchantShip EXIT COMPLETE — calling onComplete');
            this._destroy();
            if (onComplete) onComplete();
          },
        });
      },
    });
  }

  /**
   * Show a speech bubble anchored to the right of the ship.
   * @param {string} text  - Bubble text
   * @param {number} shipX - Ship world x position
   * @param {number} shipY - Ship world y position
   */
  _showBubble(text, shipX, shipY) {
    this._destroyBubble();
    const scene = this.scene;

    // Offset to the right of the ship sprite (scaled ~224 px wide at 0.28)
    const bx = shipX + 170;
    const by = shipY - 55;

    this._bubble = scene.add.container(bx, by).setDepth(305).setScrollFactor(0);

    const bubbleW = 290;
    const bubbleH = 64;

    const gfx = scene.add.graphics();
    // Main rounded rectangle
    gfx.fillStyle(0xfffde7, 0.95);
    gfx.fillRoundedRect(0, 0, bubbleW, bubbleH, 14);
    gfx.lineStyle(2, 0xff9900, 1.0);
    gfx.strokeRoundedRect(0, 0, bubbleW, bubbleH, 14);
    // Left-pointing triangle tail
    gfx.fillStyle(0xfffde7, 0.95);
    gfx.fillTriangle(0, 20, -16, 32, 0, 44);
    gfx.lineStyle(2, 0xff9900, 1.0);
    gfx.strokeTriangle(0, 20, -16, 32, 0, 44);

    const txt = scene.add.text(bubbleW / 2, bubbleH / 2, text, {
      fontFamily: 'Arial Black, Arial',
      fontSize: '17px',
      color: '#1a1a1a',
      wordWrap: { width: bubbleW - 24 },
      align: 'center',
    }).setOrigin(0.5);

    this._bubble.add([gfx, txt]);

    // Pop-in scale animation
    this._bubble.setScale(0.1);
    scene.tweens.add({
      targets: this._bubble,
      scaleX: 1,
      scaleY: 1,
      duration: 200,
      ease: 'Back.easeOut',
    });
  }

  _destroyBubble() {
    if (this._bubble) {
      this._bubble.destroy();
      this._bubble = null;
    }
  }

  _destroy() {
    this._destroyBubble();
    if (this._sprite) {
      this._sprite.destroy();
      this._sprite = null;
    }
    this._active = false;
  }

  /**
   * Register Phaser animation keys (idempotent — safe to call multiple times).
   * Spritesheets are 3840×3840, 6×6 grid → 36 frames of 640×640 each.
   */
  _ensureAnims() {
    const anims = this.scene.anims;

    if (!anims.exists('merchant_enter')) {
      anims.create({
        key: 'merchant_enter',
        frames: anims.generateFrameNumbers('merchant_enter_ss', { start: 0, end: 35 }),
        frameRate: 12,
        repeat: 0,
      });
    }

    if (!anims.exists('merchant_idle')) {
      anims.create({
        key: 'merchant_idle',
        frames: anims.generateFrameNumbers('merchant_idle_ss', { start: 0, end: 35 }),
        frameRate: 12,
        repeat: -1,
      });
    }
  }
}
