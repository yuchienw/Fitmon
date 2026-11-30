import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { calculateWorkoutExp, CalculationResult, ExerciseCategory } from '../../../../packages/engine/src/index.ts';
import { filterVisibleQuests, IGNORED_QUEST_ID } from '../game/questFilter';
import { ECONOMY_CONFIG, Locale } from '../config/economyConfig';
import {
  CHECKIN_XP,
  CHECKIN_COINS,
  ROOM_INTERACT_COINS,
  QUIZ_COINS,
  xpToNext,
  NEW_PLAYER_START_LEVEL,
  STAMINA_MAX,
  REPLAY_STAMINA_COST,
  BCAA_COIN_PRICE,
  BCAA_STAMINA_RESTORE,
  DAILY_COIN_CAP,
  COIN_CAP_REACHED_COPY,
  WEEKLY_CHEST_COINS,
  WEEKLY_CHEST_DAYS_REQUIRED,
  WEEKLY_CHEST_REWARD,
  BOSS_CLEAR_BOUNTY_BY_STAGE,
  getBossClearBounty,
  DOUBLE_COIN_MULTIPLIER,
  DOUBLE_COIN_DURATION_MS,
  DOUBLE_COIN_COUPON_COIN_PRICE,
  GACHA_TICKET_COIN_PRICE,
  DEFAULT_ADULT_INVITE_FROM,
  DEFAULT_ADULT_DISCOVERABLE_BY_CODE,
  MINOR_PRIVACY,
} from '../config/economy';
import {
  migratePersistedState,
  ensureV3Defaults,
  ensureV4Defaults,
  fillV4SessionDefaults,
  generatePlayerCode,
  formatPlayerCode,
  normalizePlayerCode,
  canRegeneratePlayerCode,
  regeneratePlayerCode,
  PLAYER_CODE_REGEN_COOLDOWN_MS,
  NOTIFICATIONS_CAP,
  NOTIFICATIONS_KEEP_MS,
  INVITE_SEND_LOG_KEEP_MS,
  FriendRequestItem,
  RecentTeammateItem,
  NotificationItem,
  InviteSendLogItem,
  PlayerPrivacySettings,
  ReportLogItem,
  WorkoutSessionSportType,
  mapLegacyExerciseToSportType,
  resolveInitialSessionSportType,
  resolveSportTypeOnExerciseChange,
  resolveSportTypeOnFirstSetLogged,
  computePersistedSetFields,
  finalizePreviousSetRest,
  isLoggedSetTimingComplete,
  isWorkoutSessionTimingComplete,
  calculateWorkoutSessionSettlement,
  toAdventureSportSkillType,
  selectIsRestDay,
  selectUnwellHalfUsed,
  selectSelfCheckCompleted,
  selectOnboardingCompleted,
  selectOnboardingWorkoutHintSeen,
  selectOnboardingSortieHintSeen,
} from '../game/persistMigrate';
import {
  evaluateStrengthSessionTiming,
  type StrengthSessionTimingResult,
  type StrengthSessionTimingConditions,
  type PauseSegment,
} from '../game/strengthSessionTiming';
import {
  evaluateImplausibleSession,
  formatEvaluationNumber,
  type FlagReason,
  type FlagDetail,
  type EvaluationCopy,
  type ImplausibleEvaluationResult,
  type EvaluateSessionInput,
  type EvaluateSetInput,
  type EvaluateImplausibleSessionOptions,
} from '../game/implausibleCapsEvaluator';
import {
  DEFAULT_IMPLAUSIBLE_CAPS,
  type ImplausibleCapsConfig,
} from '../config/implausibleCaps';
import {
  pruneNotifications,
  visibleNotifications,
  unreadCount,
  markAllRead,
  FRIEND_REQUEST_TTL_MS,
  type RecipientNotifyContext,
} from '../game/notificationCenter';
import {
  executeSearchWithDelay,
  sendFriendRequest,
  cancelFriendRequest,
  acceptFriendRequest,
  skipFriendRequest,
  removeFriend,
  type PlayerSearchResult,
} from '../game/friendSocial';
import {
  blockPlayer,
  unblockPlayer,
  reportPlayer,
  updatePrivacySettings,
} from '../game/privacySafety';
import {
  completeOnboarding as completeOnboardingLogic,
  replayOnboarding as replayOnboardingLogic,
  dismissWorkoutHint as dismissWorkoutHintLogic,
  dismissSortieHint as dismissSortieHintLogic,
} from '../game/onboarding';
import { IS_DEMO, DEMO_PLAYER_DIRECTORY } from '../config/demo';

export type {
  FriendRequestItem,
  RecentTeammateItem,
  NotificationItem,
  InviteSendLogItem,
  PlayerPrivacySettings,
  ReportLogItem,
  WorkoutSessionSportType,
  StrengthSessionTimingResult,
  StrengthSessionTimingConditions,
  PauseSegment,
  FlagReason,
  FlagDetail,
  EvaluationCopy,
  ImplausibleEvaluationResult,
  EvaluateSessionInput,
  EvaluateSetInput,
  EvaluateImplausibleSessionOptions,
  ImplausibleCapsConfig,
};
export {
  NOTIFICATIONS_CAP,
  NOTIFICATIONS_KEEP_MS,
  INVITE_SEND_LOG_KEEP_MS,
  generatePlayerCode,
  formatPlayerCode,
  normalizePlayerCode,
  canRegeneratePlayerCode,
  regeneratePlayerCode,
  PLAYER_CODE_REGEN_COOLDOWN_MS,
  mapLegacyExerciseToSportType,
  resolveInitialSessionSportType,
  resolveSportTypeOnExerciseChange,
  resolveSportTypeOnFirstSetLogged,
  computePersistedSetFields,
  finalizePreviousSetRest,
  isLoggedSetTimingComplete,
  isWorkoutSessionTimingComplete,
  evaluateStrengthSessionTiming,
  evaluateImplausibleSession,
  formatEvaluationNumber,
  DEFAULT_IMPLAUSIBLE_CAPS,
  calculateWorkoutSessionSettlement,
  toAdventureSportSkillType,
  selectIsRestDay,
  selectUnwellHalfUsed,
  selectSelfCheckCompleted,
  selectOnboardingCompleted,
  selectOnboardingWorkoutHintSeen,
  selectOnboardingSortieHintSeen,
};
import {
  getLocalDayKey,
  getWeekKey,
  getWeekDayKeys,
  getNextResetAt,
  getCheckinStreak,
} from '../game/day';

import {
  checkin as checkinRule,
  getDamageInfo as getDamageInfoRule,
  bossAttack as bossAttackRule,
  replayFloor as replayFloorRule,
  useBcaa as useBcaaRule,
  buyWithCoins as buyWithCoinsRule,
  grantCoins as grantCoinsRule,
  claimWeeklyChest as claimWeeklyChestRule,
  activateDoubleCoin as activateDoubleCoinRule,
  roomInteractReward as roomInteractRewardRule,
  quizReward as quizRewardRule,
  grantUncappedCoins as grantUncappedCoinsRule,
  getBossRewardWeekKey,
  hasClaimedSquadBossRewardThisWeek,
  getSquadBossMaxHp,
  CheckinAnnotation,
  CheckinLogEntry,
  CheckinResultData,
  DamageInfoResult,
  BossAttackResult,
  CoinSource,
} from '../game/economyRules';
import { evaluateCheckinValidity } from '../game/checkinValidity';
import { applyCheckinGrant } from '../game/checkinGrant';
import { markSkipToday } from '../game/skipToday';
import {
  type UnwellStopOutcome,
  getUnwellStopOutcome,
  shouldSaveUnwellRecord,
  formatUnwellStopSummary,
} from '../game/unwellStop';
import {
  applySquadMembershipAction,
  previewLeaveSquad,
  YOU_LEFT_SQUAD_MESSAGE,
  KICKED_MEMBER_LEFT_TOAST,
  DEFAULT_EMPTY_SQUAD_NAME,
  upsertRecentTeammates,
  type SquadMembershipStateSnapshot,
} from '../game/squadMembershipRules';
import {
  AVATAR_ITEMS,
  ROOM_ITEMS,
  EXERCISE_LIBRARY,
  INITIAL_SAVED_ROUTINES,
  COSMETIC_BUYOUT_CATALOG,
  CosmeticBuyoutItem,
  FRIEND_PROFILES,
  resolveFriendProfileId,
  hasFriendProfile,
  getFriendProfile,
  ADVENTURE_BOSS_CATALOG,
  AvatarBodyStage,
  EquipSlot,
  RoomSlot,
  ConsumableItem,
  WorkoutTemplate,
  normalizeRoutineTag,
} from '../config/catalogConfig';
import { soundFX } from '../audio/SoundManager';

export type MainTab = 'home' | 'workout' | 'shop' | 'plaza' | 'analytics';

export type {
  CheckinAnnotation,
  CheckinLogEntry,
  CheckinResultData,
  DamageInfoResult,
  BossAttackResult,
  CoinSource,
};
export type AdventureSportSkillType = 'strength' | 'cardio' | 'bodyweight';
export type RoomPoseOverride = 'AUTO' | 'IDLE' | 'SQUAT' | 'CURL' | 'WALK';

import {
  applyDemoSeedData,
  type Biometrics,
} from '../game/freshSave.ts';
export {
  DEMO_SEED_WORKOUT_HISTORY,
  DEMO_SEED_PERSONAL_RECORDS,
  DEMO_SEED_BIOMETRICS,
  DEMO_SEED_POSTS,
  DEMO_SEED_FRIEND_IDS,
  DEMO_SEED_CAREER_STATS,
  DEMO_SEED_SQUAD,
  DEMO_SEED_EQUIPPED_TOP,
  applyDemoSeedData,
} from '../game/freshSave.ts';
export type { Biometrics };

import {
  SQUAD_CAP,
  INVITE_TTL_MS,
  DEMO_PLAYER_ID,
  DEMO_PLAYER_SQUAD_ID,
  PUBLIC_JOIN_FAILURE,
  publicJoinFailureMessage,
  getSquadInviteCode,
  SquadMemberAvatarCache,
  SquadMemberState,
  SQUAD_CANDIDATE_POOL,
  DEMO_FAKE_SQUADS,
  DemoFakeSquad,
  SquadSocialSource,
  SquadSocialKind,
  SquadSocialStatus,
  SquadInviteItem,
  SquadSocialStateSnapshot,
  SquadSocialAction,
  SquadSocialInternalReason,
  SquadSocialActionResult,
  SquadSocialResult,
  applySquadSocialAction,
  applyAcceptInviteFromNotification,
  previewSwitchSquadFromInvite,
  getSquadInviteRowState,
  AUTO_REPLY_ACCEPT_RATE,
} from '../game/squadInviteRules';

export {
  SQUAD_CAP,
  INVITE_TTL_MS,
  DEMO_PLAYER_ID,
  DEMO_PLAYER_SQUAD_ID,
  PUBLIC_JOIN_FAILURE,
  publicJoinFailureMessage,
  getSquadInviteCode,
  SQUAD_CANDIDATE_POOL,
  DEMO_FAKE_SQUADS,
  applySquadSocialAction,
  applyAcceptInviteFromNotification,
  previewSwitchSquadFromInvite,
  getSquadInviteRowState,
  AUTO_REPLY_ACCEPT_RATE,
};
export type {
  SquadMemberAvatarCache,
  SquadMemberState,
  DemoFakeSquad,
  SquadSocialSource,
  SquadSocialKind,
  SquadSocialStatus,
  SquadInviteItem,
  SquadSocialStateSnapshot,
  SquadSocialAction,
  SquadSocialInternalReason,
  SquadSocialActionResult,
  SquadSocialResult,
};

export interface ResolvedSquadAvatar {
  status: 'ready' | 'partial' | 'syncing';
  source?: 'self' | 'cache';
  bodyStage?: AvatarBodyStage;
  equipped?: Partial<Record<EquipSlot, string>>;
}

export { resolveFriendProfileId, hasFriendProfile, getFriendProfile } from '../config/catalogConfig';

export function resolveSquadMemberAvatar(member: SquadMemberState): ResolvedSquadAvatar {
  if (!member) {
    return { status: 'syncing', source: 'cache', equipped: {} };
  }
  // 1. Full self data: bodyStage has a value and equipped is an object
  if (member.bodyStage && member.equipped && typeof member.equipped === 'object') {
    if (!member.avatarCache || member.avatarCache.bodyStage !== member.bodyStage) {
      member.avatarCache = {
        bodyStage: member.bodyStage,
        equipped: { ...member.equipped },
        updatedAt: Date.now(),
      };
    }
    return {
      status: 'ready',
      source: 'self',
      bodyStage: member.bodyStage,
      equipped: member.equipped,
    };
  }

  // 2. Missing some fields: check member.avatarCache first
  if (member.avatarCache?.bodyStage) {
    const mergedEquipped: Partial<Record<EquipSlot, string>> = {
      ...(member.avatarCache.equipped || {}),
      ...(member.equipped || {}),
    };
    const effectiveBody = member.bodyStage || member.avatarCache.bodyStage;
    return {
      status: 'ready',
      source: 'cache',
      bodyStage: effectiveBody,
      equipped: mergedEquipped,
    };
  }

  // 3. Exact ID match or resolved profile ID match (supports legacy save IDs)
  const resolvedId = resolveFriendProfileId(member.id) || member.id;
  const candidate = SQUAD_CANDIDATE_POOL.find((c) => c.id === member.id || c.id === resolvedId);
  const profile = getFriendProfile(member.id);
  const matched = candidate || profile;

  if (matched?.bodyStage && matched?.equipped) {
    const mergedEquipped: Partial<Record<EquipSlot, string>> = {
      ...matched.equipped,
      ...(member.equipped || {}),
    };
    const effectiveBody = member.bodyStage || matched.bodyStage;
    member.avatarCache = {
      bodyStage: effectiveBody,
      equipped: mergedEquipped,
      updatedAt: Date.now(),
    };
    return {
      status: 'ready',
      source: 'cache',
      bodyStage: effectiveBody,
      equipped: mergedEquipped,
    };
  }

  // 4. Partial data: has some equipped slots or has bodyStage
  const knownBody = member.bodyStage || member.avatarCache?.bodyStage || matched?.bodyStage;
  const knownEquipped = member.equipped || member.avatarCache?.equipped || matched?.equipped;
  if (knownBody || (knownEquipped && Object.keys(knownEquipped).length > 0)) {
    return {
      status: 'partial',
      source: member.avatarCache || matched ? 'cache' : 'self',
      bodyStage: knownBody,
      equipped: knownEquipped || {},
    };
  }

  // 5. Completely no data: syncing (PR #2 QA: strictly forbidden to fallback to default Maple)
  return {
    status: 'syncing',
  };
}

export interface LoggedSet {
  id: string;
  queueItemId?: string;
  exerciseId: string;
  exerciseNameZh: string;
  unitLabel: string;
  muscleGroup: 'legs' | 'chest' | 'back' | 'shoulders' | 'arms' | 'core';
  category: ExerciseCategory;
  weightKg: number;
  reps: number;
  restSec: number;
  coinsEarned: number;
  decayFactor: number;
  isPR: boolean;
  timestamp: number;

  // T4-D1 multi-sport data model fields
  startedAt?: number;
  completedAt?: number;
  durationSec?: number;
  distanceM?: number;
  plannedRestSec?: number;
  restTimerElapsedSec?: number;
  startedEarly?: boolean;
  timingIncomplete?: boolean;
}

export interface TemplateQueueItem {
  id: string;
  exerciseId: string;
  targetSets: number;
  completedSets: number;
  reps: number;
  weightKg: number;
  restSeconds: number;
}

export interface ActiveSportSessionDraft {
  sportType: WorkoutSessionSportType;
  venue?: 'outdoor' | 'treadmill' | 'indoor_bike' | 'pool_25' | 'pool_50';
  loggingMode: 'live_focus';
  startedAt: number;
  durationSec: number;
  distanceM?: number;
  poolLengthM?: 25 | 50;
  pauseSegments: { startedAt: number; endedAt: number }[];
  isPaused: boolean;
  pausedAt?: number;
  customName?: string;
  ballKind?: string;
  exerciseList?: string[];
  intensity?: '輕鬆' | '中等' | '喘喘';
}

export interface SaveSportSessionInput {
  sportType: WorkoutSessionSportType;
  durationMinutes: number;
  durationSec?: number;
  distanceM?: number;
  pauseSegments?: { startedAt: number; endedAt: number }[];
  customName?: string;
  ballKind?: string;
  exerciseList?: string[];
  intensity?: '輕鬆' | '中等' | '喘喘';
  venue?: 'outdoor' | 'treadmill' | 'indoor_bike' | 'pool_25' | 'pool_50';
  startedAt?: number;
  source?: 'in_app' | 'health_app';
  loggingMode?: 'live_focus' | 'after_the_fact';
}

export interface WorkoutSessionRecord {
  id: string;
  dateLabel: string;
  daysAgo?: number;
  timestamp?: number;
  routineName: string;
  durationMinutes: number;
  totalVolume: number;
  totalSets: number;
  coinsEarned: number;
  expEarned: number;
  topExerciseZh: string;
  exerciseLogs: {
    exerciseId: string;
    exerciseNameZh: string;
    unitLabel: string;
    sets: {
      weightKg: number;
      reps: number;
      restSec: number;
      isPR: boolean;
      startedAt?: number;
      completedAt?: number;
      durationSec?: number;
      distanceM?: number;
      plannedRestSec?: number;
      restTimerElapsedSec?: number;
      startedEarly?: boolean;
      timingIncomplete?: boolean;
    }[];
  }[];

  // T4-D1 multi-sport data model session fields
  sportType?: WorkoutSessionSportType;
  source?: 'in_app' | 'health_app';
  loggingMode?: 'live_focus' | 'after_the_fact' | 'health_app';
  endedUnwell?: boolean;
  pauseSegments?: { startedAt: number; endedAt: number }[];
  durationSec?: number;
  distanceM?: number;
  totalDurationSec?: number;
  restSec?: number; // Phase 2 will recompute restSec on server
  restShare?: number;
  timingIncomplete?: boolean;
}

export interface DailyQuest {
  id: string;
  titleZh: string;
  rewardCoins: number;
  progress: number;
  target: number;
  claimed: boolean;
  targetTab: MainTab;
}

export interface SocialPost {
  id: string;
  authorId: string;
  authorName: string;
  authorTitle: string;
  visibility: 'public' | 'friends' | 'mine';
  isVerified: boolean;
  bodyStage: AvatarBodyStage;
  equipped: Record<EquipSlot, string>;
  room: Record<RoomSlot, string>;
  workoutSummary: string;
  totalVolumeKg: number;
  streakDays: number;
  caption: string;
  stickerText?: string;
  tipsCount: number;
  waterCount: number;
  createdAtLabel: string;
  customImageDataUrl?: string;
}

export interface VictorySettlementData {
  calcResult: CalculationResult;
  routineName: string;
  setsCount: number;
  bonusCoins: number;
  newPRs: string[];
  staminaDepletedNotice: boolean;
  topExerciseName: string;
  sportType?: WorkoutSessionSportType;
}

// In-memory code lookup timestamps log (not persisted to LocalStorage, resets on refresh per constraint)
let inMemoryCodeLookupLog: number[] = [];

export interface GameState {
  // Navigation & Global Overlays
  activeTab: MainTab;
  locale: Locale;
  themeMode: 'system' | 'light' | 'dark';
  soundEnabled: boolean;
  bgmEnabled: boolean;
  isNightModeRoom: boolean;
  devRoomPoseOverride: RoomPoseOverride;
  devForceNextLootDrop: boolean;
  memeStudioOpen: boolean;
  shareStudioContext: 'workout_photo' | 'boss_victory';
  settingsOpen: boolean;
  notificationsOpen: boolean;
  invitePanelOpen: boolean;
  // 非正式存檔欄位，僅試玩模擬收件狀態 (Q19)
  devRecipientNotifyDemo: {
    isRestDay: boolean;
    isCaringForBody: boolean;
    isPaused: boolean;
  };
  wardrobeModalOpen: boolean;
  selectedProfileId: string | null;
  selectedHistorySessionId: string | null;
  inspectedExerciseId: string | null;
  victoryModalData: VictorySettlementData | null;
  toastMessage: string | null;

  // Player Profile & Economy (T1 Phase 1)
  nickname: string;
  bodyStage: AvatarBodyStage;
  level: number;
  exp: number;
  coins: number;
  stamina: number;
  streakDays: number;
  doubleCoinUntil: number;
  lastCheckinDate: string | null;
  lastBossDate: string | null;
  checkinDayKeys: string[];
  joinDayKey: string;
  disclaimerAcceptedAt: number | null;
  coinsEarnedToday: number;
  coinsEarnedDayKey: string | null;
  chestClaimedWeekKey: string | null;
  checkinLogs: CheckinLogEntry[];
  ownedCosmeticBuyoutIds: string[];

