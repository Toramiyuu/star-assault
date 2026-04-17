---
name: juice-review
description: Audit game feel and "juice" in Star Assault (Phaser 3 top-down shooter). Inspect hit feedback, hitstop, screen shake, particles, death sequences, camera behavior, audio layering, UI feedback, and weight/inertia. Produce a scored report with specific file:line references and a priority-ordered fix list. Triggers on juice, game feel, game-feel, polish, screen shake, hit flash, hitstop, particles, feedback, audio mixing, impact, punchy, weight, camera shake, VFX review, feel audit, player feedback review, game feel pass.
---

# juice-review — Star Assault Game-Feel Audit

## When to Use

Invoke this skill when the user asks to:

- Review, audit, or grade "juice" / "game feel" / "impact"
- Find missing feedback on hits, kills, or player damage
- Compare shake/flash/hitstop intensities across weapons, enemies, and bosses
- Plan a polish pass before a milestone
- Diagnose "it feels flat" or "nothing feels weighty" complaints

This is a **read-first audit skill**. Do not refactor during the audit — produce the report, then let the user decide which items to implement.

---

## Nine Juice Dimensions to Audit

Score each 0–5. Include concrete `file:line` citations in findings.

### 1. Hit Feedback (flash, color tint, knockback)
Per-hit reaction on enemies and on the player. White tint or color flash on damaged sprites, brief scale punch, knockback impulse proportional to damage. Look for: `setTint` immediately followed by a delayed `clearTint`, `FEEL-05`-style velocity knockback, damage-proportional response.

### 2. Hitstop / Freeze Frames on Significant Hits
Brief `time.timeScale = 0` (or near-zero) on impactful events — crits, multi-kills, boss hits, player lethal damage. Hitstop sells weight more than any other single effect. Look for: centralized `cameraFX.hitStop(...)`, named presets (`BOSS_KILL`, `MULTI_KILL`, `PLAYER_LETHAL`), and guards against stacking.

### 3. Screen Shake (intensity scaled to event weight)
Shake must be **quantized** — tiny pops for chip damage, punchy shakes for elite kills, thunderous shakes for boss deaths. Check that the `(duration, intensity)` values scale with the event. Watch for raw `cameras.main.shake()` calls that bypass the central `CameraFXManager` and create inconsistent feel.

### 4. Particle Effects (impact, muzzle flash, trails, debris)
Impact sparks on bullet hits, muzzle flash on weapon fire, bullet trails for fast projectiles, debris on enemy/structure destruction. Check for `ParticleManager` budget pressure, pooled emitters vs. one-shot `createEmitter`, and whether each weapon has a distinct visual signature.

### 5. Death / Explosion Sequences (scale, duration, particle count)
Trash mobs should die in ~150ms with a small burst. Elites need layered explosions. Bosses need a multi-stage defeat: freeze → flash → shake → radial particles → slow-mo fade. Look in `Explosions.js`, boss `_onDefeat` / `defeat()` / `onAAXBossDefeated()` sequences.

### 6. Camera Behavior (follow lerp, lookahead, zoom punch)
Follow lerp values (typically 0.08 in this project), zoom-out on boss intro, zoom-in on special moments, optional aim-based lookahead, subtle zoom punch on big hits. Fighting follow-lag on damage frames is a common pitfall.

### 7. Audio Layering (SFX ducking, pitch variation, low-end mix)
SFX with randomized `detune` / `rate` to avoid machine-gun repetition. Low-frequency "thump" layer on heavy impacts. Ducking of music or ambient when a big event plays. Check `AudioManager` for pitch jitter and `playSfx` variations.

### 8. UI Feedback (damage numbers, XP pop, combo counter)
Floating damage numbers on hits (crit distinction), XP orb pop with scale+fade, combo counter that punches up on streaks, kill-streak flares. `FloatingTextManager.js` and `ComboCounter.js` are the hotspots.

### 9. Weight / Inertia (player accel/decel curves, enemy reactions)
Player should have smooth accel/decel (lerp ~20%/frame, not snap). Heavy enemies should barely flinch (low knockback multiplier); fodder should skid. Verify movement uses acceleration curves, not direct velocity sets.

---

## Files to Inspect (Star Assault specific)

**Central feel systems:**
- `src/systems/CameraFXManager.js` — the canonical shake / flash / hitStop. Has named presets (`HITSTOP.BOSS_KILL`, `HITSTOP.MULTI_KILL`, `HITSTOP.PLAYER_LETHAL`). **Everything should route through this.**
- `src/utils/CombatUtils.js` — contains `FEEL-05` knockback logic and multi-kill hitStop triggers (L166-170).
- `src/systems/ParticleManager.js` — pooled particle budget.
- `src/systems/Explosions.js` — death VFX factory.
- `src/systems/AudioManager.js` (865 lines) — SFX routing; check for `detune`/`rate` variation (L431 has an example).

