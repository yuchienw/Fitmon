/**
 * FitMon Pure Economy Rules & Calculations (Future RPC Simulation)
 *
 * All state modifications related to T1 check-in, boss attack, replays, coins, and stamina
 * are implemented as pure functions taking (state snapshot, intent, now) and returning
 * { ok, reason?, patch?, result? }.
 * The UI and store actions must not compute XP/damage/coins themselves.
 */

import {
  CHECKIN_XP,
  CHECKIN_COINS,
  ROOM_INTERACT_COINS,
  QUIZ_COINS,
  xpToNext,
  DAMAGE_MULTIPLIER_BY_DAYS,
  ROOKIE_FIRST_WEEK_FLOOR,
  STAMINA_MAX,
  REPLAY_STAMINA_COST,
  BCAA_COIN_PRICE,
  BCAA_STAMINA_RESTORE,
  DAILY_COIN_CAP,
  WEEKLY_CHEST_COINS,
  WEEKLY_CHEST_DAYS_REQUIRED,
  WEEKLY_CHEST_REWARD,
  BOSS_CLEAR_BOUNTY_BY_STAGE,
  getBossClearBounty,
  DOUBLE_COIN_MULTIPLIER,
  DOUBLE_COIN_DURATION_MS,
  DOUBLE_COIN_COUPON_COIN_PRICE,
  GACHA_TICKET_COIN_PRICE,
  MAX_SINGLE_GRANT,
} from '../config/economy.ts';
import {
  getLocalDayKey,
  getWeekKey,
  getWeekDayKeys,
  getNextResetAt,
  getCheckinStreak,
} from './day.ts';
export { getCheckinStreak } from './day.ts';

/**
 * FitMon Weekly Squad Boss Reward & Scaled Squad HP Helpers (T3-D4 YuChien 11/14 12:09)
 */
export function getBossRewardWeekKey(now: Date | number = Date.now()): string {
  return getWeekKey(getLocalDayKey(now));
}

export function hasClaimedSquadBossRewardThisWeek(
  claimedWeekKey: string | null | undefined,
  now: Date | number = Date.now()
): boolean {
  if (!claimedWeekKey) return false;
  return claimedWeekKey === getBossRewardWeekKey(now);
}

export function getSquadBossMaxHp(stage: number): number {
  const boss = ADVENTURE_BOSS_CATALOG[(stage - 1) % ADVENTURE_BOSS_CATALOG.length];
  return Math.round(boss.maxHp * 1.8 * (1 + (stage - 1) * 0.25));
}

import {
  ADVENTURE_BOSS_CATALOG,
  AVATAR_ITEMS,
  CONSUMABLE_ITEMS,
  type EquipSlot,
} from '../config/catalogConfig.ts';

// ================= TYPES =================

export type CheckinActivityType = '重訓' | '散步' | '瑜珈' | '球類' | '自訂';
export type CheckinIntensity = '輕鬆' | '中等' | '喘喘';

export interface CheckinAnnotation {
  type?: CheckinActivityType;
  customText?: string;
  minutes?: number;
  intensity?: CheckinIntensity;
}

export interface CheckinLogEntry {
  dayKey: string;
  timestamp: number;
  annotation?: CheckinAnnotation;
}

export interface CheckinResultData {
  xpGained: number;
  levelBefore: number;
  levelAfter: number;
  expBefore: number;
  expAfter: number;
  xpToNextBefore: number;
  xpToNextAfter: number;
  leveledUp: boolean;
  daysThisWeek: number;
  damageMultiplier: number;
  isRookieFloor: boolean;
  coinsGranted: number;
  capReached: boolean;
}

export interface CheckinStateSnapshot {
  lastCheckinDate: string | null;
  checkinDayKeys: string[];
  level: number;
  exp: number;
  joinDayKey: string;
  checkinLogs?: CheckinLogEntry[];
  coins: number;
  coinsEarnedToday: number;
  coinsEarnedDayKey: string | null;
  doubleCoinUntil: number;
}

export interface CheckinRuleResult {
  ok: boolean;
  reason?: 'already_checked_in';
  patch?: {
    lastCheckinDate: string;
    checkinDayKeys: string[];
    level: number;
    exp: number;
    checkinLogs: CheckinLogEntry[];
    coins: number;
    coinsEarnedToday: number;
    coinsEarnedDayKey: string;
  };
  result?: CheckinResultData;
}

export interface DamageInfoResult {
  daysThisWeek: number;
  damageMultiplier: number;
  multiplierTier: '1' | '2' | '3+';
  isRookieFloor: boolean;
}

