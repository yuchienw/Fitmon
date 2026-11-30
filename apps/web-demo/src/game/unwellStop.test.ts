import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import {
  getUnwellStopOutcome,
  shouldSaveUnwellRecord,
  formatUnwellStopSummary,
  type UnwellStopOutcome,
} from './unwellStop.ts';
import { evaluateCheckinValidity } from './checkinValidity.ts';
import {
  applyCheckinGrant,
  type CheckinGrantStateSnapshot,
} from './checkinGrant.ts';
import { CHECKIN_COINS, CHECKIN_XP } from '../config/economy.ts';
import { getLocalDayKey, getWeekKey } from './day.ts';
import { markSkipToday } from './skipToday.ts';
import {
  ensureV4Defaults,
  migratePersistedState,
  fillV4SessionDefaults,
} from './persistMigrate.ts';

describe('FitMon Unwell Stop Pure Helper (T4-D8 / T1-D6)', () => {
  const BASE_NOW_MS = new Date('2026-11-20T10:00:00+08:00').getTime(); // Friday
  const TODAY_KEY = '2026-11-20';
  const WEEK_KEY = getWeekKey(TODAY_KEY);

  const createInitialState = (
    overrides?: Partial<CheckinGrantStateSnapshot>
  ): CheckinGrantStateSnapshot => ({
    lastCheckinDate: null,
    checkinDayKeys: [],
    checkinLogs: [],
    level: 1,
    exp: 0,
    joinDayKey: '2026-11-01',
    coins: 100,
    coinsEarnedToday: 0,
    coinsEarnedDayKey: null,
    doubleCoinUntil: 0,
    unlockCheckinDays: 0,
    unwellHalfUsedByWeek: {},
    unlockedPoseIds: [],
    unlockedOutfitIds: [],
    ...overrides,
  });

  describe('1. shouldSaveUnwellRecord', () => {
    test('0 組 0 秒 0 距離：回傳 false（打開專注模式立即中止不留紀錄）', () => {
      assert.equal(shouldSaveUnwellRecord({ setsCount: 0, durationSec: 0 }), false);
      assert.equal(
        shouldSaveUnwellRecord({ setsCount: 0, durationSec: 0, distanceM: 0 }),
        false
      );
      assert.equal(shouldSaveUnwellRecord({ sportType: 'walk', durationSec: 0 }), false);
      assert.equal(shouldSaveUnwellRecord({ sportType: 'strength', setsCount: 0 }), false);
      assert.equal(shouldSaveUnwellRecord(null), false);
      assert.equal(shouldSaveUnwellRecord(undefined), false);
      assert.equal(shouldSaveUnwellRecord({}), false);
    });

    test('3 分鐘快走 (180s) 或 4 分鐘 (240s)：回傳 true（紀錄照存）', () => {
      assert.equal(
        shouldSaveUnwellRecord({ sportType: 'walk', durationSec: 180 }),
        true
      );
      assert.equal(
        shouldSaveUnwellRecord({ sportType: 'walk', durationSec: 240 }),
        true
      );
    });

    test('重訓 1 組：回傳 true（留下該組）', () => {
      assert.equal(
        shouldSaveUnwellRecord({ sportType: 'strength', setsCount: 1 }),
        true
      );
      assert.equal(
        shouldSaveUnwellRecord({ sportType: 'strength', setsCount: 1, durationSec: 45 }),
        true
      );
    });

    test('僅有距離（例如 200m，durationSec 為 0）：回傳 true', () => {
      assert.equal(
        shouldSaveUnwellRecord({ sportType: 'swim', distanceM: 200 }),
        true
      );
    });
  });

  describe('2. getUnwellStopOutcome 決策矩陣', () => {
    test('!hasSavedRecord -> 一律 empty（即使已打卡或 met）', () => {
      assert.equal(
        getUnwellStopOutcome({
          hasSavedRecord: false,
          alreadyCheckedIn: false,
          validity: { met: false, halfRuleApplied: false },
        }),
        'empty'
      );
      assert.equal(
        getUnwellStopOutcome({
          hasSavedRecord: false,
          alreadyCheckedIn: true,
          validity: { met: true, halfRuleApplied: true },
        }),
        'empty'
      );
    });

    test('hasSavedRecord && alreadyCheckedIn -> 一律 saved_below（不收回、不二次彈獎勵）', () => {
      assert.equal(
        getUnwellStopOutcome({
          hasSavedRecord: true,
          alreadyCheckedIn: true,
          validity: { met: true, halfRuleApplied: true },
        }),
        'saved_below'
      );
      assert.equal(
        getUnwellStopOutcome({
          hasSavedRecord: true,
          alreadyCheckedIn: true,
          validity: { met: true, halfRuleApplied: false },
        }),
        'saved_below'
      );
      assert.equal(
        getUnwellStopOutcome({
          hasSavedRecord: true,
          alreadyCheckedIn: true,
          validity: { met: false, halfRuleApplied: false },
        }),
        'saved_below'
      );
    });

    test('hasSavedRecord && !alreadyCheckedIn && validity.met && validity.halfRuleApplied -> half_counted', () => {
      assert.equal(
        getUnwellStopOutcome({
          hasSavedRecord: true,
          alreadyCheckedIn: false,
          validity: { met: true, halfRuleApplied: true },
        }),
        'half_counted'
      );
    });

    test('hasSavedRecord && !alreadyCheckedIn && validity.met && !validity.halfRuleApplied -> full_checkin', () => {
      assert.equal(
        getUnwellStopOutcome({
          hasSavedRecord: true,
          alreadyCheckedIn: false,
          validity: { met: true, halfRuleApplied: false },
        }),
        'full_checkin'
      );
    });

    test('hasSavedRecord && !alreadyCheckedIn && !validity.met -> saved_below', () => {
      assert.equal(
        getUnwellStopOutcome({
          hasSavedRecord: true,
          alreadyCheckedIn: false,
          validity: { met: false, halfRuleApplied: false },
        }),
        'saved_below'
      );
    });
  });

  describe('3. formatUnwellStopSummary 摘要格式化', () => {
    test('重訓有組數與時長：槓鈴深蹲 3 組・18 分鐘', () => {
      const s = formatUnwellStopSummary({
        topExerciseZh: '槓鈴深蹲',
        setsCount: 3,
        durationMinutes: 18,
      });
      assert.equal(s, '槓鈴深蹲 3 組・18 分鐘');
    });

    test('非重訓（快走 3 分鐘）', () => {
      const s = formatUnwellStopSummary({
        sportType: 'walk',
        routineName: '快走',
        durationMinutes: 3,
      });
      assert.equal(s, '快走 3 分鐘');
    });

    test('重訓僅有組數無時長：槓鈴深蹲 1 組', () => {
      const s = formatUnwellStopSummary({
        topExerciseZh: '槓鈴深蹲',
        setsCount: 1,
        durationMinutes: 0,
      });
      assert.equal(s, '槓鈴深蹲 1 組');
    });
  });

  describe('4. 純引擎整合：evaluateCheckinValidity + applyCheckinGrant', () => {
    test('strength 1 set, endedUnwell, uses remaining → met, halfRuleApplied, grant exactly CHECKIN_COINS / CHECKIN_XP, unwellHalfUsedByWeek +1', () => {
      const strengthSession = {
        id: 'strength_1set',
        dayKey: TODAY_KEY,
        timestamp: BASE_NOW_MS,
        sportType: 'strength' as const,
        source: 'in_app' as const,
        loggingMode: 'live_focus' as const,
        endedUnwell: true,
        durationMinutes: 2,
        totalSets: 1,
        sets: [
          {
            weightKg: 60,
            reps: 8,
            restSec: 60,
            isPR: false,
            startedAt: BASE_NOW_MS - 120_000,
            completedAt: BASE_NOW_MS - 60_000,
          },
        ],
      };

      const validity = evaluateCheckinValidity({
        sessions: [strengthSession],
        dayKey: TODAY_KEY,
        now: BASE_NOW_MS,
        unwellHalfUsedByWeek: { [WEEK_KEY]: 0 },
      });

      assert.equal(validity.met, true);
      assert.equal(validity.halfRuleApplied, true);

      const outcome = getUnwellStopOutcome({
        hasSavedRecord: true,
        alreadyCheckedIn: false,
        validity: { met: validity.met, halfRuleApplied: validity.halfRuleApplied },
      });
      assert.equal(outcome, 'half_counted');

      const state = createInitialState({
        coins: 100,
        exp: 0,
        unwellHalfUsedByWeek: { [WEEK_KEY]: 0 },
      });

      const grantRes = applyCheckinGrant({
        dayKey: TODAY_KEY,
        nowMs: BASE_NOW_MS,
        validity,
        state,
        annotation: { type: '重訓', minutes: 2 },
      });

      assert.equal(grantRes.ok, true);
      assert.equal(grantRes.granted, true);
      assert.equal(grantRes.checkedIn, true);
      assert.equal(grantRes.result?.coinsGranted, CHECKIN_COINS);
      assert.equal(grantRes.result?.xpGained, CHECKIN_XP);
      assert.equal(grantRes.patch?.coins, 100 + CHECKIN_COINS);
      assert.equal(grantRes.patch?.level, 2);
      assert.equal(grantRes.patch?.exp, 0);
      assert.equal(grantRes.patch?.unwellHalfUsedByWeek?.[WEEK_KEY], 1);
      assert.ok(grantRes.patch?.checkinDayKeys?.includes(TODAY_KEY));
      assert.equal(grantRes.patch?.lastCheckinDate, TODAY_KEY);
    });

    test('walk 3 minutes (180s) or 4 minutes, endedUnwell → not met, no grant, coins/exp unchanged, halfRuleApplied false', () => {
      const walk3MinSession = {
        id: 'walk_3min',
        dayKey: TODAY_KEY,
        timestamp: BASE_NOW_MS,
        sportType: 'walk' as const,
        source: 'in_app' as const,
        loggingMode: 'live_focus' as const,
        endedUnwell: true,
        durationMinutes: 3,
        durationSec: 180,
      };

      const validity = evaluateCheckinValidity({
        sessions: [walk3MinSession],
        dayKey: TODAY_KEY,
        now: BASE_NOW_MS,
        unwellHalfUsedByWeek: { [WEEK_KEY]: 0 },
      });

      assert.equal(validity.met, false);
      assert.equal(validity.halfRuleApplied, false);

      const outcome = getUnwellStopOutcome({
        hasSavedRecord: true,
        alreadyCheckedIn: false,
        validity: { met: validity.met, halfRuleApplied: validity.halfRuleApplied },
      });
      assert.equal(outcome, 'saved_below');

      const state = createInitialState({
        coins: 100,
        exp: 20,
        unwellHalfUsedByWeek: { [WEEK_KEY]: 0 },
      });

      const grantRes = applyCheckinGrant({
        dayKey: TODAY_KEY,
        nowMs: BASE_NOW_MS,
        validity,
        state,
      });

      assert.equal(grantRes.granted, false);
      assert.equal(grantRes.checkedIn, false);
      assert.equal(grantRes.reason, 'not_met');
      assert.equal(grantRes.patch, undefined);
      // coins and exp stay unchanged
      assert.equal(state.coins, 100);
      assert.equal(state.exp, 20);
      assert.equal(state.unwellHalfUsedByWeek?.[WEEK_KEY], 0);
    });

    test('third half-use in the same week (unwellHalfUsedByWeek already 2) with 1 strength set, endedUnwell, not meeting normal threshold → not met, no grant, count stays 2', () => {
      const strengthSession = {
        id: 'strength_3rd_use',
        dayKey: TODAY_KEY,
        timestamp: BASE_NOW_MS,
        sportType: 'strength' as const,
        source: 'in_app' as const,
        loggingMode: 'live_focus' as const,
        endedUnwell: true,
        durationMinutes: 2,
        totalSets: 1,
        sets: [
          {
            weightKg: 60,
            reps: 8,
            restSec: 60,
            isPR: false,
            startedAt: BASE_NOW_MS - 120_000,
            completedAt: BASE_NOW_MS - 60_000,
          },
        ],
      };

      const validity = evaluateCheckinValidity({
        sessions: [strengthSession],
        dayKey: TODAY_KEY,
        now: BASE_NOW_MS,
        unwellHalfUsedByWeek: { [WEEK_KEY]: 2 }, // already 2
      });

      // Half quota exhausted, 1 set does not meet normal threshold (needs >=2 sets)
      assert.equal(validity.met, false);
      assert.equal(validity.halfRuleApplied, false);
      assert.equal(validity.halfRuleAvailable, false);

      const outcome = getUnwellStopOutcome({
        hasSavedRecord: true,
        alreadyCheckedIn: false,
        validity: { met: validity.met, halfRuleApplied: validity.halfRuleApplied },
      });
      assert.equal(outcome, 'saved_below');

      const state = createInitialState({
        coins: 100,
        exp: 50,
        unwellHalfUsedByWeek: { [WEEK_KEY]: 2 },
      });

      const grantRes = applyCheckinGrant({
        dayKey: TODAY_KEY,
        nowMs: BASE_NOW_MS,
        validity,
        state,
      });

      assert.equal(grantRes.granted, false);
      assert.equal(grantRes.checkedIn, false);
      assert.equal(state.unwellHalfUsedByWeek?.[WEEK_KEY], 2); // stays 2
    });

    test('third half-use in the same week with 10-minute walk (meeting normal threshold) → met, full_checkin, count stays 2', () => {
      const walk10MinSession = {
        id: 'walk_10min',
        dayKey: TODAY_KEY,
        timestamp: BASE_NOW_MS,
        sportType: 'walk' as const,
        source: 'in_app' as const,
        loggingMode: 'live_focus' as const,
        endedUnwell: true,
        durationMinutes: 10,
        durationSec: 600,
      };

      const validity = evaluateCheckinValidity({
        sessions: [walk10MinSession],
        dayKey: TODAY_KEY,
        now: BASE_NOW_MS,
        unwellHalfUsedByWeek: { [WEEK_KEY]: 2 },
      });

      assert.equal(validity.met, true);
      assert.equal(validity.halfRuleApplied, false); // met normal threshold

      const outcome = getUnwellStopOutcome({
        hasSavedRecord: true,
        alreadyCheckedIn: false,
        validity: { met: validity.met, halfRuleApplied: validity.halfRuleApplied },
      });
      assert.equal(outcome, 'full_checkin');

      const state = createInitialState({
        coins: 100,
        exp: 0,
        unwellHalfUsedByWeek: { [WEEK_KEY]: 2 },
      });

      const grantRes = applyCheckinGrant({
        dayKey: TODAY_KEY,
        nowMs: BASE_NOW_MS,
        validity,
        state,
      });

      assert.equal(grantRes.granted, true);
      assert.equal(grantRes.patch?.unwellHalfUsedByWeek?.[WEEK_KEY], 2); // stays 2
    });

    test('no records (empty) → not a check-in even if caring is marked', () => {
      // mark caring day
      const caringPatch = markSkipToday({ caringDayKeys: [] }, 'caring', TODAY_KEY, { checkedIn: false });
      assert.deepEqual(caringPatch, { caringDayKeys: [TODAY_KEY] });

      const validity = evaluateCheckinValidity({
        sessions: [],
        dayKey: TODAY_KEY,
        now: BASE_NOW_MS,
        caringDayKeys: caringPatch?.caringDayKeys,
        unwellHalfUsedByWeek: { [WEEK_KEY]: 0 },
      });

      // No records: not met
      assert.equal(validity.met, false);
      assert.equal(validity.halfRuleApplied, false);

      const outcome = getUnwellStopOutcome({
        hasSavedRecord: false,
        alreadyCheckedIn: false,
        validity: { met: validity.met, halfRuleApplied: validity.halfRuleApplied },
      });
      assert.equal(outcome, 'empty');

      const state = createInitialState();
      const grantRes = applyCheckinGrant({
        dayKey: TODAY_KEY,
        nowMs: BASE_NOW_MS,
        validity,
        state,
      });

      assert.equal(grantRes.granted, false);
      assert.equal(grantRes.checkedIn, false);
    });

    test('already checked in that day + later unwell stop with a record → grant does not apply / checkinDayKeys unchanged (not taken back), coins unchanged', () => {
      const strengthSession = {
        id: 'strength_after_checkin',
        dayKey: TODAY_KEY,
        timestamp: BASE_NOW_MS + 3_600_000,
        sportType: 'strength' as const,
        source: 'in_app' as const,
        loggingMode: 'live_focus' as const,
        endedUnwell: true,
        durationMinutes: 2,
        totalSets: 1,
        sets: [
          {
            weightKg: 50,
            reps: 8,
            restSec: 60,
            isPR: false,
            startedAt: BASE_NOW_MS + 3_500_000,
            completedAt: BASE_NOW_MS + 3_560_000,
          },
        ],
      };

      const validity = evaluateCheckinValidity({
        sessions: [strengthSession],
        dayKey: TODAY_KEY,
        now: BASE_NOW_MS + 3_600_000,
        checkinDayKeys: [TODAY_KEY],
        unwellHalfUsedByWeek: { [WEEK_KEY]: 0 },
      });

      const outcome = getUnwellStopOutcome({
        hasSavedRecord: true,
        alreadyCheckedIn: true,
        validity: { met: validity.met, halfRuleApplied: validity.halfRuleApplied },
      });
      assert.equal(outcome, 'saved_below');

      const state = createInitialState({
        coins: 170, // already had +70 from morning checkin
        exp: 100,
        lastCheckinDate: TODAY_KEY,
        checkinDayKeys: [TODAY_KEY],
        unwellHalfUsedByWeek: { [WEEK_KEY]: 0 },
      });

      const grantRes = applyCheckinGrant({
        dayKey: TODAY_KEY,
        nowMs: BASE_NOW_MS + 3_600_000,
        validity,
        state,
      });

      assert.equal(grantRes.granted, false);
      assert.equal(grantRes.reason, 'already_checked_in');
      // checkinDayKeys unchanged (not revoked), coins and exp untouched
      assert.deepEqual(state.checkinDayKeys, [TODAY_KEY]);
      assert.equal(state.coins, 170);
      assert.equal(state.exp, 100);
      assert.equal(state.unwellHalfUsedByWeek?.[WEEK_KEY], 0);
    });
  });

  describe('5. V4 persist 預設值與相容性（無新增欄位、無版本升級）', () => {
    test('old v4 state missing unwellHalfUsedByWeek / caringDayKeys / endedUnwell: ensureV4Defaults / migrate still yield defaults', () => {
      const oldState: Record<string, unknown> = {
        level: 3,
        exp: 150,
        workoutHistory: [
          {
            id: 'legacy_sess_1',
            routineName: '課表 A',
            durationMinutes: 15,
            exerciseLogs: [],
          },
        ],
      };

      ensureV4Defaults(oldState, BASE_NOW_MS);

      assert.deepEqual(oldState.unwellHalfUsedByWeek, {});
      assert.deepEqual(oldState.caringDayKeys, []);

      const sessions = oldState.workoutHistory as Array<Record<string, unknown>>;
      assert.equal(sessions.length, 1);
      assert.equal(sessions[0].endedUnwell, false);

      // fillV4SessionDefaults also explicitly defaults endedUnwell: false
      const filled = fillV4SessionDefaults<Record<string, unknown>>({
        routineName: '自由訓練',
        durationMinutes: 10,
      });
      assert.equal(filled.endedUnwell, false);
    });

    test('migratePersistedState from version 3 preserves version 4 defaults without version bump', () => {
      const v3State: Record<string, unknown> = {
        coins: 200,
        level: 2,
        workoutHistory: [],
      };
      const migrated = migratePersistedState(v3State, 3, BASE_NOW_MS);
      assert.deepEqual(migrated.unwellHalfUsedByWeek, {});
      assert.deepEqual(migrated.caringDayKeys, []);
    });
  });
});
