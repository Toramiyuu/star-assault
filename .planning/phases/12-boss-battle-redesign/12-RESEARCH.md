# Phase 12: Boss Battle Redesign - Research

**Researched:** 2026-03-04
**Domain:** Phaser 4 boss fight architecture — phase-gated HP floors, orbital minion systems, JRPG-style dialogue overlays, choreographed attack rhythm cycles
**Confidence:** HIGH

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Orbital Minion Mechanics**
- Threat type: Orbitals fire at the player while circling — threat comes from their spray patterns the player must dodge. Auto-aim handles targeting; player skill is movement.
- Damage gate: Claude's discretion (either zero damage or heavily reduced) — whichever makes the orbital destruction moment feel most dramatic visually.
- After destruction: Boss stays fully exposed for the remainder of that fight phase — orbitals appear once per phase, not recurring waves.
- Count: 4 orbitals per boss where orbitals are used — but NOT every boss is required to have orbitals.
- Design rule — no overlap: Each boss's orbital mechanic must be visually and behaviorally unique. No shared orbital system. Examples: one boss could use mini-ship drones; another could use static satellite turrets the player needs to maneuver around; another could use something completely different. The designer (Claude) has full creative latitude here.
- Orbital movement: Unique per boss — fixed ring, dynamic, or positional — whatever fits that boss's personality.

**Boss Personality Arc — Military Escalation**
- Boss 1 (wave 4) — Interceptor: Fast and aggressive. Primary movement is strafing runs — boss dashes across the screen in attack passes. Player dodges the sweep path. Classic fast interceptor feel.
- Boss 2 (wave 8) — Gunship: Heavy and pattern-based. Combines slow devastating charge-up attacks AND multi-projectile barrages — both approaches. Feels like a capital ship with many guns.
- Boss 3 (wave 12, Alex) — Dreadnought: Scale and presence — takes up more screen than earlier bosses, multiple simultaneous attack zones active at once. Surviving is about finding the safe corridor. Builds on existing Phase 7 work (8-second rhythm cycle, Dark Souls transformation at 25% HP, Horn Beam attack). Phase 12 adds dreadnought-scale additional mechanics on top.

**Attack Telegraphing**
- Tell timing: Claude's discretion, scaled by boss — Boss 1 generous (longer reaction window), Boss 3 tighter. All must be survivable with good reads.
- Tell form: BOTH visual charge-up on the boss (glow/flash) AND danger zone indicators on screen (lines or highlighted areas showing where attack will land). Double telegraph for mobile readability.
- Pattern type: Mostly fixed rhythm — same attack sequence each fight. Players who replay learn the pattern and can anticipate. Satisfying mastery. (Alex already uses the 8-second rhythm cycle from Phase 7 — same philosophy for bosses 1 and 2.)

**Phase-Gated HP Floors (Anti-Skip)**
- Bosses cannot be killed before completing each fight phase — HP floors prevent early transitions even with maxed damage loadouts.
- Rule of thumb: boss should take no more than 20-30% HP damage per phase before the floor triggers and the transition fires.
- This ensures choreography is experienced regardless of player build strength.

**Phase Transition Cutscenes — ALL THREE BOSSES**
- Gameplay: Completely paused — freeze frame, enemies stop, player cannot move or shoot. Full break from combat.
- HP bar: Refills to 100% of the new phase's pool during the cutscene.
- Dialogue system: Portrait + dialogue box — boss avatar/portrait on one side, dialogue text alongside. Classic JRPG / Hades style. Tap anywhere to dismiss.
- Tone: Boss taunts the player (e.g., "Oh, you thought that was it? Now you're just tickling me."). Each boss has unique personality-appropriate lines.
- Infrastructure requirement: The dialogue/portrait system must be built as a reusable scene-overlay component — not hard-coded per boss. Future phases will add story intro, mid-game narrative beats, and an epilogue. The system needs to support: character portrait + name label + dialogue text + tap-to-dismiss, called from anywhere (boss transitions, wave start events, story triggers).

### Claude's Discretion
- Exact damage gate percentage (zero vs heavily reduced) during orbital phase — whichever creates more dramatic orbital destruction moment
- Telegraph timing values (ms) per boss — scale generously for boss 1, tight for boss 3
- Specific attack move names and patterns for bosses 1 and 2 (boss 3 patterns already exist from Phase 7)
- Which boss (if any) skips orbitals — not required for all three

### Deferred Ideas (OUT OF SCOPE)
- Story intro / narrative layers / epilogue — mentioned as future phases once gameplay is done. The dialogue system built in Phase 12 will support this, but the actual story content is out of scope.
- Additional boss types or new boss waves — this phase redesigns existing three only.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| BOSS-01 | Wave 4 boss has at least 2 distinct attack phases and an orbital minion phase — defeating the orbitals is required before the boss takes full damage | AreaBoss class architecture supports multiple phases via `_phase` field; `_hpFloor` mechanism already gates HP per phase; new orbital group spawning system needed as parallel physics group |
| BOSS-02 | Wave 8 boss has at least 3 distinct attack phases with escalating patterns; a skilled player can survive without taking damage if they read the tells | Boss_02 already has 3 phases (Laser Grid / Missile Salvo / Bombardment Dive); needs telegraph overlays (danger zone lines) added to each attack; timing windows need calibration for skilled play |
| BOSS-03 | Wave 12 (Alex Final Boss) has a transformation sequence at 25% HP, a second form with new attack patterns, and orbital minions in both forms | triggerHornModeTransition() already implements the Dark Souls 25% transformation; orbital minion system needs to be added to both Phase 1 and Horn Mode phases |
| (implicit) | A first-time player cannot skip any fight by stacking a single upgrade — choreography requires active dodging regardless of loadout | Phase-gated HP floors (`_hpFloor`, `_floorOverflow`) already exist in AreaBoss; need cutscene pause (`cutsceneActive = true`) to halt gameplay during transitions |
</phase_requirements>

