# STAR ASSAULT: Phase B - Visual Polish, Effects & Game Feel

## Prerequisites
Phase A must be complete. The game should be running on Phaser 3 (3.86+), in 16:9 landscape mode, with center-lock camera, parallax starfield, open world map, working enemy spawning, and the debug logging system active. phaser3-rex-plugins should already be installed.

Read the full codebase before starting. Understand the current scene structure, entity classes, and how weapons/enemies work. Use the debug logging system to monitor performance impact as effects are added.

Implement each step one at a time. Test after each step. Check FPS via the logging system after adding effects. If any step drops FPS below 45 on desktop, optimise before moving on (reduce particle counts, simplify shaders, add maxParticles caps).

---

## STEP 1: Additive Blending (Free Visual Upgrade)

Set `setBlendMode(Phaser.BlendModes.ADD)` on:
- All player projectiles/bullets
- All particle emitters (to be created in later steps)
- All energy-type pickups (XP gems, power orbs)
- All explosion sprites
- Totem/station glow effects

Do NOT apply additive blend to: the player ship, enemies, solid objects, UI elements, background layers.

Additive blending makes anything luminous against the dark space background. This is free performance-wise and instantly makes the game look more "energy-rich."

---

## STEP 2: Built-in Phaser 3 FX (preFX / postFX)

These are the built-in shader effects available since Phaser 3.60. All WebGL only.

### Player Ship
- `this.player.preFX.addGlow(0x4488ff, 2, 0, false, 0.1, 12)` - subtle blue glow around the ship at all times
- When player takes damage: briefly increase glow to red `0xff0000` and outerStrength to 8, then tween back to normal over 300ms
- When player is invulnerable (after taking damage): add `preFX.addShine(0.5, 0.5, 5)` and remove when invulnerability ends

### Player Weapons/Bullets
- Each weapon type should have a distinct glow colour:
  - Assign a colour per weapon from the 9 weapon pool (e.g., cyan, green, orange, purple, pink, yellow, white, red, blue)
  - Apply `bullet.preFX.addGlow(weaponColor, 3, 0, false, 0.1, 12)` to each bullet on creation
  - This makes weapons visually distinct even at a glance during chaos

### Enemy Bullets
- `bullet.preFX.addGlow(0xff2200, 3, 0, false, 0.1, 10)` - red/orange glow, clearly "danger" colour

### XP Gems and Pickups
- Apply glow with pulsing intensity. Add the glow effect, then create a tween:
```js
const fx = gem.preFX.addGlow(0x00ff88, 2, 0, false, 0.1, 12);
this.tweens.add({
  targets: fx,
  outerStrength: 6,
  yoyo: true,
  repeat: -1,
  duration: 800,
  ease: 'Sine.easeInOut'
});
```

### Camera Effects (Use Sparingly)
- `this.cameras.main.postFX.addVignette(0.5, 0.5, 0.9, 0.3)` - subtle vignette, slightly darkened edges, always on. This focuses attention on the centre where the player is. Adjust the strength (0.3) if it's too strong or weak.
- When player health is low (below 25%): increase vignette strength and add a red tint. Tween it based on health percentage.

### Bloom on Big Explosions
When a boss or large enemy group dies:
- Briefly add bloom to camera: `const bloom = this.cameras.main.postFX.addBloom(0xffffff, 1, 1, 1, 1.2)`
- Remove after 250ms: `this.time.delayedCall(250, () => this.cameras.main.postFX.remove(bloom))`
- This makes big kills feel like they light up the whole screen momentarily

---

## STEP 3: Rexrainbow Shader Plugins

Import and register these from phaser3-rex-plugins. Each one needs to be added to the game config's plugin list or loaded dynamically.

### Shockwave Effect (Boss Deaths & Totem Activation)
- Import: `import ShockwavePipelinePlugin from 'phaser3-rex-plugins/plugins/shockwavepipeline-plugin.js'`
- Register in game config plugins
- On boss death: trigger shockwave centered on boss world position, expanding over 600ms
- On totem activation: trigger shockwave centered on totem position
- Parameters: `{ speed: 800, width: 15, powX: 1, powY: 1 }`

### Outline on Player Ship
- Import: `import OutlinePipelinePlugin from 'phaser3-rex-plugins/plugins/outlinepipeline-plugin.js'`
- Apply 2px white or cyan outline to the player ship
- This keeps the player visually readable even in extreme particle chaos
- Parameters: `{ thickness: 2, outlineColor: 0x44ccff, quality: 0.1 }`

### Drop Shadow on UI Elements
- Import: `import DropShadowPipelinePlugin from 'phaser3-rex-plugins/plugins/dropshadowpipeline-plugin.js'`
- Apply subtle drop shadow to health bar, XP bar, and score text to make UI pop against the space background
- Parameters: `{ distance: 3, angle: 45, shadowColor: 0x000000, alpha: 0.5, blur: 2 }`

### Dissolve Transitions (Scene Changes)
- Import: `import DissolvePipelinePlugin from 'phaser3-rex-plugins/plugins/dissolvepipeline-plugin.js'`
- Use dissolve effect when transitioning between menu and game scene, and on game over
- Tween the progress from 0 to 1 over 800ms

