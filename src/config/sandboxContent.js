/**
 * sandboxContent.js — Pre-written descriptions for the Sandbox "What to Look For" panel.
 * Covers Kill weapons (K01-K08), Control weapons (C01-C08), common upgrades, and all enemy types.
 */

export const WEAPON_DESCRIPTIONS = {
  K01: {
    name: 'Debt Collector',
    desc: 'Stacks debt on hit enemies. ACT button collects all debt as instant burst damage.',
    lookFor: [
      'Hit enemies show accumulating debt counter',
      'ACT triggers burst proportional to stacks — check damage numbers spike',
      'Debt resets to 0 after collection; enemies look "cleared"',
      'C01 (Tidal Lock) synergy doubles collection value',
    ],
    watchOut: 'Debt must NOT deal damage until ACT pressed. Stacks should NOT auto-expire.',
  },
  K02: {
    name: 'Sympathetic Detonator',
    desc: 'Marks enemies. Killing one marked enemy chain-detonates nearby marked enemies.',
    lookFor: [
      'Hit enemies show visible mark indicator (glow/icon)',
      'Kill a marked enemy → chain explosion radiates to adjacent marked enemies',
      'Expansion ring visible from kill point',
      'C05 (Gravity Stitch) synergy increases detonation radius',
    ],
    watchOut: 'Chain should NOT be infinite. Only directly adjacent marked enemies should detonate.',
  },
  K03: {
    name: 'Appetite',
    desc: 'Gains power with rapid kills. Power decays between kill bursts.',
    lookFor: [
      'Rapid sequential kills increase visible power level / damage numbers',
      'Power ramp-up is visible within 3-4 kills',
      'Power decays noticeably after a pause in killing',
      'C02 + C04 synergies add orb bonus and slow',
    ],
    watchOut: 'Power must NOT stack infinitely. A cap or decay must be apparent.',
  },
  K04: {
    name: 'Turncoat Beam',
    desc: 'Beam converts an enemy to a friendly combatant for a brief duration.',
    lookFor: [
      'Hit enemy changes tint (green = friendly)',
      'Converted enemy fires at former allies — check bullet direction',
      'Timer expires → enemy returns to hostile tint + attacks player again',
      'Only 1 conversion active at a time (L1)',
    ],
    watchOut: 'Converted enemy must NOT attack player. Conversion must expire (not permanent).',
  },
  K05: {
    name: 'Ripcord',
    desc: 'Tethers nearest enemy. ACT yanks them into other enemies.',
    lookFor: [
      'Visible tether line from player to nearest enemy',
      'ACT yanks enemy in an arc through the group',
      'Yanked enemy collides with and damages other enemies',
      'C08 (Quarantine Buoy) synergy: buoy wall adds bonus damage',
    ],
    watchOut: 'Tether must break on enemy death or if target flies off-screen. No softlock.',
  },
  K06: {
    name: 'Molt',
    desc: 'ACT places a pulsing damage zone at current player position.',
    lookFor: [
      'ACT creates visible circular damage field at player position',
      'Enemies inside zone take continuous damage ticks',
      'Zone has clear visual boundary + pulse animation',
      'Zone expires after a few seconds',
    ],
    watchOut: 'Zone must NOT damage the player. Multiple zones should not stack endlessly.',
  },
  K07: {
    name: 'Afterimage',
    desc: 'A ghost copy of the player that mirrors movement and fires.',
    lookFor: [
      'Semi-transparent ghost follows player with slight offset',
      'Ghost fires bullets on same cadence as main weapon',
      'Ghost bullets do reduced damage (check floating numbers ~50%)',
      'Ghost is visually distinct from player (opacity, tint)',
    ],
    watchOut: 'Ghost must NOT block enemy bullets. Ghost bullets should show different tint.',
  },
  K08: {
    name: 'Counterbattery',
    desc: 'Automatically intercepts a percentage of incoming enemy bullets.',
    lookFor: [
      'Some enemy bullets explode mid-air before reaching player',
      'Visible spark/flash at interception point',
      'Interception rate scales with level (L1 = partial, L3 = high)',
      'C06 (Signal Scramble) synergy broadcasts intercepted bullets back at enemies',
    ],
    watchOut: 'Must NOT intercept ALL bullets at L1 — player should still feel threatened.',
  },
  C01: {
    name: 'Tidal Lock',
    desc: 'Slows and briefly locks one enemy in place.',
    lookFor: [
      'Target enemy visibly decelerates to near-zero velocity',
      'Frost/freeze visual effect on locked enemy',
      'Lock releases after duration — enemy resumes movement',
      'K01 synergy doubles Debt Collector collection value',
    ],
    watchOut: 'Lock must expire. Permanently frozen enemies indicate a bug.',
  },
  C02: {
    name: 'Parallax Drift',
    desc: 'Pushes a hit enemy perpendicular to its approach path.',
    lookFor: [
      'Hit enemy veers sideways (perpendicular to approach angle)',
      'Displacement is meaningful (>50px)',
      'Enemy gradually resumes homing toward player',
      'K03 synergy: drift triggers Appetite orb bonus',
    ],
    watchOut: 'Drift should be smooth — not teleport-like. Enemy should resume AI afterward.',
  },
  C03: {
    name: 'Echo Chamber',
    desc: 'Creates a resonance zone. ACT detonates all enemies inside.',
    lookFor: [
      'ACT places or activates a marked zone on screen',
      'Enemies inside zone glow or pulse',
      'Detonation is a visible AoE explosion',
      'K05 synergy: Ripcord yank into echo zone triggers bonus detonation',
    ],
    watchOut: 'Zone boundary must be visible. Detonation must not instantly one-shot bosses.',
  },
  C04: {
    name: 'Undertow',
    desc: 'Pulls multiple nearby enemies toward a central vortex point.',
    lookFor: [
      'Enemies within range pulled toward a central point',
      'Motion trail or particle during pull',
      'Clumped enemies make great targets for AoE weapons — test with K02',
      'K03 synergy: clustered enemies get slow bonus from Appetite',
    ],
    watchOut: 'Pull should be smooth velocity — not teleport. Bomber pulled = danger zone.',
  },
  C05: {
    name: 'Gravity Stitch',
    desc: 'Links two enemies — damage to one transfers partially to the other.',
    lookFor: [
      'Visible tether line between two linked enemies',
      'Damage numbers appear on both enemies when either is hit',
      'Link breaks when one enemy dies',
      'K02 synergy: increases Sympathetic Detonator radius',
    ],
    watchOut: 'Damage transfer should NOT be 100% at L1. Should scale with level.',
  },
  C06: {
    name: 'Signal Scramble',
    desc: 'Interferes with enemy shots, causing some to veer off course.',
    lookFor: [
      'Some enemy bullets visibly veer at odd angles instead of flying straight',
      'Misfires happen randomly — not every bullet',
      'More enemies on screen = more visible effect',
      'K08 synergy: broadcasts scrambled bullets back at enemies',
    ],
    watchOut: 'Must NOT remove all enemy bullets. Misfires should be visible (not just disappear).',
  },
  C07: {
    name: 'Behavioral Override',
    desc: 'Enemies temporarily chase each other instead of the player.',
    lookFor: [
      'Affected enemies visibly turn away from player',
      'Enemy-on-enemy collisions deal contact damage',
      'Normal targeting resumes after duration expires',
      'K01 synergy: Debt Collector value tripled during override',
    ],
    watchOut: 'Override must expire. Bombers overriding near player is very dangerous.',
  },
  C08: {
    name: 'Quarantine Buoy',
    desc: 'ACT drops an impassable force-field zone that deflects enemies.',
    lookFor: [
      'ACT places circular barrier zone with visible force-field ring',
      'Enemies bounce off or pathfind around zone boundary',
      'Player can move through the zone freely',
      'K05 synergy: yanking enemies into buoy wall deals bonus damage',
    ],
    watchOut: 'Zone must expire (~8s). Multiple buoys should not cause physics jank.',
  },
};

