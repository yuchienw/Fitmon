import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test, describe, beforeEach } from 'node:test';
import { create } from 'zustand';
import {
  ONBOARDING_T6_A_TITLE,
  ONBOARDING_T6_A_BODY,
  ONBOARDING_T6_B_TITLE,
  ONBOARDING_T6_B_BODY,
  ONBOARDING_T6_B_NOTE,
  ONBOARDING_T6_C_TITLE,
  ONBOARDING_T6_C_BODY,
  ONBOARDING_T6_D_TITLE,
  ONBOARDING_T6_D_BODY,
  ONBOARDING_T6_D_NOTE,
  ONBOARDING_BTN_SKIP,
  ONBOARDING_BTN_NEXT,
  ONBOARDING_BTN_START,
  ONBOARDING_T6_F_TITLE,
  ONBOARDING_T6_F_SUBTITLE,
  ONBOARDING_T6_G_TITLE,
  ONBOARDING_T6_G_BODY,
  ONBOARDING_T6_H_TITLE,
  ONBOARDING_T6_H_BODY,
  ONBOARDING_COPY,
  shouldShowOnboardingFlow,
  shouldShowWorkoutHint,
  shouldShowSortieHint,
  completeOnboarding,
  replayOnboarding,
  dismissWorkoutHint,
  dismissSortieHint,
  assertOnboardingFlagsPrivate,
} from './onboarding.ts';
import { getTeammatePublicStatus, maskTeammateWeekDays } from './skipToday.ts';
import { formatSquadShareText } from './squadInviteRules.ts';
import { getFreshInitialSaveSlice } from './freshSave.ts';

