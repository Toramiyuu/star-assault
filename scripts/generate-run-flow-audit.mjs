import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { WAVE_CONFIGS, ENEMY_TYPES, BOSS_WAVES, WAVE_COUNT } from '../src/config/waves.js';
import { EVOLUTION_TRIGGERS, SHIP_LEVELS } from '../src/config/shipEvolution.js';
import { UPGRADES, RARITY_WEIGHTS } from '../src/config/upgrades.js';
import { WEAPON_CONFIGS, WEAPON_STATS } from '../src/config/weapons.js';
import { DISTRESS, BLACKBOX } from '../src/config/constants.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_JSON = path.join(ROOT, 'run-flow-audit.json');
const OUT_MD = path.join(ROOT, 'run-flow-audit.md');

function extractObjectLiteral(source, constName) {
  const marker = `const ${constName} =`;
  const startIdx = source.indexOf(marker);
  if (startIdx === -1) throw new Error(`Could not find ${constName}`);

  const braceStart = source.indexOf('{', startIdx);
  if (braceStart === -1) throw new Error(`Could not find opening brace for ${constName}`);

  let depth = 0;
  let inString = false;
  let stringChar = '';
  let escaped = false;
  let endIdx = -1;

  for (let i = braceStart; i < source.length; i++) {
    const ch = source[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === stringChar) {
        inString = false;
        stringChar = '';
      }
      continue;
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      inString = true;
      stringChar = ch;
      continue;
    }

    if (ch === '{') depth++;
    if (ch === '}') {
      depth--;
      if (depth === 0) {
        endIdx = i;
        break;
      }
    }
  }

  if (endIdx === -1) throw new Error(`Could not find closing brace for ${constName}`);
  return source.slice(braceStart, endIdx + 1);
}

function evalObjectLiteral(source, constName) {
  const literal = extractObjectLiteral(source, constName);
  return Function(`return (${literal});`)();
}

function unique(values) {
  return [...new Set(values)];
}

function formatMs(ms) {
  if (ms >= 60000) return `${(ms / 60000).toFixed(ms % 60000 === 0 ? 0 : 1)}m`;
  return `${(ms / 1000).toFixed(ms % 1000 === 0 ? 0 : 1)}s`;
}

function formatPct(value) {
  return `${Math.round(value * 100)}%`;
}

function weaponCardSummary(upgrade) {
  return {
    id: upgrade.id,
    name: upgrade.name,
    rarity: upgrade.rarity,
    maxLevel: upgrade.maxLevel,
    description: upgrade.description,
    levels: upgrade.levels.map((level, index) => ({
      level: index + 1,
      stat: level.stat,
    })),
  };
}