Do NOT use the CRT effect. It doesn't fit the aesthetic.

If any rexrainbow plugin causes import errors or conflicts, skip it and log the issue. The built-in Phaser FX from Step 2 are the priority. Rexrainbow is bonus polish.

---

## STEP 4: Particle Effects

This is where the game goes from "functional" to "feels amazing." Create a reusable particle manager or utility functions that can be called from anywhere.

### 4a. Enemy Death Explosions
Every single enemy death should have a visible particle burst. No exceptions.
- Spawn at enemy's death position in world space
- 8-15 particles, lifespan 300-500ms
- Scale: start 0.3-0.5, end 0
- Speed: min 50, max 200, radial (all directions)
- Blend mode: ADD
- Colour: match the enemy type. If enemies have colour variants, use those colours. If not, use a warm palette: `[0xff4400, 0xff8800, 0xffcc00]`
- Use `emitting: false` and `.explode(count)` for one-shot bursts, not continuous emission
- Destroy/recycle the emitter after particles expire

### 4b. Hit Sparks (Bullet Impact)
When a bullet hits an enemy but doesn't kill it:
- 3-5 tiny particles at impact point
- Very high speed (200-400), very short lifespan (80-120ms)
- White or bright yellow, additive blend
- Scale: start 0.2, end 0
- These should feel like sparks flying off a hull

### 4c. Player Ship Thrust
Continuous particle emitter attached to the player ship:
- Position: offset behind the ship (opposite to facing/movement direction)
- Colour: `[0x4488ff, 0x88ccff, 0xffffff]` (blue to white)
- Lifespan: 200-400ms
- Scale: start 0.3, end 0
- Speed: 30-80 in the direction opposite to movement
- Additive blend
- When moving: frequency 20ms (lots of particles)
- When stationary: frequency 100ms (minimal idle thrust)
- Angle should follow the ship's movement direction