---

## Summary

Phase 12 redesigns the three existing area bosses (wave 4 `boss_01`, wave 8 `boss_02`, wave 12 `boss_aax`) from damage races into choreographed skill challenges. The codebase has significant infrastructure already in place: `AreaBoss` in `src/entities/Boss.js` has a multi-phase system with HP floors, `AAXBoss` has a complete rhythm-cycle attack sequencer, a Dark Souls transformation at 25% HP, and the `cutsceneActive` flag that halts gameplay during transitions. Phase 12 builds on all of this rather than rebuilding it.

The largest new system is the reusable `DialogueOverlay` component — a portrait + dialogue box in JRPG/Hades style that can be called from anywhere (boss transitions, wave events, future story triggers). This must be built as a standalone overlay, not embedded in boss classes. The second major system is the orbital minion mechanic: each boss gets a unique orbital type (visually and behaviorally distinct), with a damage-gate that blocks boss HP until the orbitals are destroyed. The existing `_hpFloor` pattern in `AreaBoss` is the exact right hook for this — the floor lifts when orbitals die rather than from overflow damage.

The third major concern is attack telegraph UX. Currently bosses lack danger-zone indicators — Phase 12 adds visible floor/screen markers (Phaser Graphics rectangles/arcs) drawn 400-800ms before each attack resolves. The mobile game's 1080x1920 portrait canvas means indicators must be large and obvious. Alex (boss_aax) already has the rhythm cycle from Phase 7; bosses 1 and 2 need equivalent fixed-sequence attack cycles built to the same pattern.

**Primary recommendation:** Build the `DialogueOverlay` system first (Wave 0 foundation), then implement each boss as a sequential plan — Boss 1 Interceptor (simplest), Boss 2 Gunship, Boss 3 Alex extensions. Orbitals should be plain Phaser physics images in a dedicated group, not part of the enemy pool, so they don't trigger wave-clear conditions.

---

## Standard Stack

### Core (already in project — no new installs)

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Phaser | ^4.0.0-rc.6 | Game engine — tweens, physics groups, Graphics API, scene events | Already in use; all boss and UI systems built on Phaser |
| Vite | ^7.3.1 | Build tool — ES modules, HMR | Already in use |

### No new dependencies needed

All systems can be built with:
- `scene.add.graphics()` — danger zone overlays, telegraph lines
- `scene.physics.add.group()` — orbital minion groups
- `scene.tweens.add()` — orbital movement, dialogue slide-in
- `scene.add.image()` / `scene.add.text()` — portrait + dialogue box
- `scene.time.addEvent()` — rhythm cycle timers
- `scene.input.on('pointerdown')` — tap-to-dismiss dialogue

**Installation:** None required.

---

## Architecture Patterns

### Recommended File Structure

```
src/entities/
├── Boss.js                   # AreaBoss (boss_01, boss_02) — MODIFY
├── Boss01Interceptor.js      # Boss 1 specific attack/orbital logic — NEW
├── Boss02Gunship.js          # Boss 2 specific attack/orbital logic — NEW
├── AAXBoss.js                # Alex final boss — MODIFY (add orbitals)
├── AAXBossAttacks.js         # Rhythm cycle attacks — MODIFY (add dreadnought attacks)
├── AAXBossHornMode.js        # Horn mode transition — MODIFY (add orbital hooks)
├── AAXBossEffects.js         # Visual effects — MODIFY (add danger zone system)
src/ui/
├── DialogueOverlay.js        # NEW — reusable portrait + dialogue box system
```

**Rationale for Boss01Interceptor.js / Boss02Gunship.js:** The current `Boss.js` contains both boss implementations in one file via type-switching (`this.type === 'boss_01'`). Phase 12 significantly expands both bosses' attack logic. Splitting into separate modules keeps each file under 400 lines and prevents merge conflicts between plans.

**Alternative:** Keep both in Boss.js. This is acceptable if the planner prefers fewer files — the type-switch pattern is already established. Research does not mandate the split; it documents the tradeoff.

### Pattern 1: Rhythm Cycle Timer (established in AAXBossAttacks.js)

**What:** A single accumulating `_rhythmTimer` drives all attacks via millisecond-window checks with one-shot boolean flags. The cycle resets at the end.
**When to use:** Boss 1 and Boss 2 need the same pattern.
**Example:**
```javascript
// Source: src/entities/AAXBossAttacks.js (Phase 7 established pattern)
export function updateAttackCycleP1(boss, delta) {
  boss._rhythmTimer = (boss._rhythmTimer || 0) + delta;
  const t = boss._rhythmTimer;

  if (t < 2500) {
    if (!boss._laserFired) {
      boss._laserFired = true;
      fireLasers(boss);
    }
  } else if (t < 3000) {
    boss._laserFired = false;
  }
  // ... more windows ...
  else {
    // reset
    boss._rhythmTimer = 0;
    boss._laserFired = false;
  }
}
```