export const COIN_SOURCE_WHITELIST = [
  'checkin',
  'room',
  'quest',
  'quiz',
  'boss',
  'achievement',
  'chest',
  'workout',
] as const;

export type CoinSource = typeof COIN_SOURCE_WHITELIST[number];

export interface GrantCoinsResult {
  granted: number;
  capReached: boolean;
}

export interface GrantCoinsStateSnapshot {
  coins: number;
  coinsEarnedToday: number;
  coinsEarnedDayKey: string | null;
  doubleCoinUntil: number;
}

export interface GrantCoinsRuleResult {
  ok: boolean;
  patch: {
    coins: number;
    coinsEarnedToday: number;
    coinsEarnedDayKey: string;
  };
  result: GrantCoinsResult;
}

export interface GrantUncappedCoinsStateSnapshot {
  coins: number;
}

export interface GrantUncappedCoinsRuleResult {
  ok: boolean;
  patch: {
    coins: number;
  };
  result: {
    granted: number;
    capReached: false;
  };
}

export interface BossAttackResult {
  damage: number;
  isCrit: boolean;
  defeated: boolean;
  attackTypeLabel: string;
  droppedLootName?: string;
  damageMultiplier: number;
  coinsGranted: number;
  capReached: boolean;
  nextResetAt: number;
}

export interface BossAttackStateSnapshot {
  lastCheckinDate: string | null;
  lastBossDate: string | null;
  checkinDayKeys: string[];
  joinDayKey: string;
  soloStage: number;
  soloBossHp: number;
  squadStage: number;
  squadBossHp: number;
  equipped: Record<EquipSlot, string>;
  quests: { progress: number; target: number }[];
  streakDays: number;
  todaySportType: 'strength' | 'cardio' | 'bodyweight';
  activeTeamComboBuff: 'none' | 'armor_break' | 'burn_mark' | 'crit_aura';
  squadMembers: { hasWorkedOutToday: boolean; isSuspectedCheater?: boolean }[];
  collectedBossLoots: string[];
  devForceNextLootDrop: boolean;
  personalMaxStage: number;
  squadMaxStage: number;
  personalMaxDamage: number;
  totalBossesDefeated: number;
  totalFinalBlows: number;
  totalStrikesCount: number;
  totalDamageDealt: number;
  coins: number;
  coinsEarnedToday: number;
  coinsEarnedDayKey: string | null;
  doubleCoinUntil: number;
  bossRewardClaimedWeekKey?: string | null;
}

export type BossAttackPatch = {
  lastBossDate: string;
  personalMaxDamage: number;
  totalStrikesCount: number;
  totalDamageDealt: number;
  activeTeamComboBuff: 'none' | 'armor_break' | 'burn_mark' | 'crit_aura';
  collectedBossLoots: string[];
  devForceNextLootDrop: boolean;
  coins: number;
  coinsEarnedToday?: number;
  coinsEarnedDayKey?: string;
  soloStage?: number;
  soloBossHp?: number;
  personalMaxStage?: number;
  totalBossesDefeated?: number;
  totalFinalBlows?: number;
  squadStage?: number;
  squadBossHp?: number;
  squadMaxStage?: number;
  bossRewardClaimedWeekKey?: string | null;
};

export interface BossAttackRuleResult {
  ok: boolean;
  reason?: 'not_checked_in' | 'boss_done_today';
  patch?: BossAttackPatch;
  result?: BossAttackResult;
}

export interface ReplayFloorStateSnapshot {
  stamina: number;
  soloStage: number;
  squadStage: number;
}

export interface ReplayFloorRuleResult {
  ok: boolean;
  reason?: 'not_cleared' | 'insufficient_stamina' | 'invalid_floor';
  stamina?: number;
  required?: number;
  patch?: {
    stamina: number;
  };
  result?: {
    cosmeticDamage: number;
  };
}

export interface PreviewCappedRewardStateSnapshot {
  coinsEarnedToday: number;
  coinsEarnedDayKey: string | null;
  doubleCoinUntil: number;
}


// ================= FUNCTIONS =================

/**
 * 0. calculateLevelProgression
 * Pure helper for XP gain & level-up loop. Reusable across checkin and checkinGrant.
 */
