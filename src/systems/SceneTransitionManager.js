// src/systems/SceneTransitionManager.js
// Phase 24-03: Reusable dissolve transition utility using rexDissolvePipeline.
// Provides a polished 800ms dissolve effect between scenes instead of hard cuts.
// Falls back to instant scene.start() when the dissolve plugin is unavailable.

/**
 * Static utility for dissolve scene transitions.
 * Usage: SceneTransitionManager.dissolveToScene(this, 'TargetScene', { data }, 800)
 */
export class SceneTransitionManager {

    /**
     * Dissolve the current scene's camera and transition to a new scene.
     *
     * @param {Phaser.Scene} currentScene - The active scene initiating the transition
     * @param {string} targetSceneName - Scene key to transition to
     * @param {object} [data={}] - Data payload passed to the target scene's create()
     * @param {number} [duration=800] - Dissolve duration in milliseconds
     */
    static dissolveToScene(currentScene, targetSceneName, data = {}, duration = 800) {
        // Guard: prevent double-transitions (e.g. rapid taps)
        if (currentScene._dissolveActive) return;

        const dissolvePlugin = currentScene.plugins.get('rexDissolvePipeline');

        // Graceful fallback: no plugin -> instant transition
        if (!dissolvePlugin) {
            currentScene.scene.start(targetSceneName, data);
            return;
        }

        // Mark scene as mid-transition to block input
        currentScene._dissolveActive = true;

        // Disable input during dissolve so player can't trigger actions mid-transition
        if (currentScene.input) currentScene.input.enabled = false;

        try {
            // Apply dissolve pipeline to the scene's main camera
            const pipeline = dissolvePlugin.add(currentScene.cameras.main, {
                noiseX: 0.15,
                noiseY: 0.15,
                noiseZ: 0,
                fromEdgeStart: 0.01,
                fromEdgeWidth: 0.05,
            });

            // Tween dissolve progress 0 -> 1 over the specified duration
            currentScene.tweens.add({
                targets: pipeline,
                progress: 1,
                duration,
                ease: 'Linear',
                onComplete: () => {
                    currentScene.scene.start(targetSceneName, data);
                },
            });
        } catch (e) {
            // If dissolve pipeline fails for any reason, fall back to instant transition
            console.warn('[SceneTransition] Dissolve failed, falling back to instant:', e.message);
            currentScene.scene.start(targetSceneName, data);
        }
    }
}
