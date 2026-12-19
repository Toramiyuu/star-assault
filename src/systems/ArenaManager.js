const STORAGE_KEY = 'star-assault-arena';
const DATA_VERSION = 2;

export class ArenaManager {
    constructor({ now = () => new Date() } = {}) {
        this._now = now;
        this.data = this.load();
        this.ensureCurrentPeriod();
    }

    static getDateString(now = new Date()) {
        return new Date(now).toISOString().slice(0, 10);
    }

    static getWeekString(now = new Date()) {
        const date = new Date(now);
        const utc = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
        const day = utc.getUTCDay() || 7;
        utc.setUTCDate(utc.getUTCDate() + 4 - day);
        const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
        const week = Math.ceil((((utc - yearStart) / 86400000) + 1) / 7);
        return `${utc.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
    }

    static getSeed(now = new Date()) {
        return `starassault-daily-${ArenaManager.getDateString(now)}`;
    }

    load() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) return this._normalize(JSON.parse(raw));
        } catch { /* unavailable/corrupt storage starts a local fresh season */ }
        return this.createFresh();
    }

    _normalize(value) {
        const fresh = this.createFresh();
        if (!value || typeof value !== 'object') return fresh;
        return {
            ...fresh,
            ...value,
            version: DATA_VERSION,
            attempts: Array.isArray(value.attempts) ? value.attempts : [],
            leaderboard: Array.isArray(value.leaderboard) ? value.leaderboard : [],
        };
    }

    save() {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data)); } catch { /* non-fatal */ }
    }

    createFresh() {
        const now = this._now();
        return {
            version: DATA_VERSION,
            currentWeek: ArenaManager.getWeekString(now),
            currentDay: ArenaManager.getDateString(now),
            seed: ArenaManager.getSeed(now),
            attempts: [],
            highScore: 0,
            leaderboard: [],
        };
    }

    ensureCurrentPeriod() {
        const now = this._now();
        const week = ArenaManager.getWeekString(now);
        const day = ArenaManager.getDateString(now);
        let changed = false;

        if (this.data.currentWeek !== week) {
            if (this.data.currentWeek && this.data.highScore > 0) {
                this.data.leaderboard.push({
                    week: this.data.currentWeek,
                    score: this.data.highScore,
                    attempts: this.data.attempts.length,
                });
            }
            this.data.currentWeek = week;
            this.data.attempts = [];
            this.data.highScore = 0;
            changed = true;
        }

        if (this.data.currentDay !== day || this.data.seed !== ArenaManager.getSeed(now)) {
            this.data.currentDay = day;
            this.data.seed = ArenaManager.getSeed(now);
            changed = true;
        }
        this.data.version = DATA_VERSION;
        if (changed) this.save();
    }

    hasPlayedToday() {
        this.ensureCurrentPeriod();
        const today = ArenaManager.getDateString(this._now());
        return this.data.attempts.some((attempt) => attempt.date === today && attempt.ranked !== false);
    }

    canPlay() {
        // The daily seed is a shared challenge configuration, not a play limit.
        return true;
    }

    beginAttempt({ ranked = true } = {}) {
        this.ensureCurrentPeriod();
        if (!ranked) return { started: true, ranked: false, attemptId: null };
        const today = ArenaManager.getDateString(this._now());
        const timestamp = this._now().toISOString();
        const attemptNumber = this.data.attempts.length + 1;
        const attempt = {
            id: `${today}:${timestamp}:${attemptNumber}`,
            date: today,
            day: attemptNumber,
            ranked: true,
            seed: this.data.seed,
            status: 'started',
            score: 0,
            wave: 0,
            timestamp,
            breakdown: null,
        };
        this.data.attempts.push(attempt);
        this.save();
        return { started: true, ranked: true, attemptId: attempt.id };
    }

    recordAttempt(breakdown, { ranked = true, attemptId = null } = {}) {
        this.ensureCurrentPeriod();
        if (!ranked) return { recorded: false, reason: 'unranked', attempt: null };
        const today = ArenaManager.getDateString(this._now());
        const existing = attemptId
            ? this.data.attempts.find((attempt) => attempt.id === attemptId && attempt.ranked !== false)
            : [...this.data.attempts].reverse().find((attempt) => (
                attempt.date === today && attempt.ranked !== false && attempt.status === 'started'
            ));
        if (existing) {
            if (existing.status !== 'started' || (attemptId && existing.id !== attemptId)) {
                return { recorded: false, reason: 'already-recorded', attempt: existing };
            }
            existing.status = 'completed';
            existing.score = Number(breakdown?.finalScore) || 0;
            existing.wave = Number(breakdown?.waveReached ?? breakdown?.wavesCleared) || 0;
            existing.completedAt = this._now().toISOString();
            existing.breakdown = breakdown;
            if (existing.score > this.data.highScore) this.data.highScore = existing.score;
            this.save();
            return { recorded: true, reason: null, attempt: existing };
        }

        const attempt = {
            id: attemptId || `${today}:${this._now().toISOString()}`,
            date: today,
            day: this.data.attempts.length + 1,
            ranked: true,
            seed: this.data.seed,
            status: 'completed',
            score: Number(breakdown?.finalScore) || 0,
            wave: Number(breakdown?.waveReached ?? breakdown?.wavesCleared) || 0,
            timestamp: this._now().toISOString(),
            breakdown,
        };
        this.data.attempts.push(attempt);
        if (attempt.score > this.data.highScore) this.data.highScore = attempt.score;
        this.save();
        return { recorded: true, reason: null, attempt };
    }

    getAttemptsThisWeek() { this.ensureCurrentPeriod(); return [...this.data.attempts]; }
    getTodayAttempt() {
        this.ensureCurrentPeriod();
        const today = ArenaManager.getDateString(this._now());
        return [...this.data.attempts].reverse()
            .find((attempt) => attempt.date === today && attempt.ranked !== false) ?? null;
    }
    getHighScore() { this.ensureCurrentPeriod(); return this.data.highScore; }
    getSeed() { this.ensureCurrentPeriod(); return this.data.seed; }
    getWeekDisplay() { this.ensureCurrentPeriod(); return this.data.currentWeek; }
    getDateDisplay() { this.ensureCurrentPeriod(); return this.data.currentDay; }
    getAttemptNumber() { this.ensureCurrentPeriod(); return this.data.attempts.length + 1; }
    getLeaderboardHistory() { return [...(this.data.leaderboard || [])]; }
    getRules() {
        return Object.freeze({
            rankedAttemptsPerDay: null,
            unlimitedRankedAttempts: true,
            seedCadence: 'daily',
            resetTime: '00:00 UTC',
            scoreCadence: 'weekly-best',
        });
    }
}