export function calculateLevelProgression(
  levelBefore: number,
  expBefore: number,
  xpGained: number
): {
  levelAfter: number;
  expAfter: number;
  xpToNextBefore: number;
  xpToNextAfter: number;
  leveledUp: boolean;
} {
  const xpToNextBefore = xpToNext(levelBefore);
  let currentLevel = levelBefore;
  let currentExp = expBefore + xpGained;

  while (currentExp >= xpToNext(currentLevel)) {
    currentExp -= xpToNext(currentLevel);
    currentLevel += 1;
  }

  const levelAfter = currentLevel;
  const expAfter = currentExp;
  const xpToNextAfter = xpToNext(levelAfter);
  const leveledUp = levelAfter > levelBefore;

  return {
    levelAfter,
    expAfter,
    xpToNextBefore,
    xpToNextAfter,
    leveledUp,
  };
}

/**
 * Collect day keys that are backfill-only based on checkinLogs.
 * A day is backfill-only if some checkinLog has getLocalDayKey(timestamp) !== dayKey
 * AND there is no log for that dayKey with timestamp on the same local day.
 * If checkinLogs is missing or empty (old saves), returns empty Set (days still count).
 */
export function collectBackfillOnlyDayKeys(
  checkinLogs?: CheckinLogEntry[]
): Set<string> {
  const backfilledDayKeys = new Set<string>();
  if (checkinLogs && Array.isArray(checkinLogs)) {
    const immediateDays = new Set<string>();
    const mismatchedDays = new Set<string>();
    for (const log of checkinLogs) {
      if (!log || !log.dayKey || typeof log.timestamp !== 'number') continue;
      const logLocalDay = getLocalDayKey(log.timestamp);
      if (logLocalDay === log.dayKey) {
        immediateDays.add(log.dayKey);
      } else {
        mismatchedDays.add(log.dayKey);
      }
    }
    for (const day of mismatchedDays) {
      if (!immediateDays.has(day)) {
        backfilledDayKeys.add(day);
      }
    }
  }
  return backfilledDayKeys;
}

/**
 * 2. getDamageInfo
 * Computes weekly damage multiplier and whether rookie floor applies.
 * Backfilled days in this week never count toward weekly days or multiplier (YuChien 11/28 Q4).
 * Uses existing checkinLogs to infer backfill (getLocalDayKey(timestamp) !== dayKey).
 * Past settled weeks are frozen (only current week days are examined).
 */
export function getDamageInfo(
  state: {
    checkinDayKeys: string[];
    joinDayKey: string;
    checkinLogs?: CheckinLogEntry[];
  },
  now: Date | number = Date.now()
): DamageInfoResult {
  const todayKey = getLocalDayKey(now);
  const currentWeekDays = getWeekDayKeys(todayKey);
  const checkinSet = new Set(state.checkinDayKeys || []);
  const backfilledDayKeys = collectBackfillOnlyDayKeys(state.checkinLogs);

  const daysThisWeek = currentWeekDays.filter((k) => {
    if (!checkinSet.has(k)) return false;
    if (backfilledDayKeys.has(k)) {
      return false;
    }
    return true;
  }).length;

  let damageMultiplier = DAMAGE_MULTIPLIER_BY_DAYS[1]; // 1.0
  let multiplierTier: '1' | '2' | '3+' = '1';

  if (daysThisWeek >= 3) {
    damageMultiplier = DAMAGE_MULTIPLIER_BY_DAYS[3]; // 1.4
    multiplierTier = '3+';
  } else if (daysThisWeek === 2) {
    damageMultiplier = DAMAGE_MULTIPLIER_BY_DAYS[2]; // 1.2
    multiplierTier = '2';
  } else {
    damageMultiplier = DAMAGE_MULTIPLIER_BY_DAYS[1]; // 1.0
    multiplierTier = '1';
  }

  // Rookie floor applies when today's week == week of joinDayKey and computed multiplier < 1.2
  const currentWeekKey = getWeekKey(todayKey);
  const joinWeekKey = getWeekKey(state.joinDayKey || todayKey);
  const isRookieWeek = currentWeekKey === joinWeekKey;
  let isRookieFloor = false;

  if (isRookieWeek && damageMultiplier < ROOKIE_FIRST_WEEK_FLOOR) {
    damageMultiplier = ROOKIE_FIRST_WEEK_FLOOR;
    isRookieFloor = true;
  }

  return {
    daysThisWeek,
    damageMultiplier,
    multiplierTier,
    isRookieFloor,
  };
}

/**
 * Pure helper for displaying the rookie floor note ("新手週保底 ×1.2").
 * Shown only when rookie floor is actually in effect (rookie week & days multiplier was < 1.2).
 */
export function shouldShowRookieFloorBadge(damageInfo: DamageInfoResult): boolean {
  return Boolean(damageInfo.isRookieFloor);
}