  // UI Flags for Screens
  checkinSheetOpen: boolean;
  setCheckinSheetOpen: (open: boolean) => void;
  checkinResult: CheckinResultData | null;
  setCheckinResult: (res: CheckinResultData | null) => void;
  unwellStopResult: null | {
    outcome: UnwellStopOutcome;
    summary: string;
    granted?: { coins: number; xp: number };
  };
  clearUnwellStopResult: () => void;
  unwellSheetOpen: boolean;
  setUnwellSheetOpen: (open: boolean) => void;
  disclaimerOpen: boolean;
  setDisclaimerOpen: (open: boolean) => void;
  pendingDisclaimerAction: (() => void) | null;
  requestWithDisclaimer: (action: () => void) => void;
  bossLockedSheetOpen: boolean;
  setBossLockedSheetOpen: (open: boolean) => void;
  lowStaminaSheet: { stamina: number; required: number } | null;
  setLowStaminaSheet: (data: { stamina: number; required: number } | null) => void;

  // 5-Slot Paper-Doll & 3-Slot Flexible Room (V2-04, V2-08, V2-13)
  equipped: Record<EquipSlot, string>;
  room: Record<RoomSlot, string>;
  ownedItemIds: string[];
  consumables: Record<ConsumableItem['id'], number>;

  // Shop Try-On & Shopping Cart (V2-05)
  tryOnEquipped: Partial<Record<EquipSlot, string>>;
  tryOnRoom: Partial<Record<RoomSlot, string>>;
  cartItemIds: string[];

  // Quests & Quiz
  quests: DailyQuest[];
  answeredQuizIds: string[];

  // Saved Routines & Active Workout Focus Mode (V2-02, V2-06, V2-14, V2-15)
  workoutSubView: 'picker' | 'strength_hub' | 'setup' | 'live' | 'finish';
  activeSportSession: ActiveSportSessionDraft | null;
  savedRoutines: WorkoutTemplate[];
  isWorkoutFocusActive: boolean;
  activeSessionSportType: WorkoutSessionSportType | null;
  workoutElapsedSeconds: number;
  activeTemplateName: string | null;
  templateQueue: TemplateQueueItem[];
  selectedQueueItemId: string | null;
  selectedExerciseId: string;
  currentWeightKg: number;
  currentReps: number;
  currentRestConfigSec: number;
  sessionSets: LoggedSet[];
  restSecondsLeft: number;
  isRestRunning: boolean;

  // In-memory workout timing tracking (not persisted in partialize)
  currentSetStartedAt: number | null;
  restStartedAt: number | null;

  // Full Workout History & Biometrics (V2-01, V2-09)
  personalRecords: Record<string, number>;
  workoutHistory: WorkoutSessionRecord[];
  biometrics: Biometrics;

  // Social Posts & Anti-Abuse Daily Caps (V2-12, V2-16)
  posts: SocialPost[];
  friendIds: string[];
  dailySocialSentTotal: number;
  dailySocialMaxTotal: number;
  dailySentPerAuthor: Record<string, number>;

  // Adventure & Raid State (V2.9 Tap Titans & Squad Boss)
  soloStage: number;
  soloBossHp: number;
  squadStage: number;
  squadBossHp: number;
  squadName: string;
  squadMembers: SquadMemberState[];
  squadInvites: SquadInviteItem[];
  currentSquadId: string;
  isSquadLeader: boolean;
  devMinorTestAccount: boolean;

  // V3 Social, Privacy & Progression Fields (T3-D3)
  /** 試玩用，第 2 階段由伺服器產生 */
  playerCode: string;
  playerCodeGeneratedAt: number | null;
  friendRequests: FriendRequestItem[];
  recentTeammates: RecentTeammateItem[];
  notifications: NotificationItem[];
  inviteSendLog: InviteSendLogItem[];
  privacy: PlayerPrivacySettings;
  blockedIds: string[];
  reportLog: ReportLogItem[];
  squadJoinOrder: string[];
  bossRewardClaimedWeekKey: string | null;
  unlockCheckinDays: number;
  unlockedPoseIds: string[];
  unlockedOutfitIds: string[];

  // T4-D1 / T1 / T5 store-level fields (v4)
  restDayKeys: string[];
  caringDayKeys: string[];
  unwellHalfUsedByWeek: Record<string, number>;
  selfCheckCompletedAt: string | null;
  selfCheckAnyYes: boolean | null;
  unwellNudgeShownWeek: string | null;
  onboardingCompletedAt: string | null;
  onboardingWorkoutHintSeenAt: string | null;
  onboardingSortieHintSeenAt: string | null;
  onboardingResumeToSettings: boolean;
  onboardingSortieHintArmed: boolean;
  personalMaxStage: number;
  squadMaxStage: number;
  personalMaxDamage: number;
  totalBossesDefeated: number;
  totalFinalBlows: number;
  totalStrikesCount: number;
  totalDamageDealt: number;
  shareRaidModalOpen: boolean;
  todaySportType: AdventureSportSkillType;
  activeTeamComboBuff: 'none' | 'armor_break' | 'burn_mark' | 'crit_aura';
  collectedBossLoots: string[];
  inspectMemberId: string | null;
  peekMemberId: string | null;

  // UI Actions
  setActiveTab: (tab: MainTab) => void;
  setLocale: (locale: Locale) => void;
  setThemeMode: (mode: 'system' | 'light' | 'dark') => void;
  toggleSound: () => void;
  toggleBgm: () => void;
  toggleNightModeRoom: () => void;
  setMemeStudioOpen: (open: boolean, context?: 'workout_photo' | 'boss_victory') => void;
  setSettingsOpen: (open: boolean) => void;
  setNotificationsOpen: (open: boolean) => void;
  toggleNotifications: () => void;
  setInvitePanelOpen: (open: boolean) => void;
  setDevRecipientNotifyDemo: (
    patch: Partial<{ isRestDay: boolean; isCaringForBody: boolean; isPaused: boolean }>
  ) => void;
  markAllVisibleNotificationsRead: () => void;
  applyNotificationAction: (
    id: string,
    action: 'join' | 'decline' | 'accept' | 'skip'
  ) => void;
  seedDemoNotifications: (preset?: 'qa_mixed' | 'ten_plus' | 'clear') => void;
  clearNotifications: () => void;
  setWardrobeModalOpen: (open: boolean) => void;
  setSelectedProfileId: (id: string | null) => void;
  setSelectedHistorySessionId: (id: string | null) => void;
  setInspectedExerciseId: (id: string | null) => void;
  setInspectMemberId: (id: string | null) => void;
  setPeekMemberId: (id: string | null) => void;
  setShareRaidModalOpen: (open: boolean) => void;
  closeVictoryModal: () => void;
  showToast: (msg: string) => void;

  // Room & Wardrobe Actions
  setBodyStage: (stage: AvatarBodyStage) => void;
  equipOwnedAvatarItem: (slot: EquipSlot, itemId: string) => void;
  assignRoomSlotItem: (slot: RoomSlot, itemId: string) => void;
  interactWithRoomEntity: (type: 'avatar' | 'pet') => void;
  answerQuiz: (quizId: string, isCorrect: boolean) => void;
  claimQuest: (questId: string) => void;

  // Shop Try-On & Cart Actions (V2-05)
  previewShopItem: (itemId: string, targetRoomSlot?: RoomSlot) => void;
  toggleCartItem: (itemId: string) => void;
  clearTryOnAndCart: () => void;
  checkoutCart: () => void;
  buyConsumable: (id: ConsumableItem['id']) => void;
  purchaseCosmeticBuyout: (id: string) => void;
  useConsumableItem: (id: ConsumableItem['id']) => void;
  buyWithCoins: (id: string) => void;
  useBcaa: () => void;
  activateDoubleCoin: () => void;
  claimWeeklyChest: () => void;
  acceptDisclaimer: () => void;

  // Routine & Workout Focus Actions (V2-06, V2-14, V2-15)
  toggleFavoriteRoutine: (routineId: string) => void;
  saveCustomRoutine: (routine: WorkoutTemplate) => void;
  deleteRoutine: (routineId: string) => void;
  copyOrReferenceRoutine: (routine: WorkoutTemplate) => void;
  startWorkoutFocus: (routine?: WorkoutTemplate) => void;
  swapActiveExercise: (oldExerciseId: string, newExerciseId: string, targetQueueItemId?: string) => void;
  addExerciseToActiveQueue: (exerciseId: string) => void;
  selectExercise: (exerciseId: string, queueItemId?: string) => void;
  selectQueueItem: (queueItemId: string) => void;
  setCurrentWeight: (kg: number) => void;
  setCurrentReps: (reps: number) => void;
  setCurrentRestConfigSec: (sec: number) => void;
  tickGlobalTimers: () => void;
  setRestTimer: (seconds: number) => void;
  logWorkoutSet: () => void;
  setActiveSessionSportType: (sportType: WorkoutSessionSportType | null) => void;
  finishWorkoutSession: (options?: { sportTypeOverride?: WorkoutSessionSportType }) => void;
  discardWorkoutSession: () => void;
  updateWorkoutHistorySession: (id: string, updates: Partial<WorkoutSessionRecord>) => void;
  setWorkoutSubView: (view: 'picker' | 'strength_hub' | 'setup' | 'live' | 'finish') => void;
  setActiveSportSession: (session: ActiveSportSessionDraft | null) => void;
  saveSportSession: (input: SaveSportSessionInput) => void;
  goToSportTypePicker: () => void;
  endSessionUnwell: (
    input: { kind: 'strength' } | ({ kind: 'sport' } & SaveSportSessionInput)
  ) => UnwellStopOutcome;

  // Social & Adventure Actions (V2.9)
  toggleFriend: (profileId: string) => void;
  tipPost: (postId: string) => void;
  giftWaterPost: (postId: string) => void;
  publishPost: (caption: string, stickerText?: string, customImageDataUrl?: string) => void;
  completePhotoWithAvatarQuest: () => void;
  bossAttack: (mode: 'solo' | 'squad') => BossAttackResult | null;
  replayFloor: (mode: 'solo' | 'squad', floor: number) => { ok: boolean; damage?: number } | null;
  checkin: (annotation?: CheckinAnnotation) => CheckinResultData | null;
  grantCoins: (amount: number, source: CoinSource) => { granted: number; capReached: boolean };
  roomInteractReward: () => { granted: number; capReached: boolean };
  quizReward: () => { granted: number; capReached: boolean };
  getDamageInfo: (now?: number) => DamageInfoResult;
  getStreakDays: (now?: number) => number;
  isCheckedInToday: (now?: number) => boolean;
  markRestDayToday: () => boolean;
  confirmUnwellToday: () => boolean;

  isBossDoneToday: (now?: number) => boolean;
  getNextResetAt: (now?: number) => number;
  nudgeSquadMember: (memberId: string) => void;
  simulateFriendWorkoutJoin: (memberId: string) => void;
  reportCheatingMember: (memberId: string) => void;
  setSquadName: (name: string) => void;
  recruitSquadMember: (candidate: SquadMemberState) => void;
  kickSquadMember: (memberId: string) => void;
  leaveSquad: () => void;
  transferLeadership: (toMemberId?: string) => void;
  seedSquadMembers: () => void;
  joinFakeSquadAsMember: () => void;
  simulateKicked: () => void;
  claimBossRewardWeek: () => void;
  refreshSquadMemberAvatar: (memberId: string) => boolean;
  setTodaySportType: (sport: AdventureSportSkillType) => void;

  // Squad Social Actions (T3-D3)
  sendInvite: (toId: string, source?: SquadSocialSource) => void;
  sendJoinRequest: (squadId: string, source?: SquadSocialSource) => void;
  acceptInvite: (id: string) => void;
  acceptRequest: (id: string) => void;
  declineInvite: (id: string) => void;
  declineRequest: (id: string) => void;
  cancelPending: (id: string) => void;
  submitInviteCode: (code: string) => void;
  expireDue: () => void;
  setDevMinorTestAccount: (on: boolean) => void;

  // Friend Social Actions (T3-D9)
  searchPlayerCode: (query: string) => Promise<PlayerSearchResult>;
  sendFriendRequestAction: (toId: string) => { success: boolean; error?: string };
  cancelFriendRequestAction: (toId: string, requestId?: string) => void;
  acceptFriendRequestAction: (requestId: string) => void;
  skipFriendRequestAction: (requestId: string) => void;
  removeFriendAction: (profileId: string) => void;
  regeneratePlayerCodeAction: () => boolean;
  seedIncomingFriendRequest: () => void;
  seedRecentTeammates: () => void;

  // Privacy & Safety Actions (T3-D10)
  blockPlayerAction: (targetId: string) => void;
  unblockPlayerAction: (targetId: string) => void;
  reportPlayerAction: (params: {
    targetId: string;
    reason: string;
    details?: string;
    alsoBlock?: boolean;
  }) => void;
  updatePrivacyAction: (patch: Partial<PlayerPrivacySettings>) => void;

  // 測試用，上線前移除
  simulateIncomingJoinRequest: (params?: { fromId?: string; source?: SquadSocialSource }) => void;
  simulateIncomingInvite: (params?: { fromSquadId?: string; source?: SquadSocialSource }) => void;
  resolvePendingAsFake: (params: { id: string; accept: boolean }) => void;

  // Onboarding Actions (T6)
  completeOnboarding: (now?: string | number | Date) => void;
  replayOnboarding: () => void;
  markWorkoutHintSeen: (now?: string | number | Date) => void;
  markSortieHintSeen: (now?: string | number | Date) => void;
  setOnboardingSortieHintArmed: (armed: boolean) => void;

  // Biometrics & Demo Cheats
  updateBiometrics: (partial: Partial<GameState['biometrics']>) => void;
  setDevRoomPoseOverride: (pose: RoomPoseOverride) => void;
  setDevBossHpToLow: () => void;
  setDevForceNextLootDrop: () => void;
  setDevCheckinToday: (checkedIn: boolean) => void;
  setDevResetBoss: () => void;
  addDemoCoins: (amount: number) => void;
  refillStaminaFull: () => void;
  loadDemoSeedData: () => void;
  resetDemoState: () => void;
}

export const INITIAL_QUESTS: DailyQuest[] = [
  {
    id: 'q_interact_pet',
    titleZh: '在房間與角色或寵物互動',
    rewardCoins: ROOM_INTERACT_COINS,
    progress: 0,
    target: 1,
    claimed: false,
    targetTab: 'home',
  },
  {
    id: 'q_social_cheer',
    titleZh: '出拳討伐 Boss 或督促戰隊隊友 1 次',
    rewardCoins: ECONOMY_CONFIG.dailyTipQuestCoins,
    progress: 0,
    target: 1,
    claimed: false,
    targetTab: 'plaza',
  },
  {
    id: 'q_create_meme',
    titleZh: '拍攝或合成 1 張「與我的娃合照」',
    rewardCoins: ECONOMY_CONFIG.dailyMemeQuestCoins,
    progress: 0,
    target: 1,
    claimed: false,
    targetTab: 'home',
  },
];

const getSquadSocialSnapshot = (state: GameState): SquadSocialStateSnapshot => ({
  playerId: DEMO_PLAYER_ID,
  currentSquadId: state.currentSquadId,
  isSquadLeader: state.isSquadLeader,
  squadName: state.squadName,
  squadMembers: state.squadMembers,
  squadInvites: state.squadInvites,
  friendIds: state.friendIds,
  devMinorTestAccount: state.devMinorTestAccount,
  squadJoinOrder: state.squadJoinOrder,
  recentTeammates: state.recentTeammates,
  inviteSendLog: state.inviteSendLog,
  privacy: state.privacy,
  blockedIds: state.blockedIds,
  bossRewardClaimedWeekKey: state.bossRewardClaimedWeekKey,
  notifications: state.notifications,
  squadStage: state.squadStage,
  squadBossHp: state.squadBossHp,
});

const getSquadMembershipSnapshot = (state: GameState): SquadMembershipStateSnapshot => ({
  playerId: DEMO_PLAYER_ID,
  currentSquadId: state.currentSquadId,
  isSquadLeader: state.isSquadLeader,
  squadName: state.squadName,
  squadMembers: state.squadMembers,
  squadInvites: state.squadInvites,
  squadJoinOrder: state.squadJoinOrder,
  recentTeammates: state.recentTeammates,
  notifications: state.notifications,
  squadStage: state.squadStage,
  squadBossHp: state.squadBossHp,
  bossRewardClaimedWeekKey: state.bossRewardClaimedWeekKey,
});

// 測試用，上線前移除
const pendingAutoReplyTimers = new Map<string, ReturnType<typeof setTimeout>>();