**Apply to Boss 1:** 6-second cycle (shorter than Alex's 8s — faster interceptor feel).
**Apply to Boss 2:** 9-second cycle (heavier, capital-ship pacing).

### Pattern 2: HP Floor Phase Gate (established in Boss.js)

**What:** `_hpFloor` prevents HP from dropping below a threshold until a condition is met.
**When to use:** All three bosses need this for anti-skip choreography.
**Current behavior:** `_floorOverflow` tracks damage absorbed; floor lifts after `_hpFloorOverflowNeeded` damage. Phase 12 changes the lift condition: for orbital phases, the floor lifts when orbitals are all destroyed, not from overflow.
**Example:**
```javascript
// Source: src/entities/Boss.js (existing)
takeDamage(amount) {
  if (this._atHpFloor) {
    this._floorOverflow = (this._floorOverflow || 0) + amount;
    if (this._floorOverflow >= this._hpFloorOverflowNeeded) {
      this._atHpFloor = false;
      this._hpFloor = 0;
    }
    return; // damage blocked while at floor
  }
  const newHP = Math.max(this._hpFloor, this.hp - amount);
  if (newHP <= this._hpFloor && this._hpFloor > 0) {
    this._atHpFloor = true;
    this._floorOverflow = 0;
  }
  this.hp = newHP;
}
```

**Phase 12 adaptation:** Add `_orbitalsActive` flag. When orbitals spawn, set `_atHpFloor = true` and `_hpFloor` = current HP. When last orbital dies, call `this._liftOrbitalFloor()` which sets `_atHpFloor = false` and `_hpFloor = 0`.

### Pattern 3: Cutscene Pause (established in AAXBossHornMode.js)

**What:** `boss.cutsceneActive = true` and `scene.cutscenePlaying = true` halt all gameplay: boss doesn't update, player can't move/shoot.
**When to use:** Every phase transition for all three bosses.
**Example:**
```javascript
// Source: src/entities/AAXBossHornMode.js (existing)
export function triggerHornModeTransition(boss) {
  boss.cutsceneActive = true;
  boss.scene.cutscenePlaying = true;
  // clear bullets
  boss.scene.enemyBullets.getChildren().forEach((b) => {
    b.setActive(false).setVisible(false);
    if (b.body) b.body.enable = false;
  });
  // ... visual sequence ...
  // when done:
  boss.cutsceneActive = false;
  boss.scene.cutscenePlaying = false;
}
```

**Phase 12 adaptation:** DialogueOverlay shows AFTER the flash/shake sequence. Cutscene stays active until the player taps to dismiss the dialogue. HP refills to new phase max during this window.

### Pattern 4: DialogueOverlay (NEW — reusable)

**What:** A Phaser scene-layer overlay showing boss portrait + name + dialogue text with tap-to-dismiss.
**Architecture:**
```javascript
// src/ui/DialogueOverlay.js
export class DialogueOverlay {
  // constructor(scene)
  // show({ portrait, name, lines, onDismiss })
  //   - Creates backdrop rectangle at depth 300
  //   - Portrait: scene.add.image() (boss avatar texture key)
  //   - Name label: scene.add.text()
  //   - Line text: scene.add.text(), wraps at ~700px
  //   - Tap anywhere: scene.input.once('pointerdown', dismiss)
  //   - Slide up from bottom: tweens.add({ y, duration: 300, ease: 'Back.easeOut' })
  // dismiss()
  //   - Destroys overlay objects
  //   - Calls onDismiss callback
  //   - Removes input listener
  // isVisible()
}
```

**Why standalone:** AAXBoss already has its cutscene inline (`_continueHornModeTransition` in AAXBossHornMode.js). Future phases need this for story beats — extracting to `DialogueOverlay.js` makes it callable from WaveManager, boss transitions, and MenuScene without coupling.

### Pattern 5: Orbital Minion Group

**What:** Physics group of 4 mini-sprites orbiting the boss, each with independent fire timers.
**Critically NOT wired into `scene.enemies`:** Orbitals must not count toward wave-clear enemy count. Use a separate `scene.orbitalGroup` group.
**Example structure:**
```javascript
// Inside AreaBoss or Boss-specific module
_spawnOrbitals(count) {
  this._orbitals = [];
  this._orbitalGroup = this.scene.physics.add.group();
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const sprite = this.scene.physics.add.image(
      this.sprite.x + Math.cos(angle) * ORBIT_RADIUS,
      this.sprite.y + Math.sin(angle) * ORBIT_RADIUS,
      'orbital_texture_key'
    );
    sprite.setDepth(9);
    sprite.body.setSize(sprite.width * 0.7, sprite.height * 0.7);
    this._orbitals.push({ sprite, angle, hp: ORBITAL_HP, dead: false });
    this._orbitalGroup.add(sprite);
  }
  // Wire player bullets → orbitals
  this.scene.physics.add.overlap(
    this.scene.playerBullets,
    this._orbitalGroup,
    (bullet, orbSprite) => this._onOrbitalHit(bullet, orbSprite),
    null, this
  );
  // Wire weapon bullets → orbitals
  if (this.scene.weaponManager?.weaponBullets) {
    this.scene.physics.add.overlap(
      this.scene.weaponManager.weaponBullets,
      this._orbitalGroup,
      (bullet, orbSprite) => this._onOrbitalHit(bullet, orbSprite),
      null, this
    );
  }
  // Activate HP floor
  this._atHpFloor = true;
  this._hpFloor = this.hp; // current HP becomes the floor
}

_onOrbitalHit(bullet, orbSprite) {
  if (!bullet.active) return;
  const orb = this._orbitals.find(o => o.sprite === orbSprite);
  if (!orb || orb.dead) return;
  const dmg = bullet.getData('damage') || 10;
  orb.hp -= dmg;
  bullet.setActive(false).setVisible(false);
  if (bullet.body) bullet.body.enable = false;
  if (orb.hp <= 0) this._destroyOrbital(orb);
}

_destroyOrbital(orb) {
  orb.dead = true;
  this.scene.explosions?.play?.(orb.sprite.x, orb.sprite.y, 'cp_enem_expl', 8, 0.15);
  orb.sprite.destroy();
  const alive = this._orbitals.filter(o => !o.dead);
  if (alive.length === 0) {
    this._liftOrbitalFloor();
  }
}

_liftOrbitalFloor() {
  this._atHpFloor = false;
  this._hpFloor = 0;
  this._orbitalsActive = false;
  // Visual fanfare — flash + text
  this.scene.cameras.main.flash(200, 255, 255, 0);
  this.scene.showFloatingText?.(GAME.WIDTH / 2, 600, 'SHIELDS DOWN!', '#ffcc00');
}
```

### Pattern 6: Danger Zone Telegraph Overlay

**What:** Phaser Graphics object drawing warning indicators before attacks resolve.
**Implementation:** Draw in `update()` when attack is in telegraph window; destroy when attack fires.
**Example (horizontal sweep warning):**
```javascript
// Draw a red translucent horizontal band where the sweep attack will cross
_drawSweepTelegraph(y, height) {
  if (!this._telegraphGfx) {
    this._telegraphGfx = this.scene.add.graphics().setDepth(8);
  }
  this._telegraphGfx.clear();
  this._telegraphGfx.fillStyle(0xff2200, 0.25);
  this._telegraphGfx.fillRect(0, y - height / 2, GAME.WIDTH, height);
  // Bright edge lines
  this._telegraphGfx.lineStyle(2, 0xff4400, 0.7);
  this._telegraphGfx.lineBetween(0, y - height / 2, GAME.WIDTH, y - height / 2);
  this._telegraphGfx.lineBetween(0, y + height / 2, GAME.WIDTH, y + height / 2);
}

_clearTelegraph() {
  this._telegraphGfx?.clear();
}
```

**Types needed:**
- Horizontal band (sweep/strafe passes) — Boss 1 Interceptor
- Vertical columns (laser grid shots) — Boss 2 Gunship
- Circle/ring (bombardment/AoE radius) — Boss 2 Gunship Phase 3
- Fan arc (bullet spreads) — all bosses

### Anti-Patterns to Avoid

- **Wiring orbitals into `scene.enemies`:** The wave-clear check iterates `scene.enemies`. Orbitals in this group would be counted as regular enemies, blocking wave clear when orbitals die. Use a separate `scene.orbitalGroup`.
- **Inline dialogue per-boss:** Hard-coding dialogue UI in boss transition functions means the system can't be reused for future story beats. Always route through `DialogueOverlay`.
- **HP floor via overflow counter for orbitals:** The existing `_hpFloorOverflowNeeded` approach means players can grind through the floor with sustained fire. For orbital gates, the floor must lift ONLY when all orbitals die — override the condition check.
- **Forgetting to clear enemy bullets on cutscene start:** `AAXBossHornMode.js` already does this. Boss 1 and 2 transitions must clear `scene.enemyBullets` identically or players die during the cutscene.
- **Cutscene active during dialogue tap:** `scene.cutscenePlaying = true` must remain set until `onDismiss` fires. If it clears on the visual sequence end (before dialogue dismiss), the player can shoot during dialogue.
- **Scale issues on mobile:** Game canvas is 1080x1920. All Phaser `add.text()` calls need `scrollFactor(0)` for HUD elements. Telegraph Graphics also need `setScrollFactor(0)`.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Smooth orbital circular movement | Manual trig in update() each frame | `scene.tweens.add({ angle: 360, repeat: -1, onUpdate })` or update angle+cos/sin in existing update loop | Tween-driven rotation handles easing automatically; manual per-frame trig with delta accumulation is fine but established pattern exists |
| Boss HP bar with phase segments | New HP bar system | Existing `scene.hud.showBossHP(hp, maxHP, phases)` with phase count | Already segments the bar — just pass correct phase count |
| Input blocking during cutscene | Custom input filter | `scene.cutscenePlaying = true` — already checked in GameScene update path | Check reveals `upgradePaused` and `cutscenePlaying` already gate the game logic loop |
| Portrait image assets | Generate or import new art | Reuse existing boss sprite textures (`boss01_flight_0`, `boss02_flight_0`, `boss-aax` frame 3) as portrait images in the dialogue overlay | Assets are already loaded; use what's there |
| Bullet pool management for orbitals | New bullet pool | Orbitals fire using existing `scene.enemyBullets.get()` pool exactly like regular enemies | Pool is pre-sized at 80; orbital count (4) and fire rate is modest |

**Key insight:** The project has mature infrastructure. The risk is re-implementing what already exists — always grep Boss.js, AAXBoss.js, and HUD.js before building a new system.

---

## Common Pitfalls

### Pitfall 1: Orbital Group Triggering Wave-Clear Condition

**What goes wrong:** Orbitals added to `scene.enemies` die → wave manager sees 0 enemies → triggers next wave before boss is dead.
**Why it happens:** `WaveManager` likely checks `scene.enemies.countActive()` for wave-clear; orbitals would count.
**How to avoid:** Always spawn orbitals into a dedicated `scene.orbitalGroup` (a separate physics group). Wire bullet overlaps explicitly to this group.
**Warning signs:** Wave transitions firing mid-boss fight.

### Pitfall 2: HP Floor Doesn't Reset for New Phase

**What goes wrong:** Boss enters phase 2 with orbital gate, floor clears when orbitals die. Player brings boss to next phase threshold — but `_atHpFloor` is `false` from previous lift, so boss dies immediately without triggering next phase transition.
**Why it happens:** `_hpFloor` and `_atHpFloor` are lifted permanently by the orbital-clear. Each new phase gate must re-set them.
**How to avoid:** In `_checkPhaseTransition()`, each phase transition must explicitly set the next floor: `this._hpFloor = nextFloorHP; this._atHpFloor = false; this._floorOverflow = 0;` — the floor activates again when boss hits the new threshold.

### Pitfall 3: Dialogue Input Listener Persisting After Dismiss

**What goes wrong:** Player dismisses dialogue, game resumes, then a tap registers again and opens nothing (or worse, fires a stale `onDismiss` callback).
**Why it happens:** `scene.input.on('pointerdown', handler)` persists until explicitly removed. Using `scene.input.once('pointerdown')` per show call avoids this.
**How to avoid:** Use `scene.input.once('pointerdown', dismiss)` — fires exactly once, auto-removes. In `dismiss()`, also call `scene.input.off('pointerdown', dismiss)` as a safety guard.

### Pitfall 4: cutscenePlaying Flag Not Cleared on Boss Death During Cutscene

**What goes wrong:** If the boss somehow dies (edge case: script or dev mode) while a cutscene is playing, `scene.cutscenePlaying` stays `true`, locking the game.
**Why it happens:** Death path (`_die()`) doesn't check cutscene state.
**How to avoid:** In every boss `_die()` / `defeat()` path, always clear `this.cutsceneActive = false; this.scene.cutscenePlaying = false;` before proceeding.

### Pitfall 5: Telegraph Graphics Not Cleaned Up on Boss Death

**What goes wrong:** Boss dies while telegraph overlay is visible — `_telegraphGfx` persists on screen.
**Why it happens:** Death path only destroys the boss sprite; loose graphics objects remain.
**How to avoid:** Track all persistent Graphics objects in an array (`this._looseGfx = []`). In `_die()`, call `this._looseGfx.forEach(g => g?.destroy())`.

### Pitfall 6: Orbital Fire Timers Still Running After Boss Death

**What goes wrong:** Orbital fire events (`scene.time.delayedCall` or `scene.time.addEvent`) scheduled before boss death continue to fire, spawning bullets into a boss-free arena.
**Why it happens:** `scene.time` events are not automatically cancelled when a sprite is destroyed.
**How to avoid:** Store all orbital fire timers in `this._orbitalTimers = []`. In `_destroyOrbital()` and `_die()`, call `this._orbitalTimers.forEach(t => t?.destroy())`.

### Pitfall 7: Boss 1 / 2 Phase Transitions Lacking `cutsceneActive` Guard

**What goes wrong:** Phase transition fires `_checkPhaseTransition()` mid-attack-cycle; boss tries to fire while cutscene plays.
**Why it happens:** `_updateBoss01()` doesn't check `this.cutsceneActive` before scheduling attacks.
**How to avoid:** Add `if (this.cutsceneActive) return;` at the top of both `_updateBoss01()` and `_updateBoss02()` — matching the guard in `AAXBoss.update()`.

---

## Code Examples

### DialogueOverlay — minimal verified structure

```javascript
// src/ui/DialogueOverlay.js
// Source: derived from AAXBossEffects.js announcePhase() + PauseMenu.js overlay patterns
import { GAME } from '../config/constants.js';

export class DialogueOverlay {
  constructor(scene) {
    this.scene = scene;
    this._objects = [];
    this._visible = false;
    this._dismissHandler = null;
  }

  show({ portrait, name, lines, onDismiss }) {
    if (this._visible) this.dismiss();
    this._visible = true;

    const BOX_H = 340;
    const BOX_Y = GAME.HEIGHT - BOX_H - 40;
    const BOX_W = GAME.WIDTH - 80;
    const BOX_X = 40;
    const DEPTH = 300;

    // Backdrop
    const bg = this.scene.add.rectangle(
      GAME.WIDTH / 2, BOX_Y + BOX_H / 2, BOX_W, BOX_H, 0x000022, 0.88
    ).setDepth(DEPTH).setScrollFactor(0).setStrokeStyle(2, 0x4444ff);
    this._objects.push(bg);

    // Portrait image (uses existing loaded texture)
    const portraitImg = this.scene.add.image(BOX_X + 90, BOX_Y + BOX_H / 2, portrait)
      .setDisplaySize(160, 160).setDepth(DEPTH + 1).setScrollFactor(0);
    this._objects.push(portraitImg);

    // Name label
    const nameText = this.scene.add.text(BOX_X + 200, BOX_Y + 30, name, {
      fontFamily: 'Arial Black, Arial', fontSize: '28px', color: '#ffcc00',
      stroke: '#000', strokeThickness: 4,
    }).setDepth(DEPTH + 1).setScrollFactor(0);
    this._objects.push(nameText);

    // Dialogue lines
    const dialogText = this.scene.add.text(BOX_X + 200, BOX_Y + 80, lines.join('\n'), {
      fontFamily: 'Arial', fontSize: '26px', color: '#ffffff',
      stroke: '#000', strokeThickness: 2, wordWrap: { width: BOX_W - 240 },
    }).setDepth(DEPTH + 1).setScrollFactor(0);
    this._objects.push(dialogText);

    // Tap-to-dismiss hint
    const hint = this.scene.add.text(BOX_X + BOX_W - 10, BOX_Y + BOX_H - 20, 'TAP TO CONTINUE', {
      fontFamily: 'Arial', fontSize: '20px', color: '#888888',
    }).setOrigin(1, 1).setDepth(DEPTH + 1).setScrollFactor(0);
    this._objects.push(hint);

    // Slide up from bottom
    const startY = BOX_Y + 80;
    this._objects.forEach(o => o.y += 80);
    this.scene.tweens.add({
      targets: this._objects, y: `-=80`, duration: 300, ease: 'Back.easeOut',
    });

    // Tap-to-dismiss (once, auto-removes)
    this._dismissHandler = () => this.dismiss(onDismiss);
    this.scene.time.delayedCall(500, () => {
      // 500ms grace period before accepting tap
      if (this._visible) {
        this.scene.input.once('pointerdown', this._dismissHandler);
      }
    });
  }

  dismiss(onDismiss) {
    if (!this._visible) return;
    this._visible = false;
    this.scene.input.off('pointerdown', this._dismissHandler);
    this._objects.forEach(o => o?.destroy());
    this._objects = [];
    if (onDismiss) onDismiss();
  }

  isVisible() { return this._visible; }
}
```

### Phase Transition with Cutscene Pause + HP Refill

```javascript
// Pattern for AreaBoss (Boss 1 / Boss 2) phase transitions
// Source: derived from AAXBossHornMode.js triggerHornModeTransition()
_triggerPhaseTransition(newPhase, newPhaseMaxHP, dialogueConfig) {
  if (this.cutsceneActive) return;
  this.cutsceneActive = true;
  this.scene.cutscenePlaying = true;

  // Clear all enemy bullets
  this.scene.enemyBullets.getChildren().forEach(b => {
    b.setActive(false).setVisible(false);
    if (b.body) b.body.enable = false;
  });

  // Visual flash
  const flash = this.scene.add.rectangle(
    GAME.WIDTH / 2, GAME.HEIGHT / 2, GAME.WIDTH, GAME.HEIGHT, 0xffffff, 0.7
  ).setDepth(200).setScrollFactor(0);
  this.scene.tweens.add({
    targets: flash, alpha: 0, duration: 400,
    onComplete: () => flash.destroy(),
  });
  this.scene.cameras.main.shake(400, 0.015);

  // Show dialogue after flash settles
  this.scene.time.delayedCall(600, () => {
    this.scene.dialogueOverlay?.show({
      portrait: dialogueConfig.portrait,
      name: dialogueConfig.name,
      lines: dialogueConfig.lines,
      onDismiss: () => {
        // HP refill to new phase pool
        this.maxHP = newPhaseMaxHP;
        this.hp = newPhaseMaxHP;
        this.scene.hud?.showBossHP?.(this.hp, this.maxHP, this._totalPhases);
        // Spawn orbitals if this phase has them
        if (dialogueConfig.spawnOrbitals) this._spawnOrbitals(4);
        // Resume
        this._phase = newPhase;
        this.cutsceneActive = false;
        this.scene.cutscenePlaying = false;
        this._startAttackCycle();
      },
    });
  });
}
```

### Orbital Update (Ring Pattern — Boss 1 example)

```javascript
// Per-frame orbital ring update — called from boss update()
_updateOrbitals(time, delta) {
  if (!this._orbitals?.length) return;
  this._orbitalAngleOffset = (this._orbitalAngleOffset || 0) + delta * 0.001 * this._orbitalSpeed;
  const bx = this.sprite.x;
  const by = this.sprite.y;
  const ORBIT_RADIUS = 220;
  this._orbitals.forEach((orb, i) => {
    if (orb.dead) return;
    const angle = this._orbitalAngleOffset + (i / this._orbitals.length) * Math.PI * 2;
    orb.sprite.x = bx + Math.cos(angle) * ORBIT_RADIUS;
    orb.sprite.y = by + Math.sin(angle) * ORBIT_RADIUS;
    orb.sprite.rotation += delta * 0.003;
    // Fire toward player on independent timer
    orb._fireTimer = (orb._fireTimer || 0) + delta;
    if (orb._fireTimer > 2000) {
      orb._fireTimer = 0;
      this._spawnAimedBullet(orb.sprite.x, orb.sprite.y);
    }
  });
}
```

---

## Boss Design Specifications

### Boss 1: Interceptor (Wave 4)

**Personality:** Fast, aggressive, never sits still. Strafes across the screen in attack passes.

**Current state (Boss.js):**
- Phase 1: Wing Barrage (sweep + 4 aimed bullets) every 1500ms + Jaw Cannon (5-bullet fan) every 3000ms
- Phase 2 (<50% HP): Adds Swoop (dive to y~1100, horizontal spray) every 6000ms
- HP: 800, floor: 200

**Phase 12 redesign — 3 phases:**

| Phase | HP Range | Condition to End Phase | Attacks |
|-------|----------|------------------------|---------|
| Phase 1 | 800→600 (25% gate) | HP floor at 600; floor lifts on timer (8s after reaching floor) | Strafe Pass (dash L→R firing stream), Jaw Fan every 3s, telegraph: wide horizontal band |
| Orbital Phase | Floor held at 600 | 4 drone orbitals orbiting at 220px; boss takes no damage until all 4 destroyed | Orbitals fire aimed shots every 2000ms; boss fires Jaw Fan only; telegraph: none (orbitals are the mechanic) |
| Phase 2 | 600→0 | Death | Faster Strafe (2x speed), Jaw Fan every 1500ms, Swoop dive every 4000ms; boss tinted red |

**Dialogue (Phase 1 → Orbital transition):**
```
"You... actually hit me? Hmph. Fine. Meet my escort."
```

**Phase 2 dialogue:**
```
"Shields down?! No matter. I don't need them."
```

**Telegraph timing:** 800ms warning band for strafe pass (generous — Boss 1 is the tutorial).

### Boss 2: Gunship (Wave 8)

**Personality:** Heavy, slow, deliberate. Every attack feels like a capital ship charging up.

**Current state (Boss.js):**
- Phase 1: Laser Grid (3 sequential aimed) every 2500ms
- Phase 2 (<66%): + Missile Salvo (6 homing) every 5000ms
- Phase 3 (<33%): + Bombardment Dive every 7000ms
- HP: 1500, floor: 300

**Phase 12 redesign — 3 phases with rhythm cycle:**

| Phase | HP Range | Condition to End Phase | Rhythm Cycle |
|-------|----------|------------------------|--------------|
| Phase 1 | 1500→1000 (33% gate at 1000) | Floor at 1000 | 9s: Charge Beam (aimed, 1200ms telegraph), then 3-shot spread |
| Phase 2 | 1000→500 (33% gate at 500) | Floor at 500; trigger: Orbital Turrets spawn (4 static satellite positions) | Charge Beam + Missile Salvo (6 homing) every 9s |
| Phase 3 | 500→0 | Death | All above + Bombardment Ring every 7s; boss tinted dark red |

**Orbital type for Boss 2 — Satellite Turrets:**
- 4 satellites at FIXED positions (not orbiting with boss) — corners of a diamond pattern 300px from boss home position
- Player must navigate around them (they block movement paths)
- Each fires a slow, wide bullet arc every 3000ms
- Satellites are static (not moving), large visible targets at 0.15 scale

**Dialogue (Phase 1 → Phase 2):**
```
"Cute. Let me show you what this ship can really do."
```

**Phase 2 → Phase 3:**
```
"Target locked. Initiating full bombardment sequence."
```

**Telegraph timing:** 1200ms charge-up glow on boss body + vertical column indicators for Charge Beam (600ms warning window — midpoint between Boss 1 and Boss 3).

### Boss 3: Alex — Dreadnought Extensions (Wave 12)

**Current state (AAXBoss + AAXBossAttacks):**
- Phase 1: 8s rhythm cycle (Laser Cross, Mouth Spread x2, Dive)
- Phase 2 (horn mode at 25% HP): Dark Souls transformation, Horn Beam, Spiral Burst, Scream Blast
- HP: 3000

**Phase 12 additions:**

Phase 1 — Add orbital minions in second cycle (after player survives first 8s):
- 4 face-like satellite drones appear at 90-degree offsets, 280px radius, rotating
- Drones fire paired bullet streams creating rotating crossfire pattern
- HP floor gates at 2250 (25% of initial 3000); orbitals must die to proceed to transformation
- Orbitals unique appearance: small Alex-face sprites (if assets exist) or use `boss01_flight_0` tinted purple

Phase 2 (Horn Mode) — Add "Multi-Zone" dreadnought attacks:
- Dual Laser Cross: fires BOTH left+right lasers simultaneously AND a horizontal sweep beam — three columns active at once
- Tighter rhythm: 6s cycle instead of 8s
- Orbital return: 2 new "corrupted" orbitals spawn at 50% of Horn Mode HP, orbiting at 180px

**Alex phase dialogue (new — Phase 1 → Horn Mode):**
Already exists in AAXBossHornMode.js: `"YOU'LL BE LUCKY!"` — this stays. The DialogueOverlay is layered ON TOP of the existing Horn Mode cutscene for the portrait+dialogue box style.

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Inline phase text (`scene.add.text` per transition) | DialogueOverlay with portrait | Phase 12 (new) | Reusable across future narrative phases |
| Overflow-based HP floor | Orbital-kill-based HP floor | Phase 12 (extending existing) | More dramatic gate — clear player feedback when floor lifts |
| Boss 1/2 transitions: flash + text only | Full cutscene pause + dialogue | Phase 12 (new) | Elevates all bosses to Alex-level drama |
| Boss attacks: independent interval timers | Rhythm cycle (established in Phase 7) | Phase 12 extends | Predictable fixed-sequence design for skill mastery |

**Deprecated/outdated:**
- `_voicedP2Entry`, `_voiced75` etc. flags on BossManager: These are on the legacy `BossManager.spawn()` path (used for `boss_aax` in the old approach). They don't apply to `AreaBoss` or the new DialogueOverlay system.
- `hpFloorOverflowNeeded` for Boss 1/2: Replaced by orbital-kill condition. The field can remain in config for Boss 1/2 but will be functionally unused after Phase 12.

---

## Open Questions

1. **Boss portrait assets**
   - What we know: Boss textures are `boss01_flight_0..9`, `boss02_flight_0..9`, `boss-aax` (spritesheet). These are loaded in PreloadScene.
   - What's unclear: Whether a suitable single-frame "portrait" crop is readable at 160x160px in the dialogue box, or if the art direction requires new portrait assets.
   - Recommendation: Use existing flight_0 texture at 160x160 for MVP dialogue portrait. If the team wants dedicated portrait art, that is a deferred asset task outside Phase 12 scope.

2. **Boss 3 orbital appearance**
   - What we know: Phase 12 adds orbitals to Alex. No dedicated orbital sprite exists.
   - What's unclear: Whether to tint `boss01_flight_0` purple/cyan for orbital look or use a generic circle (scene.add.graphics).
   - Recommendation: Graphics-drawn orbital (filled circle with glow ring, 40px diameter) is instant to implement and visually reads clearly. No texture asset needed.

3. **WaveManager interaction with orbital death**
   - What we know: `onBossDefeated()` is called on boss death. Orbital death should NOT trigger this.
   - What's unclear: Whether any wave-clear check polls `scene.enemies` or is only triggered by explicit `onBossDefeated()`.
   - Recommendation: Read `src/systems/WaveManager.js` before implementing orbital group. Verify orbital group doesn't accidentally trigger state changes. The key check: orbitals MUST be in `scene.orbitalGroup`, not `scene.enemies`.

4. **Mobile performance with multiple orbital update loops**
   - What we know: All 4 orbitals + boss update + telegraph Graphics redraws happen per frame.
   - What's unclear: Whether simultaneous orbital movement + graphics redraws causes frame drops on low-end mobile at 1080x1920.
   - Recommendation: Limit telegraph Graphics to one shared instance per boss (not per orbital). Orbital position updates are simple trig — negligible cost. Monitor during dev mode testing.

---

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Plain ES module smoke tests (no jest/vitest — matches project type:module pattern) |
| Config file | None — scripts run directly with `node tests/smoke/{name}.test.js` |
| Quick run command | `node tests/smoke/boss-phases.test.js` |
| Full suite command | `node tests/smoke/boss-phases.test.js && node tests/smoke/game-loads.test.js && node tests/smoke/wave-config.test.js` |
| Estimated runtime | ~2-5 seconds |

**Note:** Existing test pattern is plain ES modules via `node --experimental-vm-modules` or direct `node` (package.json `"type": "module"`). No build step needed for smoke tests that only import config/entity modules.

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| BOSS-01 | Boss_01 has 3 phases (orbital gate) — `_getConfig()` returns 3 phase values | unit (config inspection) | `node tests/smoke/boss-phases.test.js` | ✅ exists — extend existing |
| BOSS-01 | Orbitals spawn in `scene.orbitalGroup`, not `scene.enemies` | unit (mock scene) | `node tests/smoke/boss-phases.test.js` | ❌ Wave 0 gap |
| BOSS-01 | HP floor gates at 600 for orbital phase; lifts on orbital death | unit (mock scene) | `node tests/smoke/boss-phases.test.js` | ❌ Wave 0 gap |
| BOSS-02 | Boss_02 has 3 phases; `_getConfig()` phase thresholds match redesign | unit (config) | `node tests/smoke/boss-phases.test.js` | ✅ exists — extend |
| BOSS-02 | Satellite turrets at fixed positions, not following boss | unit (mock scene) | `node tests/smoke/boss-phases.test.js` | ❌ Wave 0 gap |
| BOSS-03 | Alex wave 12 bossHP: 3000 in WAVE_CONFIGS | unit (config) | `node tests/smoke/boss-phases.test.js` | ✅ already passes |
| BOSS-03 | DialogueOverlay.show() and dismiss() don't throw in Node context | unit (import check) | `node tests/smoke/boss-phases.test.js` | ❌ Wave 0 gap |
| (all) | cutscenePlaying cleared on boss death regardless of cutscene state | manual-only | N/A — requires Phaser render context | manual |
| (all) | Dialogue tap-to-dismiss works on mobile (pointer events) | manual-only | N/A — requires device | manual |

**Justification for manual-only tests:** The game runs in a Phaser canvas context. Pointer input events, tween callbacks, and visual telegraph overlays cannot be verified without a browser/Puppeteer environment. The smoke test framework only validates pure ES module logic (config values, class structure). Full visual verification is manual or Puppeteer-based (puppeteer is in devDependencies).

### Nyquist Sampling Rate

- **Minimum sample interval:** After every committed task → run: `node tests/smoke/boss-phases.test.js`
- **Full suite trigger:** Before merging final task of any plan wave: `node tests/smoke/boss-phases.test.js && node tests/smoke/wave-config.test.js`
- **Phase-complete gate:** Full suite green before `/gsd:verify-work` runs
- **Estimated feedback latency per task:** ~3 seconds

### Wave 0 Gaps (must be created before implementation)

- [ ] `tests/smoke/boss-phases.test.js` — EXTEND existing file with BOSS-01/02/03 checks:
  - Check: Boss_01 `_getConfig()` returns 3-phase structure (orbitalPhaseHP field)
  - Check: `DialogueOverlay` module imports without error in Node context (Phaser-free check — constructor only)
  - Check: Orbital group is NOT `scene.enemies` (structural assertion via mock)
  - Check: Boss_02 satellite turret positions are fixed (not following boss sprite coordinates)

No new test framework install needed — existing `node tests/smoke/*.test.js` pattern is sufficient.

---

## Sources

### Primary (HIGH confidence)

- `src/entities/Boss.js` — AreaBoss complete implementation; _getConfig, takeDamage, _checkPhaseTransition, _hpFloor mechanism, all attack patterns
- `src/entities/AAXBoss.js` — AAXBoss state machine; cutsceneActive flag, rhythm cycle integration, phase management
- `src/entities/AAXBossAttacks.js` — rhythm cycle timer pattern (updateAttackCycleP1/P2); fireLasers, fireMouthSpread, fireSpiralBurst, fireScreamBlast, fireHornBeam
- `src/entities/AAXBossHornMode.js` — triggerHornModeTransition; full cutscene pause pattern, HP refill on phase start, cutscenePlaying cleanup
- `src/entities/AAXBossEffects.js` — triggerPhase2Transformation; Dark Souls visual sequence; announcePhase
- `src/systems/HUD.js` — showBossHP(current, max, phases); segmented boss bar; hideBossHP
- `src/systems/BossManager.js` — spawnBoss routing; physics overlap wiring for playerBullets + weaponBullets → boss
- `src/config/waves.js` — WAVE_CONFIGS; boss_01 (800 HP), boss_02 (1500 HP), boss_aax (3000 HP)
- `src/scenes/GameScene.js` — scene.cutscenePlaying, scene.upgradePaused — how gameplay gates are set
- `tests/smoke/boss-phases.test.js` — existing test infrastructure; mock scene pattern for AreaBoss

### Secondary (MEDIUM confidence)

- Phaser 4 physics group documentation — `scene.physics.add.group()`, `overlap()` callback signature — consistent with Phase 7 implementation patterns observed in codebase
- JRPG dialogue overlay pattern — observed in PauseMenu.js (in-canvas overlay with backdrop rectangle + text + input handler) — directly transferable to DialogueOverlay

### Tertiary (LOW confidence — not verified against live Phaser 4 docs)

- Phaser 4 `scene.input.once('pointerdown')` auto-removal behavior — assumed from Phaser 3 behavior and codebase usage; verify if `once` is available on Phaser 4's InputPlugin

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — no new dependencies; Phaser 4 already in use, all patterns drawn from existing codebase
- Architecture: HIGH — AreaBoss and AAXBoss internals read directly from source; orbital group pattern is straightforward extension of existing enemy group pattern
- Pitfalls: HIGH — identified from existing bugs logged in STATE.md (orbital wave-clear issue, HP floor persistence) and known Phaser patterns (Graphics cleanup, timer cleanup)
- DialogueOverlay design: MEDIUM — design is solid but actual Phaser 4 `input.once()` API not verified against official docs; use `input.on()` + manual `off()` as fallback

**Research date:** 2026-03-04
**Valid until:** 2026-04-04 (30 days — Phaser 4 RC, may have breaking changes if version bumps)