/**
 * 1. checkin
 * Fixed +100 XP, level-up loop, lightweight log.
 */
export function checkin(
  state: CheckinStateSnapshot,
  intent: { annotation?: CheckinAnnotation } = {},
  now: Date | number = Date.now()
): CheckinRuleResult {
  const today = getLocalDayKey(now);
  if (state.lastCheckinDate === today) {
    return { ok: false, reason: 'already_checked_in' };
  }

  const levelBefore = state.level;
  const expBefore = state.exp;
  const levelProgression = calculateLevelProgression(
    levelBefore,
    expBefore,
    CHECKIN_XP
  );
  const levelAfter = levelProgression.levelAfter;
  const expAfter = levelProgression.expAfter;
  const xpToNextBefore = levelProgression.xpToNextBefore;
  const xpToNextAfter = levelProgression.xpToNextAfter;
  const leveledUp = levelProgression.leveledUp;

  const nextCheckinDayKeys = [
    ...(state.checkinDayKeys || []).filter((k) => k !== today),
    today,
  ].slice(-21);

  const nowMs = typeof now === 'number' ? now : now.getTime();
  const newLog: CheckinLogEntry = {
    dayKey: today,
    timestamp: nowMs,
    annotation: intent.annotation,
  };
  const nextCheckinLogs = [newLog, ...(state.checkinLogs || [])].slice(0, 30);

  const damageInfo = getDamageInfo(
    {
      checkinDayKeys: nextCheckinDayKeys,
      joinDayKey: state.joinDayKey,
      checkinLogs: nextCheckinLogs,
    },
    now
  );

  // Grant check-in coins via capped grant
  const coinGrantRes = grantCoins(
    {
      coins: state.coins,
      coinsEarnedToday: state.coinsEarnedToday,
      coinsEarnedDayKey: state.coinsEarnedDayKey,
      doubleCoinUntil: state.doubleCoinUntil,
    },
    { amount: CHECKIN_COINS, source: 'checkin' },
    now
  );

  const patch = {
    lastCheckinDate: today,
    checkinDayKeys: nextCheckinDayKeys,
    level: levelAfter,
    exp: expAfter,
    checkinLogs: nextCheckinLogs,
    coins: coinGrantRes.patch.coins,
    coinsEarnedToday: coinGrantRes.patch.coinsEarnedToday,
    coinsEarnedDayKey: coinGrantRes.patch.coinsEarnedDayKey,
  };

  const result: CheckinResultData = {
    xpGained: CHECKIN_XP,
    levelBefore,
    levelAfter,
    expBefore,
    expAfter,
    xpToNextBefore,
    xpToNextAfter,
    leveledUp,
    daysThisWeek: damageInfo.daysThisWeek,
    damageMultiplier: damageInfo.damageMultiplier,
    isRookieFloor: damageInfo.isRookieFloor,
    coinsGranted: coinGrantRes.result.granted,
    capReached: coinGrantRes.result.capReached,
  };

  return { ok: true, patch, result };
}

/**
 * 7. grantCoins
 * Whitelist check, validation (positive finite integer <= MAX_SINGLE_GRANT),
 * 2x coupon check, daily cap clamping.
 * cap = DAILY_COIN_CAP, or DAILY_COIN_CAP * DOUBLE_COIN_MULTIPLIER while double coupon is active.
 */
export function grantCoins(
  state: GrantCoinsStateSnapshot,
  intent: { amount: number; source: CoinSource },
  now: Date | number = Date.now()
): GrantCoinsRuleResult {
  if (!COIN_SOURCE_WHITELIST.includes(intent.source)) {
    throw new Error(`Unauthorized coin source: ${intent.source}`);
  }

  const todayKey = getLocalDayKey(now);
  const earnedSoFar = state.coinsEarnedDayKey === todayKey ? state.coinsEarnedToday || 0 : 0;

  // Validation: accept only positive finite integers <= MAX_SINGLE_GRANT
  if (
    typeof intent.amount !== 'number' ||
    !Number.isInteger(intent.amount) ||
    intent.amount <= 0 ||
    intent.amount > MAX_SINGLE_GRANT
  ) {
    return {
      ok: false,
      patch: {
        coins: state.coins,
        coinsEarnedToday: earnedSoFar,
        coinsEarnedDayKey: todayKey,
      },
      result: {
        granted: 0,
        capReached: false,
      },
    };
  }

  const nowMs = typeof now === 'number' ? now : now.getTime();
  const isDouble = state.doubleCoinUntil > nowMs;
  const currentCap = isDouble ? DAILY_COIN_CAP * DOUBLE_COIN_MULTIPLIER : DAILY_COIN_CAP;
  const effectiveAmount = isDouble ? intent.amount * DOUBLE_COIN_MULTIPLIER : intent.amount;

  const capacityLeft = Math.max(0, currentCap - earnedSoFar);
  const granted = Math.min(effectiveAmount, capacityLeft);
  const newEarnedToday = earnedSoFar + granted;
  const capReached = newEarnedToday >= currentCap;

  return {
    ok: true,
    patch: {
      coins: state.coins + granted,
      coinsEarnedToday: newEarnedToday,
      coinsEarnedDayKey: todayKey,
    },
    result: {
      granted,
      capReached,
    },
  };
}