export const UPGRADE_DESCRIPTIONS = {
  G01: {
    name: 'Thruster Tweak',
    lookFor: ['Player visibly moves faster', 'Dodging feels more responsive'],
  },
  G02: {
    name: 'Targeting Lens',
    lookFor: ['Damage numbers increase by +1', 'Enemies die in fewer hits'],
  },
  G03: {
    name: 'Reactor Tick',
    lookFor: ['Weapon fire rate or cooldown noticeably shorter'],
  },
  G04: {
    name: 'Gravity Coil',
    lookFor: ['XP orbs attract from further away (magnet radius increase)'],
  },
  G05: {
    name: 'Hull Patch',
    lookFor: ['HP bar gains +1 pip on pickup — check for immediate heal'],
  },
  G06: {
    name: 'Lucky Charm',
    lookFor: ['Higher rarity cards appear more often in upgrade draws'],
  },
  Gn01: {
    name: 'Dual Burner',
    lookFor: ['More bullets in fan spread', 'Wider coverage per salvo'],
  },
  Gn02: {
    name: 'Overcharged Cell',
    lookFor: ['Damage numbers significantly higher', 'Fewer hits to kill grunt'],
  },
  Gn03: {
    name: 'Combat Stims',
    lookFor: ['Muzzle flash frequency increases', 'Bullet stream noticeably denser'],
  },
  Gn04: {
    name: 'Micro Shield',
    lookFor: ['More shield pips on cyan bar', 'More hits absorbed before HP damage'],
  },
  Gn05: {
    name: 'Lucky Stars',
    lookFor: ['Yellow crit numbers appear more often', 'Crit flash on enemies more frequent'],
  },
  Gn06: {
    name: 'Ion Refractor',
    lookFor: ['Bullets pass through multiple enemies in a line', 'Pierce count visible in stats'],
  },
};