### 4d. XP Gem Collection
When a gem is collected (enters the player's magnet radius and gets sucked in):
- Small implosion effect: 5-8 particles that move TOWARD the player from the gem's position
- Colour: match the gem colour
- Lifespan: 200ms
- This provides satisfying visual feedback for every collection

### 4e. Weapon-Specific Bullet Trails
Each of the 9 weapons should have a particle trail behind its projectiles:
- Attach a particle emitter following each bullet
- 1 particle per 30-50ms, lifespan 100-150ms
- Same colour as the weapon's glow colour (from Step 2)
- Alpha: start 0.6, end 0
- Scale: start at bullet scale * 0.3, end 0
- Additive blend
- IMPORTANT: set maxParticles per emitter (e.g., 8-10) to prevent performance issues when many bullets are on screen. With 9 weapon types firing simultaneously, particle count can explode.

### 4f. Totem/Station Ambient Particles
Active totems should have a gentle ambient particle effect:
- Slow-moving particles drifting upward or orbiting the totem
- Low count (1 particle per 200ms), long lifespan (2000ms)
- Colour matching the totem type
- This makes totems visible and enticing from a distance

### 4g. Boss Warning
Before a boss spawns:
- Red pulsing particle ring expanding from the spawn point
- Serves as both visual warning and "something big is coming" drama
- 3-4 expanding rings over 2 seconds before the boss appears

### Performance Budget
Log total particle count via the debug system. Set alerts at:
- 1000 particles: log a PERF info message
- 2000 particles: log a PERF warning
- 3000 particles: log a PERF error and consider reducing emission rates
Use object pooling for particle emitters where possible. Don't create new emitters every frame.

---

## STEP 5: Screen Shake & Camera Juice

### Screen Shake
Scale shake intensity to the event:
- Player bullet hits enemy: `shake(60, 0.003)` (barely noticeable, just adds crunch)
- Player takes damage: `shake(120, 0.015)` (noticeable, communicates danger)
- Enemy dies: `shake(80, 0.005)` (satisfying pop)
- Multi-kill (3+ enemies in 0.5 seconds): `shake(100, 0.01)`
- Boss takes hit: `shake(100, 0.008)`
- Boss dies: `shake(300, 0.035)` combined with flash and shockwave

### Camera Flash
- Boss death: `flash(200, 255, 255, 255)` (white flash)
- Player levelup: `flash(150, 100, 200, 255)` (blue flash)
- Totem activation: `flash(150, 100, 255, 100)` (green flash)

### Boss Camera Zoom
- Boss spawns: `this.cameras.main.zoomTo(0.85, 1000)` (slow zoom out, reveals more arena)
- Boss dies: `this.cameras.main.zoomTo(1, 500)` (snap back to normal)
- This makes boss fights feel like a distinct phase of gameplay

---

## STEP 6: Hitstop / Freeze Frames

Add a utility method to the game scene:
```js
hitStop(duration = 50) {
  if (this._hitStopping) return; // prevent stacking
  this._hitStopping = true;
  this.physics.pause();
  this.tweens.pauseAll();
  this.time.delayedCall(duration, () => {
    this.physics.resume();
    this.tweens.resumeAll();
    this._hitStopping = false;
  });
}
```

Apply hitstop to:
- Boss kill: 80ms
- Multi-kill (5+ enemies simultaneously): 50ms
- Player takes lethal damage (death): 120ms (dramatic pause before death animation)
- Totem activation: 60ms

Do NOT hitstop on every regular enemy kill. Only on significant moments. Over-use ruins the effect.

---

## STEP 7: Damage Numbers

When damage is dealt to any enemy:
- Create a BitmapText or Text object at the hit position (world space)
- White text for normal damage, yellow and 1.3x scale for critical hits
- Font size proportional to damage: `Math.min(12 + damage * 0.5, 32)`
- Tween: move up (y -= 40) over 600ms, alpha from 1 to 0, with slight random x drift (-10 to +10)
- Destroy the text after tween completes
- Use an object pool for text objects to avoid garbage collection spikes
- When many enemies are hit simultaneously by an AOE weapon, stagger the damage number creation by 30-50ms to prevent them all overlapping

---

## STEP 8: Enemy Knockback

When an enemy takes damage:
- Calculate knockback vector: direction from damage source to enemy
- Apply velocity impulse: `enemy.body.velocity.add(knockbackVector.scale(knockbackForce))`
- knockbackForce scales with damage dealt (e.g., `damage * 0.8`)
- The enemy's normal AI movement should naturally overcome this within 100-200ms
- Heavy/boss enemies should have reduced knockback (multiply force by 0.2)
- Combined with hit sparks, screen shake, and damage numbers, this makes every hit feel impactful

---

## STEP 9: UI Juice

### Kill Counter with Combo System
- Display kill count in top-right corner
- Track time between kills. If kills happen within 1 second of each other, increment combo counter
- Show combo as "x2", "x3", etc. with a scale-bounce tween on each increment
- Combo text colour escalates: white (x2-x4), yellow (x5-x9), orange (x10-x19), red (x20+)
- Reset combo after 1.5 seconds of no kills, with a fade-out tween
- High combos should trigger subtle screen effects (slight bloom increase at x20+)

### XP Bar Animation
- Don't set XP bar width instantly. Tween it smoothly over 200ms with `ease: 'Power2'`
- On level up: flash the bar white, scale-bounce it to 1.1x and back, play a satisfying particle burst from the bar

### Health Bar Feedback
- When taking damage: tween a red "damage ghost" bar that shows the previous health amount, fading over 500ms (like fighting games)
- When health is below 25%: bar pulses red, vignette intensifies (from Step 2)

### Screen-Edge Enemy Indicators
- When enemies are within 1.5x camera viewport but outside visible area, show small red triangular arrows at the screen edge pointing toward them
- Arrows should be semi-transparent, small, and positioned along the nearest edge
- Only show for the closest 5-8 enemies to avoid clutter
- Boss indicator should be larger and a different colour (purple or gold)
- Fade arrows in when enemies enter indicator range, fade out when they enter camera view or die

---

## STEP 10: Final Polish Pass

### Weapon Power-Up Visual Feedback
When the player levels up a weapon:
- Brief glow pulse on the weapon icon in the UI
- The next few shots from that weapon should be visually enhanced (larger glow, more particles) for 2 seconds
- This communicates "your weapon got stronger" without any text

### Death Animation
When the player dies:
- Hitstop 120ms
- Large explosion particle burst (30+ particles, larger than enemy explosions)
- Camera shake 400ms at high intensity
- Slow-motion: `this.time.timeScale = 0.3` for 1 second, then fade to black
- Shockwave from player death position

### Totem Activation Celebration
When a totem successfully activates:
- Hitstop 60ms
- Shockwave from totem
- Camera flash (green or gold depending on reward type)
- Large particle burst in reward colour
- Brief text popup showing what was gained: "WEAPON UPGRADE!" or "SHIELD ACTIVE!"

### Ambient Space Effects
- Occasionally spawn a large, slow-moving, semi-transparent nebula sprite that drifts across the far background layer (behind star layers but visible). Low alpha (0.1-0.2). This breaks up the pure black monotony.
- Distant asteroid/debris sprites floating at the medium parallax layer. Non-interactive, purely visual depth.

---

## FINAL CHECKLIST

After all steps are complete, verify:
1. Game runs at 55+ FPS with 100+ enemies on screen (check game-metrics.json)
2. All 9 weapons have distinct glow colours and bullet trails
3. Every enemy death has a particle explosion
4. Screen shake feels good but never nauseating
5. Vignette is subtle and intensifies at low health
6. Boss encounters have zoom, shockwave, and dramatic feel
7. Damage numbers appear and are readable
8. Kill combo system works and escalates visually
9. Totems glow, have ambient particles, and activate with fanfare
10. Player death has full cinematic treatment
11. No shader plugin errors in console
12. Debug logging captures performance data throughout
13. Total particle count stays under 2500 during normal gameplay (check logs)

Log the verification results. Any issues found should be captured in debug.log with full context for future debugging sessions.