/**
 * Pure uncapped grant helper used ONLY for the weekly chest and the Boss bounty:
 * adds coins directly, does not touch coinsEarnedToday, never doubled.
 * Validates that amount is a positive finite integer <= MAX_SINGLE_GRANT.
 */
export function grantUncappedCoins(
  state: GrantUncappedCoinsStateSnapshot,
  amount: number
): GrantUncappedCoinsRuleResult {
  if (
    typeof amount !== 'number' ||
    !Number.isInteger(amount) ||
    amount <= 0 ||
    amount > MAX_SINGLE_GRANT
  ) {
    return {
      ok: false,
      patch: {
        coins: state.coins,
      },
      result: {
        granted: 0,
        capReached: false,
      },
    };
  }

  return {
    ok: true,
    patch: {
      coins: state.coins + amount,
    },
    result: {
      granted: amount,
      capReached: false,
    },
  };
}

/**
 * Pure rule function to preview capped rewards (e.g. quests, check-in, room):
 * returns what would actually be granted given the 2× coupon and remaining daily cap.
 */
export function previewCappedReward(
  state: PreviewCappedRewardStateSnapshot,
  amount: number,
  now: Date | number = Date.now()
): number {
  if (
    typeof amount !== 'number' ||
    !Number.isInteger(amount) ||
    amount <= 0 ||
    amount > MAX_SINGLE_GRANT
  ) {
    return 0;
  }
  const todayKey = getLocalDayKey(now);
  const nowMs = typeof now === 'number' ? now : now.getTime();
  const earnedSoFar = state.coinsEarnedDayKey === todayKey ? state.coinsEarnedToday || 0 : 0;
  const isDouble = state.doubleCoinUntil > nowMs;
  const currentCap = isDouble ? DAILY_COIN_CAP * DOUBLE_COIN_MULTIPLIER : DAILY_COIN_CAP;
  const effectiveAmount = isDouble ? amount * DOUBLE_COIN_MULTIPLIER : amount;
  const capacityLeft = Math.max(0, currentCap - earnedSoFar);
  return Math.min(effectiveAmount, capacityLeft);
}

/**
 * Pure rule function to preview uncapped Boss clear bounty for the given stage.
 */
export function previewBossBounty(stage: number): number {
  return getBossClearBounty(stage);
}


/**
 * Room interaction reward pure rule:
 * grants ROOM_INTERACT_COINS through capped grant (source: 'room')
 */
export function roomInteractReward(
  state: GrantCoinsStateSnapshot,
  now: Date | number = Date.now()
): GrantCoinsRuleResult {
  return grantCoins(state, { amount: ROOM_INTERACT_COINS, source: 'room' }, now);
}

/**
 * Daily quiz reward pure rule:
 * grants QUIZ_COINS through capped grant (source: 'quiz')
 */
export function quizReward(
  state: GrantCoinsStateSnapshot,
  now: Date | number = Date.now()
): GrantCoinsRuleResult {
  return grantCoins(state, { amount: QUIZ_COINS, source: 'quiz' }, now);
}

/**
 * 3. bossAttack
 * Requires checkin today, boss not done today, multiplies damage by damageMultiplier,
 * routes reward through grantCoins.
 */
