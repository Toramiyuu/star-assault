import { DebugLogger } from './systems/DebugLogger.js';
import Phaser from 'phaser';
import VirtualJoystickPlugin from 'phaser3-rex-plugins/plugins/virtualjoystick-plugin.js';
// Phase 24: rexrainbow shader pipeline plugins — registered globally for Plans 02 & 03
import ShockwavePipelinePlugin from 'phaser3-rex-plugins/plugins/shockwavepipeline-plugin.js';
import OutlinePipelinePlugin from 'phaser3-rex-plugins/plugins/outlinepipeline-plugin.js';
import DropShadowPipelinePlugin from 'phaser3-rex-plugins/plugins/dropshadowpipeline-plugin.js';
import DissolvePipelinePlugin from 'phaser3-rex-plugins/plugins/dissolvepipeline-plugin.js';
import { BootScene } from './scenes/BootScene.js';
import { PreloadScene } from './scenes/PreloadScene.js';
import { MenuScene } from './scenes/MenuScene.js';
import { StarterSelectScene } from './scenes/StarterSelectScene.js';
import { GameScene } from './scenes/GameScene.js';
import { ResultsScene } from './scenes/ResultsScene.js';
import { SandboxScene } from './scenes/SandboxScene.js';
import { PrologueScene } from './narrative/PrologueScene.js';
import { EpilogueScene } from './narrative/EpilogueScene.js';
import { PocketDimensionScene } from './scenes/PocketDimensionScene.js';

// Initialize DebugLogger BEFORE Phaser — captures startup errors (DIAG-02)
const debugLogger = DebugLogger.init();

const config = {
    type: Phaser.AUTO,
    width: 1920,
    height: 1080,
    scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    physics: {
        default: 'arcade',
        arcade: {
            gravity: { y: 0 },
            debug: false,
        },
    },
    plugins: {
        global: [
            { key: 'rexVirtualJoystick', plugin: VirtualJoystickPlugin, start: true },
            // Phase 24: shader pipeline plugins for boss shockwave, enemy outline, drop-shadow, dissolve
            { key: 'rexShockwavePipeline', plugin: ShockwavePipelinePlugin, start: true },
            { key: 'rexOutlinePipeline', plugin: OutlinePipelinePlugin, start: true },
            { key: 'rexDropShadowPipeline', plugin: DropShadowPipelinePlugin, start: true },
            { key: 'rexDissolvePipeline', plugin: DissolvePipelinePlugin, start: true },
        ],
    },
    backgroundColor: '#000000',
    scene: [BootScene, PreloadScene, MenuScene, StarterSelectScene, SandboxScene, PrologueScene, GameScene, PocketDimensionScene, EpilogueScene, ResultsScene],
};

const game = new Phaser.Game(config);
window.__GAME__ = game;

// Position HUD bars to overlay the canvas edges — always visible regardless of letterbox
const HUD_TOP_H = 56;   // px — 2 rows: controls + XP bar

function fitHudBars() {
    const canvas = document.querySelector('canvas');
    if (!canvas || canvas.offsetHeight === 0) {
        requestAnimationFrame(fitHudBars);
        return;
    }
    const rect = canvas.getBoundingClientRect();
    const top  = document.getElementById('hud-top');

    // Overlay top edge of canvas
    top.style.top    = Math.round(rect.top)  + 'px';
    top.style.left   = Math.round(rect.left) + 'px';
    top.style.width  = Math.round(rect.width) + 'px';
    top.style.height = HUD_TOP_H + 'px';
}

game.events.on('ready', () => {
  // Wire DebugLogger to Phaser — starts perf monitor (DIAG-05, DIAG-06)
  debugLogger.setGame(game);

  // Best-effort orientation lock — CSS overlay is the reliable fallback
  try { game.scale.lockOrientation('landscape'); } catch (e) { /* not supported */ }
  requestAnimationFrame(fitHudBars);
});
window.addEventListener('resize', fitHudBars);

// ── Fullscreen toggle ────────────────────────────────────────────────────
window.__toggleFullscreen = () => {
    const btn = document.getElementById('fullscreen-btn');
    if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
    } else {
        document.exitFullscreen().catch(() => {});
    }
};

document.addEventListener('fullscreenchange', () => {
    const btn = document.getElementById('fullscreen-btn');
    if (btn) btn.textContent = document.fullscreenElement ? '⊟' : '⛶';
    fitHudBars();
});
