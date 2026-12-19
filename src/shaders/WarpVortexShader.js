/**
 * WarpVortexShader.js — Swirling vortex portal shader for warp rifts.
 *
 * Creates a shader game object at each warp rift position that renders
 * a polar-coordinate spiral with chromatic aberration. Purple edge
 * fading to bright white/blue center with animated rotation.
 *
 * Replaces the static Graphics API concentric-ring rendering in
 * WarpRiftManager with a dynamic, GPU-driven portal effect.
 */

// ── GLSL fragment shader source ─────────────────────────────────────────────
const FRAG = `
precision mediump float;

uniform float time;
uniform vec2  resolution;
uniform float portalRadius;   // normalised radius (0-1 of quad size)
uniform float intensity;      // 0.0-1.0 for fade-in/shrink

void main() {
    vec2 uv = gl_FragCoord.xy / resolution.xy;
    vec2 center = vec2(0.5);
    vec2 delta = uv - center;
    float dist = length(delta);

    // Discard fragments outside the portal circle
    if (dist > portalRadius) {
        discard;
    }

    // Normalised distance within the portal (0 = center, 1 = edge)
    float nd = dist / portalRadius;

    // Polar angle with time-driven rotation
    float angle = atan(delta.y, delta.x);
    float t = time * 1.5;

    // Spiral arms — 3 arms rotating at different speeds
    float spiral1 = sin(angle * 3.0 - nd * 12.0 + t * 2.0) * 0.5 + 0.5;
    float spiral2 = sin(angle * 5.0 + nd * 8.0 - t * 1.5) * 0.5 + 0.5;
    float spiral3 = sin(angle * 2.0 - nd * 15.0 + t * 3.0) * 0.5 + 0.5;

    float spiralMix = (spiral1 + spiral2 * 0.6 + spiral3 * 0.4) / 2.0;

    // Chromatic aberration: shift colour channels radially
    float rDist = nd + 0.02 * sin(t * 3.0);
    float gDist = nd;
    float bDist = nd - 0.02 * sin(t * 3.0);

    // Colour: purple edge → bright white/blue center
    vec3 edgeColor  = vec3(0.5, 0.15, 0.9);  // purple
    vec3 midColor   = vec3(0.3, 0.4, 1.0);   // blue
    vec3 coreColor  = vec3(0.9, 0.85, 1.0);  // near-white

    // Radial colour gradient with spiral modulation
    vec3 col;
    col.r = mix(coreColor.r, mix(midColor.r, edgeColor.r, rDist), rDist);
    col.g = mix(coreColor.g, mix(midColor.g, edgeColor.g, gDist), gDist);
    col.b = mix(coreColor.b, mix(midColor.b, edgeColor.b, bDist), bDist);

    // Add spiral brightness
    col += spiralMix * 0.3 * (1.0 - nd);

    // Bright core bloom
    float coreBrightness = smoothstep(0.3, 0.0, nd) * 1.5;
    col += coreBrightness;

    // Edge fade-out (soft falloff at portal boundary)
    float edgeFade = smoothstep(1.0, 0.7, nd);

    // Overall alpha: edge fade * intensity control
    float alpha = edgeFade * intensity * (0.7 + spiralMix * 0.3);

    // Pulsing brightness
    alpha *= 0.85 + 0.15 * sin(t * 2.0);

    gl_FragColor = vec4(col, alpha);
}
`;

const VERT = `
precision mediump float;
attribute vec2 inPosition;
void main() {
    gl_Position = vec4(inPosition, 0.0, 1.0);
}
`;

/** Size of the shader quad in world pixels */
const VORTEX_QUAD_SIZE = 200;

/**
 * Create a vortex shader game object for a warp rift portal.
 *
 * @param {Phaser.Scene} scene
 * @param {number} worldX — world-space X position
 * @param {number} worldY — world-space Y position
 * @returns {{ shader: Phaser.GameObjects.Shader, update: () => void, destroy: () => void }}
 */
export function createWarpVortex(scene, worldX, worldY) {
    const key = 'warp_vortex';

    // Register BaseShader once
    if (!scene.cache.shader.has(key)) {
        const baseShader = new Phaser.Display.BaseShader(key, FRAG, VERT, {
            time:         { type: '1f', value: 0.0 },
            portalRadius: { type: '1f', value: 0.45 },
            intensity:    { type: '1f', value: 1.0 },
        });
        scene.cache.shader.add(key, baseShader);
    }

    const shader = scene.add.shader(key, worldX, worldY, VORTEX_QUAD_SIZE, VORTEX_QUAD_SIZE);
    shader.setScrollFactor(1); // world-space, moves with camera
    shader.setDepth(9);        // same depth as old Graphics glow rings
    shader.setBlendMode(Phaser.BlendModes.ADD);

    function update() {
        if (!shader.active) return;
        shader.setUniform('time.value', scene.time.now * 0.001);
    }

    /**
     * Set the intensity (for shrink/fade animations).
     * @param {number} val — 0.0 (invisible) to 1.0 (full)
     */
    function setIntensity(val) {
        if (!shader.active) return;
        shader.setUniform('intensity.value', val);
    }

    function destroy() {
        if (shader?.active) shader.destroy();
    }

    return { shader, update, setIntensity, destroy };
}

export { VORTEX_QUAD_SIZE };