export function bossAttack(
  state: BossAttackStateSnapshot,
  intent: { mode: 'solo' | 'squad' },
  now: Date | number = Date.now()
): BossAttackRuleResult {
  const today = getLocalDayKey(now);

  if (state.lastCheckinDate !== today) {
    return { ok: false, reason: 'not_checked_in' };
  }
  if (state.lastBossDate === today) {
    return { ok: false, reason: 'boss_done_today' };
  }

  const mode = intent.mode;
  const stageNum = mode === 'solo' ? state.soloStage : state.squadStage;
  const bossIndex = (stageNum - 1) % ADVENTURE_BOSS_CATALOG.length;
  const boss = ADVENTURE_BOSS_CATALOG[bossIndex];

  // Base attack from quests (streakDays removed per security review; equipment is purely cosmetic)
  // T7-A1: 排除 q_daily_workout，舊存檔忽略此 id
  const completedQuests = (state.quests || []).filter(
    (q: any) => q.id !== 'q_daily_workout' && q.progress >= q.target
  ).length;
  const baseDmg = 340 + completedQuests * 60;

  let isWeaknessHit = false;
  let attackTypeLabel = '🥊 物理重擊';
  let rawDmg = baseDmg;
  let nextComboBuff = state.activeTeamComboBuff;
  let lootChanceBoost = 1.0;

  if (state.todaySportType === 'strength') {
    attackTypeLabel = '🔨 重訓技【破甲重擊】';
    nextComboBuff = 'armor_break';
    if (boss.weakness === 'phy') {
      isWeaknessHit = true;
      rawDmg = Math.round(rawDmg * boss.weaknessMultiplier);
    }
  } else if (state.todaySportType === 'cardio') {
    attackTypeLabel = '🔥 有氧技【燃脂魔焰】';
    if (boss.weakness === 'mag') {
      isWeaknessHit = true;
      rawDmg = Math.round(rawDmg * boss.weaknessMultiplier);
    }
    if (state.activeTeamComboBuff === 'armor_break') {
      isWeaknessHit = true;
      rawDmg = Math.round(rawDmg * 1.6);
      attackTypeLabel = '💥 連攜引爆【破甲＋燃脂魔焰 ×2.0】';
      nextComboBuff = 'burn_mark';
    }
  } else {
    attackTypeLabel = '🌪️ 核心技【聚氣暴擊陣】';
    isWeaknessHit = true;
    rawDmg = Math.round(rawDmg * 1.4);
    lootChanceBoost = 2.0;
    nextComboBuff = 'crit_aura';
  }

  // Full Squad Attendance Berserk (1.5x)
  const allSquadAttended = (state.squadMembers || []).every(
    (m) => m.hasWorkedOutToday && !m.isSuspectedCheater
  );
  if (mode === 'squad' && allSquadAttended) {
    rawDmg = Math.round(rawDmg * 1.5);
    isWeaknessHit = true;
    attackTypeLabel = '🔥 全員真運動狂暴合擊';
  }

  // Multiply by damageMultiplier
  const damageInfo = getDamageInfo(state, now);
  const rawWithMultiplier = Math.round(rawDmg * damageInfo.damageMultiplier);
  const finalDamage = Math.max(280, rawWithMultiplier);
  const newMaxDmg = Math.max(state.personalMaxDamage || 0, finalDamage);

  // Hidden Loot drop roll
  let droppedLootName: string | undefined;
  const alreadyHasLoot = (state.collectedBossLoots || []).includes(boss.hiddenLoot.id);
  const dropRoll = Math.random();
  const isGuaranteedByCheat = state.devForceNextLootDrop;
  if (isGuaranteedByCheat || (!alreadyHasLoot && dropRoll < 0.18 * lootChanceBoost)) {
    droppedLootName = `${boss.hiddenLoot.emoji} ${boss.hiddenLoot.nameZh}`;
  }

  const updatedLoots =
    droppedLootName && !alreadyHasLoot
      ? [...(state.collectedBossLoots || []), boss.hiddenLoot.id]
      : state.collectedBossLoots || [];

  const currentHp = mode === 'solo' ? state.soloBossHp : state.squadBossHp;
  const remaining = currentHp - finalDamage;
  const defeated = remaining <= 0;

  let coinsGranted = 0;
  let nextCoins = state.coins;
  let nextBossRewardClaimedWeekKey = state.bossRewardClaimedWeekKey ?? null;

  if (defeated) {
    if (mode === 'squad') {
      const currentWeekKey = getBossRewardWeekKey(now);
      if (hasClaimedSquadBossRewardThisWeek(state.bossRewardClaimedWeekKey, now)) {
        coinsGranted = 0;
        // 本週獎勵已領過，不發送賞金，不改變金幣與 claimed key
      } else {
        const bounty = getBossClearBounty(stageNum);
        const uncappedRes = grantUncappedCoins({ coins: state.coins }, bounty);
        coinsGranted = uncappedRes.result.granted;
        nextCoins = uncappedRes.patch.coins;
        nextBossRewardClaimedWeekKey = currentWeekKey;
      }
    } else {
      // Solo 模式完全不受組隊週獎勵限制影響
      const bounty = getBossClearBounty(stageNum);
      const uncappedRes = grantUncappedCoins({ coins: state.coins }, bounty);
      coinsGranted = uncappedRes.result.granted;
      nextCoins = uncappedRes.patch.coins;
    }
  }

  const patch: BossAttackPatch = {
    lastBossDate: today,
    personalMaxDamage: newMaxDmg,
    totalStrikesCount: (state.totalStrikesCount || 0) + 1,
    totalDamageDealt: (state.totalDamageDealt || 0) + finalDamage,
    activeTeamComboBuff: nextComboBuff,
    collectedBossLoots: updatedLoots,
    devForceNextLootDrop: false,
    coins: nextCoins,
  };

  if (mode === 'squad' && defeated && nextBossRewardClaimedWeekKey && nextBossRewardClaimedWeekKey !== (state.bossRewardClaimedWeekKey ?? null)) {
    patch.bossRewardClaimedWeekKey = nextBossRewardClaimedWeekKey;
  }

  if (mode === 'solo') {
    if (defeated) {
      const nextStage = state.soloStage + 1;
      const nextBoss = ADVENTURE_BOSS_CATALOG[(nextStage - 1) % ADVENTURE_BOSS_CATALOG.length];
      const scaledHp = Math.round(nextBoss.maxHp * (1 + (nextStage - 1) * 0.25));
      patch.soloStage = nextStage;
      patch.soloBossHp = scaledHp;
      patch.personalMaxStage = Math.max(state.personalMaxStage || 0, nextStage);
      patch.totalBossesDefeated = (state.totalBossesDefeated || 0) + 1;
      patch.totalFinalBlows = (state.totalFinalBlows || 0) + 1;
    } else {
      patch.soloBossHp = remaining;
    }
  } else {
    if (defeated) {
      const nextStage = state.squadStage + 1;
      const scaledHp = getSquadBossMaxHp(nextStage);
      patch.squadStage = nextStage;
      patch.squadBossHp = scaledHp;
      patch.squadMaxStage = Math.max(state.squadMaxStage || 0, nextStage);
      patch.totalBossesDefeated = (state.totalBossesDefeated || 0) + 1;
      patch.totalFinalBlows = (state.totalFinalBlows || 0) + 1;
    } else {
      patch.squadBossHp = remaining;
    }
  }

  const result: BossAttackResult = {
    damage: finalDamage,
    isCrit: isWeaknessHit,
    defeated,
    attackTypeLabel,
    droppedLootName,
    damageMultiplier: damageInfo.damageMultiplier,
    coinsGranted,
    capReached: false,
    nextResetAt: getNextResetAt(now),
  };

  return { ok: true, patch, result };
}

