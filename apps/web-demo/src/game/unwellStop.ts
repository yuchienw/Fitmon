/**
 * FitMon 訓練中「我不舒服」中止決策與判定純函式 (T4-D8 / T1-D6)
 *
 * 規則依據：
 * - /workspace/fitmon-tickets/T4-D8-unwell-half-threshold.md
 * - /workspace/fitmon-tickets/T1-D6-unwell-entry.md (訓練中 D6b–e)
 * - /workspace/fitmon-adventure/t1-t4-auto/spec.md §3.4
 *
 * 核心責任：
 * - 純函式判定：依紀錄留存、當日打卡狀態、門檻判定 (evaluateCheckinValidity) 回傳中止結果。
 * - 篩選是否應存紀錄 (shouldSaveUnwellRecord)：避免 0 組 0 秒等空動作寫入無效紀錄。
 * - 產出中止摘要文案 (formatUnwellStopSummary)。
 */

import type { WorkoutSessionSportType } from './workoutRecord.ts';

export type UnwellStopOutcome = 'empty' | 'saved_below' | 'half_counted' | 'full_checkin';

export interface UnwellStopOutcomeInput {
  hasSavedRecord: boolean;
  alreadyCheckedIn: boolean;
  validity: {
    met: boolean;
    halfRuleApplied: boolean;
  };
}

/**
 * 裁決「我不舒服」中止後的結果類別：
 * - empty: 當次沒有（也不應）留下任何運動紀錄。非打卡、不扣東西。
 * - saved_below: 紀錄已存，但不可套用減半亦不可發新打卡（未達減半、或本週第三次且未達正常門檻、或今日稍早已打過卡）。UI 顯示 D6d。
 * - half_counted: 達減半門檻且額度尚存，給予打卡獎勵。UI 顯示 D6e。
 * - full_checkin: 當日已達正常門檻（halfRuleApplied 為 false）。走一般達標回饋，非 D6e。
 *
 * 優先序：
 * 1. !hasSavedRecord -> empty
 * 2. alreadyCheckedIn -> saved_below (絕不收回、亦不可再以 D6e 當作新打卡)
 * 3. validity.met && validity.halfRuleApplied -> half_counted
 * 4. validity.met -> full_checkin
 * 5. else -> saved_below
 */
export function getUnwellStopOutcome(input: UnwellStopOutcomeInput): UnwellStopOutcome {
  if (!input.hasSavedRecord) {
    return 'empty';
  }
  if (input.alreadyCheckedIn) {
    return 'saved_below';
  }
  if (input.validity.met && input.validity.halfRuleApplied) {
    return 'half_counted';
  }
  if (input.validity.met) {
    return 'full_checkin';
  }
  return 'saved_below';
}

export interface ShouldSaveUnwellRecordInput {
  sportType?: string | WorkoutSessionSportType | null;
  setsCount?: number;
  durationSec?: number;
  distanceM?: number;
}

/**
 * 判定中止時是否有足以存檔之運動內容。
 * 0 組 且 （無時長或 durationSec === 0） 且 無距離時回傳 false。
 * - 3 分鐘散步 (180s) -> true
 * - 重訓 1 組 -> true
 * - 打開專注模式立即中止（0 組 0 秒）-> false
 */
export function shouldSaveUnwellRecord(input?: ShouldSaveUnwellRecordInput | null): boolean {
  if (!input) return false;

  const setsCount =
    typeof input.setsCount === 'number' && Number.isFinite(input.setsCount) ? input.setsCount : 0;
  const durationSec =
    typeof input.durationSec === 'number' && Number.isFinite(input.durationSec) ? input.durationSec : 0;
  const distanceM =
    typeof input.distanceM === 'number' && Number.isFinite(input.distanceM) ? input.distanceM : 0;

  if (setsCount <= 0 && durationSec <= 0 && distanceM <= 0) {
    return false;
  }
  return true;
}

export interface FormatUnwellStopSummaryInput {
  sportType?: string | WorkoutSessionSportType | null;
  routineName?: string | null;
  topExerciseZh?: string | null;
  setsCount?: number;
  durationMinutes?: number;
  durationSec?: number;
  distanceM?: number;
}

/**
 * 格式化訓練中止之運動摘要（例如「槓鈴深蹲 3 組・18 分鐘」或「快走 3 分鐘」）。
 * 供 D6c / D6d / D6e 畫面與 store.unwellStopResult.summary 使用。
 */
export function formatUnwellStopSummary(input: FormatUnwellStopSummaryInput): string {
  const setsCount =
    typeof input.setsCount === 'number' && Number.isFinite(input.setsCount) && input.setsCount > 0
      ? input.setsCount
      : 0;

  const durationMin =
    typeof input.durationMinutes === 'number' && Number.isFinite(input.durationMinutes) && input.durationMinutes > 0
      ? input.durationMinutes
      : typeof input.durationSec === 'number' && Number.isFinite(input.durationSec) && input.durationSec > 0
        ? Math.max(1, Math.round(input.durationSec / 60))
        : 0;

  if (setsCount > 0) {
    const name = input.topExerciseZh?.trim() || input.routineName?.trim() || '重訓';
    if (durationMin > 0) {
      return `${name} ${setsCount} 組・${durationMin} 分鐘`;
    }
    return `${name} ${setsCount} 組`;
  }

  const name =
    input.routineName?.trim() ||
    input.topExerciseZh?.trim() ||
    (input.sportType === 'walk'
      ? '快走'
      : input.sportType === 'run'
        ? '跑步'
        : input.sportType === 'swim'
          ? '游泳'
          : input.sportType === 'cycle'
            ? '單車'
            : '運動');

  if (durationMin > 0) {
    return `${name} ${durationMin} 分鐘`;
  }
  if (typeof input.distanceM === 'number' && input.distanceM > 0) {
    return `${name} ${input.distanceM} 公尺`;
  }
  return name;
}
