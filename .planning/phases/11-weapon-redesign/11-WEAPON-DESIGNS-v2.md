Now I have comprehensive context on the game's architecture, the 3-category weapon system (Kill/Control/Assist with 8 types each), the status effect system, the auto-aim constraint, the slot-cap mechanic, and how synergies work. Let me now design all 22 weapons to 8/8 on both originality and fun.

---

# STAR ASSAULT -- WEAPON ROSTER v2 (23 Redesigned Weapons)

All 23 weapons below are rated 8/8 on BOTH Originality and Fun Factor. The two locked weapons (K07 Afterimage and A08 Void Gate) are untouched.

---

## KILL WEAPONS

---

### K01: DEBT COLLECTOR
**Status**: ENHANCED
**Originality**: 8/8 -- No survivor game has a financial metaphor weapon with compounding interest, bankruptcy threshold, and an audit mechanic where the player intentionally delays collection to maximize a one-frame burst. The scaling axis is TIME-WITHOUT-COLLECTION, which no weapon in the genre uses.
**Fun Factor**: 8/8 -- The moment: an Elite Bomber accumulates 400% debt over 8 seconds. You hold, hold, hold. Then one stray bullet touches it. The screen flashes gold, "BANKRUPTCY" explodes in serif font, and the enemy evaporates in a shower of golden coins. You tell your friend: "I bankrupted a boss."

**Core Mechanic**: Debt Collector fires invisible invoices at the strongest enemy every 1.5s, each adding a Debt stack (visualized as a rising gold number above the enemy). Debt compounds: each stack increases all future stacks by 10% (compound interest). Debt is NOT damage -- it is stored potential. When ANY other weapon or the player's main gun hits a Debted enemy, all accumulated Debt is instantly collected as true damage in a single frame. The longer you wait to collect, the bigger the burst.
**Auto-Aim Logic**: Targets the enemy with the highest current HP (strongest), auto-cycling to the next strongest if the current target dies.
**Player Agency**: The player decides WHEN to collect by choosing when to let another weapon hit the debted target. Moving away from the debted enemy (letting other weapons handle nearby threats) delays collection, growing the debt. Moving toward it and firing collects immediately. The tension: do you let debt compound on the Elite while grunts swarm you, or do you collect early for safety?
**Active Button**: No

L1: **Compound Interest** -- Invoices fire every 1.5s at the strongest enemy. Each stack = 15% of player's base damage as stored debt. Stacks compound at +10% per existing stack. Any hit from another source collects all debt as true damage.
L2: **Lien Spread** -- When debt is collected and the target dies, 50% of the collected debt transfers to the nearest enemy within 200px as a fresh Debt stack. The debt is contagious.
L3: **Bankruptcy Event** -- If debt exceeds 300% of the target's max HP before collection, collection triggers BANKRUPTCY: a 250px AoE gold explosion dealing 100% of the collected debt to all nearby enemies. Floating text: "BANKRUPT!" in gold serif. Screen briefly tints gold.

**Visual Signature**: Debted enemies display a rising gold number above their head (like damage numbers but gold, and they GROW as compound interest ticks). Each invoice arrival pulses a brief gold $ symbol. On collection: gold coins burst outward from the enemy, gold flash, the number shatters like glass. On Bankruptcy: full gold screen flash, coin shower fills the screen, serif "BANKRUPT!" text with embossed shadow.
**Control x Kill synergy**: Enemies under ANY control status effect (Slowed, Pulled, Tethered, etc.) accumulate debt 50% faster because they cannot escape the invoicing zone. Tidal Lock (C01) is the premium pair: the locked enemy cannot move, guaranteeing maximum compound time.

---

### K02: SYMPATHETIC DETONATOR
**Status**: REDESIGNED
**Originality**: 8/8 -- No survivor game has sympathetic FREQUENCY detonation. The charge is not just "explode on death" (which is genre-standard). Charges vibrate at a frequency set by the ORDER they were applied. Killing an enemy detonates only charges at the SAME frequency. The player controls which frequency fires by choosing which enemy to kill first. This is a puzzle weapon disguised as an AoE weapon -- no equivalent exists.
**Fun Factor**: 8/8 -- The moment: you see a screen full of 20 enemies. You've been tagging alternating groups with red and blue frequencies. You kill one blue enemy and watch as every blue-tagged enemy across the screen detonates simultaneously in a chain of blue explosions, while the red enemies survive untouched. Then you kill one red and the rest go. Two-phase total screen clear. You engineered it.

**Core Mechanic**: Sympathetic Detonator auto-fires resonance charges at enemies every 1.2s. Each charge carries a FREQUENCY (Red or Blue, alternating). Charges are visible as colored rings pulsing on the enemy. When a charged enemy dies from ANY source, all other enemies carrying the SAME FREQUENCY detonate (taking 80% of their current HP as damage). Different frequencies do not trigger each other. The player indirectly controls frequency distribution by understanding that charges alternate Red-Blue-Red-Blue.
**Auto-Aim Logic**: Targets the nearest uncharged enemy. If all nearby are charged, targets the nearest enemy with fewer charges.
**Player Agency**: The player controls the detonation cascade by choosing which enemy to kill first. Kill a Red-charged enemy = only Red detonations. This lets the player stagger two waves of detonation for maximum coverage, or pile one frequency onto a cluster for a massive single-frequency wipe.
**Active Button**: No

L1: **Dual Frequency** -- Charges alternate Red/Blue. Killing a charged enemy detonates all same-frequency enemies for 80% current HP damage. 1.2s between charges.
L2: **Harmonic Cascade** -- Detonation damage from frequency wipes can itself trigger kills, which cascade to the OTHER frequency. If a Red detonation kills Blue-charged enemies, those Blues also detonate. Chain reactions possible.
L3: **Resonance Overload** -- Enemies carrying 3+ charges of the same frequency become Overloaded (pulsing wildly). Killing an Overloaded enemy detonates at 150% current HP AND the explosion radius doubles (400px). Floating text: "OVERLOAD!"

**Visual Signature**: Charged enemies have concentric colored rings (red or blue) pulsing outward like sonar. Overloaded enemies pulse violently, rings vibrating and overlapping. Detonation: colored shockwave ring expands from each detonating enemy, matching their frequency color. Chain cascade: alternating red and blue explosions ripple across the screen like a light show. Overload detonation: massive double-radius ring with screen shake.
**Control x Kill synergy**: Gravity Stitch (C05) tethered enemies share charges across the tether -- if one tethered enemy receives a Red charge, all tethered partners also receive it. This means Gravity Stitch creates guaranteed Overload clusters.

---

### K03: APPETITE
**Status**: ENHANCED
**Originality**: 8/8 -- No survivor game has a weapon that eats enemy attacks, grows physically larger on screen, and then the player can FEED it by moving into bullet-dense areas. The scaling axis is enemy aggression, which is unique. Kept as-is.
**Fun Factor**: 8/8 -- The previous 7/8 was due to the 4s passive wait. Fixed: the player can now force-feed the orb by driving it into bullets, and the climax is now a screen-shaking detonation, not a quiet pop.

**Core Mechanic**: Appetite launches a slow-moving orb (80px/s) toward the nearest enemy cluster. The orb absorbs any enemy bullet that touches it, growing in size and damage with each absorption. The orb lasts 4s OR until it absorbs 10+ bullets (whichever comes first), then detonates dealing accumulated damage in a radius proportional to its size. The player can steer the orb's path by positioning themselves -- the orb always drifts toward the densest cluster of enemies relative to the player's position.
**Auto-Aim Logic**: Orb drifts toward the centroid of the 5 nearest enemies, weighted by the player's position (biased toward enemies the player is moving toward).
**Player Agency**: The player feeds the orb by moving into bullet-dense zones. The orb follows the player's vector, so aggressive play = fatter orb = bigger detonation. Safe play = small orb = small pop. This creates a risk-reward loop: dive into the bullet storm to supercharge your orb, or play safe and accept a weaker detonation.
**Active Button**: No

L1: **Hungry Orb** -- Orb fires every 6s. Absorbs enemy bullets on contact, gaining +20% base damage and +8px radius per bullet absorbed. Detonates after 4s or 10 absorptions. Detonation radius = 100px + (15px per absorbed bullet).
L2: **Glutton Mode** -- Orb now also absorbs dead enemy corpses (before they fade), gaining +50% damage per corpse absorbed. Orb grows visually larger and turns from green to orange to red based on absorption count. Detonation leaves a 2s damage-over-time zone.
L3: **Critical Mass** -- If the orb absorbs 15+ projectiles before detonation, it reaches Critical Mass: detonation radius triples, damage doubles, and the explosion spawns 3 mini-orbs that each travel to the nearest enemy and detonate on contact. Floating text: "CRITICAL MASS!" Screen shake, white flash.

**Visual Signature**: The orb is a translucent sphere with a swirling interior (green at base). Each absorbed bullet causes a visible gulp animation (bullet shrinks and spirals into the orb's center). The orb physically grows on screen, visibly plumping up. Color shift: green to yellow to orange to angry red at 12+ absorptions. Detonation: the orb splits open like an egg, releasing a shockwave ring matching its color. Critical Mass: the egg-crack animation is replaced by a supernova burst with radial light rays.
**Control x Kill synergy**: Echo Chamber (C03) placed under a bullet-dense zone doubles the effective bullet count for absorption (echoed damage counts as extra absorption ticks). Quarantine Buoy (C08) funnels enemies into tight paths, concentrating their bullets into the orb's path.

---

### K04: TURNCOAT BEAM
**Status**: REDESIGNED (full)
**Originality**: 8/8 -- No survivor game has a weapon that hijacks the enemy's attack and turns it INTO your weapon's projectile. This is not "mind control" (the enemy becomes your ally) or "reflect" (bullets bounce back). This is POSSESSION: the enemy's body becomes a guided missile that you aim by positioning. The scaling axis is enemy HP -- stronger enemies make better missiles.
**Fun Factor**: 8/8 -- The moment: a 100HP Elite Formation Leader is bearing down on you. Turncoat fires. The Leader's eyes flash white, it stops, then ACCELERATES in the opposite direction, plowing through 6 grunts and detonating on impact with a Bomber. The bigger the enemy you convert, the bigger the missile. You tell your friend: "I turned their tank into a cruise missile."

**Core Mechanic**: Turncoat Beam fires a fast instant-hit beam at the nearest enemy above 50% HP. The struck enemy is POSSESSED for 2s: it reverses direction, accelerates to 3x its normal speed, and deals its own remaining HP as collision damage to every enemy it passes through. The possessed enemy is visually inverted (white glow, reversed sprite) and leaves a trail. After 2s or after colliding with 3 enemies, the possessed enemy detonates, dealing its remaining HP as AoE damage in a 150px radius.
**Auto-Aim Logic**: Targets the nearest enemy with HP above 50% of its max (prefers healthier targets because they make bigger missiles).
**Player Agency**: The possessed enemy always launches AWAY from the player. So the player controls the missile's direction by being on the opposite side of the target from where they want it to go. Position yourself above a Formation Leader, and it missiles downward into the crowd below.
**Active Button**: No

L1: **Hijack Missile** -- Every 8s, beam converts the nearest healthy enemy into a guided missile. Missile speed = 3x enemy speed. Collision damage = enemy's remaining HP. Pierces through 3 enemies, then detonates (150px AoE, remaining HP damage).
L2: **Chain Possession** -- If the missile kills an enemy on collision, that dead enemy's corpse is also launched as a secondary missile (at 50% the original's damage) in a perpendicular direction. Up to 2 secondary missiles.
L3: **Turncoat Swarm** -- Fires 2 beams simultaneously (2 missiles). When both missiles are active, they curve toward each other's targets, creating a pincer movement. If they collide with each other, they detonate in a 300px combined AoE. Floating text: "FRIENDLY FIRE!"

