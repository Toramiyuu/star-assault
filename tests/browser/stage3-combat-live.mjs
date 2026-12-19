import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const url = process.argv[2] || 'http://127.0.0.1:5213/?dev=1';
const outDir = path.resolve('output/web-game');
fs.mkdirSync(outDir, { recursive: true });
const screenshotPath = path.join(outDir, 'stage3-combat-acceptance.png');
const resultPath = path.join(outDir, 'stage3-combat-acceptance.json');

const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (error) => errors.push(`pageerror: ${error}`));
page.on('console', (message) => { if (message.type() === 'error') errors.push(`console: ${message.text()}`); });

try {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForFunction(() => window.__PRELOAD_COMPLETE__ === true && window.__GAME__, null, { timeout: 90000 });
  await page.evaluate(() => {
    window.__GAME__.scene.start('Game', { seed: 'stage3-live', dev: true, starterWeaponId: 'W06' });
  });
  await page.waitForFunction(() => window.__SA_ACTIVE_GAME_SCENE?.scene?.isActive?.(), null, { timeout: 30000 });
  await page.waitForTimeout(2500);

  const result = await page.evaluate(async () => {
    const scene = window.__SA_ACTIVE_GAME_SCENE;
    scene.controlsLocked = false;
    scene.cutscenePlaying = false;
    scene.gameStarted = true;
    scene.playerLifeSteal = 0.10;
    scene.hp = Math.min(50, scene.playerMaxHP);
    const combatEvents = [];
    const scoreEvents = [];
    scene.events.on('combatDamage', (event) => combatEvents.push({
      weaponId: event.attribution?.weaponId, appliedDamage: event.appliedDamage,
      killed: event.killed, crit: event.crit, healed: event.healed, targetState: event.targetState,
    }));
    scene.events.on('scoreAwarded', (event) => scoreEvents.push(event));

    const texture = scene.textures.exists('cp_ufo_idle_1') ? 'cp_ufo_idle_1' : scene.player.texture.key;
    const spawnTarget = (x, y, hp, label) => {
      const enemy = scene.physics.add.image(x, y, texture).setScale(0.10).setDepth(12);
      enemy.setData('hp', hp); enemy.setData('maxHP', hp); enemy.setData('enemyType', 'grunt');
      enemy.setData('faction', 'ufo'); enemy.setData('enemyId', label); enemy.setData('shield', 0);
      scene.enemies.add(enemy);
      return enemy;
    };

    const baseTarget = spawnTarget(scene.player.x, scene.player.y - 120, 100, 'stage3-base');
    const projectileTarget = spawnTarget(scene.player.x + 90, scene.player.y - 100, 100, 'stage3-w06');
    const chainTarget = spawnTarget(scene.player.x + 150, scene.player.y, 120, 'stage3-w20');
    const aoeTarget = spawnTarget(scene.player.x - 120, scene.player.y, 80, 'stage3-w28');
    const killTarget = spawnTarget(scene.player.x, scene.player.y + 100, 1, 'stage3-w34-kill');

    const playerModule = await import('/src/scenes/GameScenePlayer.js');
    const collisionModule = await import('/src/scenes/GameSceneCollisions.js');
    playerModule.firePlayerBullet(scene);
    const baseBullet = scene.playerBullets.getChildren().find((bullet) => bullet.active && bullet.getData('weaponId') === 'mainGun');
    collisionModule.onBulletHitEnemy(scene, baseBullet, baseTarget);

    const w06 = scene.weaponManager.weapons.get('W06');
    w06.fire();
    const w06Bullet = scene.weaponManager.weaponBullets.getChildren().find((bullet) => bullet.active && bullet.getData('weaponId') === 'W06');
    collisionModule.onBulletHitEnemy(scene, w06Bullet, projectileTarget);

    scene.weaponManager.addWeapon('W20', 1)?.fire();
    scene.weaponManager.damageEnemiesInRadius(scene.player.x - 120, scene.player.y, 55, 14, {
      weaponId: 'W28', source: 'persistent-zone', attackId: scene.weaponManager.beginAttack('W28'),
      tickId: 'stage3-live-w28-tick', element: 'fire', status: 'burn',
    });
    scene.weaponManager.damageEnemiesInRadius(killTarget.x, killTarget.y, 30, 2, {
      weaponId: 'W34', source: 'persistent-zone', attackId: scene.weaponManager.beginAttack('W34'),
      tickId: 'stage3-live-w34-tick', element: 'fire', status: 'burn',
    });

    await new Promise((resolve) => setTimeout(resolve, 300));
    return {
      activeScene: scene.scene.key,
      combatEvents,
      scoreEvents,
      shotsFired: scene.scoreManager.shotsFired,
      shotsHit: scene.scoreManager.shotsHit,
      totalHitEvents: scene.scoreManager.totalHitEvents,
      accuracy: scene.scoreManager.getAccuracyRatio(),
      score: scene.scoreManager.score,
      hp: scene.hp,
      damageByWeapon: { ...scene.statLogger.damageByWeapon },
      attemptsByWeapon: { ...scene.statLogger.attacksByWeapon },
      hitsByWeapon: { ...scene.statLogger.hitsByWeapon },
      textState: window.render_game_to_text?.(),
    };
  });

  await page.screenshot({ path: screenshotPath, fullPage: true });
  const payload = { ...result, errors, screenshotPath, pass:
    result.activeScene === 'Game'
    && result.combatEvents.some((event) => event.weaponId === 'mainGun' && event.appliedDamage > 0)
    && result.combatEvents.some((event) => event.weaponId === 'W06' && event.appliedDamage > 0)
    && result.combatEvents.some((event) => event.weaponId === 'W20' && event.appliedDamage > 0)
    && result.combatEvents.some((event) => event.weaponId === 'W28' && event.appliedDamage > 0)
    && result.combatEvents.some((event) => event.weaponId === 'W34' && event.killed)
    && result.shotsFired >= 5 && result.shotsHit >= 5
    && Number.isFinite(result.accuracy) && result.accuracy > 0 && result.accuracy <= 1
    && result.score > 0 && errors.length === 0,
  };
  fs.writeFileSync(resultPath, JSON.stringify(payload, null, 2));
  console.log(JSON.stringify(payload, null, 2));
  if (!payload.pass) process.exitCode = 1;
} finally {
  await browser.close();
}
