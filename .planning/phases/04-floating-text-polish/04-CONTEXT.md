# Phase 4: Floating Text + Combat Polish - Context

**Gathered:** 2026-02-27
**Status:** Ready for planning

<domain>
## Phase Boundary

Kill events and critical hits display floating damage numbers; level-up upgrade cards animate in from the bottom of the screen. No new gameplay systems — pure feedback polish. POL-01 (card slide-in) and POL-02 (floating damage numbers) are the two deliverables.

</domain>

<decisions>
## Implementation Decisions

### Floating text appearance
- Display format: number with sign — e.g. `-42`, `-150`
- Normal kills: **white**, standard size
- Critical hits: **yellow**, 1.5× larger than normal kill numbers
- Elite enemy kills: **gold** color (any size — Claude's discretion)
- Value shown: actual damage dealt (player's power stat), not HP remaining on enemy
- Spawn position: Claude's discretion — positioned relative to enemy center
- **Color system context:** Score point text (`+pts`) already uses orange `#ff9900` (matches XP orbs). Damage numbers must stay white/yellow/gold to remain visually distinct from score text.

### Floating text motion
- Direction: **straight up** — no horizontal drift
- Exit style: **fade out + slight scale-down** (text shrinks as it fades)
- Duration: **~600ms** total lifetime per number
- Crit extra: brief **scale punch on spawn** — crit number scales from 1.5× down to its normal size as it first appears, then rises and fades like any other number

### Card slide-in feel (level-up upgrade cards)
- Cards arrive **staggered, ~80ms apart** — not all at once
- Per-card animation duration: **~250ms**
- Easing: **subtle overshoot bounce** — card slides ~10px past its final Y position then settles back
- Exit on selection: **unselected cards slide back down off-screen** (mirror of entrance)

### Overflow & queuing
- Global cap: **8 simultaneous floating texts** — all event types share one pool
- At cap: **silently discard** new events until a slot frees — no queuing
- AoE kills (Death Nova, bombs): each kill spawns individually, natural positional scatter — no merging
- During upgrade card selection: naturally suppressed — no kill events fire while `upgradePaused` is true

### Claude's Discretion
- Exact elite kill number size (whether same as crit or between normal and crit)
- Spawn Y offset relative to enemy center (slight upward offset acceptable)
- Exact scale-down amount on exit (suggest ~0.7× final scale)
- Font/bitmap font choice for FloatingTextManager
- Rise speed (px/s) during the 600ms lifetime

</decisions>

<specifics>
## Specific Ideas

- The sign format (`-42`) communicates damage dealt to an enemy — not damage received by the player
- Crit scale punch: think of it like a flash — the big number is already there at frame 1, then snaps down to its resting size. The animation is the *settle*, not the *build*
- Card stagger of ~80ms feels like dealing cards — first card arrives, then second, then third in rapid sequence before the player can meaningfully react to any of them

</specifics>

<fixes>
## Bug Fixes Bundled Into This Phase

### Muzzle flash — two issues to resolve together

**Issue 1 — Wrong position:** `spawnMuzzleFlash(scene, x, y)` uses the bullet spawn position which is the ship center, not the barrel tip. Fix: offset the flash position along the velocity vector — `(x + vx_norm * ~30, y + vy_norm * ~30)`.

**Issue 2 — Round circle looks bad:** The current graphics circle should be replaced with the craftpix `Boss_01/Effects_Sprites/Shot_001–008` sprite sequence (8 frames). Load as `cp_shot_1..8` in PreloadScene, spawn as a `scene.add.image`, rotate to match bullet angle (`Math.atan2(vy, vx)`), animate through all 8 frames over ~80ms then destroy. This is a directional, animated muzzle flash — not a static blob.

The rear-fire weapon (RearGuard) fires downward so `vy` is positive — the offset and rotation math handles this correctly as long as it uses the actual velocity vector.

</fixes>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 04-floating-text-polish*
*Context gathered: 2026-02-27*