/**
 * 4. replayFloor
 * Replays cleared floors with stamina cost. No coins, XP, loot, or stage progress.
 */
export function replayFloor(
  state: ReplayFloorStateSnapshot,
  intent: { mode: 'solo' | 'squad'; floor: number }
): ReplayFloorRuleResult {
  if (
    typeof intent.floor !== 'number' ||
    !Number.isInteger(intent.floor) ||
    intent.floor < 1
  ) {
    return { ok: false, reason: 'invalid_floor' };
  }

  const currentStage = intent.mode === 'solo' ? state.soloStage : state.squadStage;
  if (intent.floor >= currentStage) {
    return { ok: false, reason: 'not_cleared' };
  }
  if (state.stamina < REPLAY_STAMINA_COST) {
    return {
      ok: false,
      reason: 'insufficient_stamina',
      stamina: state.stamina,
      required: REPLAY_STAMINA_COST,
    };
  }

  const cosmeticDamage = 350 + Math.floor(Math.random() * 50);
  return {
    ok: true,
    patch: {
      stamina: state.stamina - REPLAY_STAMINA_COST,
    },
    result: {
      cosmeticDamage,
    },
  };
}


/**
 * 5. useBcaa
 * Needs bcaa count > 0; restores 50 stamina (capped at STAMINA_MAX).
 */
export function useBcaa(state: {
  stamina: number;
  consumables: Record<string, number>;
}): {
  ok: boolean;
  reason?: 'no_bcaa';
  patch?: {
    stamina: number;
    consumables: Record<string, number>;
  };
} {
  const count = state.consumables.bcaa_water || 0;
  if (count <= 0) {
    return { ok: false, reason: 'no_bcaa' };
  }
  const newStamina = Math.min(STAMINA_MAX, state.stamina + BCAA_STAMINA_RESTORE);
  return {
    ok: true,
    patch: {
      stamina: newStamina,
      consumables: {
        ...state.consumables,
        bcaa_water: count - 1,
      },
    },
  };
}

