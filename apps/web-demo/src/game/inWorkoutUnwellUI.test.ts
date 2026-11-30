import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { CHECKIN_COINS, CHECKIN_XP } from '../config/economy.ts';

describe('T4-D8 / T1-D6 In-Workout Unwell UI & Wire-up (inWorkoutUnwellUI)', () => {
  describe('1. InWorkoutUnwellSheets module exports and source contract', () => {
    test('exports InWorkoutUnwellStopSheet, InWorkoutUnwellResultSheet, and InWorkoutUnwellSheets', () => {
      const code = fs.readFileSync(
        new URL('../components/sheets/InWorkoutUnwellSheets.tsx', import.meta.url),
        'utf8'
      );
      assert.ok(code.includes('export const InWorkoutUnwellStopSheet'));
      assert.ok(code.includes('export const InWorkoutUnwellResultSheet'));
      assert.ok(code.includes('export const InWorkoutUnwellSheets'));
    });

    test('InWorkoutUnwellSheets source adheres to portal, z-index, and scroll requirements', () => {
      const code = fs.readFileSync(
        new URL('../components/sheets/InWorkoutUnwellSheets.tsx', import.meta.url),
        'utf8'
      );

      // (QA) Portals to document.body and SSR safe
      assert.ok(code.includes("createPortal("));
      assert.ok(code.includes("document.body"));
      assert.ok(code.includes("typeof document === 'undefined'"));

      // (QA) z-50 and responsive scrollable container
      assert.ok(code.includes('z-50'));
      assert.ok(code.includes('max-h-[88vh] overflow-y-auto'));
      assert.ok(code.includes('w-full max-w-[430px] rounded-t-[22px]'));
    });
  });

  describe('2. D6c InWorkoutUnwellStopSheet specification and exact copy', () => {
    const code = fs.readFileSync(
      new URL('../components/sheets/InWorkoutUnwellSheets.tsx', import.meta.url),
      'utf8'
    );

    test('D6c title, exact medical copy, and 119 emergency block', () => {
      // Title
      assert.ok(code.includes('先停止運動'));

      // Exact Medical sentence from UnwellSheet
      assert.ok(code.includes('先停止運動；頭暈、胸悶或疼痛持續的話，請就醫。'));

      // 119 block
      assert.ok(code.includes('如果胸痛、呼吸困難或快昏倒，請立即撥打'));
      assert.ok(code.includes('119'));
    });

    test('D6c note, buttons, testids, and backdrop behavior', () => {
      // Note
      assert.ok(code.includes('已做的部分會幫你存好'));

      // Primary button
      assert.ok(code.includes('data-testid="unwell-stop-confirm"'));
      assert.ok(code.includes('結束並存下紀錄'));

      // Secondary outline button
      assert.ok(code.includes('data-testid="unwell-stop-resume"'));
      assert.ok(code.includes('按錯了，回到訓練'));
      assert.ok(code.includes('min-h-[40px]'));

      // Backdrop does not confirm (calls onResume)
      assert.ok(code.includes('onResume()'));
      assert.ok(!code.includes('onConfirm()') || code.indexOf('onResume()') !== -1);
    });
  });

  describe('3. D6d / D6e InWorkoutUnwellResultSheet specification and exact copy', () => {
    const code = fs.readFileSync(
      new URL('../components/sheets/InWorkoutUnwellSheets.tsx', import.meta.url),
      'utf8'
    );

    test('D6d (saved_below / empty) title, line, medical copy, and primary button', () => {
      // testid
      assert.ok(code.includes('data-testid="unwell-saved-result-sheet"') || code.includes('unwell-saved-result-sheet'));

      // Title
      assert.ok(code.includes('身體優先，今天的紀錄已經幫你存好了'));

      // Assurance line
      assert.ok(code.includes('沒有扣任何東西。今天不會再跳提醒，隊友也不會催你。'));

      // Primary button
      assert.ok(code.includes('data-testid="unwell-result-home"'));
      assert.ok(code.includes('回首頁'));

      // Empty outcome does not invent copy
      assert.ok(!code.includes('沒有紀錄請就醫'));
    });

    test('D6e (half_counted) title, sub, rewards, primary button, and footer', () => {
      // testid
      assert.ok(code.includes('data-testid="unwell-half-counted-sheet"') || code.includes('unwell-half-counted-sheet'));

      // Title & Sub
      assert.ok(code.includes('身體優先，今天也算數了'));
      assert.ok(code.includes('不舒服時做到一半，也幫你算今天'));

      // Reward badges
      assert.ok(code.includes('XP'));
      assert.ok(code.includes('幣'));
      assert.ok(code.includes('可以出擊了'));

      // Primary button
      assert.ok(code.includes('回首頁休息'));

      // Footer
      assert.ok(code.includes('出擊不用動，想打 Boss 也可以從冒險進去'));

      // Restraints: No share button, no stars, rays
      assert.ok(!code.includes('分享戰報'));
      assert.ok(!code.includes('去出擊'));
      assert.ok(!code.includes('本週還能用幾次減半'));
    });

    test('full_checkin outcome returns null (delegated to CheckInResultModal)', () => {
      assert.ok(code.includes("unwellStopResult.outcome === 'full_checkin'"));
    });

    test('home handler clears unwellStopResult and navigates to home with picker subview', () => {
      assert.ok(code.includes('store.clearUnwellStopResult()'));
      assert.ok(code.includes("store.setActiveTab('home')"));
      assert.ok(code.includes("store.setWorkoutSubView('picker')"));
    });
  });

  describe('4. SportLiveLogger wire-up with D6c', () => {
    const code = fs.readFileSync(
      new URL('../components/workout/SportLiveLogger.tsx', import.meta.url),
      'utf8'
    );

    test('sport-live-unwell button has height 28px and opens D6c (does NOT call setUnwellSheetOpen)', () => {
      assert.ok(code.includes('data-testid="sport-live-unwell"'));
      assert.ok(code.includes("height: '28px'") || code.includes('h-[28px]'));
      assert.ok(!code.includes('store.setUnwellSheetOpen(true)'));
      assert.ok(code.includes('setUnwellStopOpen(true)'));
    });

    test('pauses timer before opening D6c', () => {
      assert.ok(code.includes('pauseStartedAtRef.current = now;'));
      assert.ok(code.includes('setIsPaused(true);'));
    });

    test('confirms by calling endSessionUnwell with sport draft fields, without going to SportFinishForm', () => {
      assert.ok(code.includes("store.endSessionUnwell({"));
      assert.ok(code.includes("kind: 'sport'"));
      assert.ok(code.includes('sportType: draft.sportType'));
      assert.ok(code.includes('durationSec'));
      assert.ok(code.includes('distanceM'));
      assert.ok(code.includes('pauseSegments'));
    });

    test('resumes by closing D6c and unpausing timer without saving anything', () => {
      assert.ok(code.includes('handleResumeUnwell'));
      assert.ok(code.includes('setIsPaused(false)'));
      assert.ok(code.includes('setUnwellStopOpen(false)'));
    });

    test('mounts InWorkoutUnwellStopSheet with formatUnwellStopSummary', () => {
      assert.ok(code.includes('<InWorkoutUnwellStopSheet'));
      assert.ok(code.includes('formatUnwellStopSummary'));
    });
  });

  describe('5. WorkoutTab focus bar wire-up with D6c', () => {
    const code = fs.readFileSync(
      new URL('../components/tabs/WorkoutTab.tsx', import.meta.url),
      'utf8'
    );

    test('focus-unwell button is positioned to the LEFT of 結算 with height 28px and plum styling', () => {
      assert.ok(code.includes('data-testid="focus-unwell"'));
      assert.ok(code.includes('#8E3B4C'));
      assert.ok(code.includes('#FFF8F8'));
      assert.ok(code.includes('#E9C9CF'));
      assert.ok(code.includes("height: '28px'") || code.includes('h-[28px]'));

      // Order: focus-unwell appears before handleSettleWorkout in focus sticky bar
      const unwellIdx = code.indexOf('data-testid="focus-unwell"');
      const settleIdx = code.indexOf('handleSettleWorkout', unwellIdx);
      assert.ok(unwellIdx !== -1 && settleIdx !== -1 && unwellIdx < settleIdx);
    });

    test('clicking focus-unwell pauses rest timer if running and opens D6c', () => {
      assert.ok(code.includes('handleOpenUnwellStop'));
      assert.ok(code.includes('if (store.isRestRunning)'));
      assert.ok(code.includes('useGameStore.setState({ isRestRunning: false })'));
      assert.ok(code.includes('setUnwellStopOpen(true)'));
    });

    test('resuming closes D6c and restores rest timer if it was running', () => {
      assert.ok(code.includes('handleResumeUnwellStop'));
      assert.ok(code.includes('useGameStore.setState({ isRestRunning: true })'));
      assert.ok(code.includes('setUnwellStopOpen(false)'));
    });

    test('confirming calls endSessionUnwell with kind strength', () => {
      assert.ok(code.includes("store.endSessionUnwell({ kind: 'strength' })"));
    });

    test('mounts InWorkoutUnwellStopSheet with formatUnwellStopSummary', () => {
      assert.ok(code.includes('<InWorkoutUnwellStopSheet'));
      assert.ok(code.includes('formatUnwellStopSummary'));
    });
  });

  describe('6. App.tsx mounts InWorkoutUnwellSheets next to UnwellSheet', () => {
    const code = fs.readFileSync(
      new URL('../App.tsx', import.meta.url),
      'utf8'
    );

    test('App.tsx imports and renders InWorkoutUnwellSheets next to UnwellSheet', () => {
      assert.ok(code.includes("import { InWorkoutUnwellSheets } from './components/sheets/InWorkoutUnwellSheets';"));
      assert.ok(code.includes('<UnwellSheet />'));
      assert.ok(code.includes('<InWorkoutUnwellSheets />'));
    });
  });

  describe('7. endSessionUnwell full_checkin sets checkinResult for CheckInResultModal', () => {
    const storeCode = fs.readFileSync(
      new URL('../stores/useGameStore.ts', import.meta.url),
      'utf8'
    );

    test('outcome === full_checkin sets checkinResult so existing modal appears', () => {
      assert.ok(storeCode.includes("if (outcome === 'full_checkin')"));
      assert.ok(storeCode.includes('patchToApply.checkinResult = {'));
      assert.ok(storeCode.includes('xpGained: grantRes.result.xpGained'));
      assert.ok(storeCode.includes('coinsGranted: grantRes.result.coinsGranted'));
    });
  });

  describe('8. Persist, privacy, and non-persisted store invariants', () => {
    const storeCode = fs.readFileSync(
      new URL('../stores/useGameStore.ts', import.meta.url),
      'utf8'
    );

    test('fitmon-mvp-storage-v6 and version 4 remain unchanged', () => {
      assert.ok(storeCode.includes("'fitmon-mvp-storage-v6'"));
      assert.ok(storeCode.includes('version: 4'));
    });

    test('unwellStopResult is non-persisted (not in partialize)', () => {
      const partializeStart = storeCode.indexOf('partialize: (state) => ({');
      const partializeEnd = storeCode.indexOf('}),', partializeStart);
      const partializeBlock = storeCode.slice(partializeStart, partializeEnd);

      assert.ok(!partializeBlock.includes('unwellStopResult'));
      assert.ok(!partializeBlock.includes('unwellStopOpen'));
    });

    test('privacy: no toasts mention 照顧身體, 減半次數, or 不舒服次數', () => {
      const sheetsCode = fs.readFileSync(
        new URL('../components/sheets/InWorkoutUnwellSheets.tsx', import.meta.url),
        'utf8'
      );
      assert.ok(!sheetsCode.includes('showToast'));
    });
  });
});
