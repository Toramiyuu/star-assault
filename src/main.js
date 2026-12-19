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
import { ensureGameplayScenes, ensureSandboxScenes } from './sceneBundles.js';
import { applyReducedMotion, setReducedMotion } from './systems/AccessibilitySettings.js';

// Initialize DebugLogger BEFORE Phaser — captures startup errors (DIAG-02)
const debugLogger = DebugLogger.init();
const reducedMotion = applyReducedMotion();

const rendererParam = new URLSearchParams(window.location.search).get('renderer');
const browserHasWebGL = () => {
    try {
        const canvas = document.createElement('canvas');
        return !!(window.WebGLRenderingContext
            && (canvas.getContext('webgl') || canvas.getContext('experimental-webgl')));
    } catch (_) {
        return false;
    }
};
const useCanvasRenderer = rendererParam === 'canvas'
    || (rendererParam !== 'webgl' && !browserHasWebGL());
const globalPlugins = [
    { key: 'rexVirtualJoystick', plugin: VirtualJoystickPlugin, start: true },
];
if (!useCanvasRenderer) {
    globalPlugins.push(
        { key: 'rexShockwavePipeline', plugin: ShockwavePipelinePlugin, start: true },
        { key: 'rexOutlinePipeline', plugin: OutlinePipelinePlugin, start: true },
        { key: 'rexDropShadowPipeline', plugin: DropShadowPipelinePlugin, start: true },
        { key: 'rexDissolvePipeline', plugin: DissolvePipelinePlugin, start: true },
    );
}

const config = {
    type: useCanvasRenderer ? Phaser.CANVAS : Phaser.AUTO,
    width: 1920,
    height: 1080,
    scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
        parent: document.body,
        expandParent: true,
    },
    physics: {
        default: 'arcade',
        arcade: {
            gravity: { y: 0 },
            debug: false,
        },
    },
    plugins: {
        global: globalPlugins,
    },
    backgroundColor: '#000000',
    scene: [BootScene, PreloadScene, MenuScene],
};

const game = new Phaser.Game(config);
window.__GAME__ = game;
game.registry.set('reducedMotion', reducedMotion);
window.__setReducedMotion = (value) => {
    const next = setReducedMotion(value);
    game.registry.set('reducedMotion', next);
    return next;
};
if (game.canvas) {
    game.canvas.tabIndex = 0;
    game.canvas.setAttribute('role', 'application');
    game.canvas.setAttribute('aria-label', 'Star Assault game canvas. Use WASD or arrow keys to move. Weapons fire automatically.');
}
window.__ensureGameplayScenes = () => ensureGameplayScenes(game.scene);
window.__ensureSandboxScenes = () => ensureSandboxScenes(game.scene);
window.__SA_ACTIVE_GAME_SCENE = null;

// Position HUD bars to overlay the canvas edges — always visible regardless of letterbox
const HUD_TOP_H = 74;   // px — 44px controls plus complete XP bar without clipping
let hudVisible = false;

function fitHudBars() {
    const canvas = document.querySelector('canvas');
    const top  = document.getElementById('hud-top');
    if (!top) return;
    if (!hudVisible) {
        top.style.display = 'none';
        return;
    }
    if (!canvas || canvas.offsetHeight === 0) {
        requestAnimationFrame(fitHudBars);
        return;
    }
    const rect = canvas.getBoundingClientRect();

    // Overlay top edge of canvas
    top.style.display = 'flex';
    top.style.top    = Math.round(rect.top)  + 'px';
    top.style.left   = Math.round(rect.left) + 'px';
    top.style.width  = Math.round(rect.width) + 'px';
    top.style.height = HUD_TOP_H + 'px';

    const actions = document.getElementById('touch-actions');
    if (actions) {
        actions.style.right = `${Math.max(18, window.innerWidth - rect.right + 18)}px`;
        actions.style.bottom = `${Math.max(18, window.innerHeight - rect.bottom + 18)}px`;
    }
}

window.__setGameHudVisible = (visible) => {
    hudVisible = !!visible;
    fitHudBars();
};

