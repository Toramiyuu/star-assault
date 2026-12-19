import { killEnemy } from '../utils/CombatUtils.js';
import { BoundedIdSet } from '../utils/BoundedIdSet.js';
import { getRunStream } from './RunRngService.js';

const targetIds = new WeakMap();
const resolvedHits = new WeakMap();
const critByAttackTarget = new WeakMap();
let nextTargetId = 1;

export function getCombatTargetId(target) {
  if (!targetIds.has(target)) targetIds.set(target, nextTargetId++);
  return targetIds.get(target);
}

export function createTargetHitId(attackId, target, suffix = '') {
  return `${attackId}:target:${getCombatTargetId(target)}${suffix ? `:${suffix}` : ''}`;
}

export function createCombatId(scene, prefix = 'attack') {
  scene._combatIdCounter = (scene._combatIdCounter || 0) + 1;
  return `${prefix}:${scene._combatIdCounter}`;
}

export function registerPlayerAttack(scene, weaponId = 'unknown', attackId = null) {
  const id = attackId || createCombatId(scene, weaponId);
  scene.scoreManager?.recordShot?.(id, weaponId);
  scene.statLogger?.logAttack?.(id, weaponId);
  return id;
}

function getBossRef(scene, target) {
  if (scene.boss?.aaxBoss?.sprite === target) return scene.boss.aaxBoss;
  const areaBoss = scene.boss?._activeAreaBoss;
  if (areaBoss?.sprite === target) return areaBoss;
  return target?.getData?.('bossRef') || null;
}

function hasResolved(target, hitId) {
  if (!hitId) return false;
  let ids = resolvedHits.get(target);
  if (!ids) {
    ids = new BoundedIdSet(256);
    resolvedHits.set(target, ids);
  }
  return !ids.add(hitId);
}

function rollCrit(scene, eligible) {
  if (!eligible) return false;
  if (scene.upgradeManager?.rollCrit) return !!scene.upgradeManager.rollCrit();
  const random = getRunStream(scene, 'combat/crit')();
  return random < (scene.playerCrit || 0);
}

function rollCritForTarget(scene, target, attackId, eligible) {
  if (!eligible) return false;
  let rolls = critByAttackTarget.get(target);
  if (!rolls) {
    rolls = { values: new Map(), queue: [] };
    critByAttackTarget.set(target, rolls);
  }
  if (!rolls.values.has(attackId)) {
    rolls.values.set(attackId, rollCrit(scene, true));
    rolls.queue.push(attackId);
    while (rolls.queue.length > 64) rolls.values.delete(rolls.queue.shift());
  }
  return rolls.values.get(attackId);
}

function applyLifeSteal(scene, actualDamage, context) {
  const rate = Math.max(0, Number(scene.playerLifeSteal) || 0);
  if (actualDamage <= 0 || rate <= 0 || context.allowLifeSteal === false) return 0;
  if (scene.isGameOver || scene.gameOver || scene.player?.active === false || (Number(scene.hp) || 0) <= 0) return 0;
  if (scene.isInvulnerable && context.lifeStealWhileInvulnerable !== true) return 0;
  const maxHp = Number(scene.playerMaxHP) || 0;
  const hp = Number(scene.hp) || 0;
  if (maxHp <= 0 || hp >= maxHp) return 0;
  const cap = Math.max(1, Number(context.lifeStealCap) || 25);
  const requested = Math.min(cap, Math.max(0, actualDamage * rate));
  const healed = Math.min(maxHp - hp, requested);
  if (healed <= 0) return 0;
  scene.hp = Math.min(maxHp, hp + healed);
  scene.statLogger?.logHealing(healed, 'lifeSteal');
  scene.events?.emit?.('combatLifeSteal', { amount: healed, weaponId: context.weaponId, attackId: context.attackId });
  scene.showFloatingText?.(scene.player?.x ?? 0, (scene.player?.y ?? 0) - 60, `+${Math.round(healed)}`, '#00ff88');
  return healed;
}

/**
 * Authoritative player-caused damage contract.
 * Projectile crits pass isCrit from spawn. Direct/AOE attacks omit isCrit and
 * set critEligible; the resolver then rolls once per target. finalDamage means
 * the caller already finalized crit/scaling and must never be crit again.
 */
