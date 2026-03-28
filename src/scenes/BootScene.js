import { Scene } from 'phaser';
import VirtualJoystick from 'phaser3-rex-plugins/plugins/virtualjoystick.js';

export class BootScene extends Scene {
    constructor() {
        super('Boot');
    }

    create() {
        this.cameras.main.setBackgroundColor('#000000');

        // Smoke test: verify rexrainbow VirtualJoystick works with Phaser 3.90
        try {
            const testJoystick = new VirtualJoystick(this, {
                x: 100, y: 100, radius: 50,
                enable: false, // Don't capture input during test
            });
            console.log('[Phase14] VirtualJoystick smoke test PASSED. force:', testJoystick.force);
            testJoystick.destroy();
        } catch (err) {
            console.error('[Phase14] VirtualJoystick smoke test FAILED:', err);
        }

        this.scene.start('Preload');
    }
}
