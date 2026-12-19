window.Phaser = { Math: { Between: (min) => min }, BlendModes: { ADD: 1, NORMAL: 0 } };

const [{ resolvePlayerDamage, registerPlayerAttack }, { ScoreManager }, { WeaponManager }] = await Promise.all([
  import('/src/systems/CombatResolver.js'),
  import('/src/systems/ScoreManager.js'),
  import('/src/systems/WeaponManager.js'),
]);

class Target {
  constructor(hp, id) { this.active = true; this.visible = true; this.x = 100; this.y = 200; this.name = id; this.data = new Map(Object.entries({ hp, enemyId: id, enemyType: 'grunt', faction: 'ufo', shield: 0 })); }
  getData(k) { return this.data.get(k); } setData(k, v) { this.data.set(k, v); return this; }
  setActive(v) { this.active = v; return this; } setVisible(v) { this.visible = v; return this; }
  destroy() { this.active = false; this.destroyCalls = (this.destroyCalls || 0) + 1; }
}
const events = new EventTarget();
events.emit = (name, payload) => events.dispatchEvent(new CustomEvent(name, { detail: payload }));
events.on = (name, fn) => events.addEventListener(name, (event) => fn(event.detail));
const object = () => { const o = { scene: true, active: true, destroy() { this.scene = null; this.active = false; } }; for (const m of ['setScale','setDepth','setAlpha','setBlendMode','setTint']) o[m] = () => o; return o; };
const scene = {
  events, scoreManager: new ScoreManager(), score: 0, killStreak: 5,
  powerups: { getScoreMultiplier: () => 2 }, player: { x: 10, y: 20 }, hp: 70,
  playerMaxHP: 100, playerLifeSteal: 0.1, playerCrit: 0.25, playerCritMult: 1.5,
  random: () => 0.1, textures: { exists: () => false },
  waveManager: { currentWave: 3, removed: 0, onEnemyRemoved() { this.removed++; } },
  explosions: { play() {} }, audio: { playEnemyDeath() {} }, lightManager: { explosionFlash() {} },
  voice: { fireChatter() {} }, cameraFX: { shake() {}, recordKill() {}, _recentKillTimestamps: [] },
  add: { image: object }, tweens: { add: ({ onComplete }) => { onComplete?.(); return {}; } },
  showFloatingText() {}, particles: null, statLogger: { logAttack() {}, logHealing() {}, logKill() {}, logCredits() {} },
};
const combat = []; const scores = [];
events.on('combatDamage', (event) => { if (event.appliedDamage > 0) combat.push(event); });
events.on('scoreAwarded', (event) => scores.push(event));

function hit(weaponId, source, hp, damage, extra = {}) {
  const target = new Target(hp, `${weaponId}-target`);
  const attackId = registerPlayerAttack(scene, weaponId);
  return resolvePlayerDamage(scene, target, { weaponId, source, attackId, hitId: `${attackId}:hit`, finalDamage: damage, ...extra });
}
const results = [
  ['Base bullet', hit('mainGun', 'projectile', 50, 10)],
  ['W projectile', hit('W06', 'projectile', 50, 18, { isCrit: true })],
  ['Direct chain', hit('W20', 'chain', 50, 14, { critEligible: true, finalDamage: undefined, baseDamage: 14 })],
  ['Contact tick', hit('W23', 'contact', 50, 12)],
];
const manager = Object.create(WeaponManager.prototype); manager.scene = scene;
const aoeA = new Target(40, 'aoe-a'); const aoeB = new Target(40, 'aoe-b'); manager.getEnemiesInRadius = () => [aoeA, aoeB];
const aoeId = manager.beginAttack('W28');
const aoe = manager.damageEnemiesInRadius(0, 0, 100, 16, { weaponId: 'W28', source: 'persistent-zone', attackId: aoeId, tickId: `${aoeId}:tick` });
results.push(['Persistent AOE', { appliedDamage: aoe.reduce((sum, r) => sum + r.appliedDamage, 0), killed: false, attribution: { weaponId: 'W28' } }]);
results.push(['Canonical kill', hit('W34', 'persistent-zone', 1, 5)]);

const summary = {
  shotsFired: scene.scoreManager.shotsFired, shotsHit: scene.scoreManager.shotsHit,
  totalHitEvents: scene.scoreManager.totalHitEvents, accuracy: scene.scoreManager.getAccuracyRatio(),
  score: scene.scoreManager.score, hp: scene.hp, kills: scene.scoreManager.kills.basic,
  killDispatches: scene.waveManager.removed, scoreEvents: scores.length,
  weapons: [...new Set(combat.map((event) => event.attribution.weaponId))],
};
const pass = results.every(([, result]) => result.appliedDamage > 0)
  && summary.shotsFired === 6 && summary.shotsHit === 6 && summary.accuracy === 1
  && summary.score > 0 && summary.kills === 1 && summary.killDispatches === 1;
document.querySelector('#status').textContent = pass ? 'PASS — all live combat contract assertions satisfied' : 'FAIL';
document.querySelector('#status').style.color = pass ? '#73f2ac' : '#ff6b6b';
document.querySelector('#cards').innerHTML = results.map(([label, result]) => `<article class="pass"><strong>${label}</strong><br>${result.attribution.weaponId} · ${result.appliedDamage} actual damage${result.killed ? ' · KILL' : ''}</article>`).join('');
document.querySelector('#summary').textContent = JSON.stringify(summary, null, 2);
window.__STAGE3_RESULT__ = { pass, results: results.map(([label, r]) => ({ label, appliedDamage: r.appliedDamage, killed: r.killed, weaponId: r.attribution.weaponId })), summary };