**Hit feedback sites:**
- `src/scenes/GameSceneCollisions.js` — player↔enemy, bullet↔enemy overlaps (`FEEL-05` block ~L332-349). Where most per-hit shake/flash originate.
- `src/scenes/GameScenePlayer.js` — player damage pipeline, lethal hitStop (L802), death slow-mo (L866-877).
- `src/entities/Enemy.js`, `src/entities/EnemyBehaviors.js` — enemy tint/flash on damage.

**Camera:**
- `src/scenes/GameScene.js` L193 — `startFollow(player, true, 0.08, 0.08)`.
- `src/scenes/GameScenePlayer.js` L617 — zoom punches via `zoomTo`.
- `src/systems/BossManager.js` L77-108 — boss-intro zoom and restore.

**Death / explosion sites:**
- `src/entities/Boss.js` L2237-2244 — centralized boss death FX.
- `src/systems/BossManager.js` L1020-1027 — shared defeat FX routine.
- Individual bosses: `AAXBoss.js`, `FiggyKunBoss.js`, `VoidWalkerBoss.js`.

**UI feedback:**
- `src/ui/FloatingTextManager.js` — damage numbers.
- `src/systems/ComboCounter.js` — streak feedback.
- `src/systems/XPManager.js` — orb pop.

**Raw-shake offenders (bypass CameraFXManager — flag these):**
- `src/entities/AAXBossAttacks.js:408`, `AAXBoss.js:521,648`, `AAXBossHornMode.js:25,210`, `AAXBossEffects.js:38`.
- `src/entities/Boss.js:938,1233,1371,1999,2053`.
- `src/entities/VoidWalkerBoss.js:253,315,364,390`.
- `src/systems/BeaconManager.js:720`, `BossManager.js:965,972`, `DistressManager.js:792`, `CompanionManager.js:494`.
- `src/scenes/GameScene.js:977,993`, `SandboxScene.js:531`.

**Hitstop sites (good examples — reuse these patterns):**
- `src/utils/CombatUtils.js:169` — multi-kill.
- `src/entities/Boss.js:2244`, `src/systems/BossManager.js:1027` — boss kill.
- `src/scenes/GameScenePlayer.js:803` — player lethal.
- `src/systems/DroneManager.js:196`, `src/systems/BlackboxManager.js:979` — event accents.

---

## Audit Procedure

For each of the nine dimensions, answer in order:

1. **Does the mechanism exist?** (Yes / Partial / No — cite file:line.)
2. **Is it tied to event weight?** (Chip hit vs. crit vs. elite vs. boss vs. player death must feel distinct.)
3. **Is it consistent?** (One central system, or scattered raw calls with mismatched values?)
4. **Is it pooled / budgeted?** (Particles especially — no leaks, no frame spikes.)
5. **Does it layer with the other dimensions?** (Boss kill should stack: hitstop + flash + shake + particles + low-end SFX + slow-mo + camera zoom.)

**Concrete audit steps:**

1. Run the game (`npm run dev`), kill a fodder enemy, an elite, and a boss while recording. Note the subjective difference.
2. Grep for raw `cameras.main.shake` outside `CameraFXManager.js` — list bypass sites.
3. Grep for `setTint` → check each has a paired `clearTint` or `time.delayedCall`.
4. Check `AudioManager.playSfx` call sites for pitch/rate variation.
5. Open `CameraFXManager.js` — confirm the named presets are actually used at every major event, not just some.
6. Diff the boss-defeat sequences across `Boss.js`, `BossManager.js`, `AAXBoss.js`, `FiggyKunBoss.js`, `VoidWalkerBoss.js` — are they consistent or divergent?
7. Check `GameScenePlayer.js` handleInput for accel/decel curves vs. direct velocity sets.
8. Visual verification per CLAUDE.md: take screenshots mid-explosion, mid-hitstop.

---

## Red Flags (explicitly look for these)

