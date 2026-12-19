/**
 * GravityLensShader.js — Gravitational lensing distortion shader.
 *
 * Creates a fullscreen shader game object that warps UV coordinates
 * based on distance to gravity well centers, simulating spacetime
 * bending. Objects rendered behind the gravity well appear slightly
 * distorted — a gravitational lensing effect.
 *
 * Supports up to 12 gravity wells via a uniform array. Placed above
 * the background layers but below game objects.
 */

import { GAME } from '../config/constants.js';

const MAX_WELLS = 12;

// ── GLSL fragment shader source ─────────────────────────────────────────────
const FRAG = `
precision mediump float;

uniform float     time;
uniform vec2      resolution;
uniform sampler2D uMainSampler; // scene texture (for distortion sampling)
uniform int       wellCount;
uniform vec2      wellPositions[${MAX_WELLS}]; // screen-space positions (0-1 UV)
uniform float     wellRadii[${MAX_WELLS}];     // normalised radius of influence

void main() {
    vec2 uv = gl_FragCoord.xy / resolution.xy;
    // Flip Y for Phaser's coordinate system
    uv.y = 1.0 - uv.y;

    vec2 distortion = vec2(0.0);

    for (int i = 0; i < ${MAX_WELLS}; i++) {
        if (i >= wellCount) break;

        vec2 wellUV = wellPositions[i];
        float wellR = wellRadii[i];

        vec2 delta = uv - wellUV;
        // Correct for aspect ratio
        delta.x *= resolution.x / resolution.y;

        float dist = length(delta);

        if (dist < wellR && dist > 0.001) {
            // Gravitational lensing: displacement falls off with distance squared
            float strength = 1.0 - (dist / wellR);
            strength = strength * strength; // quadratic falloff
            float lensStrength = strength * 0.03; // subtle distortion magnitude

            // Radial inward pull + slight tangential swirl
            vec2 radial = normalize(delta);
            vec2 tangent = vec2(-radial.y, radial.x);

            // Time-varying swirl for organic feel
            float swirl = sin(time * 0.8 + dist * 20.0) * 0.3;

            distortion += (radial * lensStrength + tangent * lensStrength * swirl);
        }
    }

    // Apply distortion to UV, sample the background
    vec2 distortedUV = uv + distortion;
    distortedUV.y = 1.0 - distortedUV.y; // flip back

    // Subtle colour shift at distortion edges (chromatic aberration)
    float distMag = length(distortion);
    vec3 col;
    col.r = texture2D(uMainSampler, distortedUV + distortion * 0.1).r;
    col.g = texture2D(uMainSampler, distortedUV).g;
    col.b = texture2D(uMainSampler, distortedUV - distortion * 0.1).b;

    // Only render where there's actual distortion — fully transparent otherwise
    float alpha = smoothstep(0.0, 0.003, distMag);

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

/**
 * Create the gravity lensing shader as a fullscreen overlay.
 *
 * NOTE: Phaser's `add.shader()` doesn't natively sample the scene framebuffer.
 * Instead, we create a visual-only distortion overlay that adds a subtle
 * color ring around each well. For true framebuffer distortion, we'd need
 * a custom pipeline — but this approach is safe and conflict-free.
 *
 * @param {Phaser.Scene} scene
 * @returns {{ shader: Phaser.GameObjects.Shader, update: (cam, wells) => void, destroy: () => void }}
 */
export function createGravityLensShader(scene) {
    const key = 'gravity_lens';

    // Build initial uniform values
    const defaultPositions = [];
    const defaultRadii = [];
    for (let i = 0; i < MAX_WELLS; i++) {
        defaultPositions.push({ x: -10.0, y: -10.0 }); // off-screen
        defaultRadii.push(0.0);
    }

    if (!scene.cache.shader.has(key)) {
        // Build a simplified visual-only version (no framebuffer sampling)
        const visualFrag = `
precision mediump float;

