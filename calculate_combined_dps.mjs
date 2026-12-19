import fs from 'fs';
import { SHIP_LEVELS, EVOLUTION_TRIGGERS } from './src/config/shipEvolution.js';
import { WEAPON_STATS } from './src/config/weapons.js';

const weaponDps = {};
for (const [weaponId, weaponData] of Object.entries(WEAPON_STATS)) {
  weaponDps[weaponId] = {};
  for (let i = 0; i < weaponData.levels.length; i++) {
    const level = i + 1;
    const levelData = weaponData.levels[i];
    const dpsValue = levelData.dmg / levelData.interval;
    weaponDps[weaponId][level] = dpsValue;
  }
}

const combinedDps = {};

function getCombinations(array, size) {
  const result = [];
  function generate(prefix, array) {
    for (let i = 0; i < array.length; i++) {
      const newPrefix = prefix.concat(array[i]);
      if (newPrefix.length === size) {
        result.push(newPrefix);
      } else {
        generate(newPrefix, array.slice(i + 1));
      }
    }
  }
  generate([], array);
  return result;
}

for (const shipLevel of SHIP_LEVELS) {
  const numSlots = shipLevel.weaponSlots;
  const weaponIds = Object.keys(weaponDps);
  const combinations = getCombinations(weaponIds, numSlots);

  let totalDps = 0;
  let minDps = Infinity;
  let maxDps = 0;

  for (const combo of combinations) {
    let comboDps = 0;
    for (const weaponId of combo) {
      // For simplicity, assume all weapons are at the max level for the current ship level
      const maxWeaponLevel = shipLevel.weaponMaxLevel;
      comboDps += weaponDps[weaponId][maxWeaponLevel];
    }
    totalDps += comboDps;
    minDps = Math.min(minDps, comboDps);
    maxDps = Math.max(maxDps, comboDps);
  }

  const avgDps = totalDps / combinations.length;

  combinedDps[shipLevel.level] = {
    avgDps,
    minDps,
    maxDps,
  };
}

console.log(JSON.stringify(combinedDps, null, 2));
