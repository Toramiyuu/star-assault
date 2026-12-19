import { SCORING } from '../config/constants.js';
import { BoundedIdSet } from '../utils/BoundedIdSet.js';

export const TELEMETRY_DEDUP_LIMIT = 4096;

export class ScoreManager {
    constructor() {
        this.score = 0;
        this.kills = { basic: 0, elite: 0, boss: 0, mine: 0 };
        this.shotsFired = 0;
        this.shotsHit = 0;
        this.powerupsCollected = 0;
        this.perfectWaves = 0;
        this.startTime = Date.now();
        this.waveReached = 0;
        this.scoreMultiplier = 1;
        this.wavesCleared = 0;
        this.totalHitEvents = 0;
        this._shotIds = new BoundedIdSet(TELEMETRY_DEDUP_LIMIT);
        this._hitShotIds = new BoundedIdSet(TELEMETRY_DEDUP_LIMIT);
        this.shotsByWeapon = {};
        this.hitsByWeapon = {};
    }

    // ── Kill scoring ──────────────────────────────────────────────────────────

    /**
     * Returns the streak multiplier for a given kill streak count.
     * 0-4  kills = 1.0x
     * 5-9  kills = 1.5x
     * 10-19 kills = 2.0x
     * 20+  kills = 2.5x
     */
    getStreakMultiplier(streak) {
        if (streak >= 20) return 2.5;
        if (streak >= 10) return 2.0;
        if (streak >= 5)  return 1.5;
        return 1.0;
    }

    /**
     * Award points for a kill.
     * @param {string} type - 'basic' | 'elite' | 'mine'
     * @param {number} streakMultiplier - Defaults to 1.0 (backwards compat). Pass
     *   getStreakMultiplier(scene.killStreak) at each call site.
     * @returns {number} Points earned this kill (after all multipliers).
     */
    addKill(type = 'basic', streakMultiplier = 1.0, temporaryMultiplier = 1.0) {
        let points = 0;
        if (type === 'mine') {
            this.kills.mine++;
            points = SCORING.MINE_DESTROY;
        } else if (type === 'elite') {
            this.kills.elite++;
            points = SCORING.ELITE_KILL;
        } else {
            this.kills.basic++;
            points = SCORING.BASIC_KILL;
        }
        const earned = Math.round(points * this.scoreMultiplier * temporaryMultiplier * streakMultiplier);
        this.score += earned;
        return earned;
    }

    recordShot(shotId, weaponId = 'unknown') {
        if (!shotId || !this._shotIds.add(shotId)) return false;
        this.shotsFired++;
        this.shotsByWeapon[weaponId] = (this.shotsByWeapon[weaponId] || 0) + 1;
        return true;
    }

    recordHit(shotId, weaponId = 'unknown') {
        this.totalHitEvents++;
        if (!shotId || !this._hitShotIds.add(shotId)) return false;
        this.shotsHit++;
        this.hitsByWeapon[weaponId] = (this.hitsByWeapon[weaponId] || 0) + 1;
        return true;
    }

    addBossKill(wave, temporaryMultiplier = 1.0, streakMultiplier = 1.0) {
        this.kills.boss++;
        const points = Math.round((SCORING.BOSS_KILL_BASE + wave * SCORING.BOSS_KILL_WAVE_BONUS)
            * this.scoreMultiplier * temporaryMultiplier * streakMultiplier);
        this.score += points;
        return points;
    }

    addPerfectWave() {
        this.perfectWaves++;
        this.score += SCORING.PERFECT_WAVE;
    }

    addPowerup() {
        this.powerupsCollected++;
        const earned = Math.round(SCORING.POWERUP_COLLECT * this.scoreMultiplier);
        this.score += earned;
        return earned;
    }

    // ── Wave-clear bonus ──────────────────────────────────────────────────────

    /**
     * Award a wave-clear score bonus and increment the waves-cleared counter.
     * Called from WaveManager._enterClear() after each non-boss wave.
     * @param {number} waveNum - 1-indexed wave number just cleared.
     * @returns {number} Bonus points awarded.
     */
    addWaveClear(waveNum) {
        const bonus = 500 * waveNum;
        this.score += bonus;
        this.wavesCleared = (this.wavesCleared || 0) + 1;
        return bonus;
    }