uniform float time;
uniform vec2  resolution;
uniform int   wellCount;
uniform vec2  wellPositions[${MAX_WELLS}];
uniform float wellRadii[${MAX_WELLS}];

void main() {
    vec2 uv = gl_FragCoord.xy / resolution.xy;

    float totalEffect = 0.0;
    vec3 totalColor = vec3(0.0);

    for (int i = 0; i < ${MAX_WELLS}; i++) {
        if (i >= wellCount) break;

        vec2 wellUV = wellPositions[i];
        float wellR = wellRadii[i];

        vec2 delta = uv - wellUV;
        delta.x *= resolution.x / resolution.y;
        float dist = length(delta);

        if (dist < wellR && dist > 0.001) {
            // Ring-like distortion band
            float normDist = dist / wellR;
            // Bright ring at ~60-80% of radius
            float ring = smoothstep(0.4, 0.65, normDist) * smoothstep(0.95, 0.75, normDist);
            // Inner glow
            float inner = smoothstep(0.5, 0.0, normDist) * 0.3;

            float effect = (ring + inner) * 0.15;

            // Swirling distortion bands
            float angle = atan(delta.y, delta.x);
            float swirl = sin(angle * 4.0 + time * 0.5 - normDist * 10.0) * 0.5 + 0.5;
            effect *= 0.5 + swirl * 0.5;

            // Purple/blue gravitational haze colour
            vec3 wellCol = mix(
                vec3(0.2, 0.1, 0.6),  // deep purple
                vec3(0.4, 0.6, 1.0),  // bright blue
                normDist
            );

            totalEffect += effect;
            totalColor += wellCol * effect;
        }
    }

    if (totalEffect < 0.001) discard;

    vec3 finalCol = totalColor / max(totalEffect, 0.001);
    gl_FragColor = vec4(finalCol, totalEffect);
}
`;

        const baseShader = new Phaser.Display.BaseShader(key, visualFrag, VERT, {
            time:      { type: '1f', value: 0.0 },
            wellCount: { type: '1i', value: 0 },
        });
        scene.cache.shader.add(key, baseShader);
    }

    const shader = scene.add.shader(key, GAME.WIDTH / 2, GAME.HEIGHT / 2, GAME.WIDTH, GAME.HEIGHT);
    shader.setScrollFactor(0);
    shader.setDepth(4); // above backgrounds, below game objects at depth 9+
    shader.setBlendMode(Phaser.BlendModes.ADD);

    /**
     * Update well positions and time. Call each frame.
     *
     * @param {Phaser.Cameras.Scene2D.Camera} cam — main camera
     * @param {Array<{x: number, y: number}>} wells — world-space well positions
     */
    function update(cam, wells) {
        if (!shader?.active) return;

        shader.setUniform('time.value', scene.time.now * 0.001);

        const activeWells = wells ? Math.min(wells.length, MAX_WELLS) : 0;
        shader.setUniform('wellCount.value', activeWells);

        // Convert world positions to screen-space UV (0-1)
        const wv = cam.worldView;
        for (let i = 0; i < MAX_WELLS; i++) {
            if (i < activeWells) {
                const screenX = (wells[i].x - wv.x) / wv.width;
                const screenY = (wells[i].y - wv.y) / wv.height;
                shader.setUniform(`wellPositions[${i}].value.x`, screenX);
                shader.setUniform(`wellPositions[${i}].value.y`, 1.0 - screenY); // flip Y for GL
                // Radius in screen-UV space (~400px influence / viewport width)
                shader.setUniform(`wellRadii[${i}].value`, 400 / wv.width);
            } else {
                shader.setUniform(`wellPositions[${i}].value.x`, -10.0);
                shader.setUniform(`wellPositions[${i}].value.y`, -10.0);
                shader.setUniform(`wellRadii[${i}].value`, 0.0);
            }
        }
    }

    function destroy() {
        if (shader?.active) shader.destroy();
    }

    return { shader, update, destroy };
}