async function main() {
  const xpManagerSrc = await fs.readFile(path.join(ROOT, 'src/systems/XPManager.js'), 'utf8');
  const combatUtilsSrc = await fs.readFile(path.join(ROOT, 'src/utils/CombatUtils.js'), 'utf8');
  const groundDropsSrc = await fs.readFile(path.join(ROOT, 'src/systems/GroundDropManager.js'), 'utf8');
  const merchantShipSrc = await fs.readFile(path.join(ROOT, 'src/entities/MerchantShip.js'), 'utf8');

  const xpPerEnemy = evalObjectLiteral(xpManagerSrc, 'XP_PER_ENEMY');
  const creditTable = evalObjectLiteral(combatUtilsSrc, 'CREDIT_TABLE');
  const drops = evalObjectLiteral(groundDropsSrc, 'DROPS');
  const abilityDialogue = evalObjectLiteral(merchantShipSrc, 'ABILITY_DIALOGUE');

  const introWaveByEnemy = {};
  for (const wave of WAVE_CONFIGS) {
    for (const enemy of wave.enemies ?? []) {
      if (!(enemy.type in introWaveByEnemy)) introWaveByEnemy[enemy.type] = wave.waveNum;
    }
  }

  const upgradeSummary = {
    weaponCards: UPGRADES.filter((u) => u.type === 'weapon').map(weaponCardSummary),
    passiveCards: UPGRADES.filter((u) => u.type !== 'weapon').map((upgrade) => ({
      id: upgrade.id,
      name: upgrade.name,
      rarity: upgrade.rarity,
      maxLevel: upgrade.maxLevel,
      description: upgrade.description,
      levels: upgrade.levels.map((level, index) => ({
        level: index + 1,
        stat: level.stat,
        values: level.values ?? null,
      })),
    })),
    rarityWeights: RARITY_WEIGHTS,
  };

  const waves = WAVE_CONFIGS.map((wave) => {
    const isBossWave = BOSS_WAVES.includes(wave.waveNum);
    const enemyEntries = wave.enemies ?? [];
    const totalEnemies = enemyEntries.reduce((sum, entry) => sum + entry.count, 0);
    const baseXP = enemyEntries.reduce((sum, entry) => sum + ((xpPerEnemy[entry.type] ?? 0) * entry.count), 0);
    const baseCredits = enemyEntries.reduce((sum, entry) => sum + ((creditTable[entry.type] ?? 0) * entry.count), 0);
    const totalBaseHP = enemyEntries.reduce((sum, entry) => {
      const enemyType = ENEMY_TYPES[entry.type];
      return sum + ((enemyType?.hp ?? 0) * entry.count);
    }, 0);
    const scaledHP = totalBaseHP * (wave.hpMultiplier ?? 1);
    const spawnDurationMs = (wave.spawnInterval ?? 0) * totalEnemies;

    const merchantReason = [];
    const evolutionTargetLevel = EVOLUTION_TRIGGERS[wave.waveNum] ?? null;
    if (evolutionTargetLevel) merchantReason.push('evolution wave');
    if ([4, 8, 10].includes(wave.waveNum)) merchantReason.push('boss ability unlock wave');

    const abilityUnlock = abilityDialogue[wave.waveNum]?.ability
      ?? ({ 4: 'boost', 8: 'drift', 10: 'blink' }[wave.waveNum] ?? null);

    const postEvolutionConfig = evolutionTargetLevel
      ? SHIP_LEVELS.find((level) => level.level === evolutionTargetLevel) ?? null
      : null;

    return {
      wave: wave.waveNum,
      kind: isBossWave ? 'boss' : 'normal',
      isBossWave,
      boss: wave.boss ?? null,
      bossHP: wave.bossHP ?? null,
      bossCredit: wave.bossCredit ?? null,
      spawnIntervalMs: wave.spawnInterval ?? null,
      spawnDurationEstimateMs: isBossWave ? null : spawnDurationMs,
      hpMultiplier: wave.hpMultiplier ?? null,
      contactRusherRatio: wave.contactRusherRatio ?? null,
      totalEnemies,
      totalBaseHP,
      totalScaledHP: scaledHP,
      baseXPFromKills: baseXP,
      bossXPOnDefeat: isBossWave ? xpPerEnemy.boss : 0,
      baseCreditsFromKills: baseCredits,
      creditsIncludingBossReward: baseCredits + (wave.bossCredit ?? 0),
      enemies: enemyEntries.map((entry) => ({
        type: entry.type,
        count: entry.count,
        introWave: introWaveByEnemy[entry.type],
        baseHP: ENEMY_TYPES[entry.type]?.hp ?? null,
        scaledHP: (ENEMY_TYPES[entry.type]?.hp ?? 0) * (wave.hpMultiplier ?? 1),
        speed: ENEMY_TYPES[entry.type]?.speed ?? null,
        fireRateMs: ENEMY_TYPES[entry.type]?.fireRate ?? null,
        baseXP: xpPerEnemy[entry.type] ?? 0,
        baseCredits: creditTable[entry.type] ?? 0,
      })),
      events: {
        ardenAvailable: merchantReason.length > 0,
        ardenReasons: merchantReason,
        ardenRequiresCreditsWhenEvolutionOnly: !!evolutionTargetLevel,
        abilityUnlock,
        nanobotEvolution: evolutionTargetLevel
          ? {
              targetShipLevel: evolutionTargetLevel,
              shipLabel: postEvolutionConfig?.label ?? null,
              weaponSlotsAfterEvolution: postEvolutionConfig?.weaponSlots ?? null,
              weaponMaxLevelAfterEvolution: postEvolutionConfig?.weaponMaxLevel ?? null,
            }
          : null,
      },
    };
  });

  const audit = {
    generatedAt: new Date().toISOString(),
    sourceFiles: {
      waves: 'src/config/waves.js',
      waveManager: 'src/systems/WaveManager.js',
      xpManager: 'src/systems/XPManager.js',
      upgrades: 'src/config/upgrades.js',
      shipEvolution: 'src/config/shipEvolution.js',
      groundDrops: 'src/systems/GroundDropManager.js',
      merchant: 'src/entities/MerchantShip.js',
      combatUtils: 'src/utils/CombatUtils.js',
      distress: 'src/systems/DistressManager.js',
      blackbox: 'src/systems/BlackboxManager.js',
    },
    runStructure: {
      waveCount: WAVE_COUNT,
      bossWaves: BOSS_WAVES,
      evolutionTriggers: EVOLUTION_TRIGGERS,
      abilityUnlockWaves: {
        4: 'boost',
        8: 'drift',
        10: 'blink',
      },
      enemyTypes: Object.entries(ENEMY_TYPES).map(([id, enemy]) => ({
        id,
        introWave: introWaveByEnemy[id] ?? null,
        hp: enemy.hp,
        speed: enemy.speed,
        fireRateMs: enemy.fireRate,
        shield: enemy.shield ?? 0,
        xp: xpPerEnemy[id] ?? 0,
        baseCredits: creditTable[id] ?? 0,
      })),
      xpCurve: {
        thresholdFormula: '40 + level * 35',
        thresholds: Array.from({ length: 15 }, (_, index) => ({
          fromLevel: index,
          toLevel: index + 1,
          xpRequired: 40 + index * 35,
        })),
      },
      drops: {
        startingPool: ['heart', 'shield'],
        unlockableViaScrapyard: ['bomb', 'magnet', 'boost', 'elite_shard'],
        table: Object.entries(drops).map(([type, drop]) => ({
          type,
          chance: drop.chance,
          label: drop.label,
        })),
        notes: [
          'Bombers guarantee a bomb drop unless they die by self-detonation.',
          'Boss drop burst guarantees heart + shield and five 100 XP orbs.',
          'Elite shard is unlock-gated and has a 30% chance once unlocked.',
        ],
      },
      distressSystem: {
        firstEventTimeMs: DISTRESS.FIRST_EVENT_TIME,
        intervalMinMs: DISTRESS.INTERVAL_MIN,
        intervalMaxMs: DISTRESS.INTERVAL_MAX,
        maxEventsPerRun: DISTRESS.MAX_EVENTS_PER_RUN,
        arrivalWindowMs: DISTRESS.ARRIVAL_WINDOW,
        protectionDurationMs: DISTRESS.PROTECTION_DURATION,
        spawnMultiplierDuringProtect: DISTRESS.SPAWN_MULTIPLIER,
        companionMax: DISTRESS.COMPANION_MAX,
      },
      blackboxSystem: {
        bossDropChance: 1,
        eliteDropChance: BLACKBOX.DROP_CHANCE_ELITE,
        maxCarried: BLACKBOX.MAX_CARRIED,
        spawnRateBonusPerBox: BLACKBOX.SPAWN_RATE_BONUS,
        speedPenaltyPerBox: BLACKBOX.SPEED_PENALTY,
        aggroMultiplierWhileCarrying: BLACKBOX.AGGRO_MULTIPLIER,
        decodeTimeMs: BLACKBOX.DECODE_TIME,
      },
      upgradeSystem: {
        weaponCount: Object.keys(WEAPON_CONFIGS).length,
        weaponIds: Object.keys(WEAPON_CONFIGS),
        weaponCardsByRarity: Object.fromEntries(
          unique(UPGRADES.filter((u) => u.type === 'weapon').map((u) => u.rarity)).map((rarity) => [
            rarity,
            UPGRADES.filter((u) => u.type === 'weapon' && u.rarity === rarity).map((u) => u.id),
          ]),
        ),
        passiveCardsByRarity: Object.fromEntries(
          unique(UPGRADES.filter((u) => u.type !== 'weapon').map((u) => u.rarity)).map((rarity) => [
            rarity,
            UPGRADES.filter((u) => u.type !== 'weapon' && u.rarity === rarity).map((u) => u.id),
          ]),
        ),
        shipLevels: SHIP_LEVELS,
      },
      notes: [
        'Arden/shop access is guaranteed on waves 4, 8, and 10 because those are boss ability unlock beats.',
        'Arden also appears on evolution waves, but only if the player has at least 20 credits.',
        'Nanobot evolution triggers after clearing waves 2, 5, 7, 9, and 11.',
        'WaveManager comments still mention Arden on 2,4,6,8,10, but the actual evolution trigger table is 2,5,7,9,11.',
        `Live weapon pool in config is ${Object.keys(WEAPON_CONFIGS).length}, even though upgrade comments describe a 10-weapon system.`,
      ],
    },
    weapons: Object.entries(WEAPON_STATS).map(([id, weapon]) => ({
      id,
      name: weapon.name,
      category: WEAPON_CONFIGS[id]?.category ?? null,
      description: WEAPON_CONFIGS[id]?.description ?? null,
      levels: weapon.levels.map((level, index) => ({
        level: index + 1,
        damage: level.dmg,
        intervalSeconds: level.interval,
        special: level.special,
      })),
    })),
    upgradeCards: upgradeSummary,
    waves,
  };

  const md = [];
  md.push('# Run Flow Audit');
  md.push('');
  md.push(`Generated: ${audit.generatedAt}`);
  md.push('');
  md.push('## Spine');
  md.push('');
  md.push(`- Waves: ${WAVE_COUNT}`);
  md.push(`- Boss waves: ${BOSS_WAVES.join(', ')}`);
  md.push(`- Nanobot evolution triggers: ${Object.entries(EVOLUTION_TRIGGERS).map(([wave, level]) => `wave ${wave} -> ship level ${level}`).join('; ')}`);
  md.push('- Ability unlocks: wave 4 -> boost, wave 8 -> drift, wave 10 -> blink');
  md.push('- Arden/shop cadence: guaranteed on boss ability beats (4, 8, 10); otherwise only on evolution waves if credits >= 20');
  md.push('');
  md.push('## Enemy Introductions');
  md.push('');
  for (const enemy of audit.runStructure.enemyTypes) {
    md.push(`- ${enemy.id}: intro wave ${enemy.introWave}, HP ${enemy.hp}, speed ${enemy.speed}, XP ${enemy.xp}, credits ${enemy.baseCredits}`);
  }
  md.push('');
  md.push('## XP Curve');
  md.push('');
  md.push(`- Threshold formula: ${audit.runStructure.xpCurve.thresholdFormula}`);
  md.push(`- First thresholds: ${audit.runStructure.xpCurve.thresholds.slice(0, 8).map((row) => `L${row.fromLevel}->${row.toLevel}=${row.xpRequired}`).join(', ')}`);
  md.push('');
  md.push('## Side Systems');
  md.push('');
  md.push(`- Distress: first at ${formatMs(DISTRESS.FIRST_EVENT_TIME)}, then every ${formatMs(DISTRESS.INTERVAL_MIN)}-${formatMs(DISTRESS.INTERVAL_MAX)}, max ${DISTRESS.MAX_EVENTS_PER_RUN}, protection surge ${DISTRESS.SPAWN_MULTIPLIER}x`);
  md.push(`- Blackbox: ${formatPct(BLACKBOX.DROP_CHANCE_ELITE)} elite drop chance, guaranteed on boss kills, carry max ${BLACKBOX.MAX_CARRIED}, decode ${formatMs(BLACKBOX.DECODE_TIME)}`);
  md.push(`- Ground drops start with heart/shield; unlocks sold by Arden: bomb, magnet, boost, elite_shard`);
  md.push('');
  md.push('## Waves');
  md.push('');
  for (const wave of waves) {
    md.push(`### Wave ${wave.wave}`);
    md.push('');
    if (wave.isBossWave) {
      md.push(`- Type: boss`);
      md.push(`- Boss: ${wave.boss} (${wave.bossHP} HP)`);
      md.push(`- Boss reward: ${wave.bossCredit ?? 0} credits, ${wave.bossXPOnDefeat} XP`);
    } else {
      md.push(`- Type: normal`);
      md.push(`- Total enemies: ${wave.totalEnemies}`);
      md.push(`- Spawn interval: ${wave.spawnIntervalMs} ms`);
      md.push(`- Spawn duration floor: ${formatMs(wave.spawnDurationEstimateMs)}`);
      md.push(`- HP multiplier: ${wave.hpMultiplier} | contact rushers: ${wave.contactRusherRatio}`);
      md.push(`- Base HP pool: ${wave.totalBaseHP} | scaled HP pool: ${Math.round(wave.totalScaledHP)}`);
      md.push(`- Base kill XP: ${wave.baseXPFromKills} | base kill credits: ${wave.baseCreditsFromKills}`);
      md.push(`- Enemies: ${wave.enemies.map((enemy) => `${enemy.type} x${enemy.count}`).join(', ')}`);
    }

    const events = [];
    if (wave.events.abilityUnlock) events.push(`ability unlock: ${wave.events.abilityUnlock}`);
    if (wave.events.ardenAvailable) events.push(`Arden available (${wave.events.ardenReasons.join(', ')})`);
    if (wave.events.nanobotEvolution) {
      const evo = wave.events.nanobotEvolution;
      events.push(`nanobot evolution -> ship level ${evo.targetShipLevel} (${evo.shipLabel}), slots ${evo.weaponSlotsAfterEvolution}, weapon max ${evo.weaponMaxLevelAfterEvolution}`);
    }
    if (events.length > 0) {
      md.push(`- Events: ${events.join(' | ')}`);
    }
    md.push('');
  }
  md.push('## Upgrade Pool');
  md.push('');
  md.push(`- Weapon cards: ${upgradeSummary.weaponCards.length}`);
  md.push(`- Passive cards: ${upgradeSummary.passiveCards.length}`);
  md.push(`- Weapon rarities: ${JSON.stringify(audit.runStructure.upgradeSystem.weaponCardsByRarity)}`);
  md.push(`- Passive rarities: ${JSON.stringify(audit.runStructure.upgradeSystem.passiveCardsByRarity)}`);
  md.push('');
  md.push('## Audit Notes');
  md.push('');
  for (const note of audit.runStructure.notes) {
    md.push(`- ${note}`);
  }
  md.push('');

  await fs.writeFile(OUT_JSON, `${JSON.stringify(audit, null, 2)}\n`, 'utf8');
  await fs.writeFile(OUT_MD, `${md.join('\n')}\n`, 'utf8');

  console.log(`Wrote ${path.basename(OUT_JSON)} and ${path.basename(OUT_MD)}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
