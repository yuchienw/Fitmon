import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  toNotificationView,
  visibleNotifications,
  unreadCount,
  type NotificationItem,
  type RecipientNotifyContext,
} from './notificationCenter.ts';
import {
  getRecipientSkipFlags,
  getTeammatePublicStatus,
  maskTeammateWeekDays,
} from './skipToday.ts';
import {
  NUDGE_SUCCESS_TOAST,
  getNudgeSquadToastMessage,
} from './squadInviteRules.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const srcDir = path.resolve(__dirname, '..');

function walkDirSync(dir: string): string[] {
  let fileList: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'node_modules' && entry.name !== '.git') {
        fileList = fileList.concat(walkDirSync(fullPath));
      }
    } else if (entry.isFile()) {
      fileList.push(fullPath);
    }
  }
  return fileList;
}

describe('T3-D5 Nudge Copy & Anti-Shaming Verification', () => {
  describe('1. Codebase Scan: Forbidden shaming & pressuring copy must not exist', () => {
    test('apps/web-demo/src does not contain any forbidden shaming copy', () => {
      const allFiles = walkDirSync(srcDir);
      // Construct targets dynamically so this test file does not trigger a false positive
      const forbiddenTargets = [
        ['#拯救', '全隊就差你'].join(''),
        ['敲', '他'].join(''),
        ['拿 20kg', ' 啞鈴敲了'].join(''),
        ['抓包', '作弊'].join(''),
        ['作弊被抓包', '懲處中'].join(''),
        ['催促', '運動'].join(''),
      ];

      const violations: { file: string; target: string }[] = [];

      for (const filePath of allFiles) {
        // Skip this test file itself
        if (filePath.endsWith('nudgeCopy.test.ts')) continue;

        const content = fs.readFileSync(filePath, 'utf8');
        for (const target of forbiddenTargets) {
          if (content.includes(target)) {
            violations.push({ file: path.relative(srcDir, filePath), target });
          }
        }
      }

      assert.deepEqual(
        violations,
        [],
        `Found forbidden copy in source files: ${JSON.stringify(violations, null, 2)}`
      );
    });

    test('PlazaTab討伐令標題與按鈕文案符合教練最終文字', () => {
      const plazaTabContent = fs.readFileSync(
        path.join(srcDir, 'components', 'tabs', 'PlazaTab.tsx'),
        'utf8'
      );
      assert.ok(plazaTabContent.includes('#一起打Boss'), 'PlazaTab must include #一起打Boss');
      assert.ok(!plazaTabContent.includes('#一起打 Boss'), 'Must not have space in hashtag');
      assert.ok(plazaTabContent.includes('約一起打 Boss'), 'PlazaTab button must be 約一起打 Boss');
      assert.ok(plazaTabContent.includes('連續打卡 3 天'), 'Ladder fake row must be neutral streak title');
    });

    test('TeammateInspectSheet 按鈕文案一律使用「約一起打 Boss」且模擬運動標示測試用', () => {
      const sheetContent = fs.readFileSync(
        path.join(srcDir, 'components', 'adventure', 'TeammateInspectSheet.tsx'),
        'utf8'
      );
      assert.ok(sheetContent.includes('約一起打 Boss'), 'Must have 約一起打 Boss');
      assert.ok(!sheetContent.includes('催促運動'), 'Must not contain 催促運動');
      assert.ok(!sheetContent.includes('抓包作弊'), 'Must not contain 抓包作弊');
      assert.ok(sheetContent.includes('模擬運動（測試用）'), 'Must label simulate as 測試用');
    });
  });

  describe('2. Sender Toast: nudgeSquadMember toast is identical and neutral for all teammates', () => {
    test('Toast is identical for any teammate and does not contain recipient name', () => {
      const teammates = ['member_akai', 'member_leo', 'member_mika', 'member_unknown'];
      const expectedToast = '邀約送出了！大家照自己的步調來就好。';

      assert.equal(NUDGE_SUCCESS_TOAST, expectedToast);

      for (const memberId of teammates) {
        const toast = getNudgeSquadToastMessage(memberId);
        assert.equal(toast, expectedToast);
        assert.ok(!toast.includes('20kg'));
        assert.ok(!toast.includes('敲'));
        assert.ok(!toast.includes(memberId));
        assert.ok(!toast.includes('阿凱'));
        assert.ok(!toast.includes('就差你'));
      }
    });

    test('useGameStore source code dispatches the exact coach toast message', () => {
      const storeCode = fs.readFileSync(
        path.join(srcDir, 'stores', 'useGameStore.ts'),
        'utf8'
      );
      assert.ok(
        storeCode.includes("state.showToast('邀約送出了！大家照自己的步調來就好。');") ||
          storeCode.includes('state.showToast(NUDGE_SUCCESS_TOAST);') ||
          storeCode.includes('state.showToast(getNudgeSquadToastMessage(memberId));'),
        'useGameStore nudgeSquadMember must show the coach toast message'
      );
      assert.ok(!storeCode.includes('拿 20kg 啞鈴敲了'));
    });
  });

  describe('3. Recipient Quiet Filtering: rest day, caring day, paused hides nudge and excludes unread', () => {
    const todayKey = '2026-11-30';
    const baseNow = new Date('2026-11-30T14:00:00+08:00').getTime();

    const nudgeItem: NotificationItem = {
      id: 'notif_nudge_1',
      type: 'nudge',
      actorId: 'friend_akai',
      createdAt: baseNow - 30 * 60 * 1000,
      status: 'pending',
    };

    const regularInvite: NotificationItem = {
      id: 'notif_invite_1',
      type: 'squad_invite',
      actorId: 'friend_leo',
      createdAt: baseNow - 10 * 60 * 1000,
      status: 'pending',
    };

    test('Normal day (not resting, not caring, not paused): nudge is visible and counted as unread', () => {
      const skipFlags = getRecipientSkipFlags(
        { restDayKeys: [], caringDayKeys: [] },
        todayKey,
        { isRestDay: false, isCaringForBody: false }
      );
      const ctx: RecipientNotifyContext = {
        ...skipFlags,
        isPaused: false,
        isMinor: false,
        friendIds: ['friend_akai', 'friend_leo'],
        blockedIds: [],
      };

      const res = visibleNotifications([nudgeItem, regularInvite], ctx, baseNow);
      assert.equal(res.all.length, 2);
      assert.ok(res.all.some((n) => n.id === 'notif_nudge_1'));
      assert.equal(unreadCount(res.all), 2);
    });

    test('Real restDayKeys contains today (switches all false): nudge is quietly hidden, unread count excludes it', () => {
      const skipFlags = getRecipientSkipFlags(
        { restDayKeys: [todayKey], caringDayKeys: [] },
        todayKey,
        { isRestDay: false, isCaringForBody: false }
      );
      assert.equal(skipFlags.isRestDay, true);

      const ctx: RecipientNotifyContext = {
        ...skipFlags,
        isPaused: false,
        isMinor: false,
        friendIds: ['friend_akai', 'friend_leo'],
        blockedIds: [],
      };

      const res = visibleNotifications([nudgeItem, regularInvite], ctx, baseNow);
      assert.equal(res.all.length, 1);
      assert.equal(res.all[0].id, 'notif_invite_1');
      assert.ok(!res.all.some((n) => n.id === 'notif_nudge_1'));
      assert.equal(unreadCount(res.all), 1);
    });

    test('Real caringDayKeys contains today (switches all false): nudge is quietly hidden, unread count excludes it', () => {
      const skipFlags = getRecipientSkipFlags(
        { restDayKeys: [], caringDayKeys: [todayKey] },
        todayKey,
        { isRestDay: false, isCaringForBody: false }
      );
      assert.equal(skipFlags.isCaringForBody, true);

      const ctx: RecipientNotifyContext = {
        ...skipFlags,
        isPaused: false,
        isMinor: false,
        friendIds: ['friend_akai', 'friend_leo'],
        blockedIds: [],
      };

      const res = visibleNotifications([nudgeItem, regularInvite], ctx, baseNow);
      assert.equal(res.all.length, 1);
      assert.equal(res.all[0].id, 'notif_invite_1');
      assert.ok(!res.all.some((n) => n.id === 'notif_nudge_1'));
      assert.equal(unreadCount(res.all), 1);
    });

    test('isPaused is true: nudge is quietly hidden, unread count excludes it', () => {
      const skipFlags = getRecipientSkipFlags(
        { restDayKeys: [], caringDayKeys: [] },
        todayKey,
        { isRestDay: false, isCaringForBody: false }
      );

      const ctx: RecipientNotifyContext = {
        ...skipFlags,
        isPaused: true,
        isMinor: false,
        friendIds: ['friend_akai', 'friend_leo'],
        blockedIds: [],
      };

      const res = visibleNotifications([nudgeItem, regularInvite], ctx, baseNow);
      assert.equal(res.all.length, 1);
      assert.equal(res.all[0].id, 'notif_invite_1');
      assert.ok(!res.all.some((n) => n.id === 'notif_nudge_1'));
      assert.equal(unreadCount(res.all), 1);
    });

    test('User clicks "先不用" (status: skipped): nudge card is hidden and not counted in unread', () => {
      const skippedNudge: NotificationItem = {
        ...nudgeItem,
        status: 'skipped',
      };
      const skipFlags = getRecipientSkipFlags(
        { restDayKeys: [], caringDayKeys: [] },
        todayKey,
        { isRestDay: false, isCaringForBody: false }
      );
      const ctx: RecipientNotifyContext = {
        ...skipFlags,
        isPaused: false,
        isMinor: false,
        friendIds: ['friend_akai', 'friend_leo'],
        blockedIds: [],
      };

      const res = visibleNotifications([skippedNudge, regularInvite], ctx, baseNow);
      assert.equal(res.all.length, 1);
      assert.equal(res.all[0].id, 'notif_invite_1');
      assert.ok(!res.all.some((n) => n.id === 'notif_nudge_1'));
      assert.equal(unreadCount(res.all), 1);
    });
  });

  describe('4. Privacy & Teammate Public Status', () => {
    test('Unworked teammate public status is strictly "還沒動", never leaking health or skip reasons', () => {
      const unworkedTeammate = {
        id: 'user_teammate',
        nameZh: '隊友 · 小明',
        hasWorkedOutToday: false,
        damageDealt: 0,
        isRestDay: true,
        isCaringForBody: true,
        restDayKeys: ['2026-11-30'],
        caringDayKeys: ['2026-11-30'],
        unwellCount: 3,
        unwellNotes: '頭痛',
      };

      const publicStatus = getTeammatePublicStatus(unworkedTeammate);
      assert.equal(publicStatus.worked, false);
      assert.equal(publicStatus.label, '還沒動');

      const serialized = JSON.stringify(publicStatus);
      assert.ok(!serialized.includes('照顧身體中'));
      assert.ok(!serialized.includes('我不舒服'));
      assert.ok(!serialized.includes('休息日'));
      assert.ok(!serialized.includes('頭痛'));
    });

    test('Worked teammate public status is worked: true, label: null', () => {
      const workedTeammate = {
        id: 'user_teammate_worked',
        nameZh: '隊友 · 阿凱',
        hasWorkedOutToday: true,
        damageDealt: 1200,
      };

      const publicStatus = getTeammatePublicStatus(workedTeammate);
      assert.equal(publicStatus.worked, true);
      assert.equal(publicStatus.label, null);
    });

    test('maskTeammateWeekDays masks rest/caring/unwell days to "not_yet" and retains no health fields', () => {
      const days = [
        { dayKey: '2026-11-23', checkedIn: true },
        { dayKey: '2026-11-24', checkedIn: false, isRest: true },
        { dayKey: '2026-11-25', checkedIn: false, isCaring: true, unwellCount: 1 },
        { dayKey: '2026-11-26', checkedIn: false },
      ];

      const masked = maskTeammateWeekDays(days);
      assert.deepEqual(masked, [
        { dayKey: '2026-11-23', status: 'done' },
        { dayKey: '2026-11-24', status: 'not_yet' },
        { dayKey: '2026-11-25', status: 'not_yet' },
        { dayKey: '2026-11-26', status: 'not_yet' },
      ]);

      const serialized = JSON.stringify(masked);
      assert.ok(!serialized.includes('照顧身體中'));
      assert.ok(!serialized.includes('我不舒服'));
      assert.ok(!serialized.includes('isRest'));
      assert.ok(!serialized.includes('isCaring'));
      assert.ok(!serialized.includes('unwellCount'));
    });
  });

  describe('5. Notification View: Nudge copy, main button and dismiss button', () => {
    const baseNow = new Date('2026-11-30T10:00:00+08:00').getTime();

    const nudgeItem: NotificationItem = {
      id: 'nudge_view_test',
      type: 'nudge',
      actorId: 'friend_akai',
      createdAt: baseNow,
      status: 'pending',
    };

    const profileLookup = {
      getProfile: (id: string) => {
        if (id === 'friend_akai') return { nameZh: '阿凱', level: 12 };
        return undefined;
      },
      friendIds: ['friend_akai'],
    };

    test('nudge view text matches coach exact copy and actionType is nudge', () => {
      const view = toNotificationView(nudgeItem, profileLookup, baseNow + 1000);

      // Coach copy: "{暱稱} 約你一起打 Boss。想動再動，今天休息也沒關係。"
      const expectedFullBody = '阿凱 約你一起打 Boss。想動再動，今天休息也沒關係。';
      const combinedBody = `${view.title}${view.subtitle ?? ''}`;

      assert.equal(combinedBody, expectedFullBody);
      assert.equal(view.title, '阿凱 約你一起打 Boss。');
      assert.equal(view.subtitle, '想動再動，今天休息也沒關係。');
      assert.equal(view.actionType, 'nudge');

      // Must not contain forbidden pressure phrases
      assert.ok(!combinedBody.includes('就差你'));
      assert.ok(!combinedBody.includes('倒數'));
      assert.ok(!combinedBody.includes('天沒運動'));
      assert.ok(!combinedBody.includes('輸贏'));
    });

    test('NotificationCenter.tsx renders "看看 Boss" and "先不用" buttons with correct testids', () => {
      const notifCenterSource = fs.readFileSync(
        path.join(srcDir, 'components', 'layout', 'NotificationCenter.tsx'),
        'utf8'
      );

      assert.ok(
        notifCenterSource.includes('data-testid="notif-action-view-boss"'),
        'Must have notif-action-view-boss'
      );
      assert.ok(
        notifCenterSource.includes('看看 Boss'),
        'Must have 看看 Boss button label'
      );
      assert.ok(
        notifCenterSource.includes('data-testid="notif-action-nudge-dismiss"'),
        'Must have notif-action-nudge-dismiss'
      );
      assert.ok(
        notifCenterSource.includes('先不用'),
        'Must have 先不用 button label'
      );
      assert.ok(
        notifCenterSource.includes("handleAction(item.id, 'skip')"),
        '先不用 button must call skip action'
      );
    });
  });
});