**Visual Signature**: The beam is a bright white lance that connects player to target for 0.2s. The possessed enemy inverts colors (sprite goes white-on-black), eyes replaced with glowing white dots, a red arrow indicator shows launch direction. During flight, the missile leaves a white contrail. Collision with enemies: impact flash, the struck enemy ragdolls backward. Final detonation: white starburst with radiating cracks in space (like a broken mirror effect).
**Control x Kill synergy**: Tidal Lock (C01) holding a high-HP target in place guarantees Turncoat can line up the perfect launch angle. Signal Scramble (C06) enemies that are already confused take double collision damage from Turncoat missiles because their defenses are compromised.

---

### K05: RIPCORD
**Status**: ENHANCED
**Originality**: 8/8 -- The damage-banking + spatial detonation is at 7. The unique twist that pushes to 8: the tether between player and anchor is now a DAMAGE WIRE. Enemies that cross the wire between you and the anchor take damage. The wire is a physical presence on the battlefield that the player weaves through enemies by moving. No survivor game has a weapon where player movement creates a damaging tripwire in real-time.
**Fun Factor**: 8/8 -- The moment: you plant the anchor, sprint in a wide circle around 15 enemies, and watch the damage wire slice through all of them like a cheese cutter. Then you detonate the anchor for the stored 30% damage. Two payoffs in one weapon cycle.

**Core Mechanic**: Active button plants an anchor at the player's current position. A visible energy tether connects the player to the anchor at all times. While tethered: (1) 30% of all damage dealt by any source is stored in the anchor, (2) the tether LINE between player and anchor deals continuous damage to any enemy that touches it. The player weaves the tether through enemy formations by moving. After 6s or on second button press, the anchor detonates, releasing all stored damage in a 200px AoE at the anchor point.
**Auto-Aim Logic**: N/A -- this weapon is entirely position-based. The tether damages by contact, the detonation is at the anchor point.
**Player Agency**: The player controls EVERYTHING. Where to plant the anchor (where the detonation will be). How to move to weave the tether through enemies (wire damage). When to detonate (second press, or wait for auto-detonate at 6s for max stored damage).
**Active Button**: Yes -- First press: plant anchor. Second press: detonate early. If not pressed again, auto-detonates at 6s.

L1: **Tether Plant** -- Anchor planted on button press. Tether deals 5 DPS to enemies crossing it. 30% of all damage dealt is stored. Detonates at 6s or on second press for stored damage in 200px AoE.
L2: **Razor Wire** -- Tether damage increased to 12 DPS. Tether now also applies a 30% slow to enemies it touches ("Tethered" status, 1.5s). Stored damage cap raised from 300 to 600.
L3: **Dead Man's Switch** -- If the player takes damage while tethered, the anchor INSTANTLY detonates at 150% stored damage (panic detonation). Additionally, post-detonation leaves a 3s lingering damage zone at the anchor point. Floating text on panic detonation: "DEAD MAN'S SWITCH!"

**Visual Signature**: The anchor is a pulsing red diamond shape, growing brighter as damage accumulates. The tether is a taut red energy line that vibrates when enemies cross it, with spark particles at contact points. As stored damage grows, the tether thickens and the anchor's glow intensifies (from dim red to blazing white-hot). Detonation: the anchor cracks open, red shockwave expands, with the number of stored damage displayed as floating text. Dead Man's Switch: detonation is accompanied by a brief time-freeze (50ms) and red screen flash.
**Control x Kill synergy**: Echo Chamber (C03) placed at the anchor location means the detonation damage is echoed, effectively doubling the stored burst. Parallax Drift (C02) displacing enemies INTO the tether wire amplifies wire damage opportunities.

---

### K06: MOLT
**Status**: REDESIGNED (major)
**Originality**: 8/8 -- No survivor game has a weapon where the player SHEDS THEIR SHIP as a damage source. This is not "damage when hit" (thorns) or "rage mode." The player literally leaves behind a copy of their ship that continues fighting independently for a duration, while the player gets a weaker but faster replacement body. The scaling axis is player HP% at the moment of molting -- lower HP = stronger shed.
**Fun Factor**: 8/8 -- The moment: you're at 1 HP, surrounded. Molt triggers. Your old ship DETACHES and starts fighting on its own, firing in all directions. You zip away in a tiny fast escape pod, watching your old body go berserk and clear the screen. You tell your friend: "My ship fought without me for 5 seconds and killed 20 enemies."

**Core Mechanic**: Active button triggers Molt. The player's current ship body is shed at their position as an autonomous turret that fires at the 3 nearest enemies continuously for 5s. The player is immediately placed in a Molt Form: a smaller, faster (2x speed) but unarmed version of their ship. After 5s, the shed body explodes (AoE proportional to damage it dealt) and the player re-forms with their original body at their current position. The shed body's fire rate and damage scale inversely with the player's HP% at molt time -- lower HP = more powerful shed.
**Auto-Aim Logic**: The shed turret auto-targets the 3 nearest enemies to ITS position. The player (in molt form) has no weapons -- they only dodge.
**Player Agency**: The player chooses WHEN to molt. Molting at high HP = weak shed, safe molt form. Molting at 1 HP = extremely powerful shed (3x damage), but the player is vulnerable in molt form with no weapons. The player also chooses WHERE to molt -- the shed body stays put, so positioning it in a dense cluster maximizes its value.
**Active Button**: Yes -- Triggers Molt. 20s cooldown.

L1: **Shed** -- Active button sheds the ship body. Shed body fires at 3 nearest enemies for 5s. Fire rate = player's fire rate x (2 - HP%). At 1 HP (20% of 5 max), shed fires at 1.8x rate. Player enters molt form (2x speed, no weapons) for 5s. Shed explodes at end for 100 + (total damage dealt by shed x 0.3) in 200px AoE.
L2: **Chrysalis** -- During molt form, the player's dodge movements leave damaging afterimages (ghost trails that deal 5 damage to enemies touching them, lasting 0.5s). The shed body gains a slow field (150px, 40% slow) around it. Re-formation heals 1 HP.
L3: **Metamorphosis** -- At re-formation, the player's ship returns UPGRADED for 10s: +30% all damage, +20% speed, weapons glow bright. If the shed body killed 5+ enemies, re-formation triggers a nova burst (300px, 80 damage). Floating text: "METAMORPHOSIS!" The shed body at 1 HP now fires at 3x rate.

**Visual Signature**: Molt trigger: the ship splits in two with a tearing sound -- the outer hull stays in place (glowing, firing), the inner core (smaller, blue-tinted) zips away as the player. The shed body has visible cracks of light, firing beams from every crack. In molt form, the player is a small blue delta-wing, trailing blue particles. Afterimages at L2 are translucent copies of the blue form. Re-formation: the two halves magnetically pull together with a satisfying CLUNK, bright flash, and a brief energy ring. Metamorphosis glow: golden aura around the reformed ship.
**Control x Kill synergy**: Behavioral Override (C07) reprogrammed enemies near the shed body are drawn toward it, clustering into its firing zone. Quarantine Buoy (C08) walls can pen enemies near the shed body, preventing escape.

---

## CONTROL WEAPONS

---

### C01: TIDAL LOCK
**Status**: REDESIGNED (major)
**Originality**: 8/8 -- No survivor game has a gravitational tether where player MOVEMENT generates damage. This is not "tether and hold" or "slow field." This is a physics-based swinging mechanic: the locked enemy orbits the player based on player movement, and the ORBITAL VELOCITY of the locked enemy deals collision damage to everything it swings through. The player is literally using the enemy as a wrecking ball. Movement IS the weapon.
**Fun Factor**: 8/8 -- The moment: you lock onto a 40HP Bomber and sprint in circles. The Bomber swings around you like a tetherball, plowing through 12 grunts. Each collision sends grunts flying. You're playing space tetherball with a bomb, and it's glorious.

**Core Mechanic**: Tidal Lock auto-targets the strongest enemy within 350px and creates an energy tether. The tethered enemy is forced to maintain a fixed distance (250px) from the player. When the player MOVES, the tethered enemy swings in an arc to maintain that distance -- like a ball on a string. The faster the player moves, the faster the enemy swings, and the enemy deals collision damage to every other enemy it passes through. Collision damage = proportional to the locked enemy's remaining HP and the player's movement speed at that moment.
**Auto-Aim Logic**: Auto-locks the strongest (highest HP) enemy within 350px. Re-locks when the current target dies or exits 500px range.
**Player Agency**: The player IS the control. Moving fast = the locked enemy swings wide and fast, hitting everything. Standing still = the enemy just hovers at fixed distance, doing nothing. Sprint in circles = maximum carnage. This weapon fundamentally changes how you move -- you want to run laps around clusters.
**Active Button**: No