    // ── Grade + breakdown ─────────────────────────────────────────────────────

    /**
     * Returns the letter grade and display color for a given score.
     * Accepts an optional score override — if omitted, uses getFinalScore().
     * This signature supports both direct call (scoring.test.js passes a number)
     * and object-usage (ResultsScene calls with no arg).
     *
     * @param {number} [scoreOverride] - Optional score to grade instead of current.
     * @returns {string} Letter grade: 'S' | 'A' | 'B' | 'C'
     *
     * NOTE: The test (scoring.test.js) expects getLetterGrade(score) to return just
     * the grade string. ResultsScene uses an object {grade, color}. We satisfy both
     * by checking the calling pattern at ResultsScene vs test. Since the test calls
     * sm.getLetterGrade(50000) and checks result === 'S', we return the plain string.
     * ResultsScene will call getLetterGradeObj() for the full {grade, color} object.
     */
    /**
     * Returns the letter grade based on waves cleared.
     * @param {number} [wavesOverride] - Optional waves count; defaults to this.wavesCleared.
     * @returns {string} Letter grade: 'S' | 'A' | 'B' | 'C' | 'D' | 'F'
     */
    getLetterGrade(wavesOverride) {
        const w = wavesOverride !== undefined ? wavesOverride : (this.wavesCleared || 0);
        if (w >= 12) return 'S';
        if (w >= 10) return 'A';
        if (w >= 7)  return 'B';
        if (w >= 4)  return 'C';
        if (w >= 2)  return 'D';
        return 'F';
    }

    /**
     * Returns the letter grade with display color — for ResultsScene visual use.
     * @param {number} [wavesOverride] - Optional waves count; defaults to this.wavesCleared.
     * @returns {{ grade: string, color: string }}
     */
    getLetterGradeObj(wavesOverride) {
        const grade = this.getLetterGrade(wavesOverride);
        const colorMap = { S: '#FFD700', A: '#44FF44', B: '#4488FF', C: '#AAAAAA', D: '#FF8844', F: '#FF4444' };
        return { grade, color: colorMap[grade] || '#AAAAAA' };
    }

    getWavesCleared() {
        return this.wavesCleared || 0;
    }

    getSurvivalSeconds() {
        return Math.floor((Date.now() - this.startTime) / 1000);
    }

    getSurvivalBonus() {
        return this.getSurvivalSeconds() * SCORING.SURVIVAL_PER_SECOND;
    }

    getAccuracyRatio() {
        if (this.shotsFired === 0) return 1.0;
        return Math.min(1, this.shotsHit / this.shotsFired);
    }

    getAccuracyMultiplier() {
        const ratio = this.getAccuracyRatio();
        const range = SCORING.ACCURACY_MAX_MULTIPLIER - SCORING.ACCURACY_MIN_MULTIPLIER;
        return SCORING.ACCURACY_MIN_MULTIPLIER + ratio * range;
    }

    getFinalScore() {
        const survivalBonus = this.getSurvivalBonus();
        const accuracyMult = this.getAccuracyMultiplier();
        return Math.floor((this.score + survivalBonus) * accuracyMult);
    }

    getBreakdown() {
        const survivalBonus = this.getSurvivalBonus();
        const accuracyMult = this.getAccuracyMultiplier();
        const baseTotal = this.score + survivalBonus;
        return {
            baseScore: this.score,
            kills: { ...this.kills },
            totalKills: this.kills.basic + this.kills.elite + this.kills.boss + this.kills.mine,
            shotsFired: this.shotsFired,
            shotsHit: this.shotsHit,
            totalHitEvents: this.totalHitEvents,
            shotsByWeapon: { ...this.shotsByWeapon },
            hitsByWeapon: { ...this.hitsByWeapon },
            accuracy: Math.round(this.getAccuracyRatio() * 100),
            accuracyMultiplier: Math.round(accuracyMult * 100) / 100,
            survivalSeconds: this.getSurvivalSeconds(),
            survivalBonus,
            perfectWaves: this.perfectWaves,
            powerupsCollected: this.powerupsCollected,
            waveReached: this.waveReached,
            wavesCleared: this.wavesCleared || 0,
            finalScore: Math.floor(baseTotal * accuracyMult),
        };
    }
}