- Silent hits — bullet lands, enemy takes damage, zero audio feedback.
- Missing flash/tint on damaged enemies or on the player.
- Instant death with no particles or explosion sprite.
- All shakes using identical `(duration, intensity)` tuples regardless of event weight.
- Raw `cameras.main.shake(...)` calls that bypass `CameraFXManager` — causes stacked / inconsistent shakes.
- Boss death reuses the same FX as a trash-mob kill.
- No pitch/rate variation on frequently-repeated SFX (machine-gun ear fatigue).
- Missing low-frequency impact layer on heavy events (boss stomp, player death).
- Hitstop not used anywhere, or used everywhere with the same duration.
- Knockback that ignores damage magnitude or enemy weight.
- Player velocity set directly with no accel curve (snappy but weightless).
- Particle emitters leaking (no `stop()` / `destroy()` on expired).
- Combo counter silent on milestone streaks (5x, 10x, 25x).
- Damage numbers absent or undifferentiated between normal and crit.
- Camera follow lerp too tight (jitter) or too loose (motion sickness).

---

## Output Format

Produce a markdown report with this exact structure:

```markdown
# Juice Audit — Star Assault
**Date:** YYYY-MM-DD
**Overall score:** X / 45

## Scorecard

| Dimension | Score | 1-line summary |
|---|---|---|
| 1. Hit Feedback | N/5 | ... |
| 2. Hitstop | N/5 | ... |
| 3. Screen Shake | N/5 | ... |
| 4. Particles | N/5 | ... |
| 5. Death / Explosions | N/5 | ... |
| 6. Camera | N/5 | ... |
| 7. Audio Layering | N/5 | ... |
| 8. UI Feedback | N/5 | ... |
| 9. Weight / Inertia | N/5 | ... |

## Findings

### Dimension N: <name> — score N/5
- **Present:** <what exists, with file:line>
- **Missing:** <what is absent>
- **Inconsistent:** <scattered / mismatched implementations>
- **Evidence:** <citations, e.g. `src/entities/Boss.js:938` uses raw shake bypassing CameraFXManager>

(repeat for each dimension)

## Priority-Ordered Fix List

1. **[P0 — shipping blocker]** <fix> — <dimension> — <files to touch> — <est. effort>
2. **[P1 — polish]** ...
3. **[P2 — nice-to-have]** ...
```

**Scoring rubric:**
- **5** — Present, consistent, event-weighted, layered with other dimensions.
- **4** — Present and mostly consistent; one or two gaps.
- **3** — Present but uneven — works for some events, missing for others.
- **2** — Basic implementation, weak differentiation.
- **1** — Partial / broken / unused.
- **0** — Absent.

---

## Codebase-Specific Notes (present vs. missing as of 2026-04-17)

**Strong / present:**
- Centralized `CameraFXManager` with named hitStop presets (`BOSS_KILL`, `MULTI_KILL`, `PLAYER_LETHAL`). Good foundation.
- `FEEL-05` velocity-based knockback in `GameSceneCollisions.js:332-349` — damage-proportional with enemy weight multiplier.
- Multi-kill hitStop at `CombatUtils.js:169`.
- Player death multi-stage sequence: hitStop → slow-mo → fade (`GameScenePlayer.js:802-877`).
- Boss death centralized FX (`Boss.js:2237-2244`, `BossManager.js:1020-1027`).
- Player accel ramp (lerp 20%/frame) noted at `GameScenePlayer.js:521`.
- `FloatingTextManager`, `ComboCounter`, `XPManager` all exist — UI feedback scaffolding is in place.

**Weak / inconsistent:**
- ~20+ raw `cameras.main.shake(...)` call sites bypass `CameraFXManager` (see list above). Shake values are hand-tuned per call site with no shared presets → inconsistent feel across bosses and events.
- `AudioManager.js` — only one occurrence of `detune` found (L431, the mechanical whirring). Most SFX likely lack per-play pitch variation → investigate machine-gun repetition on frequent SFX (weapon fire, enemy death).
- No dedicated "crit" or "elite kill" hitStop preset — only `BOSS_KILL`, `MULTI_KILL`, `PLAYER_LETHAL` exist. Mid-tier events may feel flat.
- Hitstop usage is concentrated on bosses and multi-kills — single crits and elite kills likely have no hitstop.
- Shake intensity scaling across boss attacks is ad-hoc (e.g. `0.005`, `0.008`, `0.012`, `0.015`, `0.022`, `0.025`, `0.028` — no documented scale).

**Unknown / needs inspection:**
- Per-weapon muzzle flash / impact particle coverage — spot-check each `src/weapons/W*.js`.
- Whether `ParticleManager` budget is ever saturated in late-game chaos.
- Low-frequency audio layer presence on boss defeats and player death.
- Whether damage numbers distinguish crits visually.
- `ComboCounter` milestone punch (5x, 10x streaks) — verify visual/audio accent.

Use this as the starting hypothesis and verify each item before writing the final report.