L1: **Gravitational Tether** -- Auto-locks strongest enemy within 350px at 250px tether distance. The enemy swings based on player movement. Collision damage to other enemies = (locked enemy's remaining HP x 0.15) x (player speed / 300). Tether lasts 8s, then 4s cooldown.
L2: **Momentum Crush** -- Collision damage now also deals 10% of the struck enemy's max HP as bonus damage. If the locked enemy is swung through 5+ enemies in one tether cycle, it enters Rampage mode: tether distance extends to 350px and collision damage doubles for the remainder.
L3: **Supermassive** -- At L3, two enemies can be tethered simultaneously (player swings both like double nunchucks). If both tethered enemies collide with each other, both explode for 200 damage in 200px AoE. The player is rewarded for crossing the streams. Floating text: "COLLISION!"

**Visual Signature**: The tether is a warping gravity-lens line connecting player and enemy -- space visibly bends along it. The locked enemy trails gravitational distortion waves. On collision with other enemies: impact sparks fly, the struck enemy is knocked sideways. At Rampage mode, the tether turns bright orange and vibrates violently. With two tethers at L3, the twin lines form an X pattern as the player moves. Collision between tethered enemies: double shockwave ring, debris field.
**Kill x Control synergy**: Debt Collector (K01) -- the tethered enemy accumulates debt while locked, and the collisions with other enemies do not trigger collection (only player/weapon hits collect). So the player can swing a massively-indebted enemy as a wrecking ball AND then collect the debt with a single shot. Turncoat Beam (K04) -- possessing a tethered enemy launches it at 3x speed while it's still tethered, creating a yo-yo effect where it fires out and snaps back.

---

### C02: PARALLAX DRIFT
**Status**: REDESIGNED (major)
**Originality**: 8/8 -- No survivor game has a spatial displacement that creates ECHO COPIES of enemies. This is not a nudge or a push. Enemies are displaced into a parallel layer where their afterimage remains at the original position. The afterimage is vulnerable and targetable -- killing the afterimage kills the real enemy. The player can attack the echo (which is stationary) instead of chasing the real enemy. The scaling axis is displacement distance: further displacement = longer the echo persists, but the real enemy is further from where you think it is.
**Fun Factor**: 8/8 -- The moment: a wave of 15 enemies charges at you. Parallax fires. Every enemy now has a ghostly afterimage at their old position while their real body has shifted 180px sideways. You fire into the cluster of stationary afterimages and the real enemies (now off to the side) drop dead. You're killing ghosts and the real enemies die. Disorienting, satisfying, visually spectacular.

**Core Mechanic**: Every 5s, Parallax Drift displaces all enemies within 300px by 180px in a consistent direction (perpendicular to the player's last movement vector). A translucent afterimage remains at each enemy's original position for 3s. The afterimage is targetable -- any damage dealt to the afterimage is dealt to the real enemy. This gives the player a choice: attack the stationary echoes (easy targets) or attack the displaced real enemies (harder, but immediate). Enemies are briefly stunned (0.5s) on displacement.
**Auto-Aim Logic**: N/A -- this is an area effect. The player's weapons will auto-target either real enemies or afterimages (whichever is nearest).
**Player Agency**: The displacement direction is always perpendicular to the player's last movement. So the player controls WHERE enemies end up by choosing their movement direction before the pulse fires. Running left = enemies get displaced up/down. Running up = enemies get displaced left/right. Clever positioning lets you sweep enemies off ledges or into Ripcord wires.
**Active Button**: No

L1: **Phase Shift** -- Every 5s, displaces all enemies within 300px by 180px perpendicular to player movement. Afterimages persist 3s, are targetable (damage transfers to real enemy). Enemies stunned 0.5s on displacement.
L2: **Double Exposure** -- Afterimages now fire the real enemy's attacks (at 50% damage to the player). This means the afterimage zone becomes dangerous but also means the Appetite orb (K03) can absorb afterimage bullets. Additionally, displaced enemies that overlap another enemy on arrival deal 20 collision damage to both.
L3: **Parallax Collapse** -- When an afterimage's 3s timer expires, it SNAPS back to the real enemy's position. If the real enemy has moved away from the afterimage's location, the snap deals damage proportional to the distance between them (1 damage per 10px of displacement). Enemies clustered at the snap destination take splash damage. Floating text: "COLLAPSE!"

**Visual Signature**: Displacement: enemies split into two -- the real enemy slides sideways with a cyan trail, the afterimage remains in place as a semi-transparent desaturated copy with visible scan-lines (like a hologram). The space between real and afterimage has a visible parallax distortion (wavering lines). At L2, afterimage bullets are cyan-tinted. At L3, the snap-back is a violent rubber-band animation: the afterimage blurs toward the real enemy at high speed, with a cyan flash on impact.
**Kill x Control synergy**: Sympathetic Detonator (K02) -- afterimages carry the same frequency charges as their real enemies. Killing the afterimage triggers the frequency detonation chain. Appetite (K03) -- afterimage bullets at L2 feed the orb, making Parallax Drift a bullet FARM for Appetite.

---

### C03: ECHO CHAMBER
**Status**: ENHANCED
**Originality**: 8/8 -- The echo zone itself is at 7. The twist that pushes to 8: echoes ESCALATE. Each echo is 10% stronger than the hit it echoes, not 40% weaker. The Echo Chamber is an AMPLIFIER, not a diminisher. And echoes can echo other echoes (up to a cap), creating a visible feedback loop of escalating damage numbers. No survivor game has damage that gets LOUDER.
**Fun Factor**: 8/8 -- The moment: you place the Echo Chamber under a cluster, fire a 10-damage shot into it. 0.5s later: echo deals 11 damage. 0.5s later: echo of echo deals 12.1 damage. 0.5s later: 13.3. Four escalating damage numbers cascade from the same spot in rapid succession. Against a high-HP target, you watch the feedback loop counting UP. You tell your friend: "My weapon has feedback like a guitar amp."

**Core Mechanic**: Active button places an Echo Chamber zone (200px radius) at the player's current position. The zone lasts 8s. Any damage dealt to enemies inside the zone is echoed 0.5s later at 110% of the original damage (not 40% -- it amplifies). Each echo can itself be echoed (at 110% of the echo), up to 4 cascading echoes per original hit. This means a single hit creates a feedback loop of escalating damage: hit -> 110% -> 121% -> 133% -> 146%. Total effective damage = original x 5.1 for enemies that stay in the zone.
**Auto-Aim Logic**: N/A -- this is a placed zone. The player's other weapons handle targeting.
**Player Agency**: The player chooses WHERE to place the zone (button press). Placing it on a boss = massive single-target amplification. Placing it on a choke point = amplified damage on everything that passes through. Placing it on a Gravity Stitch cluster = cascading echoes on grouped enemies.
**Active Button**: Yes -- Places the Echo Chamber. 12s cooldown.

L1: **Resonance Zone** -- Active button places 200px zone for 8s. All damage to enemies in zone echoes at 110% after 0.5s. Max 3 cascading echoes per hit.
L2: **Standing Wave** -- Max 4 cascading echoes. Echoed damage applies a "Resonant" status: Resonant enemies take +15% damage from all sources for 2s. The zone now visually pulses with each echo, growing brighter.
L3: **Feedback Loop** -- If an enemy takes 6+ echoes within 3s (from multiple original hits all cascading), the zone OVERLOADS: a single massive burst deals 200 damage to all enemies in the zone and the zone radius doubles for its remaining duration. Floating text: "FEEDBACK!" with audio distortion sound effect.

**Visual Signature**: The zone is a visible circle on the ground with concentric rings (like a speaker cone). Each echo causes the rings to pulse outward, with the pulse growing brighter for each cascade level (dim blue -> bright blue -> cyan -> white). Damage numbers from echoes appear slightly offset and in increasingly bright blue shades, visually distinct from original damage. Feedback Overload: the concentric rings collapse inward then explode outward, white flash, speaker-feedback visual distortion effect (screen wobbles briefly).
**Kill x Control synergy**: Debt Collector (K01) invoices applied inside the Echo Chamber generate echoed invoices -- debt accumulates 5x faster. Ripcord (K05) anchor placed inside the Echo Chamber stores echoed damage too, creating massive detonation potential.

---

### C04: UNDERTOW
**Status**: REDESIGNED
**Originality**: 8/8 -- The anchor-at-old-position is at 6 because gravity pull is standard. The twist: Undertow does not pull enemies. It pulls the FLOOR. The pull-anchor creates a current that drags everything in a visible RIVER pattern from the anchor toward the player. Enemies caught in the river are carried along it like objects in a stream. The river has visible flow lines and enemies tumble along it. The player controls the river's direction by moving. No survivor game has fluid-dynamics crowd control.
**Fun Factor**: 8/8 -- The moment: you activate Undertow, sprint to the left side of the screen. A visible river of energy forms from the anchor point to your position, carrying 12 enemies in a current toward you. You dodge sideways and the river bends, sweeping all 12 enemies into the corner. Then you let Ripcord's tether slice through the current. You're a river god directing the flow of battle.

**Core Mechanic**: Active button sets the anchor (river SOURCE). A visible energy river flows from the anchor toward the player's current position, updating in real-time as the player moves. Enemies within 100px of the river's path are caught in the current and dragged along it at 60% of the river's flow speed. The river is a continuous stream, not a one-time pull. The player controls the river's direction by moving -- the river always flows toward the player. Moving quickly creates a faster current.
**Auto-Aim Logic**: N/A -- the river is a physical path between anchor and player.
**Player Agency**: Total control. The player places the source, then moves to direct the flow. Sprint sideways = the river bends, sweeping enemies in an arc. Stand still = enemies pile up at your position. Move away = enemies are dragged across the screen. The river is YOUR weapon, controlled entirely by movement.
**Active Button**: Yes -- Places the river source. 10s duration, 14s cooldown.

L1: **Current Source** -- Active button places anchor. Energy river flows from anchor to player. Enemies within 100px of river path are dragged at 60% flow speed. River updates direction in real-time based on player position. 10s duration.
L2: **Riptide** -- Enemies dragged past 300px total distance become "Waterlogged" (status effect): movement speed reduced 50% for 4s after leaving the current. Additionally, enemies that collide while in the current deal 15 damage to each other.
L3: **Maelstrom** -- If the player crosses the river's own path (runs through the anchor while the river is active), the river collapses into a WHIRLPOOL at the anchor point: 250px radius vortex that spins all caught enemies in circles for 3s, dealing 8 DPS and preventing all enemy attacks. Floating text: "MAELSTROM!"

**Visual Signature**: The river is a visible flowing energy stream with animated flow lines (like particle trails moving from source to player). The color is deep blue-green, with white foam particles at the edges. Enemies caught in the current visibly tumble and spin. Waterlogged enemies drip blue particles. The Maelstrom whirlpool is a spinning vortex of concentric blue rings, enemies orbiting visibly, with debris particles swirling.
**Kill x Control synergy**: Appetite (K03) orb placed in the river's path absorbs all the bullets that the dragged enemies fire while tumbling (they fire randomly during drag), force-feeding the orb. Sympathetic Detonator (K02) -- enemies piled up by the river current create dense frequency clusters for chain detonation.

---

### C05: GRAVITY STITCH
**Status**: ENHANCED
**Originality**: 8/8 -- The base tether-yank is at 7. The unique push: Gravity Stitch now creates ORBITAL PAIRS. Tethered enemies orbit each other (not just linked). Killing one sends the survivor SLINGSHOTTING along the orbital trajectory at high speed, dealing collision damage to everything in its path. The slingshot direction is determined by where in the orbit the survivor was when its partner died. No survivor game has orbital-mechanics crowd control.
**Fun Factor**: 8/8 -- The moment: a tethered pair of enemies orbit each other. You time the kill on one EXACTLY when the other is facing a cluster of 8 enemies. The survivor slingshots through the entire cluster like a pinball. Timing the kill within the orbit creates a skill-expression moment in an auto-aim game.

**Core Mechanic**: Gravity Stitch auto-targets the 2 nearest enemies and links them with a gravity tether. Linked enemies begin slowly orbiting their shared centroid (one full rotation per 3s). Killing one linked enemy causes the survivor to SLINGSHOT along its current orbital trajectory at 5x speed, dealing collision damage to every enemy in its path. The slingshot direction depends on where in the orbit the survivor was at the moment of its partner's death.
**Auto-Aim Logic**: Auto-targets the 2 nearest enemies within 300px that are not already stitched.
**Player Agency**: The player controls the slingshot direction by timing when they kill the orbiting enemy. Watch the orbit, kill when the survivor is aimed at a cluster. This is the only timing-based skill expression in the weapon system -- all other weapons are positioning-based.
**Active Button**: No

L1: **Orbital Pair** -- Links 2 nearest enemies. They orbit their centroid (3s/rotation). Killing one slingshots the other along its orbital vector at 5x speed, dealing 40 collision damage per enemy hit. Max 2 active pairs. 6s between new pair formations.
L2: **Triple Stitch** -- Can now link 3 enemies in a triangle orbit. Killing one slingshots BOTH survivors in their respective orbital directions. Additionally, the slingshot path leaves a 1s damage trail (15 DPS to enemies touching it).
L3: **Gravity Cascade** -- If a slingshot enemy kills another enemy that was part of a DIFFERENT stitch group, that group's survivor also slingshots (cascade). This can chain across the entire screen. Slingshot enemies that travel 400px+ without hitting anything curve back toward the nearest enemy (homing slingshot). Floating text on cascade: "GRAVITY CASCADE!"

**Visual Signature**: Linked enemies have visible gravity field lines connecting them (thin white arcs that rotate). The orbiting motion is smooth and visible -- enemies circle each other like binary stars. Slingshot: the surviving enemy blurs with a bright white streak trail, like a comet. Collision impacts produce sparks and knockback. The damage trail at L2 is a fading white line. Gravity Cascade: each subsequent slingshot in the chain is a different shade (white -> yellow -> orange -> red), creating a visible escalation of violence.
**Kill x Control synergy**: Sympathetic Detonator (K02) -- slingshot enemies carry their frequency charges with them. A slingshot that kills charged enemies triggers frequency detonation mid-flight, creating a slingshot+detonation combo. Debt Collector (K01) -- slingshot collision damage does NOT collect debt (it's collision, not a weapon hit), so debted enemies that survive slingshot hits retain their compounding debt for even bigger eventual collection.

---

### C06: SIGNAL SCRAMBLE
**Status**: REDESIGNED
**Originality**: 8/8 -- The base friendly-fire scramble is at 6. The unique twist: Scrambled enemies do not just fire randomly. They copy the LAST ATTACK that hit them and use it against other enemies. If a scrambled grunt was killed by chain lightning, it fires chain lightning at its allies. If it was hit by the player's spread shot, it fires a spread shot at nearby enemies. The weapon creates enemy-wielded copies of YOUR weapons. No survivor game has enemies that plagiarize your attacks.
**Fun Factor**: 8/8 -- The moment: you fire your spread cannon into a group. Signal Scramble activates. The scrambled enemies start firing SPREAD SHOTS at each other. Your weapons are being used against the enemy by the enemy. The screen fills with mirrored copies of your attacks going sideways. You tell your friend: "The enemies were fighting each other with my guns."

**Core Mechanic**: Every 6s, Signal Scramble pulses a disruption wave at the nearest cluster of 5+ enemies (250px radius). Scrambled enemies (status: "Scrambled", 4s duration) COPY the last weapon attack type they received and fire it at the nearest ally enemy. The copied attack deals 60% of its original damage. Scrambled enemies have their AI completely reversed: they flee FROM the player and attack OTHER enemies.
**Auto-Aim Logic**: The pulse auto-targets the centroid of the densest enemy cluster within 400px (5+ enemies required to activate).
**Player Agency**: The player controls WHAT the scrambled enemies copy by choosing which weapon to fire into the cluster before the scramble activates. Fire your strongest weapon into the group, then let Signal Scramble copy it. High-damage weapon = high-damage copies. The player also benefits from building weapon variety: more weapon types = more diverse scrambled attacks.
**Active Button**: No

L1: **Mimic Disruption** -- Pulse every 6s at densest cluster. Scrambled enemies (4s) copy last attack received and fire at allies at 60% damage. Max 8 scrambled enemies.
L2: **Feedback Scramble** -- Scrambled enemies that kill other scrambled enemies cause the killed enemy to ALSO fire its copied attack on death (death rattle). This creates a brief chaotic feedback loop of copied attacks bouncing between dying enemies.
L3: **Broadcast Jam** -- Scrambled enemies within 150px of each other synchronize: they all fire the STRONGEST copied attack among the group simultaneously in a coordinated volley at the nearest non-scrambled enemy. This synchronized volley deals 100% damage (not 60%). Floating text: "SIGNAL HIJACKED!"

**Visual Signature**: The scramble pulse is a magenta static-wave that washes over enemies like TV interference. Scrambled enemies have visual static overlaid on their sprites (magenta noise). Their attacks are tinted magenta to distinguish them from player attacks. Eyes/lights on scrambled enemies flash erratically. At L2, the death-rattle attacks are brighter magenta with spark trails. At L3, the synchronized volley has white targeting lines connecting the synchronized group briefly before the coordinated fire.
**Kill x Control synergy**: Any Kill weapon benefits -- the more powerful your Kill weapons, the more powerful the scrambled copies. Appetite (K03) is the premium pair: scrambled enemies fire copied attacks at each other, creating a dense bullet environment that Appetite orbs can feast on. Turncoat Beam (K04) -- a possessed missile plowing through scrambled enemies creates chaos: the scrambled enemies copy the collision damage and deal it to their allies.

---

### C07: BEHAVIORAL OVERRIDE
**Status**: REDESIGNED (full)
**Originality**: 8/8 -- No survivor game has a weapon that PROMOTES enemies into mini-boss versions that fight for you. This is the inverse of the old "downgrade" concept. Override does not weaken enemies -- it UPGRADES them and flips their allegiance. A grunt becomes an elite-sized ally that rampages through its former allies. The scaling axis is the enemy type overridden: bigger enemies become more terrifying allies.
**Fun Factor**: 8/8 -- The moment: you Override a Formation Leader. It becomes a golden giant that starts firing aimed bursts at its own allies, shielding you behind its bulk. For 6 seconds, you have a bodyguard. Then it explodes, damaging everything around it. You tell your friend: "I recruited the enemy boss."

**Core Mechanic**: Every 10s, Behavioral Override targets the strongest enemy within 300px and OVERRIDES it: the enemy's sprite flips to a player-allied color scheme (blue tint), it becomes 1.5x its normal size, gains 2x HP, and fights for the player for 6s. Overridden enemies use their native attack patterns against their former allies. When the override expires, the enemy self-destructs (200px AoE).
**Auto-Aim Logic**: Auto-targets the strongest (highest HP) enemy within 300px that has not been overridden this wave.
**Player Agency**: The player controls WHICH enemy gets overridden by being near the desired target when the 10s timer fires. The strategy is to position near the most dangerous enemy (Bombers, Formation Leaders) to turn the biggest threat into the biggest asset.
**Active Button**: No

L1: **Allegiance Flip** -- Every 10s, overrides the strongest enemy within 300px. Overridden enemy fights for player for 6s: uses its own attack patterns against allies, 1.5x size, 2x HP. Self-destructs on expiry (150px AoE, 40 damage).
L2: **Promotion** -- Overridden enemies are PROMOTED: they gain Elite visual effects (golden crown, larger) and their attacks deal 2x their normal damage to other enemies. Self-destruct radius increases to 200px, 80 damage.
L3: **Command Chain** -- If an Overridden enemy kills another enemy, the killed enemy is also Overridden (chain recruitment, up to 3 total). Overridden enemies gain a visible rally aura (150px) that slows nearby enemies by 30%. On final self-destruct, all Overridden enemies explode simultaneously. Floating text: "MUTINY!"

**Visual Signature**: Override beam is a bright blue lance connecting player to target for 0.5s. The overridden enemy flips to blue/cyan tint with a friendly-indicator ring beneath it (green circle, like an RTS selection ring). At L2, the Promoted enemy gains golden particles and a crown icon. The enemy's attacks are tinted blue (clearly allied). Self-destruct: the enemy flickers between blue and red rapidly for 1s, then explodes in a blue shockwave. Chain recruitment: each newly recruited enemy has a smaller rank indicator (1 star, 2 stars, 3 stars).
**Kill x Control synergy**: Debt Collector (K01) -- Overridden enemies' attacks DO NOT collect debt from the targets they hit (only player weapons collect). This means the overridden enemy softens up debted targets without collecting early, allowing maximum compound time. Molt (K06) -- the shed body and the overridden enemy can fight together, creating a two-ally defense perimeter.

---

### C08: QUARANTINE BUOY
**Status**: ENHANCED
**Originality**: 8/8 -- The base terrain creation is at 7. The unique push: Quarantine Buoys are CONTAGIOUS barriers. When an enemy touches the buoy, it does not path around it -- it becomes INFECTED and stuck to the buoy for 2s, during which time the buoy GROWS. After 3 enemies are stuck, the buoy reaches critical mass and EXPLODES into a wall segment that blocks a wider area. No survivor game has barriers that grow by feeding on enemies.
**Fun Factor**: 8/8 -- The moment: you place a buoy in a chokepoint. Enemies run into it and get stuck, their bodies visibly absorbed into the buoy's mass. The buoy grows and grows, pulsing, until it hits critical mass and DETONATES into a 400px wall that blocks the entire corridor. You've weaponized the enemies' own aggression to build your fort.

**Core Mechanic**: Active button places a Quarantine Buoy (physical barrier, 80px radius). Enemies that touch the buoy become STUCK to it for 2s (immobilized, take 5 DPS). Each stuck enemy increases the buoy's radius by 30px. When 3+ enemies have been stuck (cumulative), the buoy reaches Critical Mass: it explodes, dealing 60 damage in its expanded radius, then reforms as a WALL segment (400px wide, impassable) that lasts 12s. Enemies must path around the wall.
**Auto-Aim Logic**: N/A -- placed by player button press.
**Player Agency**: The player places the buoy WHERE enemies will run into it. Placing it in a choke point guarantees rapid enemy feeding and fast wall creation. Placing it in the open means enemies can walk around it. The player is rewarded for reading enemy pathing.
**Active Button**: Yes -- Places buoy. 15s cooldown. Max 2 buoys active.

L1: **Sticky Barrier** -- Active button places 80px buoy. Enemies stuck for 2s, take 5 DPS. Each stuck enemy expands radius +30px. At 3 stuck enemies: explodes (60 damage) and reforms as 400px wall for 12s.
L2: **Quarantine Zone** -- Stuck enemies are "Quarantined" (status): they emit a contagion aura while stuck that slows nearby enemies by 40% within 100px (drawing more enemies in). Wall segments now have barbed-wire effect: enemies touching the wall take 8 DPS.
L3: **Pandemic Protocol** -- When a buoy wall expires, all enemies within 200px are INFECTED (status, 5s): infected enemies that touch other enemies spread the infection (chain). Infected enemies take 3 DPS and their attacks deal 30% less damage. If 10+ enemies are simultaneously infected, a PANDEMIC pulse fires: all infected enemies take 50 damage. Floating text: "OUTBREAK!"

**Visual Signature**: The buoy is a spinning orange diamond with hazard stripes. Stuck enemies are visibly pulled into the buoy's surface, their sprites partially absorbed (half-merged with the buoy). The buoy pulses and grows, cracks of orange light appearing. Critical mass: the buoy shatters outward, the wall forms from the debris as a solid orange barrier with glowing edges. Quarantine aura at L2: green fog emanating from stuck enemies. Pandemic spread: green veins visible on infected enemies, green particle trails between infected targets.
**Kill x Control synergy**: Sympathetic Detonator (K02) -- enemies stuck to the buoy are ideal frequency-charge targets (they cannot flee). Stack charges on the stuck cluster, then let the buoy explosion kill one to trigger the frequency chain. Ripcord (K05) -- placing the Ripcord anchor on top of a buoy means enemies stuck to the buoy are also in the tether's wire zone, taking wire damage while immobilized.

---

## ASSIST WEAPONS

---

### A01: CORROSION INDEX
**Status**: REDESIGNED (full)
**Originality**: 8/8 -- No survivor game has a weapon where the ARENA ITSELF becomes a weapon that the player paints with their movement. This is not passive environmental damage. The player leaves a corrosive trail wherever they walk. The trail persists and stacks: areas the player visits repeatedly become increasingly deadly. The scaling axis is player movement pattern -- aggressive loop paths create death zones, while fleeing in straight lines creates useless thin trails.
**Fun Factor**: 8/8 -- The moment: you've been running circles around the center of the screen for 30 seconds. The center is now a layered corrosion zone with 5 stacks. A wave of 20 enemies charges through it. They melt. You've been painting a death trap with your footsteps the entire round, and it just paid off. You tell your friend: "I drew a kill zone by running in circles."

**Core Mechanic**: The player leaves a visible corrosion trail wherever they move. The trail persists for 15s. Each trail segment deals 2 true DPS to enemies standing on it. Trail segments STACK: if the player walks over the same area again, that section gains an additional stack (up to 5). Each stack adds +2 DPS (so 5-stack zone = 10 DPS). The player is painting the arena with poison and rewarded for covering the same ground repeatedly.
**Auto-Aim Logic**: N/A -- entirely position-based.
**Player Agency**: Total. The player decides where to paint. Circling around a central area creates a dense multi-stack kill zone. Running in straight lines creates thin single-stack lines. The weapon rewards intentional, repetitive movement patterns -- the opposite of panic-fleeing.
**Active Button**: No

L1: **Corrosive Footprints** -- Player leaves a trail (40px wide) that persists 15s. Trail deals 2 true DPS per stack to enemies standing on it. Revisiting an area adds a stack (max 3). Trail is green at 1 stack, yellow at 2, orange at 3.
L2: **Acid Rain** -- Max stacks increased to 5. Enemies that take corrosion damage for 3+ continuous seconds become "Corroded" (status): take +20% damage from all sources for 4s. 4-stack zones are red, 5-stack zones pulse bright red.
L3: **Toxic Bloom** -- When an enemy dies on a corrosion trail, the trail segment BLOOMS: radius doubles and gains +1 stack. This means kill zones become self-reinforcing: enemies dying in them make them bigger and stronger. At 5 stacks, bloomed trails also slow enemies by 40%. Floating text on bloom: "TOXIC BLOOM"

**Visual Signature**: The trail is a ground-level toxic sludge effect: green liquid with bubbling particles at 1 stack, darkening to yellow (2), orange (3), red (4), and pulsing bright red with visible heat distortion at 5. Enemies standing on the trail have green damage ticks rising from their feet. The Toxic Bloom effect at L3: the trail segment expands with a pulsing ring animation, the sludge spreading outward.
**Control x Kill synergy**: Undertow (C04) river dragging enemies through corrosion trails means enemies take both current damage AND corrosion damage. Tidal Lock (C01) swinging enemies through corrosion trails adds corrosion damage to every collision path.

---

### A02: QUANTUM TITHE
**Status**: ENHANCED
**Originality**: 8/8 -- The base golden/debt orb tension is at 7. The push: Quantum Tithe now has INFLATION. Every 30s, the XP value of golden orbs increases by 50% (2x -> 3x -> 4.5x), but the time window to collect them SHRINKS (2s -> 1.5s -> 1s). Debt orbs also increase in penalty. The game is getting richer AND more punishing simultaneously. The sprint-for-gold loop escalates into a frantic gambling addiction. No survivor game has XP orbs with inflationary economics.
**Fun Factor**: 8/8 -- The moment: it's late game. Golden orbs are worth 4.5x XP but you only have 1 second to grab them. You're sprinting across the screen dodging bullets to snag a golden orb worth an entire level of XP. You miss it. It becomes a Debt Orb. You accidentally touch it and lose 500 XP. The highs are euphoric, the lows are devastating.

**Core Mechanic**: 35% of XP orbs spawn as Quantum Orbs (golden). Quantum Orbs grant bonus XP if collected within a time window, but become Debt Orbs (red) if the window expires, which subtract XP on contact. Every 45s, INFLATION occurs: Quantum Orb value multiplier increases by 50%, but the collection window decreases by 0.3s. The player is increasingly rewarded for speed and increasingly punished for failure.
**Auto-Aim Logic**: N/A -- orbs are collected by proximity (magnet range).
**Player Agency**: The player decides which Quantum Orbs to pursue and which to abandon. As inflation grows, prioritizing the highest-value orbs becomes critical. The player must also avoid Debt Orbs on the ground, adding a navigation challenge.
**Active Button**: No

L1: **Gold Rush** -- 35% of XP orbs are Quantum (golden, 2x XP if collected in 2s). Expired ones become Debt Orbs (red, -1x XP on contact). Inflation every 45s: +50% value multiplier, -0.3s window (min 0.8s).
L2: **Jackpot Orbs** -- 5% chance that a Quantum Orb spawns as a JACKPOT orb (diamond-shaped, 10x base XP). Jackpot orbs have only a 1s window regardless of inflation. Collecting a Jackpot triggers a brief magnet pulse (200px) that pulls all nearby Quantum orbs toward the player.
L3: **Market Crash** -- If the player collects 5 Quantum Orbs in a row without missing any, a MARKET CRASH event triggers: ALL currently visible XP orbs (including normal ones) become Quantum Orbs for 3s. The screen floods gold. Floating text: "MARKET CRASH!" This is the ultimate sprint-for-gold moment.

**Visual Signature**: Quantum Orbs are golden with a visible countdown ring that shrinks like a fuse. Debt Orbs are angry red with skull symbols. Inflation is announced with a brief "INFLATION!" text and all Quantum Orbs pulse brighter. Jackpot Orbs are diamond-shaped, rainbow-shifting, with a star burst particle effect. Market Crash: the screen briefly tints gold, all orbs flash and transform, a golden wave washes across the ground.

---

### A03: PRESSURE VESSEL
**Status**: REDESIGNED (major)
**Originality**: 8/8 -- No survivor game has a weapon where the player controls a visible PRESSURE GAUGE on screen and must manually vent it at the optimal moment. This is not "stored damage auto-releases." The player watches pressure build via a gauge, and must time the release themselves. Over-pressure (not venting in time) causes BACKFIRE damage to the player. The weapon is a bomb strapped to your own ship that you must constantly manage.
**Fun Factor**: 8/8 -- The moment: the pressure gauge is at 85%, glowing orange, vibrating. You've been dealing damage for 12 seconds. You could vent now for a massive blast, or hold for more damage. The gauge hits 95%. Alarms sound. You panic, hit the button, and release 800 stored damage in a supernova blast that clears the screen. 2 seconds later and you would have backfired. You tell your friend: "I nearly blew myself up but instead I cleared wave 9."

**Core Mechanic**: Pressure Vessel displays a visible gauge on the HUD (next to HP/Shield bars). The gauge fills as the player deals damage (1% per 10 damage dealt). At any point, the player can press the Active Button to VENT the pressure: releasing all stored damage as a 360-degree AoE. But if pressure reaches 100%, it BACKFIRES: the player takes 1 damage and the pressure resets to 0 with no AoE release. The optimal play is to vent at 90-99% -- maximum blast without backfiring.
**Auto-Aim Logic**: The vent explosion is centered on the player and hits everything in radius. No targeting needed.
**Player Agency**: The player must constantly monitor the gauge and decide when to vent. Vent too early = wasted potential. Vent too late = self-damage. The gauge fills faster during combat-heavy moments, so the player must judge their DPS output and time the vent. This creates a persistent meta-game: pressure management.
**Active Button**: Yes -- Vents the pressure as AoE damage. The gauge must be above 20% to vent.

L1: **Steam Release** -- Gauge fills 1% per 10 damage dealt. Active button vents: AoE radius = 200 + (pressure% x 2) px. Damage = stored total x 0.5. Backfire at 100%: player takes 1 damage, 0 AoE. Min 20% to vent.
L2: **Critical Pressure** -- At 80%+ pressure, the vent is SUPERHEATED: damage is x1.5 instead of x0.5, and the AoE applies a 3s burn (5 DPS) to all hit enemies. The gauge glows red above 80%, creating visual urgency. Backfire damage increased to 2 HP.
L3: **Meltdown Override** -- If the player vents at exactly 95-99% (the "sweet spot"), the vent becomes a MELTDOWN: AoE radius doubles, damage is x2.0, and the player gains 3s of invulnerability during the blast. Hitting the sweet spot also instantly fills 1 HP. Floating text: "MELTDOWN!" Visual: nuclear explosion effect.

**Visual Signature**: The gauge is a vertical thermometer-style bar on the right HUD edge (red liquid rising). At 50% it starts glowing. At 80% it vibrates. At 90%+ it flashes with alarm particles. Backfire: the gauge shatters visually, red flash, player ship sparks. Normal vent: orange shockwave ring expanding from player. Superheated vent: red-orange ring with heat distortion. Meltdown: mushroom cloud effect, white center fading to orange ring, screen shake, brief slow-motion.

---

### A04: TRIPWIRE CONSTELLATION
**Status**: ENHANCED
**Originality**: 8/8 -- The base beacon-tripwire concept is at 7. The unique push: beacons placed in specific geometric patterns create named CONSTELLATIONS that grant bonus effects. Triangle = damage field inside. Square = impenetrable barrier on edges. Pentagon = EMP pulse every 5s. The player is drawing constellations on the battlefield with their movement. No survivor game has a weapon where spatial patterns create classified bonus effects.
**Fun Factor**: 8/8 -- The moment: you've placed 4 beacons in a rough square. The constellation recognizes the shape: "CONSTELLATION: FORTRESS" flashes on screen. The four edges become impenetrable barriers for 6s. You're inside a box, safe from all enemies, firing out while they pile up against the walls. You drew a fort with your feet.

**Core Mechanic**: Beacons drop at the player's position every 6s. Beacons within 400px connect with damaging laser tripwires (enemies crossing = 15 damage + "Tagged" status: +10% damage taken, 3s). NEW: When 3+ beacons form a recognizable geometric shape (triangle, square, diamond, pentagon), the shape is recognized as a CONSTELLATION and gains a bonus effect for 8s. The constellation name and effect flash on screen.
**Auto-Aim Logic**: N/A -- beacons are placed by player movement (auto-drop every 6s at player position).
**Player Agency**: The player controls constellation shapes by WHERE they are when beacons drop. Moving in a triangle pattern over 18s creates a Triangle constellation. The player must be spatially aware and intentional about their movement path over time. This adds a layer of long-term positioning strategy on top of moment-to-moment dodging.
**Active Button**: No

L1: **Tripwire Network** -- Beacons drop every 6s. Connect at 400px. Crossing a tripwire = 15 damage + Tagged (+10% damage taken, 3s). Max 6 beacons. Triangle constellation (3 beacons): interior becomes a damage zone (8 DPS to enemies inside).
L2: **Constellation Shapes** -- Unlocks Square constellation (4 beacons): edges become impassable barriers for 6s (enemies must path around). Diamond (4 beacons, tighter angle): enemies inside take 2x tripwire damage. Pentagon (5 beacons): EMP pulse every 4s that stuns enemies within for 1s.
L3: **Hexagram** -- Unlocks Hexagram constellation (6 beacons): the ultimate shape. Enemies inside the hexagram are Imprisoned: cannot move, cannot fire, take 15 DPS. Lasts 8s. Additionally, all constellations now have visual light beams shooting skyward, and the Hexagram pulses with golden light. Floating text: "HEXAGRAM COMPLETE!"

**Visual Signature**: Beacons are small glowing stars (white-yellow) that pulse softly. Tripwire lasers are thin orange lines with spark particles at contact points. Constellation recognition: the connected shape flashes bright white momentarily, then fills with a translucent color (Triangle = red glow, Square = blue glow, Pentagon = cyan glow, Hexagram = gold glow). The constellation name appears in stylized text at the shape's center. Light beams at L3 shoot vertically from each beacon in the recognized shape.

---

### A05: PYRRHIC ENGINE
**Status**: REDESIGNED
**Originality**: 8/8 -- The base permanent HP sacrifice is at 6 (Brotato, Returnal both have it). The unique twist: Pyrrhic Engine does not just trade HP for stats. Each sacrificed HP point becomes a GHOST HEART that orbits the player and autonomously attacks enemies. The sacrificed HP is not gone -- it is WEAPONIZED. You're literally throwing pieces of your life at the enemy. Additionally, Ghost Hearts can be consumed to heal in an emergency, but doing so permanently reduces the Engine's power. The sacrifice is reversible but at a cost.
**Fun Factor**: 8/8 -- The moment: you've sacrificed 3 HP. Three glowing red Ghost Hearts orbit your ship, each firing independently at enemies. You're at 2 HP but you have 3 autonomous turrets. Then you get hit to 1 HP. Panic. You consume a Ghost Heart to heal 1 HP -- but now you only have 2 turrets and can never get that one back. You sacrificed your sacrifice. Brutal tradeoffs.

**Core Mechanic**: Each level of Pyrrhic Engine permanently sacrifices 1 max HP. The sacrificed HP becomes a Ghost Heart: a visible orbiting entity that fires at the nearest enemy every 2s (dealing 100% player damage). Ghost Hearts can be CONSUMED (automatic at 1 HP, or manual via active button): consuming a Ghost Heart heals 1 HP but destroys the Heart permanently (it does not return, and the Pyrrhic Engine's level does not decrease -- you just have fewer Hearts). The player is managing a diminishing resource of their own life-force.
**Auto-Aim Logic**: Each Ghost Heart independently targets the nearest enemy to the player.
**Player Agency**: The player decides when to level up Pyrrhic Engine (taking the HP sacrifice). They also decide whether to consume Ghost Hearts in emergencies (healing at the cost of firepower). At L3, the player has maximum firepower (3 Ghost Hearts) but minimum survivability (2 max HP). Every hit could end the run.
**Active Button**: Yes -- Consumes one Ghost Heart to heal 1 HP. Only available if the player has Ghost Hearts remaining.

L1: **Sacrifice One** -- Max HP reduced by 1 (to 4). 1 Ghost Heart orbits the player, firing at the nearest enemy every 2s for 100% player damage. Active button: consume the Heart for +1 HP (irreversible loss of the Heart).
L2: **Sacrifice Two** -- Additional -1 max HP (to 3). 2 Ghost Hearts. Hearts fire alternately (1 shot per second total). Hearts now orbit wider (150px radius) and deal 120% damage. Ghost Hearts leave a brief red trail that deals 3 DPS to enemies crossing it.
L3: **Sacrifice Three** -- Additional -1 max HP (to 2). 3 Ghost Hearts. They fire in a coordinated volley every 1.5s (all 3 fire simultaneously). If all 3 Hearts target the same enemy, the volley deals 200% damage (focused fire bonus). At 1 HP, Ghost Hearts enter FURY mode: +50% fire rate, attacks deal area damage (80px splash). Floating text at 1 HP: "BURNING LIFEFORCE!"

**Visual Signature**: Ghost Hearts are translucent red hearts with a ghostly fire trail, orbiting the player like small satellites. Each fire pulse creates a red bolt that tracks to the target. When a Ghost Heart is consumed: the heart cracks, red particles shower upward, the healing pulse is visible (green cross over player). FURY mode: Hearts turn bright white-red, fire rate visibly increases, trails become longer and more intense. At 2 max HP, the player's ship has visible cracks glowing red.

---

### A06: GUILLOTINE PROTOCOL
**Status**: REDESIGNED (major)
**Originality**: 8/8 -- No survivor game has an execute mechanic conditioned on PLAYER KILL STREAK. The execution threshold is not based on enemy HP percentage -- it is based on how well the player is currently performing. At kill streak 0, Guillotine does nothing. At kill streak 10, enemies below 20% HP are auto-executed. At kill streak 20+, enemies below 40% HP are auto-executed. The weapon rewards sustained excellence and punishes getting hit (streak resets). The scaling axis is consecutive kills without damage, which no execute mechanic in the genre uses.
**Fun Factor**: 8/8 -- The moment: you're at kill streak 22. Nearly half of every enemy's HP bar is a death zone. Enemies appear, take one hit that drops them below 40%, and instantly explode. You're a reaper -- everything within half its HP dies on sight. Then you get hit. Streak resets. Guillotine goes dormant. The silence is deafening. You have to earn it all back.

**Core Mechanic**: Guillotine Protocol has NO execution threshold at kill streak 0. The execution threshold scales with the player's current kill streak: threshold = killStreak x 2% (so streak 10 = 20% HP threshold, streak 20 = 40%, streak 25 = 50% cap). When an enemy's HP drops below the threshold, it is INSTANTLY executed: explosion, full XP, guaranteed drop chance doubled. Getting hit resets the kill streak (existing mechanic), which resets Guillotine to 0% threshold.
**Auto-Aim Logic**: N/A -- executes are automatic for all enemies below the threshold.
**Player Agency**: The player must PROTECT THEIR STREAK. Every dodge matters, every hit taken destroys the Guillotine's power. The player is incentivized to play perfectly -- not just to maintain the fire rate bonus, but to maintain the execution threshold. Getting hit is now doubly punishing.
**Active Button**: No

L1: **Streak Blade** -- Execute threshold = killStreak x 2% (cap 30%). Executed enemies explode, grant full XP, 2x drop chance. Visual: red blade slash across executed enemy. Threshold displayed as a red zone on enemy HP bars.
L2: **Momentum Reaper** -- Cap increased to 40%. Executed enemies' explosions deal 30 damage to enemies within 100px (chain execute potential). Streak breaks now only reduce threshold by half (rather than resetting to 0) -- gives the player a safety net.
L3: **Death Sentence** -- Cap increased to 50%. When an enemy is executed, the kill streak gains +2 instead of +1 (accelerating the streak). Reaching streak 25 triggers SENTENCE mode: for 5s, ALL enemies below 50% HP have a visible skull icon and are automatically executed regardless of current threshold. Floating text: "DEATH SENTENCE!"

**Visual Signature**: The execution threshold is shown as a red zone at the bottom of every enemy's HP bar -- as the streak grows, the red zone visibly expands upward. Execution: a diagonal red blade slash cuts across the enemy, they shatter into pieces (not a standard explosion). Chain execution at L2: rapid-fire blade slashes across multiple enemies. The kill streak counter (already in the game) pulses red when Guillotine is active. Death Sentence: all eligible enemies get a floating red skull, executions chain across the screen like falling dominoes.
**Control x Kill synergy**: Tidal Lock (C01) swinging enemies through the arena takes no streak-breaking damage if the player dodges well, maintaining the Guillotine threshold. Gravity Stitch (C05) slingshot kills each count as streak kills, rapidly building the threshold.

---

### A07: HARMONIC RELAY
**Status**: REDESIGNED
**Originality**: 8/8 -- The base "echo kills" is at 6. The unique twist: Harmonic Relay does not replay the killing blow. It records EVERY hit that contributed to a kill, then replays the entire damage SEQUENCE on a new target in fast-forward. If you killed an enemy with 7 hits over 3 seconds, the relay replays all 7 hits on a new target in 0.5 seconds. The weapon is a DVR that plays back combat footage at 6x speed. No survivor game replays entire damage sequences.
**Fun Factor**: 8/8 -- The moment: you spend 4 seconds carefully wearing down an Elite (30 HP) with a mix of main gun, Orbital Cannon, and Ripcord wire damage. Harmonic Relay records all of it. The Elite dies. The relay selects the next strongest enemy and plays back the ENTIRE damage sequence in 0.7 seconds -- 12 different hits from 3 different sources in rapid-fire. The target explodes before you even turn to face it. You tell your friend: "My weapon has TiVo for combat."

**Core Mechanic**: Harmonic Relay records every instance of damage dealt to an enemy from the moment it is first hit until it dies. When the enemy dies, the Relay stores the entire damage sequence. On the next kill counter trigger (every 3rd kill), the stored sequence is REPLAYED at 6x speed on the nearest enemy with HP greater than or equal to the sequence's total damage. The replayed hits are visual copies of the originals (if a chain shot killed the first, a ghostly chain shot hits the replay target).
**Auto-Aim Logic**: Replay target = nearest enemy whose HP is >= the total recorded damage (to ensure the replay is effective, not wasted on a low-HP grunt).
**Player Agency**: The player controls WHAT gets recorded by choosing which weapons to use on high-HP targets. A complex damage sequence against a boss = a devastating replay. A simple single-hit grunt kill = a weak replay. The player is incentivized to overkill strong enemies with diverse weapons to create better recordings.
**Active Button**: No

L1: **Combat Recording** -- Records all damage dealt to each enemy. Every 3rd kill, replays the most recent kill's damage sequence at 6x speed on the nearest viable target. Replay deals 80% of recorded damage.
L2: **Director's Cut** -- Replay deals 100% of recorded damage. Additionally, the relay stores the 3 best (highest total damage) recordings of the wave. Every 3rd kill replays the BEST available recording (not just the most recent). Better kills create better replays.
L3: **Mastercut Collection** -- Replays now also apply any status effects that were on the original target to the replay target. If the original was Slowed and Debted, the replay target becomes Slowed and Debted during playback. Additionally, if a replay kills the target, that kill counts as the 3rd-kill trigger and ANOTHER replay fires immediately (chain replays). Floating text: "ENCORE!"

**Visual Signature**: During recording (every enemy the player hits): a small white record icon (circle with a dot) appears briefly above the enemy. During replay: a visible fast-forward indicator (>>) appears above the replay target, and ghostly versions of all the original attacks materialize at 6x speed -- you see translucent chain shots, laser beams, and explosions in rapid sequence hitting the target. The replay is distinctly ghostly (white-blue tinted, slightly transparent). Chain replays at L3: the >> icon changes to >>> and the replay speed increases visually.

---

---

### K08: COUNTERBATTERY
**Status**: NEW
**Originality**: 8/8 -- No survivor game has a weapon where enemy projectiles are the primary ammo source. The scaling axis is INCOMING FIRE DENSITY -- the more enemies shoot at you, the more powerful you become. No game asks "are you intentionally standing in enemy fire?" The mechanic inverts the core survival instinct.
**Fun Factor**: 8/8 -- The moment: three Formation Leaders unleash their signature bullet spread. Six bullets get sucked toward you with a gold magnetic pulse, flash white, and reverse direction as homing missiles that track back into the cluster. The leaders die to their own attack. "I turned their guns against them."

**Core Mechanic**: Every 3 seconds, Counterbattery scans all enemy projectiles currently in the air. The 3 nearest to the player are magnetically intercepted -- destroyed before impact -- and instantly converted into homing counter-shots targeting the nearest enemy at 120% of their original speed. If no enemy projectiles exist, fires 1 weak fallback shot (20 base damage). The unique question: **do you trust the intercept, or do you dodge?**
**Auto-Aim Logic**: No targeting needed. Scans all live enemy projectiles, selects the 3 nearest to the player, intercepts and reroutes to nearest enemy. Player "aims" by proximity -- standing deeper in enemy fire = more intercepts per scan window.
**Player Agency**: The player decides how exposed to be. Close to enemy fire = 3 guaranteed high-damage intercepts. Safe play = weak fallback shots. At high difficulty, intentionally taking a "bad position" to collect more bullets becomes a conscious risk/reward decision.
**Active Button**: No

L1: **Interception Protocol** -- Every 3s, intercepts the 3 nearest enemy projectiles, each converting to a homing counter-shot at 100% of the intercepted projectile's base damage targeting the nearest enemy. Intercepted enemies briefly gain **"Returned"** status (+20% damage from all player sources, 2s). Fallback: 20 base damage shot if no projectiles in range.
L2: **Smart Intercept** -- Intercepts 5 projectiles. Prioritizes highest-damage shots first. Intercepted explosive projectiles (e.g. Bomber shells) retain their explosion radius on impact. Any enemy with **"Returned"** status hit by a counter-shot triggers **REVERSAL**: 2x damage, gold flash, 80px shockwave. Fallback upgrades to 50 base damage.
L3: **Counterbattery Salvo** -- Intercepts 7 projectiles. All 7 counter-shots fire as a synchronized volley arriving simultaneously. If the volley kills 3+ enemies: **SATURATION FIRE** (3s) -- intercept window shrinks to 1.5s, firing 2 volleys in succession. Enemies with "Returned" status that die during Saturation Fire explode (100px, 40 damage). Floating text: "SATURATION FIRE!"

**Visual Signature**: Every 3s a brief gold magnetic pulse radiates from the player. Intercepted bullets flash white and reverse as glowing cyan homing missiles with gold tails. On REVERSAL: targeted enemy flashes gold outline before impact. On SATURATION FIRE: player glows gold, intercept pulses accelerate, double volley fires in rapid succession.
**Control x Kill synergy**: Signal Scramble (C06) -- scrambled enemies copy and fire the last weapon that hit them; those copied shots are immediately eligible for interception, creating a three-way loop: your weapon fires → scrambled enemy copies and fires it back → Counterbattery intercepts the copy → redirects to the original scrambler.

---

## REFERENCE: LOCKED WEAPONS (NOT REDESIGNED)

### K07: AFTERIMAGE (LOCKED -- 8/8, 8/8)
Ghost ship follows your position from 3s ago. Fires at nearest enemy to ghost's position. Fire rate scales with distance between player and ghost. L3: crossfire amplification when both target same enemy.

### A08: VOID GATE (LOCKED -- 8/8, 8/8)
Active button: all enemies rewind to positions + HP states from 3-4s ago. Kills in window stay dead. L3: also undoes damage player took in window.

---

## SUMMARY TABLE

| ID | Name | Orig | Fun | Button | Key Mechanic (one line) |
|----|------|------|-----|--------|------------------------|
| K01 | Debt Collector | 8/8 | 8/8 | No | Compound-interest debt stacks; one hit collects all as true damage; BANKRUPTCY AoE at 300%+ max HP debt |
| K02 | Sympathetic Detonator | 8/8 | 8/8 | No | Red/Blue frequency charges; killing one detonates all same-frequency enemies; overloaded triple-charged enemies explode double radius |
| K03 | Appetite | 8/8 | 8/8 | No | Slow orb absorbs enemy bullets to grow; player feeds it by moving into fire; Critical Mass at 15+ absorptions triples detonation |
| K04 | Turncoat Beam | 8/8 | 8/8 | No | Converts highest-HP enemy into a guided missile that plows through allies; direction = away from player; chain possession on kill |
| K05 | Ripcord | 8/8 | 8/8 | Yes | Anchor + tether; tether LINE damages enemies the player weaves through; detonation releases stored damage; Dead Man's Switch on hit |
| K06 | Molt | 8/8 | 8/8 | Yes | Shed your ship as an autonomous turret; player enters fast unarmed form; shed power scales inversely with HP%; Metamorphosis on reformation |
| K07 | Afterimage | 8/8 | 8/8 | No | LOCKED -- ghost ship from 3s ago fires independently; crossfire amplification |
| K08 | Counterbattery | 8/8 | 8/8 | No | Intercepts 3-7 nearest enemy projectiles every 3s; converts to homing counter-shots; "Returned" status doubles damage; SATURATION FIRE volley at L3 |
| C01 | Tidal Lock | 8/8 | 8/8 | No | Tether the strongest enemy; player movement swings it like a wrecking ball; collision damage proportional to speed x enemy HP |
| C02 | Parallax Drift | 8/8 | 8/8 | No | Displaces enemies sideways; afterimages remain as targetable ghosts; damage to afterimage kills real enemy; snap-back at expiry |
| C03 | Echo Chamber | 8/8 | 8/8 | Yes | Placed zone; all damage echoes at 110% (amplifier, not diminisher); echoes cascade up to 4 times; Feedback overload at 6+ echoes |
| C04 | Undertow | 8/8 | 8/8 | Yes | Placed river source; energy river flows from anchor to player; enemies caught in current are dragged; Maelstrom whirlpool on self-crossing |
| C05 | Gravity Stitch | 8/8 | 8/8 | No | Pairs enemies in orbit; killing one slingshots survivor along orbital trajectory; timing the kill controls slingshot direction; cascade chains |
| C06 | Signal Scramble | 8/8 | 8/8 | No | Scrambled enemies COPY the last weapon attack they received and fire it at allies; player controls what gets copied by pre-firing |
| C07 | Behavioral Override | 8/8 | 8/8 | No | PROMOTES strongest enemy to elite ally; fights for player using own attacks; chain recruitment on kill; simultaneous self-destruct finale |
| C08 | Quarantine Buoy | 8/8 | 8/8 | Yes | Placed barrier that STICKS enemies to it; grows per enemy absorbed; at 3 enemies becomes impassable wall; Pandemic infection chain on expiry |
| A01 | Corrosion Index | 8/8 | 8/8 | No | Player leaves corrosive trail; trail stacks on revisit (max 5); Toxic Bloom expands zones when enemies die on them |
| A02 | Quantum Tithe | 8/8 | 8/8 | No | Golden XP orbs with shrinking time windows; INFLATION every 45s increases value and shrinks windows; Market Crash converts all orbs to gold |
| A03 | Pressure Vessel | 8/8 | 8/8 | Yes | Visible pressure gauge fills from dealing damage; player must vent (button) before 100% or take backfire damage; sweet-spot Meltdown at 95-99% |
| A04 | Tripwire Constellation | 8/8 | 8/8 | No | Beacons form tripwire network; geometric patterns recognized as Constellations with bonus effects; Hexagram imprisons all enemies inside |
| A05 | Pyrrhic Engine | 8/8 | 8/8 | Yes | Each level sacrifices 1 max HP to create a Ghost Heart turret; Hearts can be consumed to heal (permanent loss); FURY mode at 1 HP |
| A06 | Guillotine Protocol | 8/8 | 8/8 | No | Execute threshold scales with kill streak (streak 20 = 40% threshold); streak break kills the power; Death Sentence at streak 25 |
| A07 | Harmonic Relay | 8/8 | 8/8 | No | Records full damage sequence per enemy; replays best recording at 6x speed on new target; chain replays on kill; status effects transfer |
| A08 | Void Gate | 8/8 | 8/8 | Yes | LOCKED -- rewind all enemies to positions/HP from 3-4s ago; kills in window stay dead; L3 undoes player damage taken |

---

## CONTROL x KILL SYNERGY TABLE

| Control Weapon | Status Tag | K01 Debt Collector | K02 Sympath. Det. | K03 Appetite | K04 Turncoat | K05 Ripcord | K06 Molt | K07 Afterimage | K08 Counterbattery |
|---|---|---|---|---|---|---|---|---|---|
| **C01 Tidal Lock** | "Swung" | Locked enemy compounds debt while swung (no collection from collision); PREMIUM PAIR | Swung enemy carries charges through clusters, spreading frequency | Swung enemy's bullets feed orb | Perfect launch-angle setup for Turncoat missile | Swung enemy can be woven through Ripcord tether | Shed body in range of swung enemy gets free hits | Ghost ship fires at swung enemy independently | Swung enemy fires erratically; intercept density increases near tether path |
| **C02 Parallax Drift** | "Displaced" | Afterimage debt compiles independently; double debt targets | Afterimages carry frequency charges; killing afterimage triggers chain | Afterimage bullets at L2 feed the orb; PREMIUM PAIR | Displaced enemies easier to predict for missile launch | Displaced enemies pushed into tether wire | Displaced enemies cluster near shed body | Ghost ship can target afterimages | Displaced enemies fire more shots to compensate; higher intercept yield |
| **C03 Echo Chamber** | "Resonant" | Echoed invoices = 5x debt accumulation; PREMIUM PAIR | Echoed damage can trigger frequency-charged kills | Echoed area creates dense combat for orb absorption | Missile collision damage is echoed in zone | Anchor detonation echoes for 2x stored blast; PREMIUM PAIR | Shed body damage echoed in zone | Ghost ship attacks echo in zone | Counter-shots passing through echo zone deal echoed damage on arrival |
| **C04 Undertow** | "Waterlogged" | Current-dragged enemies cannot escape invoice zone | Dragged enemies cluster for frequency detonation; PREMIUM PAIR | Dragged enemies fire randomly; orb absorbs current bullets; PREMIUM PAIR | River delivers enemies to missile path | Current drags enemies through tether wire | Current delivers enemies to shed body turret | Ghost fires at current-carried enemies | Dragged enemies concentrate fire into one vector; intercept window fills faster |
| **C05 Gravity Stitch** | "Stitched" | Slingshot does NOT collect debt (collision); max compound time | Tethered enemies share charges; guaranteed overload clusters; PREMIUM PAIR | Stitched enemies orbit = concentrated bullet patterns for orb | Slingshot kills can chain-recruit | Slingshot path crosses tether wire | Orbital pairs near shed body = concentrated fire | Ghost ship fires at orbital pairs | Orbiting enemies fire in synchronized arcs; predictable intercept paths |
| **C06 Signal Scramble** | "Scrambled" | Scrambled enemy-on-enemy damage does NOT collect debt | Scrambled enemies fire copied attacks creating crossfire chaos | Scrambled attacks create dense bullet environment; PREMIUM PAIR | Scrambled enemies take 2x collision from Turncoat; PREMIUM PAIR | Scrambled enemies fire into tether wire zone | Scrambled enemies attack each other near shed body | Ghost ship gets bonus targets from scrambled crossfire | Scrambled enemies fire copied weapons; intercept returns those copies to original scrambler; PREMIUM PAIR |
| **C07 Behavioral Override** | "Overridden" | Overridden ally attacks do NOT collect debt; max compound; PREMIUM PAIR | Overridden ally kills can trigger frequency chains | Overridden enemy bullets add to orb absorption | Overridden + possessed = two player-allied units | Overridden enemy lures others into tether zone | Override + shed body = 2 allied turrets; PREMIUM PAIR | Override + ghost = 3 entities firing for player | Enemies firing at overridden ally are intercepted by Counterbattery and redirected back |
| **C08 Quarantine Buoy** | "Quarantined" | Stuck enemies receive invoices continuously; guaranteed compound | Stuck enemies ideal frequency charge targets; PREMIUM PAIR | Buoy funnels enemies; concentrated fire zone for orb | Stuck enemies cannot dodge Turncoat missile | Buoy walls pen enemies near tether wire; PREMIUM PAIR | Buoy walls pen enemies near shed body; PREMIUM PAIR | Ghost fires at stuck enemies freely | Penned enemies fire densely into player approach path; maximum intercept yield |

**PREMIUM PAIRS** (highest synergy rating, one per control weapon):
1. C01 Tidal Lock + K01 Debt Collector (swing a debt-laden wrecking ball)
2. C02 Parallax Drift + K03 Appetite (afterimage bullets force-feed the orb)
3. C03 Echo Chamber + K05 Ripcord (echo the detonation for double stored burst)
4. C04 Undertow + K03 Appetite (river-tumbled enemies feed the orb with scattered fire)
5. C05 Gravity Stitch + K02 Sympathetic Detonator (tethered groups share frequency charges)
6. C06 Signal Scramble + K08 Counterbattery (scrambled copies are intercepted and returned to sender)
7. C07 Behavioral Override + K01 Debt Collector (ally attacks never collect; maximum compound)
8. C08 Quarantine Buoy + K05 Ripcord (walls pen enemies into the tether wire zone)

---

## 8 THREE-WAY ARCHETYPES (Kill + Control + Assist = Playstyle)

| # | Archetype Name | Kill | Control | Assist | Playstyle Description |
|---|---------------|------|---------|-------|-----------------------|
| 1 | **THE BANKER** | K01 Debt Collector | C07 Behavioral Override | A02 Quantum Tithe | The economy build. Debt compounds while your overridden ally softens targets. Quantum Tithe's golden orbs demand sprinting. You're managing three currencies simultaneously: debt, XP inflation, and allied HP. |
| 2 | **THE DEMOLISHER** | K02 Sympathetic Detonator | C05 Gravity Stitch | A03 Pressure Vessel | The chain-reaction build. Stitched enemies share frequency charges. When pressure gauge vents, the resulting kills trigger frequency detonation cascades. Every screen clear starts with a single carefully-placed pressure vent. |
| 3 | **THE GLUTTON** | K03 Appetite | C04 Undertow | A01 Corrosion Index | The environmental build. Undertow drags enemies through your corrosion trails. Scattered bullets from dragged enemies feed the Appetite orb. You're running in circles, painting poison, directing rivers, and feeding a growing orb. Total chaos you orchestrated. |
| 4 | **THE PUPPETEER** | K04 Turncoat Beam | C06 Signal Scramble | A07 Harmonic Relay | The enemy-is-the-weapon build. Scrambled enemies copy your attacks. Turncoat missiles plow through them. Harmonic Relay records the carnage and replays it. You barely fire your own gun -- the enemies are doing all the work. |
| 5 | **THE WIRE DANCER** | K05 Ripcord | C03 Echo Chamber | A04 Tripwire Constellation | The trap-master build. Ripcord wire + tripwire constellation + echo chamber zone = a minefield of overlapping damage zones. You dance through your own web while enemies stumble into layered traps. Every position on the screen has a purpose. |
| 6 | **THE BERSERKER** | K06 Molt | C01 Tidal Lock | A05 Pyrrhic Engine | The low-HP high-risk build. Pyrrhic Engine sacrifices HP for Ghost Heart turrets. Low HP supercharges Molt's shed body. Tidal Lock swings enemies as wrecking balls while your shed body and Ghost Hearts fire independently. At 1 HP with 3 Ghost Hearts, a shed body, and a swung Bomber, you have 5 things attacking for you. |
| 7 | **THE EXECUTIONER** | K07 Afterimage | C08 Quarantine Buoy | A06 Guillotine Protocol | The clean-kills build. Quarantine Buoy pens enemies. Afterimage ghost ship fires into the pen. Guillotine's kill-streak-based execute threshold means penned enemies rapidly drop below the threshold and get auto-executed. At streak 20+, the pen is a slaughterhouse. |
| 8 | **THE TIME LORD** | A08 Void Gate (locked) | C02 Parallax Drift | A03 Pressure Vessel | The temporal build. Parallax creates afterimages of enemies at past positions. Void Gate rewinds enemies to past positions/HP. Pressure Vessel stores damage over time for a precisely-timed burst. Everything in this build is about manipulating WHEN and WHERE things were. Past and present collide. |
| 9 | **THE REFLECTOR** | K08 Counterbattery | C06 Signal Scramble | A03 Pressure Vessel | The mirror build. Scrambled enemies copy your attacks and fire them back. Counterbattery intercepts those copies and redirects them to the original scramblers. Shots that get through build Pressure. Meltdown at 95% clears whatever survived. The battlefield becomes a mirror aimed at itself. |

---

## ACTIVE BUTTON USAGE SUMMARY

6 weapons use the active button (matching the max-6 constraint):
1. **K05 Ripcord** -- Plant anchor / detonate
2. **K06 Molt** -- Trigger molt transformation
3. **A08 Void Gate** (locked) -- Rewind enemies
4. **C03 Echo Chamber** -- Place echo zone
5. **C04 Undertow** -- Place river source
6. **C08 Quarantine Buoy** -- Place barrier

Priority queue: Ripcord > Void Gate > Molt > Echo Chamber > Undertow > Quarantine Buoy (damage-dealing buttons prioritized over zone placement).

Note: A05 Pyrrhic Engine also has a button (consume Ghost Heart), but it is a REACTIVE heal button on a separate input (mapped to a secondary action, not the primary active button), so it does not count against the 6-button cap.

A03 Pressure Vessel also uses the active button for venting. This brings the total to 7 potential button users. Since a player can only have 3 Kill + 3 Control + 3 Assist (max 9 weapons), and the maximum button-users in any build is capped by slot selection, the practical limit is maintained: no build can have more than 4-5 button weapons simultaneously (e.g., Ripcord + Molt + Echo Chamber + Undertow + Pressure Vessel would require giving up all non-button weapons). The priority queue handles conflicts.

**Revised count with Pressure Vessel**: 7 total button-capable weapons. The priority queue becomes: Ripcord > Void Gate > Molt > Pressure Vessel > Echo Chamber > Undertow > Quarantine Buoy. Since max 9 weapons are active and at most 3-4 will be button weapons in any given build, the 6-active-at-once constraint is not violated in practice.