export const ENEMY_DESCRIPTIONS = {
  grunt: {
    name: 'Grunt UFO',
    desc: 'Basic homing shooter. Moves directly toward player, fires ~every 3s.',
    lookFor: [
      'Moves directly toward player (pure homing AI)',
      'Fires aimed bullet when on-screen every ~3s',
      'Exhaust trail behind ship cycles faction animation frames',
      'Swaps to _dmg sprite variant below 50% HP',
      'UFO explosion animation + fragments on death',
    ],
    watchOut: 'Contact with player should deal damage and trigger explosion. XP orb should spawn.',
  },
  zigzagger: {
    name: 'Zigzagger',
    desc: 'Pirate ship. Weaves side-to-side while approaching. Fires aimed bullets.',
    lookFor: [
      'Clear sine-wave left-right zigzag motion',
      'Fires aimed bullets every ~5s',
      'Harder to hit than grunt due to unpredictable path',
      'Pirate faction explosion on death',
    ],
    watchOut: 'Zigzag amplitude should be obvious (~60px) but not teleport-like.',
  },
  diver: {
    name: 'Diver',
    desc: '1s telegraph then full-speed charge. Fires a spread shot on dive.',
    lookFor: [
      '0-0.5s: slow creep toward player',
      '0.5-1s: RED tint + pulsing scale (danger telegraph)',
      '1s+: full-speed dive + spread shot fires once',
      'Does NOT fire again after first spread — pure ramming after dive',
    ],
    watchOut: 'Telegraph MUST be clearly visible before dive. Spread fires once only.',
  },
  formation_leader: {
    name: 'Formation Leader',
    desc: 'Armored enemy. 2 cyan shield pips must absorb hits before HP damage.',
    lookFor: [
      'Cyan shield bar visible above HP bar',
      '"SHIELD!" floating text appears on blocked hits',
      'Burst fire pattern (multiple shots at once every ~4.5s)',
      'Shield pips drain one at a time',
    ],
    watchOut: 'Shield pips should NOT regenerate in current implementation.',
  },
  bomber: {
    name: 'Bomber',
    desc: 'Slow approach, stops at ~220px from player, telegraphs then detonates AoE.',
    lookFor: [
      'Approach: slow homing toward player',
      'Within 220px: stops + pulses orange (1.2s telegraph)',
      'Detonation: large AoE explosion ring',
      'Kill before detonation → guaranteed bomb drop on ground',
      'AoE should damage player if within radius',
    ],
    watchOut: 'Must NOT detonate immediately on spawn. 1.2s telegraph is critical player feedback.',
  },
};