/**
 * 6. buyWithCoins
 * Buys consumables with coins. Spending is never capped.
 */
export function buyWithCoins(
  state: {
    coins: number;
    consumables: Record<string, number>;
  },
  intent: { itemId: string }
): {
  ok: boolean;
  reason?: 'insufficient_coins' | 'unknown_item';
  patch?: {
    coins: number;
    consumables: Record<string, number>;
  };
} {
  const item = CONSUMABLE_ITEMS.find((c) => c.id === intent.itemId);
  if (!item) {
    return { ok: false, reason: 'unknown_item' };
  }

  const price = item.priceCoins;
  if (state.coins < price) {
    return { ok: false, reason: 'insufficient_coins' };
  }

  return {
    ok: true,
    patch: {
      coins: state.coins - price,
      consumables: {
        ...state.consumables,
        [intent.itemId]: (state.consumables[intent.itemId] || 0) + 1,
      },
    },
  };
}


export interface ClaimWeeklyChestStateSnapshot {
  checkinDayKeys: string[];
  joinDayKey: string;
  chestClaimedWeekKey: string | null;
  consumables: Record<string, number>;
  coins: number;
}

export interface ClaimWeeklyChestRuleResult {
  ok: boolean;
  reason?: 'not_eligible' | 'already_claimed';
  patch?: {
    chestClaimedWeekKey: string;
    coins: number;
    consumables: Record<string, number>;
  };
  result?: {
    coinsGranted: number;
    reward: typeof WEEKLY_CHEST_REWARD;
  };
}

/**
 * 判定本週寶箱是否符合領取資格（動滿 3 天且本週尚未領取）
 */
export function isWeeklyChestClaimable(
  state: { chestClaimedWeekKey: string | null },
  daysThisWeek: number,
  now: Date | number = Date.now()
): boolean {
  if (typeof daysThisWeek !== 'number' || daysThisWeek < WEEKLY_CHEST_DAYS_REQUIRED) {
    return false;
  }
  const todayKey = getLocalDayKey(now);
  const currentWeekKey = getWeekKey(todayKey);
  return state.chestClaimedWeekKey !== currentWeekKey;
}

/**
 * 8. claimWeeklyChest
 * When daysThisWeek >= 3 and not claimed this week: grants +WEEKLY_CHEST_COINS uncapped (never doubled)
 * plus one 2x coupon.
 */
export function claimWeeklyChest(
  state: ClaimWeeklyChestStateSnapshot,
  now: Date | number = Date.now()
): ClaimWeeklyChestRuleResult {
  const todayKey = getLocalDayKey(now);
  const currentWeekKey = getWeekKey(todayKey);
  const damageInfo = getDamageInfo(state, now);

  if (damageInfo.daysThisWeek < WEEKLY_CHEST_DAYS_REQUIRED) {
    return { ok: false, reason: 'not_eligible' };
  }
  if (state.chestClaimedWeekKey === currentWeekKey) {
    return { ok: false, reason: 'already_claimed' };
  }

  const coinRes = grantUncappedCoins({ coins: state.coins }, WEEKLY_CHEST_COINS);

  return {
    ok: true,
    patch: {
      chestClaimedWeekKey: currentWeekKey,
      coins: coinRes.patch.coins,
      consumables: {
        ...state.consumables,
        [WEEKLY_CHEST_REWARD]: (state.consumables[WEEKLY_CHEST_REWARD] || 0) + 1,
      },
    },
    result: {
      coinsGranted: coinRes.result.granted,
      reward: WEEKLY_CHEST_REWARD,
    },
  };
}

/**
 * 9. activateDoubleCoin
 * Consumes one 2x coupon and activates double coin effect for 24 hours.
 */
export function activateDoubleCoin(
  state: {
    doubleCoinUntil: number;
    consumables: Record<string, number>;
  },
  now: Date | number = Date.now()
): {
  ok: boolean;
  reason?: 'no_coupon';
  patch?: {
    doubleCoinUntil: number;
    consumables: Record<string, number>;
  };
} {
  const count = state.consumables.double_coin_card || 0;
  if (count <= 0) {
    return { ok: false, reason: 'no_coupon' };
  }
  const nowMs = typeof now === 'number' ? now : now.getTime();
  return {
    ok: true,
    patch: {
      doubleCoinUntil: nowMs + DOUBLE_COIN_DURATION_MS,
      consumables: {
        ...state.consumables,
        double_coin_card: count - 1,
      },
    },
  };
}