export const useGameStore = create<GameState>()(
  persist(
    (set, get) => ({
      activeTab: 'home',
      locale: 'zh-TW',
      themeMode: 'system',
      soundEnabled: true,
      bgmEnabled: false,
      isNightModeRoom: false,
      devRoomPoseOverride: 'AUTO',
      devForceNextLootDrop: false,
      memeStudioOpen: false,
      shareStudioContext: 'workout_photo',
      settingsOpen: false,
      notificationsOpen: false,
      invitePanelOpen: false,
      // 非正式存檔欄位，僅試玩模擬收件狀態 (Q19)
      devRecipientNotifyDemo: {
        isRestDay: false,
        isCaringForBody: false,
        isPaused: false,
      },
      wardrobeModalOpen: false,
      selectedProfileId: null,
      selectedHistorySessionId: null,
      inspectedExerciseId: null,
      victoryModalData: null,
      toastMessage: null,

      nickname: '鐵館勇者 #01',
      bodyStage: 'beginner',
      level: NEW_PLAYER_START_LEVEL,
      exp: 0,
      coins: ECONOMY_CONFIG.ftueStarterCoins,
      stamina: STAMINA_MAX,
      streakDays: 0,
      doubleCoinUntil: 0,
      lastCheckinDate: null,
      lastBossDate: null,
      checkinDayKeys: [],
      joinDayKey: getLocalDayKey(),
      disclaimerAcceptedAt: null,
      coinsEarnedToday: 0,
      coinsEarnedDayKey: null,
      chestClaimedWeekKey: null,
      checkinLogs: [],
      ownedCosmeticBuyoutIds: [],

      checkinSheetOpen: false,
      checkinResult: null,
      unwellStopResult: null,
      clearUnwellStopResult: () => set({ unwellStopResult: null }),
      unwellSheetOpen: false,
      disclaimerOpen: false,
      pendingDisclaimerAction: null,
      bossLockedSheetOpen: false,
      lowStaminaSheet: null,

      setCheckinSheetOpen: (open) => set({ checkinSheetOpen: open }),
      setCheckinResult: (res) => {
        if (res === null && get().checkinResult !== null) {
          set({ checkinResult: null, onboardingSortieHintArmed: true });
        } else {
          set({ checkinResult: res });
        }
      },
      setUnwellSheetOpen: (open) => set({ unwellSheetOpen: open }),
      setDisclaimerOpen: (open) =>
        set({
          disclaimerOpen: open,
          pendingDisclaimerAction: open ? get().pendingDisclaimerAction : null,
        }),
      requestWithDisclaimer: (action) => {
        const state = get();
        if (state.disclaimerAcceptedAt !== null) {
          action();
        } else {
          set({ disclaimerOpen: true, pendingDisclaimerAction: action });
        }
      },
      setBossLockedSheetOpen: (open) => set({ bossLockedSheetOpen: open }),
      setLowStaminaSheet: (data) => set({ lowStaminaSheet: data }),

      equipped: {
        hair: 'hair_ headband_red',
        face: 'face_confident_smile',
        top: 'top_black_tank',
        bottom: 'bottom_navy_shorts',
        accessory: 'acc_iron_dumbbell',
      },
      room: {
        wallpaper: 'wall_industrial_dark',
        floor: 'floor_rubber_black',
        slotLeft: 'rack_classic_cage',
        slotCenter: 'pet_shiba_dog',
        slotRight: 'prop_dumbbell_tower',
      },
      ownedItemIds: [
        'hair_ headband_red',
        'face_confident_smile',
        'top_bare_muscles',
        'top_black_tank',
        'bottom_navy_shorts',
        'acc_iron_dumbbell',
        'wall_industrial_dark',
        'floor_rubber_black',
        'rack_classic_cage',
        'prop_dumbbell_tower',
        'pet_shiba_dog',
      ],
      consumables: {
        bcaa_water: 1,
        double_coin_card: 0,
        gacha_ticket: 0,
      },

      tryOnEquipped: {},
      tryOnRoom: {},
      cartItemIds: [],

      quests: INITIAL_QUESTS,
      answeredQuizIds: [],

      workoutSubView: 'picker',
      activeSportSession: null,
      savedRoutines: INITIAL_SAVED_ROUTINES,
      isWorkoutFocusActive: false,
      activeSessionSportType: null,
      workoutElapsedSeconds: 0,
      activeTemplateName: null,
      templateQueue: [],
      selectedQueueItemId: null,
      selectedExerciseId: 'barbell_squat',
      currentWeightKg: 80,
      currentReps: 8,
      currentRestConfigSec: 120,
      sessionSets: [],
      restSecondsLeft: 0,
      isRestRunning: false,
      currentSetStartedAt: null,
      restStartedAt: null,

      personalRecords: {},
      workoutHistory: [],
      biometrics: {
        heightCm: null,
        weightKg: null,
        bodyFatPct: null,
        age: null,
        gender: null,
        activityMultiplier: 1.55,
        goal: 'maintain',
      },

      posts: [],
      friendIds: [],
      dailySocialSentTotal: 0,
      dailySocialMaxTotal: 5,
      dailySentPerAuthor: {},

      soloStage: 1,
      soloBossHp: ADVENTURE_BOSS_CATALOG[0]?.maxHp ?? 1000,
      squadStage: 1,
      squadBossHp: ADVENTURE_BOSS_CATALOG[0]?.maxHp ?? 1000,
      squadName: '我的隊伍',
      squadMembers: [],
      squadInvites: [],
      currentSquadId: DEMO_PLAYER_SQUAD_ID,
      isSquadLeader: true,
      devMinorTestAccount: false,
      playerCode: generatePlayerCode(), // 試玩用，第 2 階段由伺服器產生
      playerCodeGeneratedAt: null,
      friendRequests: [],
      recentTeammates: [],
      notifications: [],
      inviteSendLog: [],
      privacy: {
        inviteFrom: DEFAULT_ADULT_INVITE_FROM,
        discoverableByCode: DEFAULT_ADULT_DISCOVERABLE_BY_CODE,
      },
      blockedIds: [],
      reportLog: [],
      squadJoinOrder: [DEMO_PLAYER_ID],
      bossRewardClaimedWeekKey: null,
      unlockCheckinDays: 0,
      unlockedPoseIds: [],
      unlockedOutfitIds: [],
      restDayKeys: [],
      caringDayKeys: [],
      unwellHalfUsedByWeek: {},
      selfCheckCompletedAt: null,
      selfCheckAnyYes: null,
      unwellNudgeShownWeek: null,
      onboardingCompletedAt: null,
      onboardingWorkoutHintSeenAt: null,
      onboardingSortieHintSeenAt: null,
      onboardingResumeToSettings: false,
      onboardingSortieHintArmed: false,
      personalMaxStage: 1,
      squadMaxStage: 1,
      personalMaxDamage: 0,
      totalBossesDefeated: 0,
      totalFinalBlows: 0,
      totalStrikesCount: 0,
      totalDamageDealt: 0,
      shareRaidModalOpen: false,
      todaySportType: 'cardio',
      activeTeamComboBuff: 'armor_break',
      collectedBossLoots: [],
      inspectMemberId: null,
      peekMemberId: null,

      setInspectMemberId: (id) => set({ inspectMemberId: id }),
      setPeekMemberId: (id) => set({ peekMemberId: id }),

      setActiveTab: (tab) => {
        soundFX.playBlip();
        set({ activeTab: tab, notificationsOpen: false, invitePanelOpen: false });
      },

      setLocale: (locale) => set({ locale }),

      setThemeMode: (mode) => {
        soundFX.playBlip();
        set({ themeMode: mode });
      },

      toggleSound: () => {
        const next = !get().soundEnabled;
        soundFX.sfxEnabled = next;
        set({ soundEnabled: next });
      },

      toggleBgm: () => {
        const next = !get().bgmEnabled;
        soundFX.setBgmPlaying(next);
        set({ bgmEnabled: next });
        get().showToast(next ? '🎵 已開啟 8-Bit 輕快背景音樂！' : '🔇 已關閉 BGM 背景音樂');
      },

      toggleNightModeRoom: () => {
        soundFX.playBlip();
        set((s) => ({ isNightModeRoom: !s.isNightModeRoom }));
      },

      setMemeStudioOpen: (open, context) => {
        soundFX.playBlip();
        set((s) => ({
          memeStudioOpen: open,
          shareStudioContext: context ?? s.shareStudioContext,
        }));
      },

      setSettingsOpen: (open) => {
        soundFX.playBlip();
        set({ settingsOpen: open });
      },

      setNotificationsOpen: (open) => {
        soundFX.playBlip();
        set({ notificationsOpen: open });
      },

      toggleNotifications: () => {
        soundFX.playBlip();
        set((s) => ({ notificationsOpen: !s.notificationsOpen }));
      },

      setInvitePanelOpen: (open) => {
        soundFX.playBlip();
        set({ invitePanelOpen: open });
      },

      setDevRecipientNotifyDemo: (patch) => {
        set((s) => ({
          devRecipientNotifyDemo: {
            ...s.devRecipientNotifyDemo,
            ...patch,
          },
        }));
      },

      markAllVisibleNotificationsRead: () => {
        const s = get();
        const now = Date.now();
        const ctx: RecipientNotifyContext = {
          ...s.devRecipientNotifyDemo,
          isMinor: s.devMinorTestAccount,
          friendIds: s.friendIds,
          blockedIds: s.blockedIds || [],
        };
        const visible = visibleNotifications(s.notifications, ctx, now);
        const visibleIds = visible.all.map((item) => item.id);
        const updated = markAllRead(s.notifications, visibleIds, now);
        set({ notifications: updated });
      },

      applyNotificationAction: (id, action) => {
        soundFX.playBlip();
        const s = get();
        const target = s.notifications.find((n) => n.id === id);
        if (!target) return;

        if (target.type === 'friend_request') {
          if (action === 'accept') {
            const res = acceptFriendRequest(
              s,
              { requestId: target.refId, actorId: target.actorId },
              Date.now()
            );
            soundFX.playSetComplete();
            set(res.state);
            return;
          }
          if (action === 'skip') {
            const res = skipFriendRequest(
              s,
              { requestId: target.refId, actorId: target.actorId },
              Date.now()
            );
            set(res.state);
            return;
          }
        }

        if (target.type === 'squad_invite') {
          if (action === 'join') {
            const res = applyAcceptInviteFromNotification(
              getSquadSocialSnapshot(s),
              target.refId || target.id,
              Date.now()
            );
            if (res.ok) {
              soundFX.playSetComplete();
              if (res.patch) set(res.patch);
              s.showToast(res.result?.toastMessage || '歡迎加入隊伍！');
            } else {
              if (res.patch) set(res.patch);
              s.showToast(res.result?.publicMessage || PUBLIC_JOIN_FAILURE);
            }
            return;
          }
          if (action === 'decline') {
            const res = applySquadSocialAction(
              getSquadSocialSnapshot(s),
              {
                type: 'declineInvite',
                id: target.refId || target.id,
                actorId: DEMO_PLAYER_ID,
              },
              Date.now()
            );
            const updatedNotifs = s.notifications.map((n) =>
              n.id === id ? { ...n, status: 'declined' } : n
            );
            set({
              ...(res.patch || {}),
              notifications: updatedNotifs,
            });
            s.showToast(res.result?.toastMessage || '已拒絕邀請');
            return;
          }
        }

        if (target.type === 'join_request') {
          if (action === 'accept') {
            const res = applySquadSocialAction(
              getSquadSocialSnapshot(s),
              {
                type: 'acceptRequest',
                id: target.refId || target.id,
                actorId: DEMO_PLAYER_ID,
              },
              Date.now()
            );
            if (res.ok) {
              soundFX.playSetComplete();
              const updatedNotifs = s.notifications.map((n) =>
                n.id === id ? { ...n, status: 'accepted' } : n
              );
              set({
                ...(res.patch || {}),
                notifications: updatedNotifs,
              });
              s.showToast(res.result?.toastMessage || '已同意加入');
            } else {
              if (res.patch) set(res.patch);
              s.showToast(res.result?.publicMessage || PUBLIC_JOIN_FAILURE);
            }
            return;
          }
          if (action === 'decline') {
            const res = applySquadSocialAction(
              getSquadSocialSnapshot(s),
              {
                type: 'declineRequest',
                id: target.refId || target.id,
                actorId: DEMO_PLAYER_ID,
              },
              Date.now()
            );
            const updatedNotifs = s.notifications.map((n) =>
              n.id === id ? { ...n, status: 'declined' } : n
            );
            set({
              ...(res.patch || {}),
              notifications: updatedNotifs,
            });
            s.showToast(res.result?.toastMessage || '已拒絕請求');
            return;
          }
        }

        let newStatus = target.status || 'info';
        if (action === 'join' || action === 'accept') newStatus = 'accepted';
        else if (action === 'decline') newStatus = 'declined';
        else if (action === 'skip') newStatus = 'skipped';

        const updated = s.notifications.map((n) => {
          if (n.id === id) {
            return { ...n, status: newStatus };
          }
          return n;
        });

        set({ notifications: updated });
      },

      clearNotifications: () => {
        set({ notifications: [] });
      },

      seedDemoNotifications: (preset = 'qa_mixed') => {
        const now = Date.now();
        if (preset === 'clear') {
          set({ notifications: [] });
          return;
        }

        if (preset === 'ten_plus') {
          const tenPlus: NotificationItem[] = [];
          for (let i = 0; i < 12; i++) {
            tenPlus.push({
              id: `seed_tp_${now}_${i}`,
              type: i % 2 === 0 ? 'result_success' : 'squad_change',
              actorId: i % 2 === 0 ? 'friend_akai' : 'user_leo',
              squadName: '🔥 腿日絕不缺席戰隊',
              createdAt: now - (12 - i) * 10 * 60 * 1000,
              status: 'info',
            });
          }
          set({ notifications: tenPlus });
          return;
        }

        // 'qa_mixed': pending invites from friend & stranger, join request, friend request, success/fail results, squad changes, nudge, expired, invalid, handled
        const mixed: NotificationItem[] = [
          {
            id: `seed_inv_friend_${now}`,
            type: 'squad_invite',
            actorId: 'friend_akai',
            squadName: '🔥 週末舉鐵團',
            createdAt: now - 30 * 60 * 1000,
            status: 'pending',
            expiresAt: now + 23.5 * 60 * 60 * 1000,
          },
          {
            id: `seed_inv_stranger_${now}`,
            type: 'squad_invite',
            actorId: 'demo_mika',
            squadName: '夜跑狂熱隊',
            createdAt: now - 60 * 60 * 1000,
            status: 'pending',
            expiresAt: now + 23 * 60 * 60 * 1000,
          },
          {
            id: `seed_join_req_${now}`,
            type: 'join_request',
            actorId: 'friend_chloe',
            squadName: '🔥 腿日絕不缺席戰隊',
            createdAt: now - 2 * 60 * 60 * 1000,
            status: 'pending',
            expiresAt: now + 22 * 60 * 60 * 1000,
          },
          {
            id: `seed_friend_req_${now}`,
            type: 'friend_request',
            actorId: 'user_leo',
            createdAt: now - 4 * 60 * 60 * 1000,
            status: 'pending',
            expiresAt: now + 6 * 24 * 60 * 60 * 1000,
          },
          {
            id: `seed_res_succ_${now}`,
            type: 'result_success',
            actorId: 'friend_alice',
            squadName: '🔥 腿日絕不缺席戰隊',
            createdAt: now - 5 * 60 * 60 * 1000,
            status: 'info',
          },
          {
            id: `seed_res_fail_${now}`,
            type: 'result_failure',
            actorId: 'demo_jun',
            createdAt: now - 6 * 60 * 60 * 1000,
            status: 'info',
          },
          {
            id: `seed_squad_chg_${now}`,
            type: 'squad_change',
            actorId: 'friend_alice',
            refId: 'member_join',
            squadName: '🔥 腿日絕不缺席戰隊',
            createdAt: now - 8 * 60 * 60 * 1000,
            status: 'info',
          },
          {
            id: `seed_nudge_${now}`,
            type: 'nudge',
            actorId: 'friend_akai',
            createdAt: now - 1 * 60 * 60 * 1000,
            status: 'pending',
          },
          {
            id: `seed_inv_expired_${now}`,
            type: 'squad_invite',
            actorId: 'friend_akai',
            squadName: '晨跑小隊',
            createdAt: now - 25 * 60 * 60 * 1000,
            status: 'pending',
            expiresAt: now - 1 * 60 * 60 * 1000,
          },
          {
            id: `seed_inv_invalid_${now}`,
            type: 'squad_invite',
            actorId: 'demo_jun',
            squadName: '重訓極限軍',
            createdAt: now - 10 * 60 * 60 * 1000,
            status: 'invalid',
          },
          {
            id: `seed_inv_handled_${now}`,
            type: 'squad_invite',
            actorId: 'friend_chloe',
            squadName: '核心瑜珈團',
            createdAt: now - 12 * 60 * 60 * 1000,
            status: 'accepted',
          },
        ];
        set({ notifications: mixed });
      },

      setWardrobeModalOpen: (open) => {
        soundFX.playBlip();
        set({ wardrobeModalOpen: open });
      },

      setSelectedProfileId: (id) => {
        soundFX.playBlip();
        set({ selectedProfileId: id ? resolveFriendProfileId(id) || id : null });
      },

      setSelectedHistorySessionId: (id) => {
        soundFX.playBlip();
        set({ selectedHistorySessionId: id });
      },

      setInspectedExerciseId: (id) => {
        soundFX.playBlip();
        set({ inspectedExerciseId: id });
      },

      setShareRaidModalOpen: (open) => {
        soundFX.playBlip();
        set({ shareRaidModalOpen: open });
      },

      closeVictoryModal: () => set({ victoryModalData: null }),

      showToast: (msg) => {
        set({ toastMessage: msg });
        setTimeout(() => {
          if (get().toastMessage === msg) {
            set({ toastMessage: null });
          }
        }, 2800);
      },

      setBodyStage: (stage) => {
        soundFX.playBlip();
        set({ bodyStage: stage });
        get().showToast(`✨ 已切換體態階段：${stage.toUpperCase()}`);
      },

      equipOwnedAvatarItem: (slot, itemId) => {
        const state = get();
        if (!state.ownedItemIds.includes(itemId)) return;
        soundFX.playBlip();
        set({
          equipped: { ...state.equipped, [slot]: itemId },
        });
      },

      assignRoomSlotItem: (slot, itemId) => {
        const state = get();
        if (itemId !== 'empty' && !state.ownedItemIds.includes(itemId)) return;
        soundFX.playBlip();
        set({
          room: { ...state.room, [slot]: itemId },
        });
      },

      interactWithRoomEntity: (type) => {
        if (type === 'pet') soundFX.playPetHeart();
        else soundFX.playBlip();
        set((state) => ({
          quests: state.quests.map((q) =>
            q.id === 'q_interact_pet' ? { ...q, progress: Math.min(q.target, q.progress + 1) } : q
          ),
        }));
      },

      answerQuiz: (quizId, isCorrect) => {
        const state = get();
        if (state.answeredQuizIds.includes(quizId)) return;
        if (isCorrect) {
          soundFX.playCoin();
          const grant = state.quizReward();
          set({
            answeredQuizIds: [...get().answeredQuizIds, quizId],
          });
          if (grant.granted > 0) {
            state.showToast(`🧠 答對科普問答！獲得 +${grant.granted} 🪙`);
          } else {
            state.showToast(COIN_CAP_REACHED_COPY);
          }
        } else {
          soundFX.playBlip();
        }
      },

      claimQuest: (questId) => {
        if (questId === IGNORED_QUEST_ID) return;
        const state = get();
        const quest = state.quests.find((q) => q.id === questId);
        if (!quest || quest.claimed || quest.progress < quest.target) return;
        soundFX.playCoin();
        let grantedCoins = 0;
        if (questId === 'q_interact_pet') {
          const grant = state.roomInteractReward();
          grantedCoins = grant.granted;
        } else {
          const grant = state.grantCoins(quest.rewardCoins, 'quest');
          grantedCoins = grant.granted;
        }
        set({
          quests: get().quests.map((q) => (q.id === questId ? { ...q, claimed: true } : q)),
        });
        if (grantedCoins > 0) {
          state.showToast(`🎉 領取任務獎勵 +${grantedCoins} 🪙！`);
        } else {
          state.showToast(COIN_CAP_REACHED_COPY);
        }
      },

      // ================= SHOP TRY-ON & CART ACTIONS (V2-05) =================
      previewShopItem: (itemId, targetRoomSlot) => {
        const state = get();
        soundFX.playBlip();
        const avatarItem = AVATAR_ITEMS.find((i) => i.id === itemId);
        if (avatarItem) {
          const slot = avatarItem.slot as EquipSlot;
          if (state.ownedItemIds.includes(itemId)) {
            const nextTryOn = { ...state.tryOnEquipped };
            delete nextTryOn[slot];
            set({
              equipped: { ...state.equipped, [slot]: itemId },
              tryOnEquipped: nextTryOn,
            });
            state.showToast(`✨ 已換上已擁有裝備：${avatarItem.nameZh}`);
          } else {
            // Try-on unowned item & auto-add to cart if not already in cart
            const inCart = state.cartItemIds.includes(itemId);
            set({
              tryOnEquipped: { ...state.tryOnEquipped, [slot]: itemId },
              cartItemIds: inCart ? state.cartItemIds : [...state.cartItemIds, itemId],
            });
            state.showToast(`👀 正在試穿【${avatarItem.nameZh}】（已加入試穿購物車）`);
          }
          return;
        }

        const roomItem = ROOM_ITEMS.find((i) => i.id === itemId);
        if (roomItem) {
          const rSlot: RoomSlot =
            roomItem.slot === 'wallpaper'
              ? 'wallpaper'
              : roomItem.slot === 'floor'
              ? 'floor'
              : targetRoomSlot || (roomItem.roomSubType === 'pet' ? 'slotCenter' : 'slotLeft');

          if (state.ownedItemIds.includes(itemId)) {
            const nextTryOnRoom = { ...state.tryOnRoom };
            delete nextTryOnRoom[rSlot];
            set({
              room: { ...state.room, [rSlot]: itemId },
              tryOnRoom: nextTryOnRoom,
            });
            state.showToast(`🏠 已佈置至房間：${roomItem.nameZh}`);
          } else {
            const inCart = state.cartItemIds.includes(itemId);
            set({
              tryOnRoom: { ...state.tryOnRoom, [rSlot]: itemId },
              cartItemIds: inCart ? state.cartItemIds : [...state.cartItemIds, itemId],
            });
            state.showToast(`👀 正在試擺【${roomItem.nameZh}】（已加入試穿購物車）`);
          }
        }
      },

      toggleCartItem: (itemId) => {
        const state = get();
        soundFX.playBlip();
        const exists = state.cartItemIds.includes(itemId);
        if (exists) {
          const nextTryOnEquipped = { ...state.tryOnEquipped };
          (Object.keys(nextTryOnEquipped) as EquipSlot[]).forEach((k) => {
            if (nextTryOnEquipped[k] === itemId) delete nextTryOnEquipped[k];
          });
          const nextTryOnRoom = { ...state.tryOnRoom };
          (Object.keys(nextTryOnRoom) as RoomSlot[]).forEach((k) => {
            if (nextTryOnRoom[k] === itemId) delete nextTryOnRoom[k];
          });
          set({
            cartItemIds: state.cartItemIds.filter((id) => id !== itemId),
            tryOnEquipped: nextTryOnEquipped,
            tryOnRoom: nextTryOnRoom,
          });
        } else {
          state.previewShopItem(itemId);
        }
      },

      clearTryOnAndCart: () => {
        soundFX.playBlip();
        set({ tryOnEquipped: {}, tryOnRoom: {}, cartItemIds: [] });
        get().showToast('🔄 已還原試穿並清空購物車');
      },

      checkoutCart: () => {
        const state = get();
        const allItems = [...AVATAR_ITEMS, ...ROOM_ITEMS];
        const cartItems = state.cartItemIds
          .map((id) => allItems.find((i) => i.id === id))
          .filter((i): i is NonNullable<typeof i> => Boolean(i) && !state.ownedItemIds.includes(i!.id));

        if (cartItems.length === 0) {
          state.showToast('購物車內沒有未購買的商品喔！');
          return;
        }

        const totalCost = cartItems.reduce((sum, i) => sum + i.priceCoins, 0);
        if (state.coins < totalCost) {
          soundFX.playBlip();
          state.showToast(`⚠️ 金幣不足！共需 ${totalCost} 🪙（還差 ${totalCost - state.coins} 🪙）`);
          return;
        }

        soundFX.playVictory();
        const nextEquipped = { ...state.equipped };
        Object.entries(state.tryOnEquipped).forEach(([slot, id]) => {
          if (id) nextEquipped[slot as EquipSlot] = id;
        });

        const nextRoom = { ...state.room };
        Object.entries(state.tryOnRoom).forEach(([slot, id]) => {
          if (id) nextRoom[slot as RoomSlot] = id;
        });

        set({
          coins: state.coins - totalCost,
          ownedItemIds: [...state.ownedItemIds, ...cartItems.map((i) => i.id)],
          equipped: nextEquipped,
          room: nextRoom,
          tryOnEquipped: {},
          tryOnRoom: {},
          cartItemIds: [],
        });

        state.showToast(`🛍️ 結帳成功！一次購入 ${cartItems.length} 件裝備並自動換上！`);
      },

      grantCoins: (amount, source) => {
        const state = get();
        const res = grantCoinsRule(state, { amount, source });
        if (res.ok) {
          set(res.patch);
          if (res.result.capReached) {
            state.showToast(COIN_CAP_REACHED_COPY);
          }
        }
        return res.result;
      },


      roomInteractReward: () => {
        const state = get();
        const res = roomInteractRewardRule(state);
        set(res.patch);
        if (res.result.capReached) {
          state.showToast(COIN_CAP_REACHED_COPY);
        }
        return res.result;
      },

      quizReward: () => {
        const state = get();
        const res = quizRewardRule(state);
        set(res.patch);
        if (res.result.capReached) {
          state.showToast(COIN_CAP_REACHED_COPY);
        }
        return res.result;
      },

      buyWithCoins: (id) => {
        const state = get();
        const res = buyWithCoinsRule(state, { itemId: id });
        if (!res.ok) {
          if (res.reason === 'insufficient_coins') {
            soundFX.playBlip();
            state.showToast('⚠️ 金幣不足，無法購買！');
          }
          return;
        }
        soundFX.playCoin();
        set(res.patch!);
        state.showToast('🧪 道具已購買存入背包！');
      },

      buyConsumable: (id) => {
        get().buyWithCoins(id);
      },

      purchaseCosmeticBuyout: (id) => {
        const item = COSMETIC_BUYOUT_CATALOG.find((p) => p.id === id);
        if (!item) return;
        const state = get();
        if (state.ownedCosmeticBuyoutIds.includes(id)) {
          state.showToast('⚠️ 您已擁有此買斷外觀！');
          return;
        }
        soundFX.playVictory();
        set({
          ownedCosmeticBuyoutIds: [...state.ownedCosmeticBuyoutIds, id],
        });
        state.showToast(`💎 模擬內購成功！已永久解鎖【${item.nameZh}】`);
      },

      useBcaa: () => {
        const state = get();
        const res = useBcaaRule(state);
        if (!res.ok) {
          state.showToast('⚠️ 背包內沒有 BCAA 能量水！');
          return;
        }
        soundFX.playSetComplete();
        set(res.patch!);
        state.showToast(`🧪 體力恢復 +${BCAA_STAMINA_RESTORE} ⚡！`);
      },

      activateDoubleCoin: () => {
        const state = get();
        const res = activateDoubleCoinRule(state);
        if (!res.ok) {
          state.showToast('⚠️ 背包內沒有雙倍金幣卡！');
          return;
        }
        soundFX.playPRFanfare();
        set(res.patch!);
        state.showToast('⚡ 雙倍金幣 2X 已啟動（持續 24 小時）！');
      },

      claimWeeklyChest: () => {
        const state = get();
        const res = claimWeeklyChestRule(state);
        if (!res.ok) {
          if (res.reason === 'already_claimed') {
            state.showToast('本週寶箱已經領取過了！');
          } else {
            state.showToast(`本週運動天數尚未達標（需動滿 ${WEEKLY_CHEST_DAYS_REQUIRED} 天）！`);
          }
          return;
        }
        soundFX.playVictory();
        set(res.patch!);
        const coinsAwarded = res.result?.coinsGranted ?? WEEKLY_CHEST_COINS;
        state.showToast(`🎁 領取每週寶箱：+${coinsAwarded} 🪙、雙倍金幣卡 ×1`);
      },

      acceptDisclaimer: () => {
        const pending = get().pendingDisclaimerAction;
        set({
          disclaimerAcceptedAt: Date.now(),
          disclaimerOpen: false,
          pendingDisclaimerAction: null,
        });
        if (pending) {
          pending();
        }
      },

      useConsumableItem: (id) => {
        const state = get();
        const count = state.consumables[id] || 0;
        if (count <= 0) {
          state.showToast('⚠️ 背包內沒有此道具！');
          return;
        }
        if (id === 'bcaa_water') {
          state.useBcaa();
        } else if (id === 'double_coin_card') {
          state.activateDoubleCoin();
        } else if (id === 'gacha_ticket') {
          const allCosmetics = [...AVATAR_ITEMS, ...ROOM_ITEMS];
          const unowned = allCosmetics.filter((i) => !state.ownedItemIds.includes(i.id));
          soundFX.playVictory();
          if (unowned.length > 0) {
            const prize = unowned[Math.floor(Math.random() * unowned.length)];
            set({
              ownedItemIds: [...state.ownedItemIds, prize.id],
              consumables: { ...state.consumables, gacha_ticket: count - 1 },
            });
            state.showToast(`🎰 抽中稀有外觀【${prize.nameZh}】！`);
          } else {
            const grantRes = state.grantCoins(250, 'achievement');
            set({
              consumables: { ...state.consumables, gacha_ticket: count - 1 },
            });
            state.showToast(`🎰 已集齊圖鑑，獲得頭獎 +${grantRes.granted} 🪙！`);
          }
        }
      },

      // ================= ROUTINE & WORKOUT FOCUS ACTIONS (V2-06, V2-14, V2-15) =================
      toggleFavoriteRoutine: (routineId) => {
        soundFX.playBlip();
        set((state) => ({
          savedRoutines: state.savedRoutines.map((r) =>
            r.id === routineId
              ? {
                  ...r,
                  category: r.category === 'favorite' ? 'my_custom' : 'favorite',
                  tagZh: normalizeRoutineTag(r.tagZh, r.id),
                }
              : r
          ),
        }));
      },

      saveCustomRoutine: (routine) => {
        soundFX.playSetComplete();
        const normalized: WorkoutTemplate = {
          ...routine,
          tagZh: normalizeRoutineTag(routine.tagZh, routine.id),
        };
        set((state) => {
          const exists = state.savedRoutines.some((r) => r.id === normalized.id);
          return {
            savedRoutines: exists
              ? state.savedRoutines.map((r) => (r.id === normalized.id ? normalized : r))
              : [normalized, ...state.savedRoutines],
          };
        });
        get().showToast(`📋 已儲存課表：${normalized.nameZh}（${normalized.tagZh}）`);
      },

      deleteRoutine: (routineId) => {
        const state = get();
        const target = state.savedRoutines.find((r) => r.id === routineId);
        if (!target) return;
        soundFX.playBlip();
        set({
          savedRoutines: state.savedRoutines.filter((r) => r.id !== routineId),
        });
        state.showToast(`🗑️ 已刪除課表：${target.nameZh}`);
      },

      copyOrReferenceRoutine: (routine) => {
        soundFX.playSetComplete();
        const state = get();
        const exists = state.savedRoutines.some((r) => r.id === routine.id);
        const refCopy: WorkoutTemplate = {
          ...routine,
          id: exists ? `ref_${Date.now()}` : routine.id,
          category: 'referenced',
          tagZh: normalizeRoutineTag(routine.tagZh, routine.id),
        };
        set({
          savedRoutines: [refCopy, ...state.savedRoutines],
          activeTab: 'workout',
          selectedProfileId: null,
        });
        state.showToast(`🔗 已將【${routine.nameZh}】加入引用課表`);
      },

      startWorkoutFocus: (routine) => {
        if (get().disclaimerAcceptedAt === null) {
          get().requestWithDisclaimer(() => {
            get().startWorkoutFocus(routine);
          });
          return;
        }
        soundFX.playSetComplete();
        const now = Date.now();
        const firstCfg = routine?.exercises[0];
        const firstEx =
          EXERCISE_LIBRARY.find((e) => e.id === firstCfg?.exerciseId) || EXERCISE_LIBRARY[0];

        const initialQueue: TemplateQueueItem[] = routine
          ? routine.exercises.map((e, idx) => ({
              id: `qitem_${now}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
              exerciseId: e.exerciseId,
              targetSets: e.sets,
              completedSets: 0,
              reps: e.reps,
              weightKg: e.weightKg,
              restSeconds: e.restSeconds || 90,
            }))
          : [
              {
                id: `qitem_${now}_0`,
                exerciseId: firstEx.id,
                targetSets: 4,
                completedSets: 0,
                reps: firstEx.defaultReps,
                weightKg: firstEx.defaultWeightKg,
                restSeconds: firstEx.defaultRestSec,
              },
            ];

        const firstItem = initialQueue[0];
        // T4-D3 修正：自由訓練 (no routine) 初始為 null；課表則依 routine.sportType 或首動作推論並在 session 期間凍結
        const startingSportType: WorkoutSessionSportType | null =
          resolveInitialSessionSportType(routine);

        set({
          activeTab: 'workout',
          isWorkoutFocusActive: true,
          activeSessionSportType: startingSportType,
          workoutElapsedSeconds: 0,
          activeTemplateName: routine ? routine.nameZh : '自由訓練課表',
          templateQueue: initialQueue,
          selectedQueueItemId: firstItem.id,
          selectedExerciseId: firstItem.exerciseId,
          currentWeightKg: firstItem.weightKg,
          currentReps: firstItem.reps,
          currentRestConfigSec: firstItem.restSeconds,
          sessionSets: [],
          currentSetStartedAt: now,
          restStartedAt: null,
          isRestRunning: false,
          restSecondsLeft: 0,
        });
      },

      swapActiveExercise: (oldExerciseId, newExerciseId, targetQueueItemId) => {
        const newEx = EXERCISE_LIBRARY.find((e) => e.id === newExerciseId);
        if (!newEx) return;
        soundFX.playBlip();
        set((state) => {
          const queueId = targetQueueItemId || state.selectedQueueItemId;
          const updatedQueue = state.templateQueue.map((item) =>
            (queueId ? item.id === queueId : item.exerciseId === oldExerciseId)
              ? {
                  ...item,
                  exerciseId: newExerciseId,
                  weightKg: newEx.defaultWeightKg,
                  reps: newEx.defaultReps,
                  restSeconds: newEx.defaultRestSec,
                }
              : item
          );
          // T4-D3 修正：若尚未記錄任何組數且為自由訓練，更換動作時更新 activeSessionSportType；記錄後凍結不變
          const isRoutineSession =
            Boolean(state.activeTemplateName) && state.activeTemplateName !== '自由訓練課表';
          const nextSportType = resolveSportTypeOnExerciseChange(
            state.activeSessionSportType,
            newEx.id,
            {
              sessionSetsCount: state.sessionSets.length,
              isRoutineSession,
              unitLabel: newEx.unitLabel,
            }
          );
          return {
            selectedQueueItemId: queueId || null,
            selectedExerciseId: newExerciseId,
            currentWeightKg: newEx.defaultWeightKg,
            currentReps: newEx.defaultReps,
            currentRestConfigSec: newEx.defaultRestSec,
            templateQueue: updatedQueue,
            activeSessionSportType: nextSportType,
          };
        });
        get().showToast(`🔄 已替換為：${newEx.nameZh}`);
      },

      addExerciseToActiveQueue: (exerciseId) => {
        const newEx = EXERCISE_LIBRARY.find((e) => e.id === exerciseId);
        if (!newEx) return;
        soundFX.playSetComplete();
        const newItemId = `qitem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const newItem: TemplateQueueItem = {
          id: newItemId,
          exerciseId: newEx.id,
          targetSets: 4,
          completedSets: 0,
          reps: newEx.defaultReps,
          weightKg: newEx.defaultWeightKg,
          restSeconds: newEx.defaultRestSec,
        };
        set((state) => {
          const isRoutineSession =
            Boolean(state.activeTemplateName) && state.activeTemplateName !== '自由訓練課表';
          const nextSportType = resolveSportTypeOnExerciseChange(
            state.activeSessionSportType,
            newEx.id,
            {
              sessionSetsCount: state.sessionSets.length,
              isRoutineSession,
              unitLabel: newEx.unitLabel,
            }
          );
          return {
            templateQueue: [...state.templateQueue, newItem],
            selectedQueueItemId: newItemId,
            selectedExerciseId: newEx.id,
            currentWeightKg: newEx.defaultWeightKg,
            currentReps: newEx.defaultReps,
            currentRestConfigSec: newEx.defaultRestSec,
            activeSessionSportType: nextSportType,
          };
        });
        get().showToast(`➕ 已新增動作：${newEx.nameZh}`);
      },

      selectQueueItem: (queueItemId) => {
        const state = get();
        const qItem = state.templateQueue.find((q) => q.id === queueItemId);
        if (!qItem) return;
        const ex = EXERCISE_LIBRARY.find((e) => e.id === qItem.exerciseId);
        if (!ex) return;
        soundFX.playBlip();
        const isRoutineSession =
          Boolean(state.activeTemplateName) && state.activeTemplateName !== '自由訓練課表';
        const nextSportType = resolveSportTypeOnExerciseChange(
          state.activeSessionSportType,
          ex.id,
          {
            sessionSetsCount: state.sessionSets.length,
            isRoutineSession,
            unitLabel: ex.unitLabel,
          }
        );
        set({
          selectedQueueItemId: qItem.id,
          selectedExerciseId: qItem.exerciseId,
          currentWeightKg: qItem.weightKg,
          currentReps: qItem.reps,
          currentRestConfigSec: qItem.restSeconds,
          activeSessionSportType: nextSportType,
        });
      },

      selectExercise: (exerciseId, queueItemId) => {
        const state = get();
        const ex = EXERCISE_LIBRARY.find((e) => e.id === exerciseId);
        if (!ex) return;
        const qItem = queueItemId
          ? state.templateQueue.find((q) => q.id === queueItemId)
          : state.selectedQueueItemId
          ? state.templateQueue.find(
              (q) => q.id === state.selectedQueueItemId && q.exerciseId === exerciseId
            )
          : state.templateQueue.find((q) => q.exerciseId === exerciseId);

        const isRoutineSession =
          Boolean(state.activeTemplateName) && state.activeTemplateName !== '自由訓練課表';
        const nextSportType = resolveSportTypeOnExerciseChange(
          state.activeSessionSportType,
          ex.id,
          {
            sessionSetsCount: state.sessionSets.length,
            isRoutineSession,
            unitLabel: ex.unitLabel,
          }
        );

        soundFX.playBlip();
        set({
          selectedQueueItemId: qItem ? qItem.id : null,
          selectedExerciseId: exerciseId,
          currentWeightKg: qItem ? qItem.weightKg : ex.defaultWeightKg,
          currentReps: qItem ? qItem.reps : ex.defaultReps,
          currentRestConfigSec: qItem ? qItem.restSeconds : ex.defaultRestSec,
          activeSessionSportType: nextSportType,
        });
      },

      setCurrentWeight: (kg) => {
        const validKg = Math.max(0, Number(kg) || 0);
        set((state) => ({
          currentWeightKg: validKg,
          templateQueue: state.templateQueue.map((q) =>
            q.id === state.selectedQueueItemId ? { ...q, weightKg: validKg } : q
          ),
        }));
      },
      setCurrentReps: (reps) => {
        const validReps = Math.max(1, Math.round(Number(reps) || 1));
        set((state) => ({
          currentReps: validReps,
          templateQueue: state.templateQueue.map((q) =>
            q.id === state.selectedQueueItemId ? { ...q, reps: validReps } : q
          ),
        }));
      },
      setCurrentRestConfigSec: (sec) => {
        const validSec = Math.max(10, Math.round(Number(sec) || 60));
        set((state) => ({
          currentRestConfigSec: validSec,
          templateQueue: state.templateQueue.map((q) =>
            q.id === state.selectedQueueItemId ? { ...q, restSeconds: validSec } : q
          ),
        }));
      },

      tickGlobalTimers: () => {
        const state = get();
        const updates: Partial<GameState> = {};
        const now = Date.now();

        if (state.isWorkoutFocusActive) {
          updates.workoutElapsedSeconds = state.workoutElapsedSeconds + 1;
        }

        if (state.isRestRunning) {
          if (state.restSecondsLeft <= 1) {
            soundFX.playSetComplete();
            updates.restSecondsLeft = 0;
            updates.isRestRunning = false;
            updates.restStartedAt = null;
            updates.currentSetStartedAt = now;

            // Timer hits 0 naturally: finalize previous set restTimerElapsedSec, startedEarly = false
            if (state.sessionSets.length > 0) {
              const lastIdx = state.sessionSets.length - 1;
              const lastSet = state.sessionSets[lastIdx];
              const updatedLastSet = finalizePreviousSetRest(
                lastSet,
                state.restStartedAt,
                now,
                true
              );
              const newSessionSets = [...state.sessionSets];
              newSessionSets[lastIdx] = updatedLastSet;
              updates.sessionSets = newSessionSets;
            }
          } else {
            updates.restSecondsLeft = state.restSecondsLeft - 1;
          }
        }

        if (Object.keys(updates).length > 0) {
          set(updates);
        }
      },

      setRestTimer: (seconds) => {
        soundFX.playBlip();
        const state = get();
        const now = Date.now();

        if (state.isRestRunning && seconds === 0) {
          // User skips rest while it was running: finalize previous set rest with startedEarly = true
          const updates: Partial<GameState> = {
            restSecondsLeft: 0,
            isRestRunning: false,
            restStartedAt: null,
            currentSetStartedAt: now,
          };

          if (state.sessionSets.length > 0) {
            const lastIdx = state.sessionSets.length - 1;
            const lastSet = state.sessionSets[lastIdx];
            const updatedLastSet = finalizePreviousSetRest(
              lastSet,
              state.restStartedAt,
              now,
              false
            );
            const newSessionSets = [...state.sessionSets];
            newSessionSets[lastIdx] = updatedLastSet;
            updates.sessionSets = newSessionSets;
          }

          set(updates);
          return;
        }

        if (seconds > 0) {
          // Keep restStartedAt so "+30s" does not erase time already rested
          set({
            restSecondsLeft: seconds,
            isRestRunning: true,
            restStartedAt: state.isRestRunning ? (state.restStartedAt ?? now) : now,
          });
        } else {
          set({
            restSecondsLeft: 0,
            isRestRunning: false,
            restStartedAt: null,
          });
        }
      },

      logWorkoutSet: () => {
        const state = get();
        const now = Date.now();
        const ex =
          EXERCISE_LIBRARY.find((e) => e.id === state.selectedExerciseId) || EXERCISE_LIBRARY[0];

        // 1. If a rest timer was running (user starts next set early), finalize previous set's rest
        let sessionSets = [...state.sessionSets];
        if (state.isRestRunning && sessionSets.length > 0) {
          const lastIdx = sessionSets.length - 1;
          const lastSet = sessionSets[lastIdx];
          sessionSets[lastIdx] = finalizePreviousSetRest(
            lastSet,
            state.restStartedAt,
            now,
            false
          );
        }

        // Set startedAt: use currentSetStartedAt ?? now
        const setStartedAt = state.currentSetStartedAt ?? now;

        const muscleSetsCount =
          sessionSets.filter((s) => s.muscleGroup === ex.muscleGroup).length + 1;
        let decayFactor = 1.0;
        if (muscleSetsCount === 9) decayFactor = 0.5;
        else if (muscleSetsCount === 10) decayFactor = 0.3;
        else if (muscleSetsCount === 11) decayFactor = 0.15;
        else if (muscleSetsCount >= 12) decayFactor = 0.0;

        // Stamina is no longer deducted for workout sets (stamina is only for replays)
        // Workout coin drops go through grantCoins
        const baseCoins = decayFactor > 0 ? Math.max(1, Math.round(ECONOMY_CONFIG.coinsPerValidSet * decayFactor)) : 0;
        let instantCoins = 0;
        if (baseCoins > 0) {
          const grant = state.grantCoins(baseCoins, 'workout');
          instantCoins = grant.granted;
        }

        const prevBest = state.personalRecords[ex.id] || 0;
        const isPR =
          ex.sportType === 'strength' && state.currentWeightKg > prevBest && state.currentReps >= 1;

        if (isPR) soundFX.playPRFanfare();
        else soundFX.playSetComplete();

        // Target the active queue item specifically
        const activeQueueItem =
          state.templateQueue.find((q) => q.id === state.selectedQueueItemId) ||
          state.templateQueue.find((q) => q.exerciseId === ex.id && q.completedSets < q.targetSets) ||
          state.templateQueue.find((q) => q.exerciseId === ex.id);

        const targetQueueItemId = activeQueueItem?.id;

        // Persist duration/distance as specified; do not write km or seconds into persisted weightKg
        const persisted = computePersistedSetFields(state.currentWeightKg, ex.unitLabel);

        const newSet: LoggedSet = {
          id: `set_${now}_${Math.random().toString(36).slice(2, 6)}`,
          queueItemId: targetQueueItemId,
          exerciseId: ex.id,
          exerciseNameZh: ex.nameZh,
          unitLabel: ex.unitLabel,
          muscleGroup: ex.muscleGroup,
          category: ex.category,
          weightKg: persisted.weightKg,
          reps: state.currentReps,
          restSec: state.currentRestConfigSec,
          coinsEarned: instantCoins,
          decayFactor,
          isPR,
          timestamp: now,
          startedAt: setStartedAt,
          completedAt: now,
          plannedRestSec: state.currentRestConfigSec,
          distanceM: persisted.distanceM,
          durationSec: persisted.durationSec,
          timingIncomplete: false,
        };

        let updatedQueue = [...state.templateQueue];
        if (targetQueueItemId) {
          // Increment completedSets ONLY for the selected queue item
          updatedQueue = state.templateQueue.map((item) =>
            item.id === targetQueueItemId
              ? { ...item, completedSets: item.completedSets + 1 }
              : item
          );
        } else {
          const newQueueId = `qitem_${now}_${Math.random().toString(36).slice(2, 6)}`;
          updatedQueue.push({
            id: newQueueId,
            exerciseId: ex.id,
            targetSets: 3,
            completedSets: 1,
            reps: state.currentReps,
            weightKg: state.currentWeightKg,
            restSeconds: state.currentRestConfigSec,
          });
        }

        // T4-D3 修正：若 activeSessionSportType 仍為 null (自由訓練未更換動作)，在記錄第一組時推論並凍結
        const sessionSportType: WorkoutSessionSportType =
          resolveSportTypeOnFirstSetLogged(
            state.activeSessionSportType,
            ex.id,
            ex.unitLabel
          );

        set({
          sessionSets: [...sessionSets, newSet],
          activeSessionSportType: sessionSportType,
          personalRecords: isPR
            ? { ...state.personalRecords, [ex.id]: state.currentWeightKg }
            : state.personalRecords,
          restSecondsLeft: state.currentRestConfigSec,
          isRestRunning: true,
          restStartedAt: now,
          currentSetStartedAt: null,
          templateQueue: updatedQueue,
        });

        if (isPR) {
          state.showToast(`🏆 NEW PR！${ex.nameZh} 突破 ${state.currentWeightKg}${ex.unitLabel}`);
        } else {
          state.showToast(
            `✅ 完成 ${ex.nameZh} ${state.currentWeightKg}${ex.unitLabel}×${state.currentReps}`
          );
        }
      },

      setActiveSessionSportType: (sportType) => {
        set({ activeSessionSportType: sportType });
      },

      finishWorkoutSession: (options?: { sportTypeOverride?: WorkoutSessionSportType }) => {
        const state = get();
        if (state.sessionSets.length === 0) {
          state.showToast('請至少完成 1 組動作再結算');
          return;
        }

        // T4-D3: Option A settlement compatibility mapping & non-earning pure calculation
        const calcResult = calculateWorkoutSessionSettlement(state.sessionSets, {
          hasWheyProtein: true,
          hasPreWorkout: state.doubleCoinUntil > Date.now(),
        });

        // Workout coin drops go through grantCoins
        let settlementCoins = 0;
        if (calcResult.totalCoins > 0) {
          const grant = state.grantCoins(calcResult.totalCoins, 'workout');
          settlementCoins = grant.granted;
        }

        const newPRs = Array.from(
          new Set(
            state.sessionSets
              .filter((s) => s.isPR)
              .map((s) => `${s.exerciseNameZh} ${s.weightKg}${s.unitLabel}`)
          )
        );

        const groupedMap = new Map<
          string,
          {
            exerciseId: string;
            exerciseNameZh: string;
            unitLabel: string;
            sets: {
              weightKg: number;
              reps: number;
              restSec: number;
              isPR: boolean;
              startedAt?: number;
              completedAt?: number;
              durationSec?: number;
              distanceM?: number;
              plannedRestSec?: number;
              restTimerElapsedSec?: number;
              startedEarly?: boolean;
              timingIncomplete?: boolean;
            }[];
          }
        >();

        state.sessionSets.forEach((s) => {
          const groupKey = s.queueItemId || s.exerciseId;
          const setPayload = {
            weightKg: s.weightKg,
            reps: s.reps,
            restSec: s.restSec,
            isPR: s.isPR,
            startedAt: s.startedAt,
            completedAt: s.completedAt,
            durationSec: s.durationSec,
            distanceM: s.distanceM,
            plannedRestSec: s.plannedRestSec,
            restTimerElapsedSec: s.restTimerElapsedSec,
            startedEarly: s.startedEarly,
            timingIncomplete: s.timingIncomplete,
          };
          const existing = groupedMap.get(groupKey);
          if (existing) {
            existing.sets.push(setPayload);
          } else {
            groupedMap.set(groupKey, {
              exerciseId: s.exerciseId,
              exerciseNameZh: s.exerciseNameZh,
              unitLabel: s.unitLabel,
              sets: [setPayload],
            });
          }
        });

        const routineTitle = state.activeTemplateName || '自由訓練課表';
        const topEx = state.sessionSets[0]?.exerciseNameZh || '綜合訓練';

        // T4-D3: 使用 session-level activeSessionSportType，避免 circuit_hiit 首組動作誤判為 strength
        const sessionSportType: WorkoutSessionSportType =
          options?.sportTypeOverride ||
          state.activeSessionSportType ||
          mapLegacyExerciseToSportType(
            state.sessionSets[0]?.exerciseId,
            state.sessionSets[0]?.unitLabel
          );

        // T4-D3: Adventure skill 僅對 strength/run/cycle/bodyweight 對應，其他新類型維持不變
        const detectedSport: AdventureSportSkillType = toAdventureSportSkillType(
          sessionSportType,
          state.todaySportType
        );

        // T4-D2 / T4-D3: 計算暫停段落、休息佔比與有效性三條件 (第 2 階段由伺服器重算，不信任客戶端)
        const timingResult = evaluateStrengthSessionTiming(state.sessionSets, {
          sportType: sessionSportType,
          activeSessionSportType: sessionSportType,
          loggingMode: 'live_focus',
        });

        // 總時長：計時完整時以第一組 startedAt 到最後一組 completedAt 扣除暫停段為準；未完整時 fallback 至 workoutElapsedSeconds
        const computedTotalDurationSec =
          !timingResult.timingIncomplete && typeof timingResult.totalDurationSec === 'number'
            ? timingResult.totalDurationSec
            : Math.max(0, state.workoutElapsedSeconds);

        const durationMin = Math.max(1, Math.round(computedTotalDurationSec / 60));

        const totalDistanceM = state.sessionSets.reduce((acc, s) => acc + (s.distanceM || 0), 0);
        const totalDurationSecFromSets = state.sessionSets.reduce(
          (acc, s) => acc + (s.durationSec || 0),
          0
        );

        // T4-D6: 判定不合理上限 (第 2 階段由伺服器重算，不信任客戶端)
        const implausibleEval = evaluateImplausibleSession(
          {
            sportType: sessionSportType,
            totalDurationSec: computedTotalDurationSec,
            durationSec: totalDurationSecFromSets > 0 ? totalDurationSecFromSets : computedTotalDurationSec,
            distanceM: totalDistanceM,
            sets: state.sessionSets,
            totalSets: state.sessionSets.length,
            timestamp: Date.now(),
          },
          {
            otherDaySessions: state.workoutHistory,
          }
        );

        const sessionNow = Date.now();
        const todayKey = getLocalDayKey(sessionNow);

        // 第 2 階段由伺服器重算，不信任客戶端
        // 先組 sessionRecord（expEarned 初始為 0，若本次判定達標發獎則寫 100）
        const sessionRecord: WorkoutSessionRecord = {
          id: `hist_${sessionNow}`,
          dateLabel: '今日 剛剛',
          daysAgo: 0,
          timestamp: sessionNow,
          routineName: routineTitle,
          durationMinutes: durationMin,
          totalVolume: calcResult.totalRawVolume,
          totalSets: state.sessionSets.length,
          coinsEarned: settlementCoins,
          expEarned: 0,
          topExerciseZh: topEx,
          exerciseLogs: Array.from(groupedMap.values()),
          sportType: sessionSportType,
          source: 'in_app',
          loggingMode: 'live_focus',
          endedUnwell: false,
          // 第 2 階段由伺服器重算，不信任客戶端
          pauseSegments: timingResult.pauseSegments,
          totalDurationSec: computedTotalDurationSec,
          restSec: timingResult.restSec ?? 0,
          restShare: timingResult.restShare,
          timingIncomplete: timingResult.timingIncomplete,
          ...(totalDistanceM > 0 ? { distanceM: totalDistanceM } : {}),
          ...(totalDurationSecFromSets > 0 ? { durationSec: totalDurationSecFromSets } : {}),
        };

        // T1-D2: 判定門檻並發放打卡獎勵（當日有效運動達標首筆）
        // 以「既有 workoutHistory + 這筆新紀錄」進行當天累積判定
        const currentState = get();
        const daySessions = [sessionRecord, ...currentState.workoutHistory];
        const validity = evaluateCheckinValidity({
          sessions: daySessions,
          dayKey: todayKey,
          now: sessionNow,
          restDayKeys: currentState.restDayKeys,
          caringDayKeys: currentState.caringDayKeys,
          unwellHalfUsedByWeek: currentState.unwellHalfUsedByWeek,
          checkinDayKeys: currentState.checkinDayKeys,
          joinDayKey: currentState.joinDayKey,
        });

        const grantRes = applyCheckinGrant({
          dayKey: todayKey,
          nowMs: sessionNow,
          validity,
          state: {
            lastCheckinDate: currentState.lastCheckinDate,
            checkinDayKeys: currentState.checkinDayKeys,
            checkinLogs: currentState.checkinLogs,
            level: currentState.level,
            exp: currentState.exp,
            joinDayKey: currentState.joinDayKey,
            coins: currentState.coins,
            coinsEarnedToday: currentState.coinsEarnedToday,
            coinsEarnedDayKey: currentState.coinsEarnedDayKey,
            doubleCoinUntil: currentState.doubleCoinUntil,
            unlockCheckinDays: currentState.unlockCheckinDays,
            unwellHalfUsedByWeek: currentState.unwellHalfUsedByWeek,
            unlockedPoseIds: currentState.unlockedPoseIds,
            unlockedOutfitIds: currentState.unlockedOutfitIds,
          },
          annotation: {
            type: sessionSportType === 'strength' ? '重訓' : undefined,
            minutes: durationMin,
            intensity: '中等',
          },
        });

        const grantedRewards = Boolean(grantRes.ok && grantRes.granted && grantRes.result);
        if (grantedRewards && grantRes.result) {
          sessionRecord.expEarned = grantRes.result.xpGained;
        }

        soundFX.playVictory();

        const patchToApply: Record<string, any> = {
          isWorkoutFocusActive: false,
          activeSessionSportType: null,
          workoutElapsedSeconds: 0,
          currentSetStartedAt: null,
          restStartedAt: null,
          isRestRunning: false,
          restSecondsLeft: 0,
          todaySportType: detectedSport,
          workoutHistory: [sessionRecord, ...currentState.workoutHistory],
          quests: currentState.quests,
          sessionSets: [],
          activeTemplateName: null,
          templateQueue: [],
          selectedQueueItemId: null,
        };

        if (grantedRewards && grantRes.patch && grantRes.result) {
          // 有發打卡獎：套用發獎 patch、顯示 CheckInResultModal (+70/+100)，關閉 VictoryModal
          Object.assign(patchToApply, grantRes.patch);
          patchToApply.checkinResult = grantRes.result;
          patchToApply.victoryModalData = null;
        } else {
          // 未發打卡獎（未達標、或今日已打卡的第二筆）：
          // Q3（經幕僚長轉達定案）：舊 12 項重訓結算若真的有發幣／XP，維持原樣顯示；金額為 0 時不要開帶著空金額的 VictoryModal
          const hasRealEarnings = settlementCoins > 0 || calcResult.totalExperience > 0;
          if (sessionSportType === 'strength' && hasRealEarnings) {
            patchToApply.victoryModalData = {
              calcResult,
              routineName: routineTitle,
              setsCount: currentState.sessionSets.length,
              bonusCoins: settlementCoins,
              newPRs,
              staminaDepletedNotice: false,
              topExerciseName: topEx,
              sportType: detectedSport,
            };
          } else {
            patchToApply.victoryModalData = null;
            currentState.showToast('已存下紀錄');
          }
          patchToApply.checkinResult = null;
        }

        set(patchToApply);

        if (grantedRewards && grantRes.result) {
          if (grantRes.result.leveledUp) {
            currentState.showToast(`🎉 升上 Lv.${grantRes.result.levelAfter}！+${grantRes.result.xpGained} XP`);
          } else {
            currentState.showToast(`✅ 今日打卡成功！+${grantRes.result.xpGained} XP`);
          }
        }
      },

      discardWorkoutSession: () => {
        soundFX.playBlip();
        set({
          isWorkoutFocusActive: false,
          activeSessionSportType: null,
          workoutElapsedSeconds: 0,
          currentSetStartedAt: null,
          restStartedAt: null,
          isRestRunning: false,
          restSecondsLeft: 0,
          sessionSets: [],
          activeTemplateName: null,
          templateQueue: [],
          selectedQueueItemId: null,
        });
        get().showToast('已退出專注模式');
      },

      updateWorkoutHistorySession: (id: string, updates: Partial<WorkoutSessionRecord>) => {
        soundFX.playBlip();
        set((state) => ({
          workoutHistory: state.workoutHistory.map((s) => (s.id === id ? { ...s, ...updates } : s)),
        }));
      },

      setWorkoutSubView: (view) => set({ workoutSubView: view }),
      setActiveSportSession: (session) => set({ activeSportSession: session }),
      saveSportSession: (input: SaveSportSessionInput) => {
        const sessionNow = Date.now();
        const todayKey = getLocalDayKey(sessionNow);
        const currentState = get();

        let dateLabel = '今日運動';
        try {
          dateLabel = new Intl.DateTimeFormat('zh-TW', {
            month: 'numeric',
            day: 'numeric',
            weekday: 'short',
          }).format(new Date(sessionNow));
        } catch (_) {}

        let routineName = '運動';
        switch (input.sportType) {
          case 'strength':
            routineName = '重訓';
            break;
          case 'run':
            routineName = '跑步';
            break;
          case 'walk':
            routineName = '快走';
            break;
          case 'swim':
            routineName = '游泳';
            break;
          case 'cycle':
            routineName = '單車';
            break;
          case 'yoga_stretch':
            routineName = '瑜珈／伸展';
            break;
          case 'ball':
            routineName = input.ballKind ? `${input.ballKind}` : '球類';
            break;
          case 'circuit_hiit':
            routineName = '循環訓練／HIIT';
            break;
          case 'custom':
            routineName = input.customName?.trim() || '自訂';
            break;
        }

        const durationMin = Math.max(1, input.durationMinutes);
        const durationSec =
          typeof input.durationSec === 'number' && input.durationSec > 0
            ? input.durationSec
            : durationMin * 60;

        // Q3 (經幕僚長轉達定案): 新運動類型結算幣與結算經驗維持 0；舊 12 項動作公式維持不變
        // 非重訓紀錄不得寫入 weightKg，不得假造 restShare，距離寫入 distanceM
        const sessionRecord: WorkoutSessionRecord = {
          id: `sport_${sessionNow}_${Math.random().toString(36).slice(2, 7)}`,
          dateLabel,
          timestamp: input.startedAt || sessionNow,
          routineName,
          durationMinutes: durationMin,
          durationSec,
          totalDurationSec: durationSec,
          ...(input.distanceM && input.distanceM > 0 ? { distanceM: input.distanceM } : {}),
          totalVolume: 0,
          totalSets: 0,
          coinsEarned: 0,
          expEarned: 0,
          topExerciseZh: routineName,
          exerciseLogs: [],
          sportType: input.sportType,
          source: input.source || 'in_app',
          loggingMode: input.loggingMode || 'live_focus',
          endedUnwell: false,
          pauseSegments: input.pauseSegments || [],
        };

        let annotationType: '重訓' | '散步' | '瑜珈' | '球類' | '自訂' | undefined = undefined;
        if (input.sportType === 'strength') annotationType = '重訓';
        else if (input.sportType === 'walk') annotationType = '散步';
        else if (input.sportType === 'yoga_stretch') annotationType = '瑜珈';
        else if (input.sportType === 'ball') annotationType = '球類';
        else if (input.sportType === 'custom') annotationType = '自訂';

        const daySessions = [sessionRecord, ...currentState.workoutHistory];
        const validity = evaluateCheckinValidity({
          sessions: daySessions,
          dayKey: todayKey,
          now: sessionNow,
          restDayKeys: currentState.restDayKeys,
          caringDayKeys: currentState.caringDayKeys,
          unwellHalfUsedByWeek: currentState.unwellHalfUsedByWeek,
          checkinDayKeys: currentState.checkinDayKeys,
          joinDayKey: currentState.joinDayKey,
        });

        const grantRes = applyCheckinGrant({
          dayKey: todayKey,
          nowMs: sessionNow,
          validity,
          state: {
            lastCheckinDate: currentState.lastCheckinDate,
            checkinDayKeys: currentState.checkinDayKeys,
            checkinLogs: currentState.checkinLogs,
            level: currentState.level,
            exp: currentState.exp,
            joinDayKey: currentState.joinDayKey,
            coins: currentState.coins,
            coinsEarnedToday: currentState.coinsEarnedToday,
            coinsEarnedDayKey: currentState.coinsEarnedDayKey,
            doubleCoinUntil: currentState.doubleCoinUntil,
            unlockCheckinDays: currentState.unlockCheckinDays,
            unwellHalfUsedByWeek: currentState.unwellHalfUsedByWeek,
            unlockedPoseIds: currentState.unlockedPoseIds,
            unlockedOutfitIds: currentState.unlockedOutfitIds,
          },
          annotation: {
            type: annotationType,
            minutes: durationMin,
            intensity: input.intensity || '中等',
          },
        });

        const grantedRewards = Boolean(grantRes.ok && grantRes.granted && grantRes.result);
        if (grantedRewards && grantRes.result) {
          sessionRecord.expEarned = grantRes.result.xpGained;
        }

        const patchToApply: Record<string, any> = {
          workoutSubView: 'picker',
          activeSportSession: null,
          todaySportType: input.sportType,
          workoutHistory: [sessionRecord, ...currentState.workoutHistory],
          quests: currentState.quests.map((q) =>
            q.id === 'q_daily_workout' ? { ...q, progress: Math.min(q.target, q.progress + 1) } : q
          ),
        };

        if (grantedRewards && grantRes.patch && grantRes.result) {
          soundFX.playVictory();
          Object.assign(patchToApply, grantRes.patch);
          patchToApply.checkinResult = grantRes.result;
          patchToApply.victoryModalData = null;
        } else {
          // Q3 (經幕僚長轉達定案): 未達標或當日第二筆：只顯示「已存紀錄」（toast 或結果條），不要開帶著空金額的 VictoryModal／STAGE CLEAR
          patchToApply.checkinResult = null;
          patchToApply.victoryModalData = null;
          currentState.showToast('已存下紀錄');
        }

        set(patchToApply);

        if (grantedRewards && grantRes.result) {
          if (grantRes.result.leveledUp) {
            currentState.showToast(`🎉 升上 Lv.${grantRes.result.levelAfter}！+${grantRes.result.xpGained} XP`);
          } else {
            currentState.showToast(`✅ 今日打卡成功！+${grantRes.result.xpGained} XP`);
          }
        }
      },
      goToSportTypePicker: () => set({ activeTab: 'workout', workoutSubView: 'picker' }),

      endSessionUnwell: (
        input: { kind: 'strength' } | ({ kind: 'sport' } & SaveSportSessionInput)
      ): UnwellStopOutcome => {
        const sessionNow = Date.now();
        const todayKey = getLocalDayKey(sessionNow);
        const currentState = get();

        // Always also mark today in caringDayKeys (reuse markSkipToday(..., 'caring', todayKey, { checkedIn }) / same rules as confirmUnwellToday). This is required even for empty.
        const caringPatch = markSkipToday(
          currentState,
          'caring',
          todayKey,
          { checkedIn: currentState.isCheckedInToday() }
        );
        const effectiveCaringDayKeys =
          caringPatch && 'caringDayKeys' in caringPatch && Array.isArray(caringPatch.caringDayKeys)
            ? caringPatch.caringDayKeys
            : currentState.caringDayKeys;

        const cleanupState = {
          isWorkoutFocusActive: false,
          activeSessionSportType: null,
          workoutElapsedSeconds: 0,
          currentSetStartedAt: null,
          restStartedAt: null,
          isRestRunning: false,
          restSecondsLeft: 0,
          sessionSets: [],
          activeTemplateName: null,
          templateQueue: [],
          selectedQueueItemId: null,
          workoutSubView: 'picker' as const,
          activeSportSession: null,
        };

        let sessionRecord: WorkoutSessionRecord | null = null;
        let summary = '';
        let detectedSport: AdventureSportSkillType = currentState.todaySportType;

        if (input.kind === 'strength') {
          const setsCount = currentState.sessionSets.length;
          const timingResult = evaluateStrengthSessionTiming(currentState.sessionSets, {
            sportType: currentState.activeSessionSportType || 'strength',
            activeSessionSportType: currentState.activeSessionSportType || 'strength',
            loggingMode: 'live_focus',
          });

          const computedTotalDurationSec =
            !timingResult.timingIncomplete && typeof timingResult.totalDurationSec === 'number'
              ? timingResult.totalDurationSec
              : Math.max(0, currentState.workoutElapsedSeconds);

          const hasRecord = shouldSaveUnwellRecord({
            sportType: 'strength',
            setsCount,
            durationSec: setsCount > 0 ? computedTotalDurationSec : 0,
          });

          if (hasRecord) {
            const calcResult = calculateWorkoutSessionSettlement(currentState.sessionSets, {
              hasWheyProtein: false,
              hasPreWorkout: false,
            });

            const groupedMap = new Map<
              string,
              {
                exerciseId: string;
                exerciseNameZh: string;
                unitLabel: string;
                sets: {
                  weightKg: number;
                  reps: number;
                  restSec: number;
                  isPR: boolean;
                  startedAt?: number;
                  completedAt?: number;
                  durationSec?: number;
                  distanceM?: number;
                  plannedRestSec?: number;
                  restTimerElapsedSec?: number;
                  startedEarly?: boolean;
                  timingIncomplete?: boolean;
                }[];
              }
            >();

            currentState.sessionSets.forEach((s) => {
              const groupKey = s.queueItemId || s.exerciseId;
              const setPayload = {
                weightKg: s.weightKg,
                reps: s.reps,
                restSec: s.restSec,
                isPR: s.isPR,
                startedAt: s.startedAt,
                completedAt: s.completedAt,
                durationSec: s.durationSec,
                distanceM: s.distanceM,
                plannedRestSec: s.plannedRestSec,
                restTimerElapsedSec: s.restTimerElapsedSec,
                startedEarly: s.startedEarly,
                timingIncomplete: s.timingIncomplete,
              };
              const existing = groupedMap.get(groupKey);
              if (existing) {
                existing.sets.push(setPayload);
              } else {
                groupedMap.set(groupKey, {
                  exerciseId: s.exerciseId,
                  exerciseNameZh: s.exerciseNameZh,
                  unitLabel: s.unitLabel,
                  sets: [setPayload],
                });
              }
            });

            const routineTitle = currentState.activeTemplateName || '自由訓練課表';
            const topEx = currentState.sessionSets[0]?.exerciseNameZh || '綜合訓練';

            const sessionSportType: WorkoutSessionSportType =
              currentState.activeSessionSportType ||
              mapLegacyExerciseToSportType(
                currentState.sessionSets[0]?.exerciseId,
                currentState.sessionSets[0]?.unitLabel
              );

            detectedSport = toAdventureSportSkillType(
              sessionSportType,
              currentState.todaySportType
            );

            const durationMin = Math.max(1, Math.round(computedTotalDurationSec / 60));
            const totalDistanceM = currentState.sessionSets.reduce((acc, s) => acc + (s.distanceM || 0), 0);
            const totalDurationSecFromSets = currentState.sessionSets.reduce(
              (acc, s) => acc + (s.durationSec || 0),
              0
            );

            sessionRecord = {
              id: `hist_${sessionNow}`,
              dateLabel: '今日 剛剛',
              daysAgo: 0,
              timestamp: sessionNow,
              routineName: routineTitle,
              durationMinutes: durationMin,
              totalVolume: calcResult.totalRawVolume,
              totalSets: currentState.sessionSets.length,
              coinsEarned: 0,
              expEarned: 0,
              topExerciseZh: topEx,
              exerciseLogs: Array.from(groupedMap.values()),
              sportType: sessionSportType,
              source: 'in_app',
              loggingMode: 'live_focus',
              endedUnwell: true,
              pauseSegments: timingResult.pauseSegments,
              totalDurationSec: computedTotalDurationSec,
              restSec: timingResult.restSec ?? 0,
              restShare: timingResult.restShare,
              timingIncomplete: timingResult.timingIncomplete,
              ...(totalDistanceM > 0 ? { distanceM: totalDistanceM } : {}),
              ...(totalDurationSecFromSets > 0 ? { durationSec: totalDurationSecFromSets } : {}),
            };

            summary = formatUnwellStopSummary({
              sportType: sessionSportType,
              routineName: routineTitle,
              topExerciseZh: topEx,
              setsCount: currentState.sessionSets.length,
              durationMinutes: durationMin,
              durationSec: computedTotalDurationSec,
            });
          }
        } else {
          // input.kind === 'sport'
          const realDurationSec =
            typeof input.durationSec === 'number' && input.durationSec > 0
              ? input.durationSec
              : (typeof input.durationMinutes === 'number' && input.durationMinutes > 0
                  ? input.durationMinutes * 60
                  : 0);
          const distanceM = typeof input.distanceM === 'number' && input.distanceM > 0 ? input.distanceM : 0;

          const hasRecord = shouldSaveUnwellRecord({
            sportType: input.sportType,
            setsCount: 0,
            durationSec: realDurationSec,
            distanceM,
          });

          if (hasRecord) {
            let dateLabel = '今日運動';
            try {
              dateLabel = new Intl.DateTimeFormat('zh-TW', {
                month: 'numeric',
                day: 'numeric',
                weekday: 'short',
              }).format(new Date(sessionNow));
            } catch (_) {}

            let routineName = '運動';
            switch (input.sportType) {
              case 'strength':
                routineName = '重訓';
                break;
              case 'run':
                routineName = '跑步';
                break;
              case 'walk':
                routineName = '快走';
                break;
              case 'swim':
                routineName = '游泳';
                break;
              case 'cycle':
                routineName = '單車';
                break;
              case 'yoga_stretch':
                routineName = '瑜珈／伸展';
                break;
              case 'ball':
                routineName = input.ballKind ? `${input.ballKind}` : '球類';
                break;
              case 'circuit_hiit':
                routineName = '循環訓練／HIIT';
                break;
              case 'custom':
                routineName = input.customName?.trim() || '自訂';
                break;
            }

            const durationMin =
              realDurationSec > 0
                ? Math.max(1, Math.round(realDurationSec / 60))
                : (input.durationMinutes || 0);

            sessionRecord = {
              id: `sport_${sessionNow}_${Math.random().toString(36).slice(2, 7)}`,
              dateLabel,
              timestamp: input.startedAt || sessionNow,
              routineName,
              durationMinutes: durationMin,
              durationSec: realDurationSec,
              totalDurationSec: realDurationSec,
              ...(distanceM > 0 ? { distanceM } : {}),
              totalVolume: 0,
              totalSets: 0,
              coinsEarned: 0,
              expEarned: 0,
              topExerciseZh: routineName,
              exerciseLogs: [],
              sportType: input.sportType,
              source: input.source || 'in_app',
              loggingMode: input.loggingMode || 'live_focus',
              endedUnwell: true,
              pauseSegments: input.pauseSegments || [],
            };

            detectedSport = toAdventureSportSkillType(
              input.sportType,
              currentState.todaySportType
            );

            summary = formatUnwellStopSummary({
              sportType: input.sportType,
              routineName,
              durationMinutes: durationMin,
              durationSec: realDurationSec,
              distanceM,
            });
          }
        }

        // Check if no record was saved (empty)
        if (!sessionRecord) {
          set({
            ...cleanupState,
            ...(caringPatch || {}),
            checkinResult: null,
            victoryModalData: null,
            unwellStopResult: { outcome: 'empty', summary: '' },
          });
          return 'empty';
        }

        // Non-empty record: evaluate validity
        const daySessions = [sessionRecord, ...currentState.workoutHistory];
        const validity = evaluateCheckinValidity({
          sessions: daySessions,
          dayKey: todayKey,
          now: sessionNow,
          restDayKeys: currentState.restDayKeys,
          caringDayKeys: effectiveCaringDayKeys,
          unwellHalfUsedByWeek: currentState.unwellHalfUsedByWeek,
          checkinDayKeys: currentState.checkinDayKeys,
          joinDayKey: currentState.joinDayKey,
        });

        const alreadyCheckedIn =
          (currentState.checkinDayKeys || []).includes(todayKey) ||
          currentState.lastCheckinDate === todayKey;

        const outcome = getUnwellStopOutcome({
          hasSavedRecord: true,
          alreadyCheckedIn,
          validity: {
            met: validity.met,
            halfRuleApplied: validity.halfRuleApplied,
          },
        });

        const patchToApply: Record<string, any> = {
          ...cleanupState,
          ...(caringPatch || {}),
          workoutHistory: [sessionRecord, ...currentState.workoutHistory],
          todaySportType: detectedSport,
          checkinResult: null,
          victoryModalData: null,
        };

        if ((outcome === 'half_counted' || outcome === 'full_checkin') && !alreadyCheckedIn) {
          let annotationType: '重訓' | '散步' | '瑜珈' | '球類' | '自訂' | undefined = undefined;
          if (sessionRecord.sportType === 'strength') annotationType = '重訓';
          else if (sessionRecord.sportType === 'walk') annotationType = '散步';
          else if (sessionRecord.sportType === 'yoga_stretch') annotationType = '瑜珈';
          else if (sessionRecord.sportType === 'ball') annotationType = '球類';
          else if (sessionRecord.sportType === 'custom') annotationType = '自訂';

          const grantRes = applyCheckinGrant({
            dayKey: todayKey,
            nowMs: sessionNow,
            validity,
            state: {
              lastCheckinDate: currentState.lastCheckinDate,
              checkinDayKeys: currentState.checkinDayKeys,
              checkinLogs: currentState.checkinLogs,
              level: currentState.level,
              exp: currentState.exp,
              joinDayKey: currentState.joinDayKey,
              coins: currentState.coins,
              coinsEarnedToday: currentState.coinsEarnedToday,
              coinsEarnedDayKey: currentState.coinsEarnedDayKey,
              doubleCoinUntil: currentState.doubleCoinUntil,
              unlockCheckinDays: currentState.unlockCheckinDays,
              unwellHalfUsedByWeek: currentState.unwellHalfUsedByWeek,
              unlockedPoseIds: currentState.unlockedPoseIds,
              unlockedOutfitIds: currentState.unlockedOutfitIds,
            },
            annotation: {
              type: annotationType,
              minutes: sessionRecord.durationMinutes,
              intensity: '中等',
            },
          });

          if (grantRes.ok && grantRes.granted && grantRes.result && grantRes.patch) {
            sessionRecord.expEarned = grantRes.result.xpGained;
            Object.assign(patchToApply, grantRes.patch);
            if (outcome === 'full_checkin') {
              patchToApply.checkinResult = {
                xpGained: grantRes.result.xpGained,
                coinsGranted: grantRes.result.coinsGranted,
                capReached: grantRes.result.capReached,
                levelBefore: grantRes.result.levelBefore,
                levelAfter: grantRes.result.levelAfter,
                expBefore: grantRes.result.expBefore,
                expAfter: grantRes.result.expAfter,
                xpToNextBefore: grantRes.result.xpToNextBefore,
                xpToNextAfter: grantRes.result.xpToNextAfter,
                leveledUp: grantRes.result.leveledUp,
                daysThisWeek: grantRes.result.daysThisWeek,
                damageMultiplier: grantRes.result.damageMultiplier,
                isRookieFloor: grantRes.result.isRookieFloor,
              };
            }
            patchToApply.unwellStopResult = {
              outcome,
              summary,
              granted: {
                coins: grantRes.result.coinsGranted,
                xp: grantRes.result.xpGained,
              },
            };
          } else {
            patchToApply.unwellStopResult = { outcome, summary };
          }
        } else {
          // saved_below: coins, exp, checkinDayKeys, unwellHalfUsedByWeek, lastCheckinDate must be unchanged
          patchToApply.unwellStopResult = { outcome, summary };
        }

        set(patchToApply);
        return outcome;
      },

      // ================= SOCIAL ACTIONS WITH ANTI-ABUSE CAPS (V2-12, V2-16) =================
      toggleFriend: (profileId) => {
        const resolved = resolveFriendProfileId(profileId) || profileId;
        const state = get();
        const isAlreadyFriend = state.friendIds.some(
          (id) => (resolveFriendProfileId(id) || id) === resolved
        );
        soundFX.playSetComplete();
        if (isAlreadyFriend) {
          get().removeFriendAction(resolved);
        } else {
          get().sendFriendRequestAction(resolved);
        }
      },

      tipPost: (postId) => {
        const state = get();
        const post = state.posts.find((p) => p.id === postId);
        if (!post) return;

        if (state.dailySocialSentTotal >= state.dailySocialMaxTotal) {
          state.showToast(`🛑 今日互助額度已滿 ${state.dailySocialMaxTotal}/${state.dailySocialMaxTotal}`);
          return;
        }
        const authorCount = state.dailySentPerAuthor[post.authorId] || 0;
        if (authorCount >= 2) {
          state.showToast(`🛑 對 ${post.authorName} 今日鼓勵已滿 2/2`);
          return;
        }
        if (state.coins < ECONOMY_CONFIG.tipSingleCoinCost) {
          state.showToast('⚠️ 金幣不足 10 🪙');
          return;
        }

        soundFX.playCoin();
        set({
          coins: state.coins - ECONOMY_CONFIG.tipSingleCoinCost,
          dailySocialSentTotal: state.dailySocialSentTotal + 1,
          dailySentPerAuthor: {
            ...state.dailySentPerAuthor,
            [post.authorId]: authorCount + 1,
          },
          posts: state.posts.map((p) => (p.id === postId ? { ...p, tipsCount: p.tipsCount + 1 } : p)),
          quests: state.quests.map((q) =>
            q.id === 'q_social_cheer' ? { ...q, progress: Math.min(q.target, q.progress + 1) } : q
          ),
        });
        state.showToast(`🪙 已打賞 ${post.authorName}`);
      },

      giftWaterPost: (postId) => {
        const state = get();
        const post = state.posts.find((p) => p.id === postId);
        if (!post) return;

        if (state.dailySocialSentTotal >= state.dailySocialMaxTotal) {
          state.showToast(`🛑 今日互助額度已滿 ${state.dailySocialMaxTotal}/${state.dailySocialMaxTotal}`);
          return;
        }
        const authorCount = state.dailySentPerAuthor[post.authorId] || 0;
        if (authorCount >= 2) {
          state.showToast(`🛑 對 ${post.authorName} 今日送禮已滿 2/2`);
          return;
        }
        if (state.coins < ECONOMY_CONFIG.giftEnergyDrinkCost) {
          state.showToast('⚠️ 金幣不足 20 🪙');
          return;
        }

        soundFX.playPetHeart();
        set({
          coins: state.coins - ECONOMY_CONFIG.giftEnergyDrinkCost,
          dailySocialSentTotal: state.dailySocialSentTotal + 1,
          dailySentPerAuthor: {
            ...state.dailySentPerAuthor,
            [post.authorId]: authorCount + 1,
          },
          posts: state.posts.map((p) =>
            p.id === postId ? { ...p, waterCount: p.waterCount + 1 } : p
          ),
          quests: state.quests.map((q) =>
            q.id === 'q_social_cheer' ? { ...q, progress: Math.min(q.target, q.progress + 1) } : q
          ),
        });
        state.showToast(`💧 已送水給 ${post.authorName}`);
      },

      publishPost: (caption, stickerText, customImageDataUrl) => {
        const state = get();
        const latestHist = state.workoutHistory[0];
        const newPost: SocialPost = {
          id: `post_${Date.now()}`,
          authorId: 'me_player',
          authorName: state.nickname,
          authorTitle: `本人 · Lv.${state.level}`,
          visibility: 'mine',
          isVerified: false,
          bodyStage: state.bodyStage,
          equipped: { ...state.equipped },
          room: { ...state.room },
          workoutSummary: latestHist
            ? `${latestHist.routineName} · ${latestHist.totalSets}組`
            : '自主訓練打卡',
          totalVolumeKg: latestHist ? latestHist.totalVolume : 3600,
          streakDays: getCheckinStreak(state.checkinDayKeys),
          caption: caption || '今日份的鋼鐵修煉完成！💪',

          stickerText,
          tipsCount: 1,
          waterCount: 1,
          createdAtLabel: '剛剛',
          customImageDataUrl,
        };

        soundFX.playVictory();
        set({
          posts: [newPost, ...state.posts],
          memeStudioOpen: false,
          activeTab: 'plaza',
          quests: state.quests.map((q) =>
            q.id === 'q_create_meme' ? { ...q, progress: Math.min(q.target, q.progress + 1) } : q
          ),
        });
        state.showToast('📸 已完成合照合成！');
      },

      completePhotoWithAvatarQuest: () => {
        const state = get();
        soundFX.playSetComplete();
        set({
          quests: state.quests.map((q) =>
            q.id === 'q_create_meme' ? { ...q, progress: Math.min(q.target, q.progress + 1) } : q
          ),
        });
      },

      bossAttack: (mode) => {
        const state = get();
        const now = Date.now();
        const res = bossAttackRule(state, { mode }, now);
        if (!res.ok) {
          if (res.reason === 'not_checked_in') {
            state.showToast('今天還沒動，動一下就能出擊');
          } else if (res.reason === 'boss_done_today') {
            state.showToast('今天已出擊，明天 00:00 再來');
          }
          return null;
        }

        const result = res.result!;
        set(res.patch!);

        const stageNum = mode === 'solo' ? state.soloStage : state.squadStage;
        const boss = ADVENTURE_BOSS_CATALOG[(stageNum - 1) % ADVENTURE_BOSS_CATALOG.length];

        if (result.defeated) {
          soundFX.playVictory();
          const bountyText = result.coinsGranted > 0 ? `（賞金 +${result.coinsGranted} 🪙）` : '';
          const defeatMsg = result.droppedLootName
            ? `🎁 擊破【${boss.nameZh}】！晉升第 ${stageNum + 1} 關${bountyText}並爆出隱藏神裝【${result.droppedLootName}】！`
            : `🎉 擊破【${boss.nameZh}】！晉升第 ${stageNum + 1} 關${bountyText}`;
          state.showToast(defeatMsg);
        } else {
          soundFX.playPRFanfare();
          state.showToast(
            result.droppedLootName
              ? `🎁 暴擊 -${result.damage} HP！從 Boss 身上打落【${result.droppedLootName}】！`
              : `⚔️ ${result.attackTypeLabel}！對【${boss.nameZh}】造成 -${result.damage} HP！`
          );
        }
        return result;
      },

      replayFloor: (mode, floor) => {
        const state = get();
        const res = replayFloorRule(state, { mode, floor });
        if (!res.ok) {
          if (res.reason === 'insufficient_stamina') {
            set({ lowStaminaSheet: { stamina: res.stamina!, required: res.required! } });
            state.showToast('⚡ 體力不足！');
          } else if (res.reason === 'invalid_floor') {
            state.showToast('⚠️ 無效的關卡樓層！');
          } else {
            state.showToast('🔒 該樓層尚未通關，無法重打！');
          }
          return null;
        }
        soundFX.playSetComplete();
        set(res.patch!);
        state.showToast(`造成 ${res.result?.cosmeticDamage} 點傷害（重打完成・無獎勵）`);
        return { ok: true, damage: res.result?.cosmeticDamage };
      },


      checkin: (annotation) => {
        const state = get();
        const now = Date.now();
        const todayKey = getLocalDayKey(now);

        if (state.isCheckedInToday(now) || (state.checkinDayKeys || []).includes(todayKey)) {
          state.showToast('今天已經打過卡了喔！');
          return null;
        }

        // 舊手動打卡判定：先以當日紀錄跑判定
        const validity = evaluateCheckinValidity({
          sessions: state.workoutHistory,
          dayKey: todayKey,
          now,
          restDayKeys: state.restDayKeys,
          caringDayKeys: state.caringDayKeys,
          unwellHalfUsedByWeek: state.unwellHalfUsedByWeek,
          checkinDayKeys: state.checkinDayKeys,
          joinDayKey: state.joinDayKey,
        });

        if (!validity.wouldGrantRewards) {
          state.showToast('先記下今天的運動，達標就會自動發獎');
          return null;
        }

        const res = applyCheckinGrant({
          dayKey: todayKey,
          nowMs: now,
          validity,
          state: {
            lastCheckinDate: state.lastCheckinDate,
            checkinDayKeys: state.checkinDayKeys,
            checkinLogs: state.checkinLogs,
            level: state.level,
            exp: state.exp,
            joinDayKey: state.joinDayKey,
            coins: state.coins,
            coinsEarnedToday: state.coinsEarnedToday,
            coinsEarnedDayKey: state.coinsEarnedDayKey,
            doubleCoinUntil: state.doubleCoinUntil,
            unlockCheckinDays: state.unlockCheckinDays,
            unwellHalfUsedByWeek: state.unwellHalfUsedByWeek,
            unlockedPoseIds: state.unlockedPoseIds,
            unlockedOutfitIds: state.unlockedOutfitIds,
          },
          annotation,
        });

        if (!res.ok || !res.granted || !res.patch || !res.result) {
          if (res.reason === 'already_checked_in') {
            state.showToast('今天已經打過卡了喔！');
          } else {
            state.showToast('先記下今天的運動，達標就會自動發獎');
          }
          return null;
        }

        soundFX.playVictory();
        set(res.patch);
        set({ checkinResult: res.result, checkinSheetOpen: false });
        if (res.result.leveledUp) {
          state.showToast(`🎉 升上 Lv.${res.result.levelAfter}！+${res.result.xpGained} XP`);
        } else {
          state.showToast(`✅ 今日打卡成功！+${res.result.xpGained} XP`);
        }
        return res.result;
      },

      getDamageInfo: (now = Date.now()) => {
        return getDamageInfoRule(get(), now);
      },

      getStreakDays: (now = Date.now()) => {
        return getCheckinStreak(get().checkinDayKeys, now);
      },

      isCheckedInToday: (now = Date.now()) => {
        return get().lastCheckinDate === getLocalDayKey(now);
      },

      markRestDayToday: () => {
        const todayKey = getLocalDayKey(Date.now());
        const patch = markSkipToday(
          get(),
          'rest',
          todayKey,
          { checkedIn: get().isCheckedInToday() }
        );
        if (patch) {
          set(patch);
          return true;
        }
        return false;
      },

      confirmUnwellToday: () => {
        const todayKey = getLocalDayKey(Date.now());
        const patch = markSkipToday(
          get(),
          'caring',
          todayKey,
          { checkedIn: get().isCheckedInToday() }
        );
        if (patch) {
          set({ ...patch, unwellSheetOpen: false });
          return true;
        }
        set({ unwellSheetOpen: false });
        return false;
      },

      isBossDoneToday: (now = Date.now()) => {
        return get().lastBossDate === getLocalDayKey(now);
      },

      getNextResetAt: (now = Date.now()) => {
        return getNextResetAt(now);
      },

      nudgeSquadMember: (memberId) => {
        const state = get();
        const target = state.squadMembers.find((m) => m.id === memberId);
        if (!target) return;
        soundFX.playSetComplete();
        set({
          squadMembers: state.squadMembers.map((m) =>
            m.id === memberId ? { ...m, nudgedCount: m.nudgedCount + 1 } : m
          ),
          quests: state.quests.map((q) =>
            q.id === 'q_social_cheer' ? { ...q, progress: Math.min(q.target, q.progress + 1) } : q
          ),
        });
        state.showToast(`🔔 哐噹！已拿 20kg 啞鈴敲了【${target.nameZh}】提醒他快去運動破盾！`);
      },

      simulateFriendWorkoutJoin: (memberId) => {
        const state = get();
        const target = state.squadMembers.find((m) => m.id === memberId);
        if (!target) return;
        const friendDmg = 580;
        const remaining = Math.max(50, state.squadBossHp - friendDmg);
        soundFX.playPRFanfare();
        set({
          squadBossHp: remaining,
          squadMembers: state.squadMembers.map((m) =>
            m.id === memberId
              ? {
                  ...m,
                  hasWorkedOutToday: true,
                  isSuspectedCheater: false,
                  workoutAuditZh: '✅ 有氧飛輪 30分鐘 · 組間心率與休息完整',
                  comboSkillAppliedZh: '🔥 已施放【燃脂魔焰】：破除高糖護盾！',
                  damageDealt: m.damageDealt + friendDmg,
                }
              : m
          ),
        });
        state.showToast(
          `⚡ 【${target.nameZh}】完成真實運動打卡！破除高糖護盾並打出 -${friendDmg} HP！`
        );
      },

      reportCheatingMember: (memberId) => {
        const state = get();
        const target = state.squadMembers.find((m) => m.id === memberId);
        if (!target) return;
        soundFX.playSetComplete();
        set({
          squadMembers: state.squadMembers.map((m) =>
            m.id === memberId
              ? {
                  ...m,
                  hasWorkedOutToday: false,
                  isSuspectedCheater: false,
                  workoutAuditZh: '🚨 作弊已被隊友抓包撤銷！需重新開啟組間休息計時運動',
                  damageDealt: 0,
                  nudgedCount: m.nudgedCount + 1,
                }
              : m
          ),
        });
        state.showToast(
          `🚨 抓包成功！已公開處刑【${target.nameZh}】的 5 秒空氣深蹲，沒收刮痧傷害並罰他重練！`
        );
      },

      setSquadName: (name) => {
        const trimmed = name.trim();
        if (!trimmed) return;
        soundFX.playSetComplete();
        set({ squadName: trimmed });
        get().showToast(`🛡️ 戰隊名稱已更新為：${trimmed}`);
      },

      recruitSquadMember: (_candidate) => {
        // 安全防護（T3-D3）：此函式已停用，不執行任何成員新增，所有入隊走 applySquadSocialAction
        get().showToast(PUBLIC_JOIN_FAILURE);
      },

      kickSquadMember: (memberId) => {
        const state = get();
        const res = applySquadMembershipAction(
          getSquadMembershipSnapshot(state),
          {
            type: 'kick',
            actorId: DEMO_PLAYER_ID,
            memberId,
          },
          Date.now()
        );
        if (!res.ok) return;
        soundFX.playBlip();
        if (res.patch) set(res.patch);
        if (res.result?.toastMessage) {
          state.showToast(res.result.toastMessage);
        }
      },

      leaveSquad: () => {
        const state = get();
        const now = Date.now();
        const newSquadId = `squad_${now}`;
        const res = applySquadMembershipAction(
          getSquadMembershipSnapshot(state),
          {
            type: 'leave',
            actorId: DEMO_PLAYER_ID,
            newSquadId,
          },
          now
        );
        if (!res.ok) return;
        soundFX.playBlip();
        if (res.patch) set(res.patch);
        if (res.result?.toastMessage) {
          state.showToast(res.result.toastMessage);
        }
      },

      transferLeadership: (toMemberId) => {
        const state = get();
        const now = Date.now();
        const res = applySquadMembershipAction(
          getSquadMembershipSnapshot(state),
          {
            type: 'transfer',
            actorId: DEMO_PLAYER_ID,
            toMemberId,
          },
          now
        );
        if (!res.ok) return;
        if (res.patch) set(res.patch);
        if (res.result?.toastMessage) {
          state.showToast(res.result.toastMessage);
        }
      },

      seedSquadMembers: () => {
        const state = get();
        const c1 = SQUAD_CANDIDATE_POOL[0];
        const c2 = SQUAD_CANDIDATE_POOL[1];
        if (!c1 || !c2) return;
        const now = Date.now();
        const newMembers = [{ ...c1 }, { ...c2 }];
        const newJoinOrder = [DEMO_PLAYER_ID, c1.id, c2.id];
        const newRecent = upsertRecentTeammates(state.recentTeammates, [c1.id, c2.id], now);
        set({
          isSquadLeader: true,
          squadMembers: newMembers,
          squadJoinOrder: newJoinOrder,
          recentTeammates: newRecent,
        });
        get().showToast('已加入假隊員');
      },

      joinFakeSquadAsMember: () => {
        const state = get();
        const fake = DEMO_FAKE_SQUADS[0];
        if (!fake) return;
        const now = Date.now();
        const fakeMemberIds = fake.members
          .map((m) => m.id)
          .filter((id) => id !== DEMO_PLAYER_ID);
        const newJoinOrder = Array.from(new Set([fake.leaderId, ...fakeMemberIds, DEMO_PLAYER_ID]));
        const newRecent = upsertRecentTeammates(
          state.recentTeammates,
          Array.from(new Set([fake.leaderId, ...fakeMemberIds])),
          now
        );
        set({
          currentSquadId: fake.id,
          isSquadLeader: false,
          squadName: fake.name,
          squadMembers: fake.members.map((m) => ({ ...m })),
          squadJoinOrder: newJoinOrder,
          recentTeammates: newRecent,
        });
        get().showToast(`已加入【${fake.name}】（身分：隊員）`);
      },

      simulateKicked: () => {
        const state = get();
        const now = Date.now();
        const res = applySquadMembershipAction(
          getSquadMembershipSnapshot(state),
          {
            type: 'kick',
            actorId: 'fake_leader',
            memberId: DEMO_PLAYER_ID,
            newSquadId: `squad_${now}`,
          },
          now
        );
        if (res.ok && res.patch) {
          set(res.patch);
          state.showToast(res.result?.toastMessage || YOU_LEFT_SQUAD_MESSAGE);
        }
      },

      claimBossRewardWeek: () => {
        const currentWeekKey = getBossRewardWeekKey(Date.now());
        set({ bossRewardClaimedWeekKey: currentWeekKey });
        get().showToast('已標記本週 Boss 獎勵已領取');
      },

      // Squad Social Actions (T3-D3)
      sendInvite: (toId, source: SquadSocialSource = 'code') => {
        const state = get();
        const id = crypto.randomUUID();
        const res = applySquadSocialAction(
          getSquadSocialSnapshot(state),
          {
            type: 'sendInvite',
            id,
            fromId: DEMO_PLAYER_ID,
            toId,
            squadId: state.currentSquadId,
            source,
          },
          Date.now()
        );
        if (!res.ok) {
          if (res.patch) set(res.patch);
          state.showToast(res.result?.publicMessage || PUBLIC_JOIN_FAILURE);
          return;
        }
        if (res.patch) set(res.patch);
        state.showToast(res.result?.toastMessage || '已送出組隊邀請');

        // 測試用，上線前移除：若對方是假角色，2.5s 後自動以 80% 同意 / 20% 拒絕回應
        if (IS_DEMO) {
          const timer = setTimeout(() => {
            pendingAutoReplyTimers.delete(id);
            const current = get().squadInvites.find((i) => i.id === id);
            if (current && current.status === 'pending') {
              const accept = Math.random() < AUTO_REPLY_ACCEPT_RATE;
              get().resolvePendingAsFake({ id, accept });
            }
          }, 2500);
          pendingAutoReplyTimers.set(id, timer);
        }
      },

      sendJoinRequest: (squadId, source = 'code') => {
        const state = get();
        const id = crypto.randomUUID();
        const res = applySquadSocialAction(
          getSquadSocialSnapshot(state),
          {
            type: 'sendJoinRequest',
            id,
            fromId: DEMO_PLAYER_ID,
            squadId,
            source,
          },
          Date.now()
        );
        if (!res.ok) {
          if (res.patch) set(res.patch);
          state.showToast(res.result?.publicMessage || PUBLIC_JOIN_FAILURE);
          return;
        }
        if (res.patch) set(res.patch);
        state.showToast(res.result?.toastMessage || '已送出入隊請求');

        // 測試用，上線前移除
        if (IS_DEMO) {
          const timer = setTimeout(() => {
            pendingAutoReplyTimers.delete(id);
            const current = get().squadInvites.find((i) => i.id === id);
            if (current && current.status === 'pending') {
              const accept = Math.random() < AUTO_REPLY_ACCEPT_RATE;
              get().resolvePendingAsFake({ id, accept });
            }
          }, 2500);
          pendingAutoReplyTimers.set(id, timer);
        }
      },

      acceptInvite: (id) => {
        const state = get();
        const timer = pendingAutoReplyTimers.get(id);
        if (timer) {
          clearTimeout(timer);
          pendingAutoReplyTimers.delete(id);
        }
        const res = applySquadSocialAction(
          getSquadSocialSnapshot(state),
          {
            type: 'acceptInvite',
            id,
            actorId: DEMO_PLAYER_ID,
          },
          Date.now()
        );
        if (!res.ok) {
          if (res.patch) set(res.patch);
          state.showToast(res.result?.publicMessage || PUBLIC_JOIN_FAILURE);
          return;
        }
        if (res.patch) set(res.patch);
        state.showToast(res.result?.toastMessage || '已加入隊伍');
      },

      acceptRequest: (id) => {
        const state = get();
        const timer = pendingAutoReplyTimers.get(id);
        if (timer) {
          clearTimeout(timer);
          pendingAutoReplyTimers.delete(id);
        }
        const res = applySquadSocialAction(
          getSquadSocialSnapshot(state),
          {
            type: 'acceptRequest',
            id,
            actorId: DEMO_PLAYER_ID,
          },
          Date.now()
        );
        if (!res.ok) {
          if (res.patch) set(res.patch);
          state.showToast(res.result?.publicMessage || PUBLIC_JOIN_FAILURE);
          return;
        }
        if (res.patch) set(res.patch);
        state.showToast(res.result?.toastMessage || '已同意入隊');
      },

      declineInvite: (id) => {
        const state = get();
        const timer = pendingAutoReplyTimers.get(id);
        if (timer) {
          clearTimeout(timer);
          pendingAutoReplyTimers.delete(id);
        }
        const res = applySquadSocialAction(
          getSquadSocialSnapshot(state),
          {
            type: 'declineInvite',
            id,
            actorId: DEMO_PLAYER_ID,
          },
          Date.now()
        );
        if (!res.ok) {
          if (res.patch) set(res.patch);
          state.showToast(res.result?.publicMessage || PUBLIC_JOIN_FAILURE);
          return;
        }
        if (res.patch) set(res.patch);
        state.showToast(res.result?.toastMessage || '已拒絕邀請');
      },

      declineRequest: (id) => {
        const state = get();
        const timer = pendingAutoReplyTimers.get(id);
        if (timer) {
          clearTimeout(timer);
          pendingAutoReplyTimers.delete(id);
        }
        const res = applySquadSocialAction(
          getSquadSocialSnapshot(state),
          {
            type: 'declineRequest',
            id,
            actorId: DEMO_PLAYER_ID,
          },
          Date.now()
        );
        if (!res.ok) {
          if (res.patch) set(res.patch);
          state.showToast(res.result?.publicMessage || PUBLIC_JOIN_FAILURE);
          return;
        }
        if (res.patch) set(res.patch);
        state.showToast(res.result?.toastMessage || '已拒絕請求');
      },

      cancelPending: (id) => {
        const state = get();
        const timer = pendingAutoReplyTimers.get(id);
        if (timer) {
          clearTimeout(timer);
          pendingAutoReplyTimers.delete(id);
        }
        const res = applySquadSocialAction(
          getSquadSocialSnapshot(state),
          {
            type: 'cancelPending',
            id,
            actorId: DEMO_PLAYER_ID,
          },
          Date.now()
        );
        if (!res.ok) {
          if (res.patch) set(res.patch);
          state.showToast(res.result?.publicMessage || PUBLIC_JOIN_FAILURE);
          return;
        }
        if (res.patch) set(res.patch);
        state.showToast(res.result?.toastMessage || '已取消');
      },

      submitInviteCode: (code) => {
        const state = get();
        const id = crypto.randomUUID();
        const res = applySquadSocialAction(
          getSquadSocialSnapshot(state),
          {
            type: 'submitInviteCode',
            id,
            actorId: DEMO_PLAYER_ID,
            code,
            source: 'code',
          },
          Date.now()
        );
        if (!res.ok) {
          if (res.patch) set(res.patch);
          state.showToast(res.result?.publicMessage || PUBLIC_JOIN_FAILURE);
          return;
        }
        if (res.patch) set(res.patch);
        if (res.result?.type === 'joined') {
          state.showToast(res.result.toastMessage || '🎉 成功加入戰隊！');
        } else {
          state.showToast(res.result?.toastMessage || '已送出入隊請求');
          // 測試用，上線前移除
          const timer = setTimeout(() => {
            pendingAutoReplyTimers.delete(id);
            const current = get().squadInvites.find((i) => i.id === id);
            if (current && current.status === 'pending') {
              const accept = Math.random() < AUTO_REPLY_ACCEPT_RATE;
              get().resolvePendingAsFake({ id, accept });
            }
          }, 2500);
          pendingAutoReplyTimers.set(id, timer);
        }
      },

      expireDue: () => {
        const state = get();
        const res = applySquadSocialAction(
          getSquadSocialSnapshot(state),
          { type: 'expireDue' },
          Date.now()
        );
        if (res.patch) set(res.patch);
      },

      setDevMinorTestAccount: (on) => {
        set(() => ({
          devMinorTestAccount: on,
          privacy: on
            ? { ...MINOR_PRIVACY }
            : {
                inviteFrom: DEFAULT_ADULT_INVITE_FROM,
                discoverableByCode: DEFAULT_ADULT_DISCOVERABLE_BY_CODE,
              },
        }));
        get().showToast(`未成年測試帳號已${on ? '開啟' : '關閉'}`);
      },

      // Friend Social Actions (T3-D9)
      searchPlayerCode: async (query: string) => {
        const state = get();
        const res = await executeSearchWithDelay({
          query,
          selfId: DEMO_PLAYER_ID,
          selfCode: state.playerCode,
          selfIsMinor: state.devMinorTestAccount,
          now: Date.now(),
          lookupLog: inMemoryCodeLookupLog,
          directory: DEMO_PLAYER_DIRECTORY,
          friendIds: state.friendIds,
          blockedIds: state.blockedIds || [],
        });
        inMemoryCodeLookupLog = res.result.nextLookupLog;
        return res.result;
      },

      sendFriendRequestAction: (toId: string) => {
        const now = Date.now();
        const current = get();
        const res = sendFriendRequest(current, { fromId: DEMO_PLAYER_ID, toId }, now);
        if (res.result === 'limit_reached') {
          get().showToast(res.error || '今天的好友申請次數用完了，明天再來');
          return { success: false, error: res.error };
        }
        if (res.result === 'already_friends') {
          get().showToast('你們已經是好友了');
          return { success: false };
        }
        if (res.result === 'already_pending') {
          get().showToast('已送出好友申請');
          return { success: false };
        }
        set(res.state);
        get().showToast('已送出好友申請');

        // IS_DEMO auto-accept simulation
        if (IS_DEMO && res.requestId) {
          const isDemoCharacter =
            DEMO_PLAYER_DIRECTORY.some((p) => p.id === toId) ||
            [
              'user_mika',
              'demo_mika',
              'user_jun',
              'demo_jun',
              'user_leo',
              'friend_leo',
              'friend_akai',
              'friend_chloe',
              'friend_alice',
            ].includes(toId);
          if (isDemoCharacter) {
            setTimeout(() => {
              get().acceptFriendRequestAction(res.requestId!);
            }, 1500);
          }
        }
        return { success: true };
      },

      cancelFriendRequestAction: (toId: string, requestId?: string) => {
        const current = get();
        const res = cancelFriendRequest(
          current,
          { fromId: DEMO_PLAYER_ID, toId, requestId },
          Date.now()
        );
        if (res.result === 'cancelled') {
          set(res.state);
          get().showToast('已取消好友申請');
        }
      },

      acceptFriendRequestAction: (requestId: string) => {
        const current = get();
        const res = acceptFriendRequest(current, { requestId }, Date.now());
        if (res.result === 'accepted') {
          set(res.state);
          soundFX.playSetComplete();
          const req = current.friendRequests.find((r) => r.id === requestId);
          const otherId = req
            ? req.fromId === DEMO_PLAYER_ID
              ? req.toId
              : req.fromId
            : '隊友';
          const prof = getFriendProfile(otherId);
          get().showToast(`🤝 你和 ${prof?.nameZh || otherId} 已成為好友！`);
        }
      },

      skipFriendRequestAction: (requestId: string) => {
        const current = get();
        const res = skipFriendRequest(current, { requestId }, Date.now());
        if (res.result === 'skipped') {
          set(res.state);
          get().showToast('已略過好友申請');
        }
      },

      removeFriendAction: (profileId: string) => {
        const current = get();
        const target = getFriendProfile(profileId);
        const res = removeFriend(current, { profileId }, Date.now());
        set(res.state);
        get().showToast(`已移除好友 ${target?.nameZh || profileId}`);
      },

      regeneratePlayerCodeAction: () => {
        const now = Date.now();
        const current = get();
        if (!canRegeneratePlayerCode(current.playerCodeGeneratedAt, now)) {
          return false;
        }
        const updated = regeneratePlayerCode(
          {
            playerCode: current.playerCode,
            playerCodeGeneratedAt: current.playerCodeGeneratedAt,
          } as Record<string, unknown>,
          now
        );
        set({
          playerCode: updated.playerCode as string,
          playerCodeGeneratedAt: updated.playerCodeGeneratedAt as number,
        });
        get().showToast('已換成新代碼');
        return true;
      },

      seedIncomingFriendRequest: () => {
        const now = Date.now();
        const reqId = `freq_seed_${now}`;
        const newReq: FriendRequestItem = {
          id: reqId,
          fromId: 'user_mika',
          toId: DEMO_PLAYER_ID,
          status: 'pending',
          createdAt: now,
        };
        const newNotif: NotificationItem = {
          id: `notif_seed_${now}`,
          type: 'friend_request',
          actorId: 'user_mika',
          createdAt: now,
          expiresAt: now + FRIEND_REQUEST_TTL_MS,
          status: 'pending',
          refId: reqId,
        };
        set((s) => ({
          friendRequests: [...s.friendRequests, newReq],
          notifications: pruneNotifications([...s.notifications, newNotif], now),
        }));
        get().showToast('已塞入 Mika 的好友申請');
      },

      seedRecentTeammates: () => {
        const now = Date.now();
        const sampleTeammates: RecentTeammateItem[] = [
          { id: 'user_jun', lastTogetherAt: now - 2 * 24 * 60 * 60 * 1000 },
          { id: 'user_mika', lastTogetherAt: now - 4 * 24 * 60 * 60 * 1000 },
          { id: 'user_leo', lastTogetherAt: now - 8 * 24 * 60 * 60 * 1000 },
        ];
        set({ recentTeammates: sampleTeammates });
        get().showToast('已塞入最近隊友測試資料');
      },

      // Privacy & Safety Actions (T3-D10)
      blockPlayerAction: (targetId: string) => {
        const s = get();
        const res = blockPlayer(s, { targetId }, Date.now());
        set({
          blockedIds: res.state.blockedIds,
          friendIds: res.state.friendIds,
          recentTeammates: res.state.recentTeammates,
          squadInvites: res.state.squadInvites,
          friendRequests: res.state.friendRequests,
          notifications: res.state.notifications,
        });
        get().showToast('已封鎖此玩家');
      },

      unblockPlayerAction: (targetId: string) => {
        const s = get();
        const res = unblockPlayer(s, { targetId }, Date.now());
        set({
          blockedIds: res.state.blockedIds,
        });
        get().showToast('已解除封鎖');
      },

      reportPlayerAction: ({ targetId, reason, details, alsoBlock = true }) => {
        const s = get();
        const res = reportPlayer(s, { targetId, reason, details, alsoBlock }, Date.now());
        set({
          reportLog: res.state.reportLog,
          blockedIds: res.state.blockedIds,
          friendIds: res.state.friendIds,
          recentTeammates: res.state.recentTeammates,
          squadInvites: res.state.squadInvites,
          friendRequests: res.state.friendRequests,
          notifications: res.state.notifications,
        });
      },

      updatePrivacyAction: (patch: Partial<PlayerPrivacySettings>) => {
        const s = get();
        if (s.devMinorTestAccount) return;
        const res = updatePrivacySettings(s, patch, { isMinor: false });
        set({ privacy: res.state.privacy });
      },

      // 測試用，上線前移除
      simulateIncomingJoinRequest: (params) => {
        const state = get();
        let fromId = params?.fromId;
        if (!fromId) {
          const cand = SQUAD_CANDIDATE_POOL.find(
            (c) =>
              !state.squadMembers.some((m) => m.id === c.id) &&
              !state.squadInvites.some(
                (i) => i.status === 'pending' && (i.fromId === c.id || i.toId === c.id)
              )
          );
          fromId = cand ? cand.id : (SQUAD_CANDIDATE_POOL[0]?.id || 'friend_akai');
        }
        const res = applySquadSocialAction(
          getSquadSocialSnapshot(state),
          {
            type: 'sendJoinRequest',
            id: crypto.randomUUID(),
            fromId,
            squadId: state.currentSquadId,
            source: params?.source || 'code',
          },
          Date.now()
        );
        if (!res.ok) {
          if (res.patch) set(res.patch);
          state.showToast(res.result?.publicMessage || PUBLIC_JOIN_FAILURE);
          return;
        }
        if (res.patch) set(res.patch);
        const cand = SQUAD_CANDIDATE_POOL.find((c) => c.id === fromId);
        state.showToast(`📩 收到【${cand?.nameZh || fromId}】的入隊請求！`);
      },

      // 測試用，上線前移除
      simulateIncomingInvite: (params) => {
        const state = get();
        if (!DEMO_FAKE_SQUADS || DEMO_FAKE_SQUADS.length === 0) return;
        const squadId = params?.fromSquadId || DEMO_FAKE_SQUADS[0].id;
        const fakeSquad =
          DEMO_FAKE_SQUADS.find((s) => s.id === squadId) || DEMO_FAKE_SQUADS[0];
        if (!fakeSquad) return;
        const res = applySquadSocialAction(
          getSquadSocialSnapshot(state),
          {
            type: 'sendInvite',
            id: crypto.randomUUID(),
            fromId: fakeSquad.leaderId,
            toId: DEMO_PLAYER_ID,
            squadId: fakeSquad.id,
            source: params?.source || 'friend',
          },
          Date.now()
        );
        if (!res.ok) {
          if (res.patch) set(res.patch);
          state.showToast(res.result?.publicMessage || PUBLIC_JOIN_FAILURE);
          return;
        }
        if (res.patch) set(res.patch);
        state.showToast(`📩 收到來自【${fakeSquad.name}】的組隊邀請！`);
      },

      // 測試用，上線前移除
      resolvePendingAsFake: ({ id, accept }) => {
        if (!IS_DEMO) return;
        const state = get();
        const item = state.squadInvites.find((i) => i.id === id);
        if (!item || item.status !== 'pending') return;
        const timer = pendingAutoReplyTimers.get(id);
        if (timer) {
          clearTimeout(timer);
          pendingAutoReplyTimers.delete(id);
        }

        let res: SquadSocialResult;
        if (item.kind === 'invite') {
          if (accept) {
            res = applySquadSocialAction(
              getSquadSocialSnapshot(state),
              { type: 'acceptInvite', id, actorId: item.toId },
              Date.now()
            );
          } else {
            res = applySquadSocialAction(
              getSquadSocialSnapshot(state),
              { type: 'declineInvite', id, actorId: item.toId },
              Date.now()
            );
          }
        } else {
          if (accept) {
            res = applySquadSocialAction(
              getSquadSocialSnapshot(state),
              { type: 'acceptRequest', id, actorId: item.toId },
              Date.now()
            );
          } else {
            res = applySquadSocialAction(
              getSquadSocialSnapshot(state),
              { type: 'declineRequest', id, actorId: item.toId },
              Date.now()
            );
          }
        }

        if (!res.ok) {
          if (res.patch) set(res.patch);
          state.showToast(res.result?.publicMessage || PUBLIC_JOIN_FAILURE);
          return;
        }

        const now = Date.now();
        const resultNotif: NotificationItem = {
          id: `notif_res_${now}_${Math.random().toString(36).slice(2, 8)}`,
          type: accept ? 'result_success' : 'result_failure',
          actorId: item.toId,
          squadName: item.squadName || state.squadName,
          createdAt: now,
          status: 'info',
          refId: item.id,
        };

        const currentNotifs = res.patch?.notifications ?? state.notifications ?? [];
        const nextNotifs = pruneNotifications([...currentNotifs, resultNotif], now);

        set({
          ...(res.patch || {}),
          notifications: nextNotifs,
        });

        if (accept) {
          state.showToast(res.result?.toastMessage || '🎉 對方已同意！');
        } else {
          state.showToast(PUBLIC_JOIN_FAILURE);
        }
      },

      refreshSquadMemberAvatar: (memberId) => {
        const state = get();
        const m = state.squadMembers.find((item) => item.id === memberId);
        if (!m) return false;
        // Exact ID match or resolved profile ID match (supports legacy save IDs)
        const resolvedId = resolveFriendProfileId(m.id) || m.id;
        const candidate = SQUAD_CANDIDATE_POOL.find((c) => c.id === m.id || c.id === resolvedId);
        const profile = getFriendProfile(m.id);
        const matched = candidate || profile;
        if (matched?.bodyStage && matched?.equipped) {
          const cache: SquadMemberAvatarCache = {
            bodyStage: matched.bodyStage,
            equipped: { ...matched.equipped },
            updatedAt: Date.now(),
          };
          const updated = state.squadMembers.map((item) => {
            if (item.id !== memberId) return item;
            return {
              ...item,
              avatarCache: cache,
            };
          });
          set({ squadMembers: updated });
          return true;
        }
        return false;
      },

      setTodaySportType: (sport) => {
        soundFX.playBlip();
        set({ todaySportType: sport });
      },

      updateBiometrics: (partial) => {
        set((state) => ({
          biometrics: { ...state.biometrics, ...partial },
        }));
      },

      setDevRoomPoseOverride: (pose) => {
        soundFX.playBlip();
        set({ devRoomPoseOverride: pose });
        const labelMap: Record<RoomPoseOverride, string> = {
          AUTO: '🤖 AI 自主行動',
          IDLE: '站姿',
          SQUAT: '深蹲',
          CURL: '彎舉',
          WALK: '散步',
        };
        get().showToast(
          pose === 'AUTO'
            ? '🤖 已恢復角色 AI 自主巡邏與動作'
            : `🔧 外掛已鎖定特定姿勢：【${labelMap[pose]}】`
        );
      },

      setDevCheckinToday: (checkedIn) => {
        const today = getLocalDayKey();
        const existing = get().checkinDayKeys || [];
        if (checkedIn) {
          set({
            lastCheckinDate: today,
            checkinDayKeys: existing.includes(today) ? existing : [...existing, today],
          });
          get().showToast('⚡ 外掛：已設為今天已打卡');
        } else {
          set({
            lastCheckinDate: null,
            checkinDayKeys: existing.filter((k) => k !== today),
          });
          get().showToast('⚡ 外掛：已設為尚未打卡');
        }
      },

      setDevResetBoss: () => {
        set({ lastBossDate: null });
        get().showToast('🔄 外掛：已重置今日 Boss 出擊次數');
      },

      setDevBossHpToLow: () => {
        soundFX.playBlip();
        const today = getLocalDayKey();
        const existing = get().checkinDayKeys || [];
        set({
          squadBossHp: 10,
          soloBossHp: 10,
          lastCheckinDate: today,
          lastBossDate: null,
          checkinDayKeys: existing.includes(today) ? existing : [...existing, today],
        });
        get().showToast('⚡ 外掛已將 Boss 血量設為 10 HP！現在揮拳即可觸發「最後一擊」戰報分享畫面！');
      },

      setDevForceNextLootDrop: () => {
        soundFX.playBlip();
        const today = getLocalDayKey();
        const existing = get().checkinDayKeys || [];
        set({
          devForceNextLootDrop: true,
          lastCheckinDate: today,
          lastBossDate: null,
          checkinDayKeys: existing.includes(today) ? existing : [...existing, today],
        });
        get().showToast('🎁 外掛已開啟：下一拳 100% 必噴隱藏稀有神裝！快揮拳體驗「噴裝分享畫面」！');
      },

      addDemoCoins: (amount) => {
        soundFX.playCoin();
        set((s) => ({ coins: s.coins + amount }));
        get().showToast(`🪙 金幣 +${amount}`);
      },

      refillStaminaFull: () => {
        soundFX.playSetComplete();
        set({ stamina: STAMINA_MAX, dailySocialSentTotal: 0, dailySentPerAuthor: {} });
        get().showToast(`⚡ 體力已補滿 ${STAMINA_MAX}/${STAMINA_MAX}`);
      },

      loadDemoSeedData: () => {
        set((state) => applyDemoSeedData(state));
        get().showToast('已載入示範資料');
      },

      resetDemoState: () => {
        localStorage.removeItem('fitmon-mvp-storage-v6');
        window.location.reload();
      },

      // Onboarding Actions (T6)
      completeOnboarding: (now) => {
        const patch = completeOnboardingLogic(now);
        set({ ...patch, onboardingResumeToSettings: false });
      },

      replayOnboarding: () => {
        set({ onboardingCompletedAt: null, onboardingResumeToSettings: true });
      },

      markWorkoutHintSeen: (now) => {
        const patch = dismissWorkoutHintLogic(now);
        set(patch);
      },

      markSortieHintSeen: (now) => {
        const patch = dismissSortieHintLogic(now);
        set({ ...patch, onboardingSortieHintArmed: false });
      },

      setOnboardingSortieHintArmed: (armed) => {
        set({ onboardingSortieHintArmed: armed });
      },
    }),
    {
      name: 'fitmon-mvp-storage-v6',
      version: 4,
      migrate: (persistedState: unknown, version: number) =>
        migratePersistedState(persistedState, version, Date.now()) as unknown as GameState,
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        ensureV3Defaults(state as unknown as Record<string, unknown>, Date.now());
        ensureV4Defaults(state as unknown as Record<string, unknown>, Date.now());
        if (state.lastCheckinDate === undefined) state.lastCheckinDate = null;
        if (state.lastBossDate === undefined) state.lastBossDate = null;
        if (!Array.isArray(state.checkinDayKeys)) state.checkinDayKeys = [];
        if (!state.joinDayKey) state.joinDayKey = '1970-01-01';
        if (state.disclaimerAcceptedAt === undefined) state.disclaimerAcceptedAt = null;
        if (typeof state.coinsEarnedToday !== 'number') state.coinsEarnedToday = 0;
        if (state.coinsEarnedDayKey === undefined) state.coinsEarnedDayKey = null;
        if (state.chestClaimedWeekKey === undefined) state.chestClaimedWeekKey = null;
        if (typeof state.doubleCoinUntil !== 'number') state.doubleCoinUntil = 0;
        if (!Array.isArray(state.checkinLogs)) state.checkinLogs = [];
        if (!Array.isArray(state.ownedCosmeticBuyoutIds)) state.ownedCosmeticBuyoutIds = [];
        if (typeof state.stamina !== 'number') state.stamina = STAMINA_MAX;
        else state.stamina = Math.min(STAMINA_MAX, Math.max(0, state.stamina));
        if (Array.isArray(state.quests)) {
          state.quests = state.quests.map((q) =>
            q.id === 'q_interact_pet' ? { ...q, rewardCoins: ROOM_INTERACT_COINS } : q
          );
        }
        if (!Array.isArray(state.restDayKeys)) state.restDayKeys = [];
        if (!Array.isArray(state.caringDayKeys)) state.caringDayKeys = [];
        if (!state.unwellHalfUsedByWeek || typeof state.unwellHalfUsedByWeek !== 'object') {
          state.unwellHalfUsedByWeek = {};
        }
        if (state.selfCheckCompletedAt === undefined) state.selfCheckCompletedAt = null;
        if (state.selfCheckAnyYes === undefined) state.selfCheckAnyYes = null;
        if (state.unwellNudgeShownWeek === undefined) state.unwellNudgeShownWeek = null;
        if (state.onboardingCompletedAt === undefined) state.onboardingCompletedAt = null;
        if (state.onboardingWorkoutHintSeenAt === undefined) state.onboardingWorkoutHintSeenAt = null;
        if (state.onboardingSortieHintSeenAt === undefined) state.onboardingSortieHintSeenAt = null;
        state.onboardingResumeToSettings = false;
        state.onboardingSortieHintArmed = false;
      },
      partialize: (state) => ({
        locale: state.locale,
        themeMode: state.themeMode,
        nickname: state.nickname,
        bodyStage: state.bodyStage,
        level: state.level,
        exp: state.exp,
        coins: state.coins,
        stamina: state.stamina,
        streakDays: state.streakDays,
        doubleCoinUntil: state.doubleCoinUntil,
        lastCheckinDate: state.lastCheckinDate,
        lastBossDate: state.lastBossDate,
        checkinDayKeys: state.checkinDayKeys,
        joinDayKey: state.joinDayKey,
        disclaimerAcceptedAt: state.disclaimerAcceptedAt,
        coinsEarnedToday: state.coinsEarnedToday,
        coinsEarnedDayKey: state.coinsEarnedDayKey,
        chestClaimedWeekKey: state.chestClaimedWeekKey,
        checkinLogs: state.checkinLogs,
        ownedCosmeticBuyoutIds: state.ownedCosmeticBuyoutIds,
        equipped: state.equipped,
        room: state.room,
        ownedItemIds: state.ownedItemIds,
        consumables: state.consumables,
        quests: state.quests,
        answeredQuizIds: state.answeredQuizIds,
        savedRoutines: state.savedRoutines,
        personalRecords: state.personalRecords,
        workoutHistory: state.workoutHistory,
        biometrics: state.biometrics,
        posts: state.posts,
        friendIds: state.friendIds,
        dailySocialSentTotal: state.dailySocialSentTotal,
        dailySentPerAuthor: state.dailySentPerAuthor,
        soloStage: state.soloStage,
        soloBossHp: state.soloBossHp,
        squadStage: state.squadStage,
        squadBossHp: state.squadBossHp,
        squadName: state.squadName,
        squadMembers: state.squadMembers,
        squadInvites: state.squadInvites,
        currentSquadId: state.currentSquadId,
        isSquadLeader: state.isSquadLeader,
        devMinorTestAccount: state.devMinorTestAccount,
        personalMaxStage: state.personalMaxStage,
        squadMaxStage: state.squadMaxStage,
        personalMaxDamage: state.personalMaxDamage,
        totalBossesDefeated: state.totalBossesDefeated,
        totalFinalBlows: state.totalFinalBlows,
        totalStrikesCount: state.totalStrikesCount,
        totalDamageDealt: state.totalDamageDealt,
        todaySportType: state.todaySportType,
        activeTeamComboBuff: state.activeTeamComboBuff,
        collectedBossLoots: state.collectedBossLoots,
        playerCode: state.playerCode,
        playerCodeGeneratedAt: state.playerCodeGeneratedAt,
        friendRequests: state.friendRequests,
        recentTeammates: state.recentTeammates,
        notifications: state.notifications,
        inviteSendLog: state.inviteSendLog,
        privacy: state.privacy,
        blockedIds: state.blockedIds,
        reportLog: state.reportLog,
        squadJoinOrder: state.squadJoinOrder,
        bossRewardClaimedWeekKey: state.bossRewardClaimedWeekKey,
        unlockCheckinDays: state.unlockCheckinDays,
        unlockedPoseIds: state.unlockedPoseIds,
        unlockedOutfitIds: state.unlockedOutfitIds,
        restDayKeys: state.restDayKeys,
        caringDayKeys: state.caringDayKeys,
        unwellHalfUsedByWeek: state.unwellHalfUsedByWeek,
        selfCheckCompletedAt: state.selfCheckCompletedAt,
        selfCheckAnyYes: state.selfCheckAnyYes,
        unwellNudgeShownWeek: state.unwellNudgeShownWeek,
        onboardingCompletedAt: state.onboardingCompletedAt,
        onboardingWorkoutHintSeenAt: state.onboardingWorkoutHintSeenAt,
        onboardingSortieHintSeenAt: state.onboardingSortieHintSeenAt,
      }),
    }
  )
);

/**
 * Pure store selector to derive streakDays from checkinDayKeys:
 * consecutive local days ending today or yesterday.
 * Kept streakDays in state only as a legacy persisted field.
 */
export const selectStreakDays = (state: GameState): number =>
  getCheckinStreak(state.checkinDayKeys);
export const selectCheckinStreak = selectStreakDays;

// 測試用，上線前移除：提供 Playwright / 自動化測試直接注入通知
if (typeof window !== 'undefined' && (import.meta.env.DEV || IS_DEMO)) {
  (window as unknown as { __FITMON_SEED_NOTIFICATIONS__?: (items: NotificationItem[]) => void }).__FITMON_SEED_NOTIFICATIONS__ = (
    items: NotificationItem[]
  ) => {
    useGameStore.setState({ notifications: items });
  };
}

