/**
 * NebulaShader.js — Animated FBM noise nebula background shader.
 *
 * Creates a fullscreen shader game object that renders a slow-moving,
 * colourful gas cloud using fractal Brownian motion noise. Subtle purples,
 * blues, and deep reds at very low opacity (0.10-0.15) for atmospheric
 * depth without distraction.
 *
 * Placed between the far parallax star layer and the mid layer.
 * Uses Phaser's built-in BaseShader with custom GLSL fragment code.
 */

import { GAME } from '../config/constants.js';

// ── GLSL fragment shader source ─────────────────────────────────────────────
const FRAG = `
precision mediump float;

uniform float time;
uniform vec2  resolution;
uniform vec2  cameraScroll;  // camera worldView x,y for parallax offset

// Simple 2D hash → pseudo-random
float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

// Value noise with smooth interpolation
float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f); // smoothstep

    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));

    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

// Fractal Brownian Motion — 4 octaves for good detail/perf balance
float fbm(vec2 p) {
    float value = 0.0;
    float amplitude = 0.5;
    float frequency = 1.0;

    for (int i = 0; i < 4; i++) {
        value += amplitude * noise(p * frequency);
        frequency *= 2.0;
        amplitude *= 0.5;
    }
    return value;
}

void main() {
    vec2 uv = gl_FragCoord.xy / resolution.xy;

    // Parallax-offset UV — nebula drifts slowly relative to camera
    vec2 scroll = cameraScroll * 0.00005;
    vec2 p = uv * 3.0 + scroll;

    // Slow time animation — two layers drifting at different speeds
    float t = time * 0.02;
    float n1 = fbm(p + vec2(t * 0.3, t * 0.2));
    float n2 = fbm(p * 1.5 + vec2(-t * 0.2, t * 0.4) + n1 * 0.5);

    // Domain warping — feed noise back into itself for organic shapes
    float n3 = fbm(p + vec2(n1 * 0.8, n2 * 0.8) + t * 0.1);

    // Colour palette: deep purple, blue, red tones
    vec3 purple = vec3(0.35, 0.1, 0.55);
    vec3 blue   = vec3(0.1, 0.2, 0.5);
    vec3 red    = vec3(0.45, 0.05, 0.15);
    vec3 teal   = vec3(0.05, 0.25, 0.35);

    // Mix colours based on noise layers
    vec3 col = mix(purple, blue, n1);
    col = mix(col, red, n2 * 0.6);
    col = mix(col, teal, n3 * 0.3);

    // Brightness modulation — brighter in dense regions
    float brightness = n3 * 0.8 + 0.2;
    col *= brightness;

    // Very low alpha — atmospheric backdrop, must not overpower star layers
    float alpha = n3 * 0.05 + 0.01; // 0.01 - 0.06 range (was 0.03-0.15, way too high)

    gl_FragColor = vec4(col, alpha);
}
`;

// ── Vertex shader (standard passthrough) ────────────────────────────────────
const VERT = `
precision mediump float;

attribute vec2 inPosition;

void main() {
    gl_Position = vec4(inPosition, 0.0, 1.0);
}
`;

/**
 * Create and return a Phaser Shader game object for the nebula background.
 *
 * @param {Phaser.Scene} scene — the owning scene
 * @returns {{ shader: Phaser.GameObjects.Shader, update: (cam: Phaser.Cameras.Scene2D.Camera) => void }}
 */
export function createNebulaShader(scene) {
    // Register the BaseShader once
    const key = 'nebula_fbm';
    if (!scene.cache.shader.has(key)) {
        const baseShader = new Phaser.Display.BaseShader(key, FRAG, VERT, {
            time:         { type: '1f', value: 0.0 },
            cameraScroll: { type: '2f', value: { x: 0.0, y: 0.0 } },
        });
        scene.cache.shader.add(key, baseShader);
    }

    // Create fullscreen shader game object pinned to viewport
    const shader = scene.add.shader(key, GAME.WIDTH / 2, GAME.HEIGHT / 2, GAME.WIDTH, GAME.HEIGHT);
    shader.setScrollFactor(0);
    shader.setDepth(-5); // behind far parallax (-4)
    shader.setBlendMode(Phaser.BlendModes.ADD); // glow composite over black bg

    /**
     * Call each frame to feed camera position and time into the shader.
     * @param {Phaser.Cameras.Scene2D.Camera} cam
     */
    function update(cam) {
        shader.setUniform('time.value', scene.time.now * 0.001);
        shader.setUniform('cameraScroll.value.x', cam.scrollX);
        shader.setUniform('cameraScroll.value.y', cam.scrollY);
    }

    return { shader, update };
}
