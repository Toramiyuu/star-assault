export class Explosions {
    constructor(scene) {
        this.scene = scene;
        this.group = scene.add.group();
    }

    play(x, y, prefix, frameCount, scale, startFrame = 0) {
        let frame = startFrame;
        const startScale = scale * 0.8;
        const peakScale = scale * 1.1;
        const sprite = this.scene.add.image(x, y, `${prefix}_${startFrame}`)
            .setScale(startScale)
            .setDepth(20)
            .setBlendMode(Phaser.BlendModes.ADD);
        this.group.add(sprite);

        // Bloom: scale up from 0.7x to 1.2x over the first 3 frames, then settle to 1x
        this.scene.tweens.add({
            targets: sprite,
            scaleX: peakScale,
            scaleY: peakScale,
            duration: 180,
            ease: 'Quad.easeOut',
            onComplete: () => {
                this.scene.tweens.add({
                    targets: sprite,
                    scaleX: scale,
                    scaleY: scale,
                    duration: 120,
                    ease: 'Quad.easeIn',
                });
            },
        });

        const fadeStartFrame = startFrame + Math.max(0, frameCount - 3);
        const timer = this.scene.time.addEvent({
            delay: 70,
            repeat: frameCount - 1,
            callback: () => {
                frame++;
                if (frame >= startFrame + frameCount) {
                    sprite.destroy();
                    timer.destroy();
                    return;
                }
                sprite.setTexture(`${prefix}_${frame}`);
                // Alpha fade over last 3 frames
                if (frame >= fadeStartFrame) {
                    const remaining = (startFrame + frameCount) - frame;
                    sprite.setAlpha(remaining / 3);
                }
            },
        });
    }
}
