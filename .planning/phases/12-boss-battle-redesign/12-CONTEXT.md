# Phase 12: Boss Battle Redesign - Context

**Gathered:** 2026-03-04
**Status:** Ready for planning

<domain>
## Phase Boundary

Transform the three area boss fights (waves 4, 8, 12) from damage races into choreographed skill challenges. Each boss gets unique orbital minion mechanics, readable attack telegraphs, phase-gated HP floors that prevent speedkills, and dramatic cutscene-style phase transitions. Also builds the foundation cutscene/dialogue system needed for future narrative layers.

Creating new bosses or boss types is out of scope — this phase redesigns the three existing bosses.

</domain>

<decisions>
## Implementation Decisions

### Orbital Minion Mechanics

- **Threat type:** Orbitals fire at the player while circling — threat comes from their spray patterns the player must dodge. Auto-aim handles targeting; player skill is movement.
- **Damage gate:** Claude's discretion (either zero damage or heavily reduced) — whichever makes the orbital destruction moment feel most dramatic visually.
- **After destruction:** Boss stays fully exposed for the remainder of that fight phase — orbitals appear once per phase, not recurring waves.
- **Count:** 4 orbitals per boss where orbitals are used — but NOT every boss is required to have orbitals.
- **Design rule — no overlap:** Each boss's orbital mechanic must be visually and behaviorally unique. No shared orbital system. Examples: one boss could use mini-ship drones; another could use static satellite turrets the player needs to maneuver around; another could use something completely different. The designer (Claude) has full creative latitude here.
- **Orbital movement:** Unique per boss — fixed ring, dynamic, or positional — whatever fits that boss's personality.

### Boss Personality Arc — Military Escalation

Three bosses follow: **Interceptor → Gunship → Dreadnought**

- **Boss 1 (wave 4) — Interceptor:** Fast and aggressive. Primary movement is strafing runs — boss dashes across the screen in attack passes. Player dodges the sweep path. Classic fast interceptor feel.
- **Boss 2 (wave 8) — Gunship:** Heavy and pattern-based. Combines slow devastating charge-up attacks AND multi-projectile barrages — both approaches. Feels like a capital ship with many guns.
- **Boss 3 (wave 12, Alex) — Dreadnought:** Scale and presence — takes up more screen than earlier bosses, multiple simultaneous attack zones active at once. Surviving is about finding the safe corridor. Builds on existing Phase 7 work (8-second rhythm cycle, Dark Souls transformation at 25% HP, Horn Beam attack). Phase 12 adds dreadnought-scale additional mechanics on top.

### Attack Telegraphing

- **Tell timing:** Claude's discretion, scaled by boss — Boss 1 generous (longer reaction window), Boss 3 tighter. All must be survivable with good reads.
- **Tell form:** BOTH visual charge-up on the boss (glow/flash) AND danger zone indicators on screen (lines or highlighted areas showing where attack will land). Double telegraph for mobile readability.
- **Pattern type:** Mostly fixed rhythm — same attack sequence each fight. Players who replay learn the pattern and can anticipate. Satisfying mastery. (Alex already uses the 8-second rhythm cycle from Phase 7 — same philosophy for bosses 1 and 2.)

### Phase-Gated HP Floors (Anti-Skip)

- Bosses cannot be killed before completing each fight phase — HP floors prevent early transitions even with maxed damage loadouts.
- Rule of thumb: boss should take no more than 20-30% HP damage per phase before the floor triggers and the transition fires.
- This ensures choreography is experienced regardless of player build strength.

### Phase Transition Cutscenes — ALL THREE BOSSES

Every boss gets dramatic cutscene-style phase transitions (not just Alex):

- **Gameplay:** Completely paused — freeze frame, enemies stop, player cannot move or shoot. Full break from combat.
- **HP bar:** Refills to 100% of the new phase's pool during the cutscene.
- **Dialogue system:** Portrait + dialogue box — boss avatar/portrait on one side, dialogue text alongside. Classic JRPG / Hades style. Tap anywhere to dismiss.
- **Tone:** Boss taunts the player (e.g., "Oh, you thought that was it? Now you're just tickling me."). Each boss has unique personality-appropriate lines.
- **Infrastructure requirement:** The dialogue/portrait system must be built as a reusable scene-overlay component — not hard-coded per boss. Future phases will add story intro, mid-game narrative beats, and an epilogue. The system needs to support: character portrait + name label + dialogue text + tap-to-dismiss, called from anywhere (boss transitions, wave start events, story triggers).

### Claude's Discretion

- Exact damage gate percentage (zero vs heavily reduced) — whichever creates more dramatic orbital destruction moment
- Telegraph timing values (ms) per boss — scale generously for boss 1, tight for boss 3
- Specific attack move names and patterns for bosses 1 and 2 (boss 3 patterns already exist from Phase 7)
- Which boss (if any) skips orbitals — not required for all three

</decisions>

<specifics>
## Specific Ideas

- The dialogue/cutscene system is a foundation for future narrative layers: story intro at game start, story beats at wave transitions, boss-specific taunts, and an ending epilogue. Build the infrastructure now so later phases can just add content.
- Alex transformation at 25% HP (Dark Souls style) already exists from Phase 7 — this is the model for what boss 1 and 2 transitions should feel like at appropriate scale.
- Phase transitions give players a visual "breathe" moment — HP bar visible refilling, text giving them something to react to emotionally before the next phase starts.

</specifics>

<deferred>
## Deferred Ideas

- Story intro / narrative layers / epilogue — mentioned as future phases once gameplay is done. The dialogue system built in Phase 12 will support this, but the actual story content is out of scope.
- Additional boss types or new boss waves — this phase redesigns existing three only.

</deferred>

---

*Phase: 12-boss-battle-redesign*
*Context gathered: 2026-03-04*
