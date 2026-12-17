export type XpActivityType =
  | 'publish_slang'
  | 'share_slang'
  | 'slang_shared'
  | 'raise_milestone'
  | 'daily_challenge'
  | 'daily_login'
  | 'follower_milestone';

export type LeaderboardPeriod = 'weekly' | 'monthly' | 'all-time';

export type DailyChallengeType = 'daily_publish' | 'daily_share' | 'daily_discuss';

export interface RoleLevelConfig {
  level: number;
  defaultRole: string;
  requiredXp: number;
  accent: 'paper' | 'mint' | 'blue' | 'acid' | 'pink' | 'ink' | 'gold';
  unlockNote: string;
}

export interface ProgressionSnapshot {
  xp: number;
  level: number;
  defaultRole: string;
  currentLevelMinXp: number;
  nextLevel: RoleLevelConfig | null;
  xpIntoCurrentLevel: number;
  xpSpanForCurrentLevel: number;
  xpRemainingToNext: number;
  progressPercent: number;
  isMaxLevel: boolean;
  customRoleUnlocked: boolean;
  unlockedLevels: number[];
}

export interface XpProfile {
  uid: string;
  username: string;
  avatarUrl: string | null;
  isPublic?: boolean;
  xp: number;
  level: number;
  unlockedLevels: number[];
  defaultRole: string;
  customRoleTitle: string | null;
  activeRoleTitle: string;
  customRoleUnlocked: boolean;
  weeklyXp: number;
  weeklyPeriodKey: string;
  monthlyXp: number;
  monthlyPeriodKey: string;
  lastLoginRewardDate: string;
  followersCount: number;
  lifetimeUniqueFollowers: number;
  followingCount: number;
  countsReconciled?: boolean;
  lastCelebratedLevel: number;
  createdAt: string;
  updatedAt: string;
}

export interface XpPrivateState {
  uid: string;
  lastLoginRewardDate: string;
  lastCelebratedLevel: number;
  countsReconciled: boolean;
  lastFollowTargetUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface XpTransaction {
  id: string;
  uid: string;
  eventId: string;
  type: XpActivityType;
  amount: number;
  reason: string;
  referenceId: string;
  createdAt: string;
}

export interface UserNotification {
  id: string;
  uid: string;
  kind: 'xp' | 'level_up' | 'custom_role_unlock' | 'milestone';
  title: string;
  message: string;
  xpAmount: number;
  levelUnlocked: number;
  linkTo: string;
  read: boolean;
  createdAt: string;
}

export interface DailyChallengeDefinition {
  type: DailyChallengeType;
  id: string;
  istDate: string;
  title: string;
  description: string;
  xpReward: number;
  actionLabel: string;
  actionTo: string;
}

export interface DailyChallengeStatus extends DailyChallengeDefinition {
  completed: boolean;
  claimed: boolean;
  proofId: string | null;
}

export interface LevelUpCelebration {
  previousLevel: number;
  newLevel: number;
  defaultRole: string;
  requiredXp: number;
  totalXp: number;
  unlockedCustomTitle: boolean;
}

export interface LeaderboardRow {
  rank: number;
  profile: XpProfile;
  score: number;
}
