/**
 * ShieldBubbleShader.js — Fresnel rim-lit energy shield shader.
 *
 * Renders a transparent energy dome with bright edges (fresnel-style)
 * and transparent centre. Replaces the Graphics API arc rendering in
 * ShieldSurfManager with a GPU-driven bubble that looks like a force field.
 *
 * The shield follows the player position and is oriented toward
 * the facing angle. Shield HP ratio controls brightness/visibility.
 */

// ── GLSL fragment shader source ─────────────────────────────────────────────
const FRAG = `
precision mediump float;

uniform float time;
uniform vec2  resolution;
uniform float shieldHP;       // 0.0 (broken) to 1.0 (full)
uniform float facing;         // radians — player facing angle
uniform float arcAngle;       // total arc width in radians
uniform float ramActive;      // 1.0 when ram mode is on, 0.0 otherwise
uniform float cooldownActive; // 1.0 when on cooldown, 0.0 otherwise

void main() {
    vec2 uv = gl_FragCoord.xy / resolution.xy;
    vec2 center = vec2(0.5);
    vec2 delta = uv - center;

    // Correct for non-square quads
    delta.x *= resolution.x / resolution.y;

    float dist = length(delta);
    float angle = atan(delta.y, delta.x);

    // Shield circle radius (normalised)
    float radius = 0.42;

    // Discard fragments outside shield radius
    if (dist > radius) discard;

    // Arc masking — only show the forward-facing arc
    float halfArc = arcAngle * 0.5;
    float angleDiff = angle - facing;
    // Normalise to [-PI, PI]
    angleDiff = mod(angleDiff + 3.14159, 6.28318) - 3.14159;
    if (abs(angleDiff) > halfArc) discard;

    // Normalised distance within shield (0 = center, 1 = edge)
    float nd = dist / radius;

    // ── Fresnel rim effect: bright at edges, transparent in center ──
    float fresnel = pow(nd, 3.0); // cubic falloff → most effect at edge
    float rim = smoothstep(0.5, 1.0, nd) * 0.8; // strong rim glow

    // ── Hex pattern for energy field texture ──
    vec2 hexUV = delta * 30.0;
    float hexPattern = abs(sin(hexUV.x * 2.0 + hexUV.y * 1.15 + time * 0.5))
                     * abs(sin(hexUV.x * 1.15 - hexUV.y * 2.0 - time * 0.3));
    hexPattern = smoothstep(0.3, 0.5, hexPattern) * 0.15;

    // ── Energy ripple waves from center outward ──
    float ripple = sin(nd * 20.0 - time * 3.0) * 0.5 + 0.5;
    ripple *= smoothstep(0.3, 0.8, nd) * 0.1;

    // ── Colour based on state ──
    vec3 color;
    float baseAlpha;

    if (ramActive > 0.5) {
        // Ram mode: bright orange-white
        color = mix(vec3(1.0, 0.7, 0.2), vec3(1.0, 1.0, 0.8), fresnel);
        baseAlpha = 0.5 + rim * 0.5;
    } else if (cooldownActive > 0.5) {
        // Cooldown: dim grey
        color = vec3(0.3, 0.3, 0.4);
        baseAlpha = 0.1 + rim * 0.15;
    } else {
        // Normal: cyan energy shield
        vec3 innerCol = vec3(0.1, 0.5, 0.8);
        vec3 rimCol   = vec3(0.3, 0.8, 1.0);
        color = mix(innerCol, rimCol, fresnel);
        baseAlpha = 0.08 + rim * 0.4 + hexPattern + ripple;
    }

    // Shield HP modulates visibility
    baseAlpha *= shieldHP;

    // Pulse animation
    baseAlpha *= 0.85 + 0.15 * sin(time * 2.5);

    // Edge softening at arc boundaries
    float arcEdge = smoothstep(halfArc, halfArc - 0.15, abs(angleDiff));
    baseAlpha *= arcEdge;

    gl_FragColor = vec4(color, baseAlpha);
}
`;

const VERT = `
precision mediump float;
attribute vec2 inPosition;
void main() {
    gl_Position = vec4(inPosition, 0.0, 1.0);
}
`;

/** Size of the shield shader quad in world pixels */
const SHIELD_QUAD_SIZE = 200;

/**
 * Create a shield bubble shader that follows the player.
 *
 * @param {Phaser.Scene} scene
 * @returns {{ shader: Phaser.GameObjects.Shader, update: (px, py, facing, shieldHP, radius, arcAngle, ramActive, cooldown) => void, setVisible: (v: boolean) => void, destroy: () => void }}
 */
export function createShieldBubble(scene) {
    const key = 'shield_bubble';

    if (!scene.cache.shader.has(key)) {
        const baseShader = new Phaser.Display.BaseShader(key, FRAG, VERT, {
            time:           { type: '1f', value: 0.0 },
            shieldHP:       { type: '1f', value: 1.0 },
            facing:         { type: '1f', value: -1.5708 }, // -PI/2 (up)
            arcAngle:       { type: '1f', value: 2.094 },   // ~120 degrees
            ramActive:      { type: '1f', value: 0.0 },
            cooldownActive: { type: '1f', value: 0.0 },
        });
        scene.cache.shader.add(key, baseShader);
    }

    const shader = scene.add.shader(key, 0, 0, SHIELD_QUAD_SIZE, SHIELD_QUAD_SIZE);
    shader.setScrollFactor(1); // world-space, follows player position
    shader.setDepth(11);       // above player (10), below bullets (14)
    shader.setBlendMode(Phaser.BlendModes.ADD);
    shader.setVisible(false);  // hidden until shield surf is acquired

    /**
     * Update shield position, angle, and state each frame.
     *
     * @param {number} px — player world X
     * @param {number} py — player world Y
     * @param {number} facing — facing angle in radians
     * @param {number} shieldHP — 0.0-1.0 normalised shield health
     * @param {number} radius — shield arc radius in pixels
     * @param {number} arcAngle — total arc angle in radians
     * @param {boolean} ramActive — whether ram mode is active
     * @param {boolean} cooldown — whether on cooldown
     */
    function update(px, py, facing, shieldHP, radius, arcAngle, ramActive, cooldown) {
        if (!shader?.active) return;

        // Position the quad centered on the player
        shader.setPosition(px, py);

        // Scale quad to match shield radius (radius * 2 for diameter + padding)
        const quadScale = (radius * 2.5) / SHIELD_QUAD_SIZE;
        shader.setScale(quadScale);

        // Update uniforms
        shader.setUniform('time.value', scene.time.now * 0.001);
        shader.setUniform('shieldHP.value', shieldHP);
        shader.setUniform('facing.value', facing);
        shader.setUniform('arcAngle.value', arcAngle);
        shader.setUniform('ramActive.value', ramActive ? 1.0 : 0.0);
        shader.setUniform('cooldownActive.value', cooldown ? 1.0 : 0.0);
    }

    function setVisible(v) {
        if (shader?.active) shader.setVisible(v);
    }

    function destroy() {
        if (shader?.active) shader.destroy();
    }

    return { shader, update, setVisible, destroy };
}