export function resolvePlayerDamage(scene, target, context = {}) {
  const weaponId = context.weaponId || context.source || 'unknown';
  const requestedAttackId = context.attackId || null;
  const requestedAttribution = {
    weaponId,
    source: context.source || weaponId,
    attackId: requestedAttackId,
    owner: context.owner || 'player',
  };
  const invalid = {
    appliedDamage: 0, killed: false, targetState: 'invalid', crit: false,
    attribution: requestedAttribution, healed: 0,
  };
  const isObject = target !== null && (typeof target === 'object' || typeof target === 'function');
  if (!isObject || !target.active || typeof target.getData !== 'function' || typeof target.setData !== 'function') {
    return invalid;
  }

  const bossRef = getBossRef(scene, target);
  if (target.getData('_combatKilled') || bossRef?._isDead) {
    return { ...invalid, targetState: 'dead' };
  }
  const initialHealth = bossRef ? Number(bossRef.hp) : Number(target.getData('hp'));
  if (!Number.isFinite(initialHealth) || initialHealth <= 0) {
    return { ...invalid, targetState: 'dead' };
  }

  const attackId = registerPlayerAttack(scene, weaponId, context.attackId || null);
  const hitId = context.hitId || createTargetHitId(attackId, target);
  const attribution = { weaponId, source: context.source || weaponId, attackId, owner: context.owner || 'player' };
  const empty = { appliedDamage: 0, killed: false, targetState: 'invalid', crit: false, attribution, healed: 0 };
  if (hasResolved(target, hitId)) return empty;

  if (bossRef && (bossRef._isDead || bossRef._entering || bossRef._bossImmune)) {
    return { ...empty, targetState: bossRef._isDead ? 'dead' : 'invulnerable' };
  }

  const shield = Number(target.getData?.('shield')) || 0;
  if (!bossRef && shield > 0 && context.ignoreShield !== true) {
    const requestedShieldDamage = Math.max(0, Number(context.shieldDamage ?? 1) || 0);
    const appliedShieldDamage = Math.min(shield, requestedShieldDamage);
    target.setData('shield', Math.max(0, shield - appliedShieldDamage));
    const payload = { ...empty, targetState: 'shielded', target, shielded: true,
      requestedShieldDamage, appliedShieldDamage };
    scene.events?.emit?.('combatDamage', payload);
    scene.events?.emit?.('combatHit', payload);
    scene.scoreManager?.recordHit?.(attackId, weaponId);
    scene.events?.emit?.('weaponHit', { enemy: target, damage: 0, shieldDamage: appliedShieldDamage,
      weaponId, attackId, crit: false, killed: false });
    return payload;
  }

  const isCrit = context.isCrit !== undefined
    ? !!context.isCrit
    : rollCritForTarget(scene, target, attackId, context.critEligible);
  const base = Math.max(0, Number(context.finalDamage ?? context.baseDamage ?? context.damage) || 0);
  const critDamage = context.finalDamage !== undefined || !isCrit
    ? base
    : Math.round(base * (Number(scene.playerCritMult) || 1.5));
  const runDamageMultiplier = context.applyRunDamageMultiplier === false || !scene._amplifierActive
    ? 1 : Math.max(1, Number(scene._amplifierDamageMultiplier) || 1);
  const damage = Math.round(critDamage * runDamageMultiplier);
  if (damage <= 0) return { ...empty, targetState: 'zero', crit: isCrit };

  const before = bossRef ? Math.max(0, Number(bossRef.hp) || 0) : Math.max(0, Number(target.getData('hp')) || 0);
  if (before <= 0) return { ...empty, targetState: 'dead', crit: isCrit };

  if (bossRef) bossRef.takeDamage(damage);
  else target.setData('hp', Math.max(0, before - damage));
  const after = bossRef ? Math.max(0, Number(bossRef.hp) || 0) : Math.max(0, Number(target.getData('hp')) || 0);
  const appliedDamage = Math.max(0, Math.min(before, before - after));
  const killed = bossRef ? !!bossRef._isDead || after <= 0 : after <= 0;

  if (appliedDamage <= 0) return { ...empty, targetState: 'invulnerable', crit: isCrit };
  scene.scoreManager?.recordHit?.(attackId, weaponId);
  const healed = applyLifeSteal(scene, appliedDamage, { ...context, weaponId, attackId });
  const payload = {
    appliedDamage, requestedDamage: damage, baseDamage: base, killed,
    targetState: killed ? 'killed' : 'alive', crit: isCrit, attribution, healed,
    target, element: context.element || null, status: context.status || null,
  };
  scene.events?.emit?.('combatDamage', payload);
  scene.events?.emit?.('combatHit', payload);
  scene.events?.emit?.('weaponHit', { enemy: target, damage: appliedDamage, weaponId, attackId, crit: isCrit, killed });

  if (killed && !bossRef && target.active && !target.getData('_combatKilled')) {
    target.setData('_combatKilled', true);
    if (typeof context.killHandler === 'function') context.killHandler(target, payload);
    else killEnemy(scene, target, attribution);
    scene.events?.emit?.('combatKill', payload);
  } else if (killed && bossRef) {
    scene.events?.emit?.('combatKill', payload);
  }
  return payload;
}

/** Award one boss defeat with the same multiplier/event/stat contract for every boss class. */
export function awardBossKill(scene, bossRef, bossId = 'boss') {
  if (!scene?.scoreManager || !bossRef || bossRef._bossScoreAwarded) return 0;
  bossRef._bossScoreAwarded = true;
  const wave = scene.waveManager?.currentWave ?? 0;
  const temporaryMultiplier = scene.powerups?.getScoreMultiplier?.() ?? 1;
  const streakMultiplier = scene.scoreManager.getStreakMultiplier?.(scene.killStreak || 0) ?? 1;
  const points = scene.scoreManager.addBossKill(wave, temporaryMultiplier, streakMultiplier);
  scene.score = scene.scoreManager.score;
  const payload = {
    type: 'bossKill', bossId, points, wave,
    permanentMultiplier: scene.scoreManager.scoreMultiplier,
    temporaryMultiplier, streakMultiplier,
  };
  scene.events?.emit?.('scoreAwarded', payload);
  scene.events?.emit?.('combatBossKill', payload);
  scene.statLogger?.logBossKill?.(bossId, points, wave);
  return points;
}