describe('T6 Onboarding Pure Engine & Copy Constants (Milestone 1)', () => {
  describe('1. Copy Constants Verification (Coach 11/28 14:53 Final Text)', () => {
    test('T6-a copy strictly matches specification', () => {
      assert.equal(ONBOARDING_T6_A_TITLE, '在這裡，運動之後就能出擊。');
      assert.equal(ONBOARDING_T6_A_BODY, '先記下運動，有效紀錄會自動打卡；打卡後就能出擊。');

      assert.equal(ONBOARDING_COPY.a.title, '在這裡，運動之後就能出擊。');
      assert.equal(ONBOARDING_COPY.a.body, '先記下運動，有效紀錄會自動打卡；打卡後就能出擊。');
    });

    test('T6-b copy strictly matches specification', () => {
      assert.equal(ONBOARDING_T6_B_TITLE, '先記下今天的運動');
      assert.equal(
        ONBOARDING_T6_B_BODY,
        '散步、伸展都算，也可以分好幾次。一天加起來滿 10 分鐘，就會自動打卡。'
      );
      assert.equal(ONBOARDING_T6_B_NOTE, '有動就算數，不必練很重，照自己的步調就好。');

      assert.equal(ONBOARDING_COPY.b.title, '先記下今天的運動');
      assert.equal(
        ONBOARDING_COPY.b.body,
        '散步、伸展都算，也可以分好幾次。一天加起來滿 10 分鐘，就會自動打卡。'
      );
      assert.equal(ONBOARDING_COPY.b.note, '有動就算數，不必練很重，照自己的步調就好。');
    });

    test('T6-c copy strictly matches specification and has no note', () => {
      assert.equal(ONBOARDING_T6_C_TITLE, '有效運動後，會自動打卡');
      assert.equal(ONBOARDING_T6_C_BODY, '不用再按一次。一天只發一次獎勵。');

      assert.equal(ONBOARDING_COPY.c.title, '有效運動後，會自動打卡');
      assert.equal(ONBOARDING_COPY.c.body, '不用再按一次。一天只發一次獎勵。');
      assert.equal((ONBOARDING_COPY.c as any).note, undefined);
    });

    test('T6-d copy strictly matches specification', () => {
      assert.equal(ONBOARDING_T6_D_TITLE, '打卡之後，就可以出擊');
      assert.equal(ONBOARDING_T6_D_BODY, '去打今天的 Boss。看完就可以開始了。');
      assert.equal(
        ONBOARDING_T6_D_NOTE,
        '本週動越多天，傷害越高，動滿 3 天就到最高。裝備只是外觀，不會加成攻擊。'
      );

      assert.equal(ONBOARDING_COPY.d.title, '打卡之後，就可以出擊');
      assert.equal(ONBOARDING_COPY.d.body, '去打今天的 Boss。看完就可以開始了。');
      assert.equal(
        ONBOARDING_COPY.d.note,
        '本週動越多天，傷害越高，動滿 3 天就到最高。裝備只是外觀，不會加成攻擊。'
      );
    });

    test('Buttons copy strictly matches specification', () => {
      assert.equal(ONBOARDING_BTN_SKIP, '略過');
      assert.equal(ONBOARDING_BTN_NEXT, '下一步');
      assert.equal(ONBOARDING_BTN_START, '開始');

      assert.equal(ONBOARDING_COPY.buttons.skip, '略過');
      assert.equal(ONBOARDING_COPY.buttons.next, '下一步');
      assert.equal(ONBOARDING_COPY.buttons.start, '開始');
    });

    test('T6-f (replay) copy strictly matches specification', () => {
      assert.equal(ONBOARDING_T6_F_TITLE, '再看一次新手引導');
      assert.equal(ONBOARDING_T6_F_SUBTITLE, '只重看說明，不會重置進度和紀錄');

      assert.equal(ONBOARDING_COPY.f.title, '再看一次新手引導');
      assert.equal(ONBOARDING_COPY.f.subtitle, '只重看說明，不會重置進度和紀錄');
    });

    test('T6-g (workout hint) copy strictly matches specification', () => {
      assert.equal(ONBOARDING_T6_G_TITLE, '先記一次運動');
      assert.equal(
        ONBOARDING_T6_G_BODY,
        '動滿 10 分鐘，或達到這項運動的距離，就會自動打卡。'
      );

      assert.equal(ONBOARDING_COPY.g.title, '先記一次運動');
      assert.equal(
        ONBOARDING_COPY.g.body,
        '動滿 10 分鐘，或達到這項運動的距離，就會自動打卡。'
      );
    });

    test('T6-h (sortie hint) copy strictly matches specification', () => {
      assert.equal(ONBOARDING_T6_H_TITLE, '今天已打卡');
      assert.equal(ONBOARDING_T6_H_BODY, '可以去出擊了。');

      assert.equal(ONBOARDING_COPY.h.title, '今天已打卡');
      assert.equal(ONBOARDING_COPY.h.body, '可以去出擊了。');
    });
  });

  describe('2. shouldShowOnboardingFlow', () => {
    test('returns false when disclaimer is not accepted yet', () => {
      assert.equal(
        shouldShowOnboardingFlow({ disclaimerAcceptedAt: null, onboardingCompletedAt: null }),
        false
      );
      assert.equal(
        shouldShowOnboardingFlow({ disclaimerAcceptedAt: undefined, onboardingCompletedAt: null }),
        false
      );
      assert.equal(
        shouldShowOnboardingFlow({ disclaimerAcceptedAt: 0, onboardingCompletedAt: null }),
        false
      );
      assert.equal(
        shouldShowOnboardingFlow({ disclaimerAcceptedAt: '', onboardingCompletedAt: null }),
        false
      );
      assert.equal(
        shouldShowOnboardingFlow({ disclaimerAcceptedAt: '   ', onboardingCompletedAt: null }),
        false
      );
      assert.equal(shouldShowOnboardingFlow(null), false);
    });

    test('returns true when disclaimer is accepted and onboarding is not completed', () => {
      // number timestamp
      assert.equal(
        shouldShowOnboardingFlow({
          disclaimerAcceptedAt: 1732957200000,
          onboardingCompletedAt: null,
        }),
        true
      );
      // ISO string
      assert.equal(
        shouldShowOnboardingFlow({
          disclaimerAcceptedAt: '2026-11-28T14:53:00.000Z',
          onboardingCompletedAt: null,
        }),
        true
      );
      // empty or whitespace onboardingCompletedAt
      assert.equal(
        shouldShowOnboardingFlow({
          disclaimerAcceptedAt: 1732957200000,
          onboardingCompletedAt: '',
        }),
        true
      );
      assert.equal(
        shouldShowOnboardingFlow({
          disclaimerAcceptedAt: 1732957200000,
          onboardingCompletedAt: '   ',
        }),
        true
      );
    });

    test('returns false when onboarding is already completed', () => {
      assert.equal(
        shouldShowOnboardingFlow({
          disclaimerAcceptedAt: 1732957200000,
          onboardingCompletedAt: '2026-11-28T14:53:00.000Z',
        }),
        false
      );
    });
  });

  describe('3. shouldShowWorkoutHint', () => {
    test('returns true when not checked in, hint not seen, and neither rest nor caring', () => {
      assert.equal(
        shouldShowWorkoutHint({
          onboardingWorkoutHintSeenAt: null,
          checkedIn: false,
          isRestDay: false,
          isCaringDay: false,
        }),
        true
      );
    });

    test('returns false when already checked in', () => {
      assert.equal(
        shouldShowWorkoutHint({
          onboardingWorkoutHintSeenAt: null,
          checkedIn: true,
          isRestDay: false,
          isCaringDay: false,
        }),
        false
      );
    });

    test('returns false when hint was already seen', () => {
      assert.equal(
        shouldShowWorkoutHint({
          onboardingWorkoutHintSeenAt: '2026-11-28T10:00:00.000Z',
          checkedIn: false,
          isRestDay: false,
          isCaringDay: false,
        }),
        false
      );
    });

    test('returns false when resting or caring, and does not alter seen status', () => {
      // rest day
      assert.equal(
        shouldShowWorkoutHint({
          onboardingWorkoutHintSeenAt: null,
          checkedIn: false,
          isRestDay: true,
          isCaringDay: false,
        }),
        false
      );
      // caring day
      assert.equal(
        shouldShowWorkoutHint({
          onboardingWorkoutHintSeenAt: null,
          checkedIn: false,
          isRestDay: false,
          isCaringDay: true,
        }),
        false
      );
      // both
      assert.equal(
        shouldShowWorkoutHint({
          onboardingWorkoutHintSeenAt: null,
          checkedIn: false,
          isRestDay: true,
          isCaringDay: true,
        }),
        false
      );
    });
  });

  describe('4. shouldShowSortieHint', () => {
    test('returns true when checked in, not sortied today, hint not seen, and reward modal is closed', () => {
      assert.equal(
        shouldShowSortieHint({
          onboardingSortieHintSeenAt: null,
          checkedIn: true,
          hasSortiedToday: false,
          rewardModalOpen: false,
        }),
        true
      );
    });

    test('returns false when not checked in yet', () => {
      assert.equal(
        shouldShowSortieHint({
          onboardingSortieHintSeenAt: null,
          checkedIn: false,
          hasSortiedToday: false,
          rewardModalOpen: false,
        }),
        false
      );
    });

    test('returns false when already sortied today', () => {
      assert.equal(
        shouldShowSortieHint({
          onboardingSortieHintSeenAt: null,
          checkedIn: true,
          hasSortiedToday: true,
          rewardModalOpen: false,
        }),
        false
      );
    });

    test('returns false while reward modal is still open', () => {
      assert.equal(
        shouldShowSortieHint({
          onboardingSortieHintSeenAt: null,
          checkedIn: true,
          hasSortiedToday: false,
          rewardModalOpen: true,
        }),
        false
      );
    });

    test('returns false when hint was already seen', () => {
      assert.equal(
        shouldShowSortieHint({
          onboardingSortieHintSeenAt: '2026-11-28T11:00:00.000Z',
          checkedIn: true,
          hasSortiedToday: false,
          rewardModalOpen: false,
        }),
        false
      );
    });
  });

  describe('5. State Transition Pure Helpers', () => {
    test('completeOnboarding produces ISO timestamp and leaves other flags untouched', () => {
      const fixedTime = '2026-11-28T14:53:00.000Z';
      const patch = completeOnboarding(fixedTime);
      assert.deepEqual(patch, { onboardingCompletedAt: fixedTime });

      const autoPatch = completeOnboarding();
      assert.ok(typeof autoPatch.onboardingCompletedAt === 'string');
      assert.ok(!isNaN(Date.parse(autoPatch.onboardingCompletedAt)));
    });

    test('replayOnboarding clears onboardingCompletedAt to null and preserves g/h flags', () => {
      const existingState = {
        onboardingCompletedAt: '2026-11-28T14:53:00.000Z',
        onboardingWorkoutHintSeenAt: '2026-11-28T15:00:00.000Z',
        onboardingSortieHintSeenAt: '2026-11-28T16:00:00.000Z',
        nickname: 'Hero',
      };
      const replayed = replayOnboarding(existingState);
      assert.equal(replayed.onboardingCompletedAt, null);
      assert.equal(replayed.onboardingWorkoutHintSeenAt, '2026-11-28T15:00:00.000Z');
      assert.equal(replayed.onboardingSortieHintSeenAt, '2026-11-28T16:00:00.000Z');
      assert.equal(replayed.nickname, 'Hero');

      const bareReplayed = replayOnboarding();
      assert.deepEqual(bareReplayed, { onboardingCompletedAt: null });
    });

    test('dismissWorkoutHint and dismissSortieHint write ISO strings', () => {
      const fixedTime = '2026-11-28T17:00:00.000Z';
      const wPatch = dismissWorkoutHint(fixedTime);
      assert.deepEqual(wPatch, { onboardingWorkoutHintSeenAt: fixedTime });

      const sPatch = dismissSortieHint(fixedTime);
      assert.deepEqual(sPatch, { onboardingSortieHintSeenAt: fixedTime });
    });
  });

  describe('6. Fresh Save Slice Onboarding Defaults', () => {
    test('getFreshInitialSaveSlice defaults all 3 onboarding flags to null', () => {
      const fresh = getFreshInitialSaveSlice();
      assert.equal(fresh.onboardingCompletedAt, null);
      assert.equal(fresh.onboardingWorkoutHintSeenAt, null);
      assert.equal(fresh.onboardingSortieHintSeenAt, null);
    });
  });

  describe('7. Privacy & Safety Assertions (T3-D5 / T1-D5 / T1-D6 / T6)', () => {
    test('assertOnboardingFlagsPrivate allows clean public outputs', () => {
      // 1. getTeammatePublicStatus
      const publicStatus = getTeammatePublicStatus({
        hasWorkedOutToday: false,
        onboardingCompletedAt: '2026-11-28',
        onboardingWorkoutHintSeenAt: '2026-11-28',
        isRestDay: true,
        isCaringForBody: true,
      });
      assertOnboardingFlagsPrivate(publicStatus);
      assert.equal(publicStatus.worked, false);
      assert.equal(publicStatus.label, '還沒動');
      assert.equal((publicStatus as any).onboardingCompletedAt, undefined);

      // 2. maskTeammateWeekDays
      const masked = maskTeammateWeekDays([
        { dayKey: '2026-11-28', checkedIn: false, isRest: true, isCaring: false, unwellCount: 2 },
        { dayKey: '2026-11-29', checkedIn: true, isRest: false, isCaring: true, unwellCount: 1 },
      ]);
      assertOnboardingFlagsPrivate(masked);
      assert.deepEqual(masked, [
        { dayKey: '2026-11-28', status: 'not_yet' },
        { dayKey: '2026-11-29', status: 'done' },
      ]);

      // 3. formatSquadShareText
      const shareText = formatSquadShareText('小明', '勇者戰隊', 'ABC123');
      assertOnboardingFlagsPrivate(shareText);
      assert.ok(!shareText.includes('onboarding'));
      assert.ok(!shareText.includes('照顧身體'));
      assert.ok(!shareText.includes('不舒服'));
    });

    test('assertOnboardingFlagsPrivate catches private leaks', () => {
      assert.throws(
        () => assertOnboardingFlagsPrivate({ onboardingCompletedAt: '2026-11-28' }),
        /Privacy violation/
      );
      assert.throws(
        () => assertOnboardingFlagsPrivate({ nested: { isCaringForBody: true } }),
        /Privacy violation/
      );
      assert.throws(
        () => assertOnboardingFlagsPrivate('隊友正在照顧身體中'),
        /Privacy violation/
      );
      assert.throws(
        () => assertOnboardingFlagsPrivate('隊友今天感到不舒服'),
        /Privacy violation/
      );
    });
  });

  describe('8. GameStore Onboarding Actions & Source Contract', () => {
    // 8a. Live Zustand Slice Verification with the store logic
    type TestOnboardingSlice = {
      onboardingCompletedAt: string | null;
      onboardingWorkoutHintSeenAt: string | null;
      onboardingSortieHintSeenAt: string | null;
      onboardingResumeToSettings: boolean;
      completeOnboarding: (now?: string | number | Date) => void;
      replayOnboarding: () => void;
      markWorkoutHintSeen: (now?: string | number | Date) => void;
      markSortieHintSeen: (now?: string | number | Date) => void;
    };

    const createTestStore = () =>
      create<TestOnboardingSlice>((set) => ({
        onboardingCompletedAt: null,
        onboardingWorkoutHintSeenAt: null,
        onboardingSortieHintSeenAt: null,
        onboardingResumeToSettings: false,

        completeOnboarding: (now) => {
          const patch = completeOnboarding(now);
          set({ ...patch, onboardingResumeToSettings: false });
        },

        replayOnboarding: () => {
          set({ onboardingCompletedAt: null, onboardingResumeToSettings: true });
        },

        markWorkoutHintSeen: (now) => {
          const patch = dismissWorkoutHint(now);
          set(patch);
        },

        markSortieHintSeen: (now) => {
          const patch = dismissSortieHint(now);
          set(patch);
        },
      }));

    test('completeOnboarding in store sets onboardingCompletedAt without modifying hint flags', () => {
      const store = createTestStore();
      const fixedTime = '2026-11-28T14:53:00.000Z';
      store.getState().completeOnboarding(fixedTime);

      const state = store.getState();
      assert.equal(state.onboardingCompletedAt, fixedTime);
      assert.equal(state.onboardingWorkoutHintSeenAt, null);
      assert.equal(state.onboardingSortieHintSeenAt, null);
      assert.equal(state.onboardingResumeToSettings, false);
    });

    test('replayOnboarding clears onboardingCompletedAt to null, sets resume flag, and preserves hint flags', () => {
      const store = createTestStore();
      store.setState({
        onboardingCompletedAt: '2026-11-28T14:53:00.000Z',
        onboardingWorkoutHintSeenAt: '2026-11-28T15:00:00.000Z',
        onboardingSortieHintSeenAt: '2026-11-28T16:00:00.000Z',
        onboardingResumeToSettings: false,
      });

      store.getState().replayOnboarding();

      const state = store.getState();
      assert.equal(state.onboardingCompletedAt, null);
      assert.equal(state.onboardingWorkoutHintSeenAt, '2026-11-28T15:00:00.000Z');
      assert.equal(state.onboardingSortieHintSeenAt, '2026-11-28T16:00:00.000Z');
      assert.equal(state.onboardingResumeToSettings, true);
    });

    test('markWorkoutHintSeen and markSortieHintSeen update respective timestamps', () => {
      const store = createTestStore();
      const fixedTime1 = '2026-11-28T17:00:00.000Z';
      const fixedTime2 = '2026-11-28T18:00:00.000Z';

      store.getState().markWorkoutHintSeen(fixedTime1);
      assert.equal(store.getState().onboardingWorkoutHintSeenAt, fixedTime1);
      assert.equal(store.getState().onboardingSortieHintSeenAt, null);

      store.getState().markSortieHintSeen(fixedTime2);
      assert.equal(store.getState().onboardingWorkoutHintSeenAt, fixedTime1);
      assert.equal(store.getState().onboardingSortieHintSeenAt, fixedTime2);
    });

    // 8b. Static Verification of useGameStore.ts source code
    test('useGameStore.ts source code satisfies all T6 constraints', () => {
      const storeCode = fs.readFileSync(
        new URL('../stores/useGameStore.ts', import.meta.url),
        'utf8'
      );

      // Interface fields
      assert.ok(storeCode.includes('onboardingCompletedAt: string | null;'));
      assert.ok(storeCode.includes('onboardingWorkoutHintSeenAt: string | null;'));
      assert.ok(storeCode.includes('onboardingSortieHintSeenAt: string | null;'));
      assert.ok(storeCode.includes('onboardingResumeToSettings: boolean;'));

      // Action signatures in GameState interface
      assert.ok(storeCode.includes('completeOnboarding: (now?: string | number | Date) => void;'));
      assert.ok(storeCode.includes('replayOnboarding: () => void;'));
      assert.ok(storeCode.includes('markWorkoutHintSeen: (now?: string | number | Date) => void;'));
      assert.ok(storeCode.includes('markSortieHintSeen: (now?: string | number | Date) => void;'));

      // Initial state values
      assert.ok(storeCode.includes('onboardingCompletedAt: null,'));
      assert.ok(storeCode.includes('onboardingWorkoutHintSeenAt: null,'));
      assert.ok(storeCode.includes('onboardingSortieHintSeenAt: null,'));
      assert.ok(storeCode.includes('onboardingResumeToSettings: false,'));

      // Action implementations
      assert.ok(storeCode.includes('completeOnboarding: (now) => {'));
      assert.ok(storeCode.includes('replayOnboarding: () => {'));
      assert.ok(storeCode.includes('markWorkoutHintSeen: (now) => {'));
      assert.ok(storeCode.includes('markSortieHintSeen: (now) => {'));

      // Storage version and key unchanged
      assert.ok(storeCode.includes("name: 'fitmon-mvp-storage-v6'"));
      assert.ok(storeCode.includes('version: 4'));

      // Partialize checks
      const partializeMatch = storeCode.match(/partialize:\s*\(state\)\s*=>\s*\(\{([\s\S]*?)\}\)/);
      assert.ok(partializeMatch, 'partialize must exist');
      const partializeBody = partializeMatch[1];
      assert.ok(partializeBody.includes('onboardingCompletedAt: state.onboardingCompletedAt'));
      assert.ok(partializeBody.includes('onboardingWorkoutHintSeenAt: state.onboardingWorkoutHintSeenAt'));
      assert.ok(partializeBody.includes('onboardingSortieHintSeenAt: state.onboardingSortieHintSeenAt'));
      // onboardingResumeToSettings must NOT be persisted
      assert.equal(partializeBody.includes('onboardingResumeToSettings'), false);

      // Rehydrate checks
      assert.ok(storeCode.includes('state.onboardingResumeToSettings = false;'));
    });
  });

  describe('9. Milestone 2 UI Integration & Source Verification (T6-a~d)', () => {
    test('OnboardingModal.tsx source satisfies all design & token constraints', () => {
      const modalCode = fs.readFileSync(
        new URL('../components/modals/OnboardingModal.tsx', import.meta.url),
        'utf8'
      );

      // Uses createPortal to document.body
      assert.ok(modalCode.includes('createPortal('));
      assert.ok(modalCode.includes('document.body'));

      // All constants imported from onboarding.ts
      assert.ok(modalCode.includes('ONBOARDING_T6_A_TITLE'));
      assert.ok(modalCode.includes('ONBOARDING_T6_A_BODY'));
      assert.ok(modalCode.includes('ONBOARDING_T6_B_TITLE'));
      assert.ok(modalCode.includes('ONBOARDING_T6_B_BODY'));
      assert.ok(modalCode.includes('ONBOARDING_T6_B_NOTE'));
      assert.ok(modalCode.includes('ONBOARDING_T6_C_TITLE'));
      assert.ok(modalCode.includes('ONBOARDING_T6_C_BODY'));
      assert.ok(modalCode.includes('ONBOARDING_T6_D_TITLE'));
      assert.ok(modalCode.includes('ONBOARDING_T6_D_BODY'));
      assert.ok(modalCode.includes('ONBOARDING_T6_D_NOTE'));
      assert.ok(modalCode.includes('ONBOARDING_BTN_SKIP'));
      assert.ok(modalCode.includes('ONBOARDING_BTN_NEXT'));
      assert.ok(modalCode.includes('ONBOARDING_BTN_START'));

      // Uses real store values
      assert.ok(modalCode.includes('store.level'));
      assert.ok(modalCode.includes('store.coins'));

      // TestIDs
      assert.ok(modalCode.includes('data-testid="onboarding-flow"'));
      assert.ok(modalCode.includes('data-testid="onboarding-skip"'));
      assert.ok(modalCode.includes('data-testid="onboarding-back"'));
      assert.ok(modalCode.includes('data-testid="onboarding-next"'));
      assert.ok(modalCode.includes('data-testid="onboarding-start"'));
      assert.ok(modalCode.includes('data-testid="onboarding-step"'));

      // StepDots color tokens
      assert.ok(modalCode.includes('#86D3AF')); // seen
      assert.ok(modalCode.includes('#E5DCCB')); // upcoming
      assert.ok(modalCode.includes('#FB923C')); // current orange
      assert.ok(modalCode.includes('#EA580C'));

      // LoopStrip items and highlight tokens
      assert.ok(modalCode.includes('運動'));
      assert.ok(modalCode.includes('先記下'));
      assert.ok(modalCode.includes('打卡'));
      assert.ok(modalCode.includes('自動'));
      assert.ok(modalCode.includes('出擊'));
      assert.ok(modalCode.includes('打 Boss'));
      assert.ok(modalCode.includes('#10B981')); // mint highlight
      assert.ok(modalCode.includes('#F0FAF5'));

      // Image assets
      assert.ok(modalCode.includes('publicAsset') || modalCode.includes('t4Asset'));
      assert.ok(modalCode.includes('t6/hero-idle.png'));
      assert.ok(modalCode.includes('t6/hero-cheer.png'));
      assert.ok(modalCode.includes('t6/hero-charged.png'));
      assert.ok(modalCode.includes('assets/adventure/boss_sofa_potato.svg'));
      assert.ok(modalCode.includes('t4-d4/icon-walk.png'));

      // T6-c Rewards text
      assert.ok(modalCode.includes('+100'));
      assert.ok(modalCode.includes('經驗值・一天一次'));
      assert.ok(modalCode.includes('+70'));
      assert.ok(modalCode.includes('遊戲幣・一天一次'));

      // Resume to settings handling
      assert.ok(modalCode.includes('store.onboardingResumeToSettings'));
      assert.ok(modalCode.includes('store.setSettingsOpen(true)'));
    });

    test('App.tsx integrates hydration check, disclaimer auto-open, and OnboardingModal', () => {
      const appCode = fs.readFileSync(
        new URL('../App.tsx', import.meta.url),
        'utf8'
      );

      // Hydration & disclaimer auto-open
      assert.ok(appCode.includes('disclaimerAcceptedAt === null'));
      assert.ok(appCode.includes('setDisclaimerOpen(true)'));

      // Should show onboarding check
      assert.ok(appCode.includes('shouldShowOnboardingFlow'));

      // Onboarding modal render
      assert.ok(appCode.includes('<OnboardingModal />') || appCode.includes('<OnboardingModal'));

      // BottomNav hidden or covered during onboarding
      assert.ok(appCode.includes('!showOnboarding && <BottomNav'));
    });
  });

  describe('Milestone 3: T6-g, T6-h, T6-f, and Today Card Damage Sentence', () => {
    test('TodayHeroCard integrates T6-g workout hint properly', () => {
      const cardCode = fs.readFileSync(
        new URL('../components/home/TodayHeroCard.tsx', import.meta.url),
        'utf8'
      );

      // Condition checking
      assert.ok(cardCode.includes('shouldShowWorkoutHint'));
      assert.ok(cardCode.includes('store.onboardingWorkoutHintSeenAt'));
      assert.ok(cardCode.includes("cardState === 'idle'"));

      // Constants used (no invented copy)
      assert.ok(cardCode.includes('ONBOARDING_T6_G_TITLE'));
      assert.ok(cardCode.includes('ONBOARDING_T6_G_BODY'));

      // TestIDs
      assert.ok(cardCode.includes('data-testid="onboarding-hint-workout"'));
      assert.ok(cardCode.includes('data-testid="onboarding-hint-close"'));

      // 44pt touch target for close button
      assert.ok(cardCode.includes('min-w-[44px]'));
      assert.ok(cardCode.includes('min-h-[44px]'));

      // Spotlight ring on 去運動 button
      assert.ok(cardCode.includes('0 0 0 6px #FFFDF8'));

      // Dismiss actions: hint card click, close button click, workout button click
      assert.ok(cardCode.includes('store.markWorkoutHintSeen()'));
      assert.ok(cardCode.includes('handleWorkoutClick'));

      // Skip entry not blocked
      assert.ok(cardCode.includes('today-skip-entry'));
    });

    test('TodayHeroCard & CheckInResultModal integrate T6-h sortie hint properly', () => {
      const cardCode = fs.readFileSync(
        new URL('../components/home/TodayHeroCard.tsx', import.meta.url),
        'utf8'
      );
      const modalCode = fs.readFileSync(
        new URL('../components/sheets/CheckInResultModal.tsx', import.meta.url),
        'utf8'
      );

      // CheckInResultModal arms the hint on close / go to adventure
      assert.ok(modalCode.includes('store.setOnboardingSortieHintArmed(true)'));

      // TodayHeroCard checks ready state, armed, shouldShowSortieHint
      assert.ok(cardCode.includes("cardState === 'ready'"));
      assert.ok(cardCode.includes('store.onboardingSortieHintArmed'));
      assert.ok(cardCode.includes('shouldShowSortieHint'));
      assert.ok(cardCode.includes('store.onboardingSortieHintSeenAt'));

      // Constants used
      assert.ok(cardCode.includes('ONBOARDING_T6_H_TITLE'));
      assert.ok(cardCode.includes('ONBOARDING_T6_H_BODY'));

      // TestID
      assert.ok(cardCode.includes('data-testid="onboarding-hint-sortie"'));

      // Boss sofa potato svg
      assert.ok(cardCode.includes('publicAsset') || cardCode.includes('bossSpriteUrl'));
      assert.ok(cardCode.includes('assets/adventure/boss_sofa_potato.svg'));

      // Spotlight ring on 去出擊
      assert.ok(cardCode.includes('0 0 0 6px #FFFDF8'));

      // Dismiss actions
      assert.ok(cardCode.includes('store.markSortieHintSeen()'));
      assert.ok(cardCode.includes('handleSortieClick'));
    });

    test('SettingsModal integrates T6-f replay onboarding entry', () => {
      const settingsCode = fs.readFileSync(
        new URL('../components/modals/SettingsModal.tsx', import.meta.url),
        'utf8'
      );

      // TestID
      assert.ok(settingsCode.includes('data-testid="settings-replay-onboarding"'));

      // Section title 其他
      assert.ok(settingsCode.includes('其他'));

      // Constants used
      assert.ok(settingsCode.includes('ONBOARDING_T6_F_TITLE'));
      assert.ok(settingsCode.includes('ONBOARDING_T6_F_SUBTITLE'));

      // Touch target >= 44px
      assert.ok(settingsCode.includes('min-h-[44px]'));

      // Calls replayOnboarding and closes settings
      assert.ok(settingsCode.includes('store.replayOnboarding()'));
      assert.ok(settingsCode.includes('store.setSettingsOpen(false)'));

      // Does not invent T5 entry in SettingsModal
      assert.ok(!settingsCode.includes('重新做自我檢查'));
    });

    test('TodayHeroCard uses long damage sentence and does not show ATK/MATK', () => {
      const cardCode = fs.readFileSync(
        new URL('../components/home/TodayHeroCard.tsx', import.meta.url),
        'utf8'
      );

      // Long damage sentence
      assert.ok(cardCode.includes('本週動越多天，傷害越高，動滿 3 天就到最高'));

      // Rookie floor tag
      assert.ok(cardCode.includes('新手週保底'));

      // No equipment ATK/MATK
      assert.ok(!cardCode.includes('物攻'));
      assert.ok(!cardCode.includes('魔攻'));
    });

    test('onboardingSortieHintArmed is unpersisted and protected by privacy assert', () => {
      const storeCode = fs.readFileSync(
        new URL('../stores/useGameStore.ts', import.meta.url),
        'utf8'
      );

      // Armed flag exists in store state and action
      assert.ok(storeCode.includes('onboardingSortieHintArmed: boolean'));
      assert.ok(storeCode.includes('setOnboardingSortieHintArmed:'));

      // partialize does NOT persist onboardingSortieHintArmed
      const partializeIndex = storeCode.indexOf('partialize: (state) => ({');
      const partializeEnd = storeCode.indexOf('}),', partializeIndex);
      const partializeBlock = storeCode.slice(partializeIndex, partializeEnd);
      assert.ok(!partializeBlock.includes('onboardingSortieHintArmed'));

      // markSortieHintSeen disarms the flag
      assert.ok(storeCode.includes('onboardingSortieHintArmed: false'));

      // Privacy check protects the field name
      assert.throws(() => {
        assertOnboardingFlagsPrivate({ onboardingSortieHintArmed: true });
      });
    });
  });
});
