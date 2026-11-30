/**
 * FitMon T6 Onboarding Pure Module (新手引導邏輯與定稿文案)
 * 教練 11/28 14:53 定稿文案
 */

// ============================================================================
// 1. 定稿文案常數 (教練 11/28 14:53 定稿，一字不差)
// ============================================================================

export const ONBOARDING_T6_A_TITLE = '在這裡，運動之後就能出擊。';
export const ONBOARDING_T6_A_BODY = '先記下運動，有效紀錄會自動打卡；打卡後就能出擊。';

export const ONBOARDING_T6_B_TITLE = '先記下今天的運動';
export const ONBOARDING_T6_B_BODY = '散步、伸展都算，也可以分好幾次。一天加起來滿 10 分鐘，就會自動打卡。';
export const ONBOARDING_T6_B_NOTE = '有動就算數，不必練很重，照自己的步調就好。';

export const ONBOARDING_T6_C_TITLE = '有效運動後，會自動打卡';
export const ONBOARDING_T6_C_BODY = '不用再按一次。一天只發一次獎勵。';

export const ONBOARDING_T6_D_TITLE = '打卡之後，就可以出擊';
export const ONBOARDING_T6_D_BODY = '去打今天的 Boss。看完就可以開始了。';
export const ONBOARDING_T6_D_NOTE = '本週動越多天，傷害越高，動滿 3 天就到最高。裝備只是外觀，不會加成攻擊。';

export const ONBOARDING_BTN_SKIP = '略過';
export const ONBOARDING_BTN_NEXT = '下一步';
export const ONBOARDING_BTN_START = '開始';

export const ONBOARDING_T6_F_TITLE = '再看一次新手引導';
export const ONBOARDING_T6_F_SUBTITLE = '只重看說明，不會重置進度和紀錄';

export const ONBOARDING_T6_G_TITLE = '先記一次運動';
export const ONBOARDING_T6_G_BODY = '動滿 10 分鐘，或達到這項運動的距離，就會自動打卡。';

export const ONBOARDING_T6_H_TITLE = '今天已打卡';
export const ONBOARDING_T6_H_BODY = '可以去出擊了。';

export const ONBOARDING_COPY = {
  a: {
    title: ONBOARDING_T6_A_TITLE,
    body: ONBOARDING_T6_A_BODY,
  },
  b: {
    title: ONBOARDING_T6_B_TITLE,
    body: ONBOARDING_T6_B_BODY,
    note: ONBOARDING_T6_B_NOTE,
  },
  c: {
    title: ONBOARDING_T6_C_TITLE,
    body: ONBOARDING_T6_C_BODY,
  },
  d: {
    title: ONBOARDING_T6_D_TITLE,
    body: ONBOARDING_T6_D_BODY,
    note: ONBOARDING_T6_D_NOTE,
  },
  buttons: {
    skip: ONBOARDING_BTN_SKIP,
    next: ONBOARDING_BTN_NEXT,
    start: ONBOARDING_BTN_START,
  },
  f: {
    title: ONBOARDING_T6_F_TITLE,
    subtitle: ONBOARDING_T6_F_SUBTITLE,
  },
  g: {
    title: ONBOARDING_T6_G_TITLE,
    body: ONBOARDING_T6_G_BODY,
  },
  h: {
    title: ONBOARDING_T6_H_TITLE,
    body: ONBOARDING_T6_H_BODY,
  },
} as const;

// ============================================================================
// 2. 行為純函式 (顯示條件與狀態切換)
// ============================================================================

export interface OnboardingFlowParams {
  onboardingCompletedAt?: string | null;
  disclaimerAcceptedAt?: number | string | null;
}

export interface WorkoutHintParams {
  onboardingWorkoutHintSeenAt?: string | null;
  checkedIn: boolean;
  isRestDay: boolean;
  isCaringDay: boolean;
}

export interface SortieHintParams {
  onboardingSortieHintSeenAt?: string | null;
  checkedIn: boolean;
  hasSortiedToday: boolean;
  rewardModalOpen: boolean;
}

/**
 * 輔助函式：轉換為 ISO 字串
 */
export function toIsoTimestamp(now?: string | number | Date): string {
  if (typeof now === 'string') {
    return now;
  }
  if (typeof now === 'number') {
    return new Date(now).toISOString();
  }
  if (now instanceof Date) {
    return now.toISOString();
  }
  return new Date().toISOString();
}

/**
 * 1. shouldShowOnboardingFlow
 * 只有免責已接受（disclaimerAcceptedAt 為非空數字或非空字串皆可）且 onboardingCompletedAt 為 null／空 時為 true。
 * 尚未接受免責時不顯示 a～d（引導接在現有 DisclaimerSheet 之後）。
 */
export function shouldShowOnboardingFlow(params?: OnboardingFlowParams | null): boolean {
  if (!params) return false;
  const { disclaimerAcceptedAt, onboardingCompletedAt } = params;

  // 免責是否已接受
  const isDisclaimerAccepted =
    (typeof disclaimerAcceptedAt === 'number' && Number.isFinite(disclaimerAcceptedAt) && disclaimerAcceptedAt > 0) ||
    (typeof disclaimerAcceptedAt === 'string' && disclaimerAcceptedAt.trim().length > 0);

  if (!isDisclaimerAccepted) {
    return false;
  }

  // onboardingCompletedAt 是否已完成 (非空字串視為已完成)
  const isCompleted =
    typeof onboardingCompletedAt === 'string' && onboardingCompletedAt.trim().length > 0;

  return !isCompleted;
}

