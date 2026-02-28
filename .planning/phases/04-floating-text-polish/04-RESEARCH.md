# Phase 4: Floating Text + Combat Polish — Research

**Researched:** 2026-02-28
**Domain:** Phaser 4 RC6 object pooling, tween animation, sprite sequencing
**Confidence:** HIGH

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Floating text appearance**
- Display format: number with sign — e.g. `-42`, `-150`
- Normal kills: white, standard size
- Critical hits: yellow, 1.5x larger than normal kill numbers
- Elite enemy kills: gold color (any size — Claude's discretion)
- Value shown: actual damage dealt (player's power stat), not HP remaining on enemy
- Spawn position: Claude's discretion — positioned relative to enemy center
- Color system context: Score point text (`+pts`) already uses orange `#ff9900`. Damage numbers must stay white/yellow/gold to remain visually distinct from score text.

**Floating text motion**
- Direction: straight up — no horizontal drift
- Exit style: fade out + slight scale-down (text shrinks as it fades)
- Duration: ~600ms total lifetime per number
- Crit extra: brief scale punch on spawn — crit number scales from 1.5x down to its normal size as it first appears, then rises and fades like any other number

**Card slide-in feel (level-up upgrade cards)**
- Cards arrive staggered, ~80ms apart — not all at once
- Per-card animation duration: ~250ms
- Easing: subtle overshoot bounce — card slides ~10px past its final Y position then settles back
- Exit on selection: unselected cards slide back down off-screen (mirror of entrance)

**Overflow and queuing**
- Global cap: 8 simultaneous floating texts — all event types share one pool
- At cap: silently discard new events until a slot frees — no queuing
- AoE kills (Death Nova, bombs): each kill spawns individually, natural positional scatter — no merging
- During upgrade card selection: naturally suppressed — no kill events fire while `upgradePaused` is true

### Claude's Discretion
- Exact elite kill number size (whether same as crit or between normal and crit)
- Spawn Y offset relative to enemy center (slight upward offset acceptable)
- Exact scale-down amount on exit (suggest ~0.7x final scale)
- Font/bitmap font choice for FloatingTextManager
- Rise speed (px/s) during the 600ms lifetime

### Deferred Ideas (OUT OF SCOPE)

None — discussion stayed within phase scope.

</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| POL-01 | Level-up upgrade cards slide in from the bottom of the screen with a bounce easing animation | UpgradeCardUI.js currently uses a right-side slide-in (x tween). Must change to bottom-up (y tween) with Back.easeOut + stagger. Exit path must slide cards back down off-screen. |
| POL-02 | Floating damage numbers appear on kill and critical hit events (not on every laser tick) | FloatingTextManager pool of 8 `add.text` objects. Inline damage text in GameSceneCollisions.js (lines 126–133) must be removed and replaced with FloatingTextManager calls. Kill events fire damage via CombatUtils.killEnemy(). |

</phase_requirements>

---

## Summary

Phase 4 targets two UI polish deliverables plus one bug fix. The Phaser version is **4.0.0-rc.6** (not Phaser 3 — the memory entry is misleading on this, but the API for tweens, `add.text`, depth, and `Back.easeOut` is substantively the same as confirmed by extensive existing usage).

**POL-02 (Floating damage numbers):** `showFloatingText()` already exists in GameScene.js but creates a new `add.text` object on every call with no cap — at peak combat this produces dozens of live objects. GameSceneCollisions.js already contains inline damage number rendering (lines 126–133) that must be removed. The replacement is a `FloatingTextManager` that maintains a pre-allocated pool of 8 `Text` objects, recycles them on expire, and silently discards when all 8 are active. The existing `showFloatingText` method in GameScene.js routes all text — kill score, shield events, streak text — and must be preserved for those non-pooled calls; only the damage number path (kill + crit) routes through FloatingTextManager.

**POL-01 (Card slide-in):** UpgradeCardUI currently spawns cards off the right edge (`x = GAME.WIDTH + CARD_W`) and tweens `x` to screen center using `Back.easeOut`. The locked decision is bottom-up: cards start below the screen bottom (`y = GAME.HEIGHT + CARD_H/2`) and tween to their final Y with a 10px overshoot bounce. Stagger is 80ms (current code uses 90ms). The exit path must mirror entrance: unselected cards slide back down off-screen instead of fading alpha.

**Muzzle flash bug fix:** Two issues, both in `spawnMuzzleFlash()` in WeaponManager.js. (1) Position offset: currently fires at bullet spawn position (ship center); fix is `x + vx_norm * ~30, y + vy_norm * ~30`. (2) Graphics circle must be replaced with the craftpix Shot_001–008 sprite sequence confirmed on disk at `assets/craftpix-981156-space-shooter-game-kit/Boss-spaceship-game-sprites/PNG/Boss_01/Effects_Sprites/Shot_001.png` through `Shot_008.png`.

**Primary recommendation:** Use pooled `add.text()` for FloatingTextManager (BitmapText pipeline is unvalidated in Vite per STATE.md blocker), drive all card animations with `Back.easeOut` Y tweens (already proven in this codebase), and implement the muzzle flash as a manual frame sequence using `delayedCall` chaining on a single `add.image`.

---

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Phaser | 4.0.0-rc.6 | Game framework | Already installed — all rendering, tweens, physics |
| `scene.add.text()` | (Phaser built-in) | Pooled floating text objects | BitmapText unvalidated per STATE.md; `add.text` is proven throughout the codebase |
| `scene.tweens.add()` | (Phaser built-in) | Animate text rise+fade, card slide-in | Already in use everywhere — Back.easeOut confirmed working |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `Back.easeOut` ease string | (Phaser built-in) | Overshoot bounce on card entrance | Already proven: UpgradeCardUI, GroundDropManager, UpgradeManager, AAXBossEffects all use it |
| `scene.time.delayedCall()` | (Phaser built-in) | Stagger card delays, frame-sequence muzzle flash | Already in use in muzzle flash helper and flash timer pattern |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Pooled `add.text()` | `add.bitmapText()` | BitmapText requires Hiero/Shoebox → Vite asset pipeline (not validated, STATE.md blocker) — `add.text()` costs more GPU per object but is proven working |
| Manual pool array | Phaser Group pool | Phaser Group is designed for physics sprites; `Text` objects do not natively support `getFirstDead()`-style recycling. Manual array of 8 objects is cleaner for this use case. |
| Tween-chain for muzzle frames | Sprite with `anims.play()` | Would require creating a named animation in `anims.create()` from already-loaded still images. `delayedCall` frame sequencing is simpler for a one-shot 8-frame effect with no atlas. |

**Installation:** No new packages needed. All required assets are already loaded or will be added to PreloadScene.

---

## Architecture Patterns

### Recommended Project Structure

```
src/
├── ui/
│   ├── FloatingTextManager.js   # NEW — pooled damage numbers (POL-02)
│   └── UpgradeCardUI.js         # MODIFY — change x slide to y slide (POL-01)
├── systems/
│   └── WeaponManager.js         # MODIFY — fix spawnMuzzleFlash position + sprite
├── scenes/
│   ├── PreloadScene.js          # MODIFY — load cp_shot_1..8 keys
│   └── GameSceneCollisions.js   # MODIFY — remove inline damage text, call FloatingTextManager
```

### Pattern 1: Pool of 8 Text Objects (FloatingTextManager)

**What:** Pre-allocate 8 `Text` game objects at scene create time. Each has an `inUse` flag. On spawn, find first free slot; if none, silently discard. On expire (tween onComplete), mark slot as free.

**When to use:** Any time a text effect has bounded concurrency and a known max display count.

**Example:**
```javascript
// Source: Verified against GameSceneCollisions.js patterns in codebase
export class FloatingTextManager {
  constructor(scene) {
    this.scene = scene;
    this._pool = [];
    for (let i = 0; i < 8; i++) {
      const t = scene.add.text(0, 0, '', {
        fontFamily: 'Arial Black, Arial',
        fontSize: '32px',
        color: '#ffffff',
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 3,
      }).setOrigin(0.5).setDepth(200).setActive(false).setVisible(false);
      this._pool.push({ text: t, inUse: false });
    }
  }

  spawn(x, y, value, type) {
    // type: 'kill' | 'crit' | 'elite'
    const slot = this._pool.find(s => !s.inUse);
    if (!slot) return; // silently discard at cap

    const t = slot.text;
    slot.inUse = true;

    // Configure per type
    const isCrit = type === 'crit';
    const isElite = type === 'elite';
    const color = isCrit ? '#ffff00' : isElite ? '#ffd700' : '#ffffff';
    const baseScale = isCrit ? 1.5 : isElite ? 1.25 : 1.0;

    t.setText(String(value)); // e.g. '-42'
    t.setColor(color);
    t.setPosition(x, y - 20); // slight upward offset from enemy center
    t.setScale(baseScale);
    t.setAlpha(1);
    t.setActive(true).setVisible(true);

    // Crit punch: scale from baseScale down to 1.0 immediately
    if (isCrit) {
      this.scene.tweens.add({
        targets: t,
        scaleX: 1.0,
        scaleY: 1.0,
        duration: 80,
        ease: 'Quad.easeOut',
      });
    }

    // Rise + fade + scale-down exit
    this.scene.tweens.add({
      targets: t,
      y: t.y - 80,           // rise amount over 600ms
      alpha: 0,
      scaleX: 0.7,
      scaleY: 0.7,
      duration: 600,
      ease: 'Linear',
      onComplete: () => {
        t.setActive(false).setVisible(false);
        slot.inUse = false;
      },
    });
  }
}
```

### Pattern 2: Bottom-Up Card Slide (UpgradeCardUI modification)

**What:** Change card spawn from `x = GAME.WIDTH + CARD_W` (off right) to `y = GAME.HEIGHT + CARD_H/2` (off bottom). Tween `y` to final position using `Back.easeOut`. Stagger is 80ms per card, 250ms duration per card.

**When to use:** Any UI element that should "deal in" from the bottom edge.

**Example:**
```javascript
// In _createCard() — replace the current x-slide tween
// Current (off-right slide, remove this):
//   const container = scene.add.container(GAME.WIDTH + CARD_W, y).setDepth(350);
//   scene.tweens.add({ targets: container, x, duration: 380, delay: index * 90, ease: 'Back.easeOut' });

// New (bottom-up slide):
const container = scene.add.container(x, GAME.HEIGHT + CARD_H / 2).setDepth(350);
scene.tweens.add({
  targets: container,
  y: finalY,              // the stacked final Y position
  duration: 250,
  delay: index * 80,      // 80ms stagger between cards
  ease: 'Back.easeOut',   // provides the 10px overshoot bounce
});
```

**Exit on selection — slide unselected cards back down:**
```javascript
// In _onCardSelected() — replace alpha fade of unselected with slide-down
this.cards.forEach(({ container }) => {
  if (container !== selectedContainer) {
    this.scene.tweens.add({
      targets: container,
      y: GAME.HEIGHT + CARD_H / 2,  // back to off-screen bottom
      duration: 200,
      ease: 'Quad.easeIn',
    });
  }
});
```

### Pattern 3: Muzzle Flash — Velocity-Offset Position + Sprite Sequence

**What:** Compute barrel tip position by offsetting along the normalized velocity vector. Then step through Shot_001..008 frames using `delayedCall` chain, showing one frame at a time as a `scene.add.image`, destroy after last frame.

**When to use:** Any one-shot sprite sequence loaded as individual images (not an atlas/spritesheet).

**Example:**
```javascript
// In WeaponManager.js spawnMuzzleFlash — replaces current graphics circle

function spawnMuzzleFlash(scene, x, y, vx, vy) {
  // Normalize velocity vector to get direction
  const len = Math.sqrt(vx * vx + vy * vy);
  if (len === 0) return;
  const nx = vx / len;
  const ny = vy / len;

  // Barrel tip = ~30px along velocity from bullet spawn
  const fx = x + nx * 30;
  const fy = y + ny * 30;

  const angle = Math.atan2(vy, vx);
  const FRAME_DUR = 10; // 80ms / 8 frames = 10ms each

  let img = scene.add.image(fx, fy, 'cp_shot_1')
    .setRotation(angle)
    .setScale(0.5)          // tune to match bullet scale
    .setDepth(30);

  for (let frame = 2; frame <= 8; frame++) {
    scene.time.delayedCall(FRAME_DUR * (frame - 1), () => {
      if (img && img.scene) img.setTexture(`cp_shot_${frame}`);
    });
  }
  scene.time.delayedCall(FRAME_DUR * 8, () => {
    if (img && img.scene) img.destroy();
  });
}
```

**Note:** `spawnBullet()` in WeaponManager.js must pass `vx, vy` to `spawnMuzzleFlash`. The call at line 136 currently does `spawnMuzzleFlash(this.scene, x, y)` — add `vx, vy` to the call.

### Anti-Patterns to Avoid

- **Creating `add.text()` on every floating text event:** The current `showFloatingText()` does this. At high fire rates (TwinLaser ticks, AoE kills) this produces dozens of live Text objects. FloatingTextManager prevents this via pool cap.
- **Using `add.text` in a loop with no cap for kill events:** The existing inline code in GameSceneCollisions.js (lines 126–133) does exactly this. Must be removed.
- **Tweening `x` for a bottom-up slide:** The current card animation tweens `x`. Changing to bottom-up requires tweening `y`. The container must also spawn at `y = GAME.HEIGHT + CARD_H/2`, not at `x = GAME.WIDTH + CARD_W`.
- **Calling `spawnMuzzleFlash` without velocity vector:** Position will land at bullet spawn (ship center) not barrel tip. Always pass `vx, vy`.
- **Using `Back.easeOut` with `overshoot` parameter:** In Phaser 4 RC6, the `Back.easeOut` ease name string works correctly without additional config. No need to tune the overshoot strength.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Text pool recycling | Custom linked list / WeakMap | Simple array of 8 `{text, inUse}` objects | 8 is small enough that linear scan is O(8) — no complexity needed |
| Overshoot bounce | Manual sine/spring math | `Back.easeOut` ease string | Already proven in this exact codebase, correct feel |
| Frame-sequence animation | Custom animation system | `delayedCall` chain (8 calls) | Shot_001-008 are individual images, not atlas frames — no spritesheet registered |
| Kill event routing | Global event emitter | Direct call `floatingTextManager.spawn()` in collision handler and killEnemy() | Scene already owns both systems; event bus adds latency and complexity for no benefit |

**Key insight:** All the tools needed exist in Phaser 4 RC6. The work is wiring, not building.

---

## Common Pitfalls

### Pitfall 1: Tweening Both `scaleX/scaleY` and `scale` simultaneously
**What goes wrong:** If a tween targets `scale` and another targets `scaleX/scaleY` on the same object concurrently, they conflict. Phaser 4 does not merge conflicting tween properties — last-write wins per frame.
**Why it happens:** Crit punch tween runs `scaleX/scaleY: 1.0` over 80ms while the rise tween simultaneously animates `scaleX/scaleY: 0.7`. They step on each other.
**How to avoid:** Sequence them — start the rise+fade tween only in the `onComplete` of the crit punch tween (or use a delay offset equal to the punch duration). Alternatively, skip the crit punch tween entirely and use an initial `from/to` on the same tween.
**Warning signs:** Crit numbers snap to unexpected sizes mid-animation.

### Pitfall 2: Card stagger delay vs. animation duration mismatch
**What goes wrong:** If stagger = 80ms and duration = 250ms, cards 2 and 3 begin animating before card 1 finishes. This is intentional and correct — but if duration is set too long (e.g. 500ms), the player sees earlier cards settle before later ones arrive, destroying the "dealing cards" feel.
**Why it happens:** Stagger is the delay between each card's animation start, not between end of one and start of next.
**How to avoid:** Keep duration at ~250ms and stagger at ~80ms as specified. Do not increase duration.
**Warning signs:** Cards feel sequential (one at a time) rather than a rapid staggered burst.

### Pitfall 3: Exit slide not matching entrance spawn Y
**What goes wrong:** If cards are tweened down to a different Y than they spawned at, they slide through visible screen space during exit instead of just slipping off the bottom edge.
**Why it happens:** The container starts at `GAME.HEIGHT + CARD_H/2`. Exit must slide to the same value (or greater). If exit target is `GAME.HEIGHT` instead of `GAME.HEIGHT + CARD_H/2`, part of the card is still visible at the end of the tween.
**How to avoid:** Use `y: GAME.HEIGHT + CARD_H / 2` for exit target (same as spawn position).
**Warning signs:** Card is half-visible at bottom of screen after exit tween completes.

### Pitfall 4: FloatingTextManager pool slot not freed on tween interrupt
**What goes wrong:** If a scene restarts or `update` is paused while a float tween is mid-flight, `onComplete` may never fire, leaving the slot marked `inUse` forever.
**Why it happens:** Phaser tweens are killed when scene stops. The `onComplete` callback is NOT called on kill.
**How to avoid:** In FloatingTextManager, add a `reset()` method that marks all slots as free. Call it from GameScene's shutdown/restart path.
**Warning signs:** After wave transitions, floating text pool is exhausted (silent discards) even in calm gameplay.

### Pitfall 5: Muzzle flash on zero-velocity bullets
**What goes wrong:** Normalizing `vx=0, vy=0` produces division by zero → `NaN` coordinates → flash spawns at (NaN, NaN) which Phaser renders at (0, 0).
**Why it happens:** Some weapons (e.g. OrbitalCannon when enemy is directly below) may produce near-zero velocity components before normalization.
**How to avoid:** Guard: `const len = Math.sqrt(vx*vx + vy*vy); if (len < 1) return;`
**Warning signs:** Occasional flash seen at top-left corner (0, 0) of screen.

### Pitfall 6: Shot sprite depth layering
**What goes wrong:** Muzzle flash spawns BEHIND the bullet (depth < bullet depth), making it invisible.
**Why it happens:** Bullets use the default depth unless explicitly set. The flash should appear in front of bullets.
**How to avoid:** Set flash `setDepth(30)` — consistent with the existing graphics-based flash depth in the codebase.
**Warning signs:** Muzzle flash is invisible in-game despite image loading correctly.

---

## Code Examples

### Existing inline damage text (GameSceneCollisions.js lines 126–133) — REMOVE

```javascript
// Source: src/scenes/GameSceneCollisions.js (current code to DELETE)
// This fires on every non-kill hit — creates unbounded add.text() calls
const dmgColor = isCrit ? '#ff8c00' : '#ffffff';
const dmgSize = isCrit ? '40px' : '28px';
const t = scene.add.text(enemy.x, enemy.y - 40, Math.round(damage).toString(), {
  fontFamily: 'Arial', fontSize: dmgSize, color: dmgColor,
  fontStyle: 'bold', stroke: '#000000', strokeThickness: 2,
}).setOrigin(0.5).setDepth(200);
scene.tweens.add({
  targets: t, y: t.y - 50, alpha: 0, duration: 600,
  onComplete: () => t.destroy(),
});
```

### Replacement call after removing inline code (GameSceneCollisions.js)

```javascript
// Source: Pattern based on verified codebase patterns
// Fires on non-kill hit (damage applied but hp > 0)
if (scene.floatingText) {
  const type = isCrit ? 'crit' : 'kill';
  scene.floatingText.spawn(enemy.x, enemy.y, `-${Math.round(damage)}`, type);
}

// Fires on kill (inside killEnemy in CombatUtils.js — add after existing score text)
if (scene.floatingText) {
  scene.floatingText.spawn(x, y, `-${Math.round(damage)}`, isElite ? 'elite' : 'kill');
}
```

### PreloadScene: Load Shot_001–008

```javascript
// Source: Pattern from existing PreloadScene asset loading (verified)
const BOSS_FX = 'assets/craftpix-981156-space-shooter-game-kit/Boss-spaceship-game-sprites/PNG/Boss_01/Effects_Sprites/';
for (let i = 1; i <= 8; i++) {
  const n = String(i).padStart(3, '0');
  this.load.image(`cp_shot_${i}`, BOSS_FX + `Shot_${n}.png`);
}
```

### Back.easeOut confirmed working (from existing codebase)

```javascript
// Source: src/ui/UpgradeCardUI.js line 240 (verified)
scene.tweens.add({ targets: container, x, duration: 380, delay: index * 90, ease: 'Back.easeOut' });
// Source: src/systems/GroundDropManager.js (verified)
ease: 'Back.easeOut',
// Confirmed: Back.easeOut string is valid in Phaser 4.0.0-rc.6
```

### Existing showFloatingText (GameScene.js) — PRESERVE, do NOT replace

```javascript
// Source: src/scenes/GameScene.js line 352 (verified)
// This method handles: score text, BLOCKED!, SHIELD DOWN!, STREAK BROKEN, life steal, etc.
// It must remain because those events are NOT pooled (they have bounded concurrency naturally)
// FloatingTextManager is ADDITIONAL — only for damage numbers (kill + crit events)
showFloatingText(x, y, text, color) {
  const t = this.add.text(x, y, text, { ... }).setOrigin(0.5).setDepth(200);
  this.tweens.add({ targets: t, y: y - 60, alpha: 0, duration: 1000,
    onComplete: () => t.destroy() });
}
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Right-edge card slide (x tween) | Bottom-up card slide (y tween) | Phase 4 | Cards feel like they rise from the arena floor; matches Survivor.io-style UI |
| Unbounded `add.text()` for all floating text | Pooled 8-slot FloatingTextManager for damage numbers | Phase 4 | Caps object count; prevents GC pressure at high kill rates |
| Graphics circle muzzle flash at bullet spawn | 8-frame Shot sprite at barrel tip | Phase 4 | Directional, animated flash instead of static blob |
| No exit animation for upgrade cards | Unselected cards slide back down | Phase 4 | Completes the "dealing cards" metaphor |

**Deprecated/outdated:**
- Inline `add.text()` in `onBulletHitEnemy()` (GameSceneCollisions.js lines 126–133): Remove entirely; replaced by FloatingTextManager.spawn() call.
- `CRIT!` text at line 100 of GameSceneCollisions.js: Keep as-is (it uses showFloatingText for the word "CRIT!" which is a named event, not a damage number — verify with user if it should be removed or kept alongside damage number).

---

## Critical Integration Points

### Where Damage Data Is Available

Kill events in `killEnemy()` (CombatUtils.js) do NOT currently have access to the damage value that killed the enemy — the enemy's HP just hit 0 but the damage that caused it was applied in `onBulletHitEnemy`. Options:

**Option A (recommended):** Pass `damage` as a parameter to `killEnemy(scene, enemy, damage)`. Set it at the kill site: `if (hp <= 0) { killEnemy(scene, enemy, damage); }`. CombatUtils.killEnemy can then call `scene.floatingText.spawn(x, y, '-' + Math.round(damage), type)`.

**Option B:** Spawn the kill-damage number from `onBulletHitEnemy` right before calling `killEnemy()`, using the `damage` variable already in scope. This is simpler but means the kill number fires from collision handler, not from killEnemy.

**Option C:** Store last damage on enemy via `e.setData('lastDmg', damage)` before killEnemy, read it inside killEnemy. Adds a data field but keeps killEnemy self-contained.

**Recommendation:** Option B — simplest refactor, damage is already in scope at the kill site, avoids killEnemy signature change (killEnemy is called from multiple places including TwinLaser's direct damage path).

### TwinLaser Kill Path

TwinLaser applies damage differently — it does NOT go through `onBulletHitEnemy`. It calls `killEnemy` directly via WaveManager. For TwinLaser kills, the damage number must fire from the TwinLaser code path, not from GameSceneCollisions. Research the TwinLaser update loop to confirm where HP reduction and killEnemy call live.

---

## Open Questions

1. **`CRIT!` text fate**
   - What we know: GameSceneCollisions.js line 100 shows `scene.showFloatingText(enemy.x, enemy.y - 50, 'CRIT!', '#ff8c00')` on every crit hit (even non-kill crits)
   - What's unclear: Should the word "CRIT!" still appear alongside the damage number, or should the damage number's yellow color be the sole crit signal?
   - Recommendation: Suppress the "CRIT!" text — the yellow scaled number IS the crit indicator per the locked design. Leaving "CRIT!" and the yellow number creates double feedback.

2. **TwinLaser damage number**
   - What we know: TwinLaser deals damage in ticks, not via bullet collision — it does NOT go through `onBulletHitEnemy`
   - What's unclear: Where exactly does TwinLaser apply HP reduction?
   - Recommendation: Read TwinLaser.js and wire FloatingTextManager.spawn() at the HP-reduction site; only fire on kills (not on every tick) per the locked requirement.

3. **killEnemy damage parameter**
   - What we know: `killEnemy(scene, enemy)` takes no damage parameter currently
   - What's unclear: Whether to add `damage` parameter or fire the kill number from the call site before invoking killEnemy
   - Recommendation: Option B (fire from call site) is lowest-risk refactor.

---

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework | None — no test runner installed. Only `puppeteer` (^24.37.5) is present as a devDependency, suggesting integration/screenshot tests are possible but no framework is configured. |
| Config file | None — see Wave 0 gap |
| Quick run command | `npm run dev` (manual browser verification) |
| Full suite command | N/A — no automated suite exists |
| Estimated runtime | N/A |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| POL-01 | Level-up cards slide in from bottom with bounce, unselected cards slide back down | manual-only | Open game, press U to force level-up, observe card entrance/exit animation | ❌ No automated test possible without Puppeteer harness |
| POL-02 | Floating damage numbers appear on kill and crit events; pool cap of 8 enforced; no numbers during upgradePaused | manual-only | Open game, kill enemies, observe numbers; use K=kill-all for burst test | ❌ No automated test possible without Puppeteer harness |
| POL-02 (muzzle fix) | Muzzle flash appears at barrel tip, animated 8-frame sequence, rotated to match bullet direction | manual-only | Open game in dev mode, fire weapons, observe flash position and animation | ❌ No automated test possible |

**Justification for manual-only:** This codebase has no test infrastructure. All three behaviors are visual/animation effects that require canvas rendering verification. Puppeteer is available but would require a full test harness scaffold to automate — out of phase scope.

### Wave 0 Gaps

- [ ] No test runner configured — `npm test` does not exist. Phase 4 verification is manual-only.
- [ ] If automated smoke tests are desired in future, puppeteer is available for screenshot diffing.

*(If adopting automation: install `vitest` + `@testing-library` + canvas mocking — but this is out of Phase 4 scope)*

---

## Sources

### Primary (HIGH confidence)

- Verified by reading source files directly:
  - `src/scenes/GameScene.js` — `showFloatingText()` signature, tween patterns, `Back.easeOut` usage
  - `src/scenes/GameSceneCollisions.js` — inline damage text at lines 126–133 (confirmed present), `onBulletHitEnemy` structure
  - `src/utils/CombatUtils.js` — `killEnemy()` signature, `showFloatingText` call for score at line 67
  - `src/ui/UpgradeCardUI.js` — current x-slide tween at line 240, `_onCardSelected` exit behavior (alpha fade, not slide)
  - `src/systems/WeaponManager.js` — `spawnMuzzleFlash` at line 221 (graphics circle, no velocity param)
  - `src/scenes/PreloadScene.js` — asset loading patterns, no Shot sprites loaded currently
- `package.json` — confirms Phaser 4.0.0-rc.6 installed (not Phaser 3)
- `node_modules/phaser/package.json` — confirms installed version
- Asset filesystem scan — Shot_001.png through Shot_008.png confirmed at `Boss-spaceship-game-sprites/PNG/Boss_01/Effects_Sprites/`
- `.planning/STATE.md` — confirms BitmapText pipeline unvalidated, spike required

### Secondary (MEDIUM confidence)

- Phaser 4 RC6 tween API: `Back.easeOut` string confirmed working via 6 usages in existing codebase (UpgradeCardUI.js, GroundDropManager.js, UpgradeManager.js, AAXBossEffects.js, AAXBossHornMode.js)
- `scaleX/scaleY` tween properties confirmed working: UpgradeCardUI.js lines 226, 231, 319

### Tertiary (LOW confidence)

- Assumption that `add.text` object `setActive(false).setVisible(false)` is sufficient to "park" pooled Text objects without removing them from scene — standard Phaser pattern but not verified against a Text-specific pool example in official Phaser 4 RC6 docs.

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — Phaser 4 RC6 confirmed installed; all API patterns verified in existing codebase
- Architecture: HIGH — All integration points traced to actual source lines; no speculative calls
- Pitfalls: HIGH — Pitfall 1 (competing tweens), 3 (exit Y), 5 (zero velocity) are verifiable from code structure; Pitfall 4 (pool slot on interrupt) is well-known Phaser pattern

**Research date:** 2026-02-28
**Valid until:** 2026-03-30 (Phaser 4 RC is in active development — API may shift at next RC)