const touchActions = document.getElementById('touch-actions');
for (const button of touchActions?.querySelectorAll?.('[data-action]') || []) {
    const action = button.dataset.action;
    const dispatch = (active, event) => {
        event?.preventDefault?.();
        button.classList.toggle('is-held', !!active);
        window.__touchGameAction?.(action, !!active);
    };
    button.addEventListener('pointerdown', (event) => {
        try { button.setPointerCapture?.(event.pointerId); } catch (_) { /* synthetic/non-primary pointer */ }
        dispatch(true, event);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
        button.addEventListener(type, (event) => dispatch(false, event));
    }
    button.addEventListener('click', (event) => {
        // Keyboard and switch activation emit click with detail 0. Pointer
        // activation already travelled through pointerdown/up above.
        if (event.detail !== 0) return;
        dispatch(true, event);
        setTimeout(() => dispatch(false), 250);
    });
}

window.__setTouchActionState = (state = null) => {
    if (!touchActions) return;
    touchActions.style.display = state?.visible ? 'grid' : 'none';
    for (const button of touchActions.querySelectorAll('[data-action]')) {
        button.hidden = !state?.[button.dataset.action];
        if (button.hidden) button.classList.remove('is-held');
    }
    fitHudBars();
};

window.render_game_to_text = () => {
    const activeScenes = game.scene.getScenes(true).map((scene) => scene.scene.key);
    const scene = window.__SA_ACTIVE_GAME_SCENE;
    const payload = {
        coordinateSystem: "world pixels; origin top-left; x right; y down",
        activeScenes,
        mode: scene?.scene?.isActive?.() ? "gameplay" : (activeScenes[0] || "unknown"),
    };

    if (scene?.scene?.isActive?.()) {
        const enemies = scene.enemies?.getChildren?.()
            ?.filter((enemy) => enemy.active)
            ?.slice(0, 20)
            ?.map((enemy) => ({
                x: Math.round(enemy.x),
                y: Math.round(enemy.y),
                hp: Math.round(enemy.getData?.("hp") ?? 0),
                type: enemy.getData?.("type") ?? null,
            })) ?? [];

        payload.game = {
            started: !!scene.gameStarted,
            controlsLocked: !!scene.controlsLocked,
            paused: !!scene.pauseManager?.isPaused || !!scene.upgradePaused || !!scene.pauseMenu?.isActive || !!scene.cutscenePlaying,
            pause: scene.pauseManager?.snapshot?.() ?? {
                paused: !!scene.upgradePaused,
                reasons: scene.upgradePaused ? ['legacy-modal'] : [],
                reasonText: scene.upgradePaused ? 'Legacy modal' : 'Running',
                canUserResume: !!scene.pauseMenu?.isActive,
                tokenCount: scene.upgradePaused ? 1 : 0,
            },
            seed: scene.runSeed ?? null,
            resources: scene.resources?.report?.() ?? null,
            features: scene.features?.report?.() ?? null,
            deferredStartup: scene.startup?.report?.() ?? null,
            assetDelivery: game.registry.get('runtimeAssetDelivery')?.report?.() ?? null,
            gameOver: !!scene.isGameOver,
            runElapsedMs: Math.round(scene.runElapsed || 0),
            wave: scene.waveManager?.currentWave ?? 0,
            score: scene.score ?? 0,
            credits: scene.credits ?? 0,
            player: scene.player ? {
                x: Math.round(scene.player.x),
                y: Math.round(scene.player.y),
                vx: Math.round(scene.player.body?.velocity?.x ?? 0),
                vy: Math.round(scene.player.body?.velocity?.y ?? 0),
                hp: Math.round(scene.hp ?? scene.playerCurrentHP ?? 0),
                maxHp: Math.round(scene.playerMaxHP ?? 0),
                shield: Math.round(scene.playerShieldCurrent ?? 0),
                maxShield: Math.round(scene.playerShield ?? 0),
                boostHeat: Math.round(scene.playerBoostHeat ?? 0),
                overheated: !!scene.playerOverheated,
            } : null,
            enemies,
            counts: {
                enemies: scene.enemies?.countActive?.(true) ?? 0,
                playerBullets: scene.playerBullets?.countActive?.(true) ?? 0,
                enemyBullets: scene.enemyBullets?.countActive?.(true) ?? 0,
                xpOrbs: scene.xpManager?.orbs?.countActive?.(true) ?? 0,
            },
            xp: scene.xpManager ? {
                level: scene.xpManager.level,
                current: Math.round(scene.xpManager.xp),
                threshold: Math.round(scene.xpManager.getThreshold?.() ?? 0),
            } : null,
            cooldowns: {
                weaponsDisabled: !!scene.weaponsDisabled,
                shieldRecharging: !!scene.shieldRecharging,
                dodgeMeter: scene.dodgeMeterCharge ?? 0,
            },
        };
    }

    return JSON.stringify(payload);
};

window.advanceTime = async (ms) => {
    const frameMs = 1000 / 60;
    const steps = Math.max(1, Math.round((Number(ms) || frameMs) / frameMs));
    window.__SA_VIRTUAL_TIME = window.__SA_VIRTUAL_TIME || performance.now();
    for (let i = 0; i < steps; i++) {
        window.__SA_VIRTUAL_TIME += frameMs;
        game.step(window.__SA_VIRTUAL_TIME, frameMs);
    }
};

game.events.on('ready', () => {
  // Wire DebugLogger to Phaser — starts perf monitor (DIAG-05, DIAG-06)
  debugLogger.setGame(game);

  // Best-effort orientation lock — CSS overlay is the reliable fallback
  try { game.scale.lockOrientation('landscape'); } catch (e) { /* not supported */ }
  window.__setGameHudVisible(false);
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