/**
 * 2. shouldShowWorkoutHint
 * - 未打卡、hint 旗標為 null、且不是休息日也不是照顧身體中 → true。
 * - 休息日或照顧身體中 → false，且不把 hint 旗標寫成已看過。
 */
export function shouldShowWorkoutHint(params?: WorkoutHintParams | null): boolean {
  if (!params) return false;
  const { onboardingWorkoutHintSeenAt, checkedIn, isRestDay, isCaringDay } = params;

  if (checkedIn) {
    return false;
  }
  if (isRestDay || isCaringDay) {
    return false;
  }
  const isSeen =
    typeof onboardingWorkoutHintSeenAt === 'string' && onboardingWorkoutHintSeenAt.trim().length > 0;
  if (isSeen) {
    return false;
  }
  return true;
}

/**
 * 3. shouldShowSortieHint
 * - 已打卡、當天尚未出擊、hint 旗標為 null、且獎勵視窗已關掉（rewardModalOpen === false）→ true。
 * - 當天已出擊或獎勵視窗還開著 → false。
 */
export function shouldShowSortieHint(params?: SortieHintParams | null): boolean {
  if (!params) return false;
  const { onboardingSortieHintSeenAt, checkedIn, hasSortiedToday, rewardModalOpen } = params;

  if (!checkedIn) {
    return false;
  }
  if (hasSortiedToday) {
    return false;
  }
  if (rewardModalOpen) {
    return false;
  }
  const isSeen =
    typeof onboardingSortieHintSeenAt === 'string' && onboardingSortieHintSeenAt.trim().length > 0;
  if (isSeen) {
    return false;
  }
  return true;
}

/**
 * 4. completeOnboarding
 * 回傳 { onboardingCompletedAt: ISO 字串 }，不動另外兩個旗標。
 */
export function completeOnboarding(now?: string | number | Date): { onboardingCompletedAt: string } {
  return {
    onboardingCompletedAt: toIsoTimestamp(now),
  };
}

/**
 * 4. replayOnboarding
 * 只把 onboardingCompletedAt 設回 null，保留 g/h 兩個旗標。
 */
export function replayOnboarding<T extends Record<string, any>>(state: T): Omit<T, 'onboardingCompletedAt'> & { onboardingCompletedAt: null };
export function replayOnboarding(): { onboardingCompletedAt: null };
export function replayOnboarding<T extends Record<string, any>>(state?: T): (Omit<T, 'onboardingCompletedAt'> & { onboardingCompletedAt: null }) | { onboardingCompletedAt: null } {
  if (state && typeof state === 'object') {
    return {
      ...state,
      onboardingCompletedAt: null,
    };
  }
  return {
    onboardingCompletedAt: null,
  };
}

/**
 * 4. dismissWorkoutHint
 * 寫入對應 onboardingWorkoutHintSeenAt ISO 字串。
 */
export function dismissWorkoutHint(now?: string | number | Date): { onboardingWorkoutHintSeenAt: string } {
  return {
    onboardingWorkoutHintSeenAt: toIsoTimestamp(now),
  };
}

/**
 * 4. dismissSortieHint
 * 寫入對應 onboardingSortieHintSeenAt ISO 字串。
 */
export function dismissSortieHint(now?: string | number | Date): { onboardingSortieHintSeenAt: string } {
  return {
    onboardingSortieHintSeenAt: toIsoTimestamp(now),
  };
}

// ============================================================================
// 3. 隱私斷言 (確保隊友公開狀態、週曆遮蔽、社群分享不含私密欄位)
// ============================================================================

export const PRIVATE_ONBOARDING_FIELD_NAMES = [
  'onboardingCompletedAt',
  'onboardingWorkoutHintSeenAt',
  'onboardingSortieHintSeenAt',
  'onboardingSortieHintArmed',
  'isRestDay',
  'isCaringForBody',
  'isRest',
  'isCaring',
  'caringDayKeys',
  'restDayKeys',
  'unwellHalfUsedByWeek',
  'unwellCount',
  'selfCheckCompletedAt',
  'selfCheckAnyYes',
  'unwellNudgeShownWeek',
] as const;

export const PRIVATE_ONBOARDING_KEYWORDS = [
  'onboardingCompletedAt',
  'onboardingWorkoutHintSeenAt',
  'onboardingSortieHintSeenAt',
  'onboardingSortieHintArmed',
  '照顧身體',
  '不舒服',
] as const;

export function assertOnboardingFlagsPrivate(target: unknown): void {
  if (target === null || target === undefined) return;

  if (typeof target === 'string') {
    for (const kw of PRIVATE_ONBOARDING_KEYWORDS) {
      if (target.includes(kw)) {
        throw new Error(`Privacy violation: output text contains private term "${kw}"`);
      }
    }
    return;
  }

  if (typeof target === 'object') {
    // Check recursively for forbidden keys
    const checkObj = (obj: any) => {
      if (!obj || typeof obj !== 'object') return;
      if (Array.isArray(obj)) {
        for (const item of obj) {
          checkObj(item);
        }
        return;
      }
      for (const key of Object.keys(obj)) {
        if ((PRIVATE_ONBOARDING_FIELD_NAMES as readonly string[]).includes(key)) {
          throw new Error(`Privacy violation: output object contains private property "${key}"`);
        }
        checkObj(obj[key]);
      }
    };
    checkObj(target);

    // Also verify serialized string doesn't leak private terms
    const serialized = JSON.stringify(target);
    for (const kw of PRIVATE_ONBOARDING_KEYWORDS) {
      if (serialized.includes(kw)) {
        throw new Error(`Privacy violation: serialized output contains private term "${kw}"`);
      }
    }
  }
}
