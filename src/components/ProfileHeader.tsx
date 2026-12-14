import { Globe, Lock, LogOut, Pencil, UserCheck, UserPlus } from 'lucide-react';
import { formatMonthYear } from '../lib/slangLogic';
import { ProfileStats, UserProfile } from '../types/slang';
import { XpProfile } from '../types/xp';
import { Button } from './Button';
import { RoleBadge } from './RoleBadge';

interface ProfileHeaderProps {
  profile: UserProfile;
  xpProfile?: XpProfile | null;
  stats: ProfileStats;
  isOwner: boolean;
  canFollow?: boolean;
  isFollowing?: boolean;
  followBusy?: boolean;
  onToggleFollow?: () => void;
  onEditClick?: () => void;
  onSignOutClick?: () => void;
}

export function ProfileHeader({
  profile,
  xpProfile,
  stats,
  isOwner,
  canFollow = false,
  isFollowing = false,
  followBusy = false,
  onToggleFollow,
  onEditClick,
  onSignOutClick,
}: ProfileHeaderProps) {
  const initials = profile.username.slice(0, 2).toUpperCase();

  return (
    <section className="border-b-2 border-[#080808] dark:border-[#F8F7EF]/20 bg-[#F1F56A] dark:bg-[#1C1C1C]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6">
            <div className="h-24 w-24 sm:h-28 sm:w-28 shrink-0 overflow-hidden border-2 border-[#080808] dark:border-[#F1F56A] bg-[#FFFFFF] dark:bg-[#252525] editorial-shadow-sm">
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={`Profile avatar for @${profile.username}`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-[#080808] text-[#F1F56A] dark:bg-[#F1F56A] dark:text-[#080808] font-display text-3xl">
                  {initials}
                </div>
              )}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold text-[#080808]/75 dark:text-[#F8F7EF]/70">
                <span className="inline-flex items-center gap-1">
                  {profile.isPublic ? (
                    <Globe className="h-3.5 w-3.5" />
                  ) : (
                    <Lock className="h-3.5 w-3.5" />
                  )}
                  {profile.isPublic ? 'Public profile' : 'Private profile'}
                </span>
                <span aria-hidden="true">·</span>
                <span>Joined {formatMonthYear(profile.joinedAt)}</span>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-3">
                <h1 className="font-display text-3xl sm:text-5xl leading-none tracking-tight text-[#080808] dark:text-[#F8F7EF] break-all">
                  @{profile.username}
                </h1>
                {xpProfile && (
                  <RoleBadge
                    level={xpProfile.level}
                    title={xpProfile.activeRoleTitle}
                    isCustom={Boolean(xpProfile.customRoleTitle && xpProfile.customRoleUnlocked)}
                    size="md"
                  />
                )}
              </div>

              {profile.bio ? (
                <p className="mt-3 max-w-xl text-sm sm:text-base leading-relaxed text-[#080808]/85 dark:text-[#F8F7EF]/85">
                  {profile.bio}
                </p>
              ) : (
                isOwner && (
                  <p className="mt-3 text-sm text-[#080808]/65 dark:text-[#F8F7EF]/60">
                    No bio yet — totally optional. Add one anytime if you feel like it.
                  </p>
                )
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {isOwner && onEditClick && (
              <Button variant="primary" size="md" onClick={onEditClick}>
                <Pencil className="h-4 w-4" />
                Edit profile
              </Button>
            )}
            {isOwner && onSignOutClick && (
              <Button variant="secondary" size="md" onClick={onSignOutClick}>
                <LogOut className="h-4 w-4" />
                Sign out
              </Button>
            )}
            {!isOwner && canFollow && onToggleFollow && (
              <Button
                type="button"
                variant={isFollowing ? 'secondary' : 'primary'}
                size="md"
                disabled={followBusy}
                onClick={onToggleFollow}
              >
                {isFollowing ? (
                  <>
                    <UserCheck className="h-4 w-4" />
                    {followBusy ? 'Updating...' : 'Following'}
                  </>
                ) : (
                  <>
                    <UserPlus className="h-4 w-4" />
                    {followBusy ? 'Updating...' : 'Follow'}
                  </>
                )}
              </Button>
            )}
          </div>
        </div>

        {/* Statistics strip */}
        <dl className="mt-10 grid grid-cols-2 lg:grid-cols-4 border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#252525] divide-y-2 lg:divide-y-0 lg:divide-x-2 divide-[#080808] dark:divide-[#F8F7EF]/20">
          <div className="px-5 py-4 sm:px-6 sm:py-5">
            <dt className="text-xs font-semibold uppercase tracking-wider text-[#080808]/60 dark:text-[#F8F7EF]/60">
              Lifetime XP
            </dt>
            <dd
              className="mt-1.5 font-display text-2xl sm:text-4xl tabular-nums text-[#080808] dark:text-[#F1F56A]"
              data-testid="stat-xp"
            >
              {(xpProfile?.xp ?? 0).toLocaleString()}
            </dd>
          </div>
          <div className="px-5 py-4 sm:px-6 sm:py-5">
            <dt className="text-xs font-semibold uppercase tracking-wider text-[#080808]/60 dark:text-[#F8F7EF]/60">
              Followers
            </dt>
            <dd
              className="mt-1.5 font-display text-2xl sm:text-4xl tabular-nums text-[#080808] dark:text-[#F8F7EF]"
              data-testid="stat-followers"
            >
              {(xpProfile?.followersCount ?? 0).toLocaleString()}
            </dd>
          </div>
          <div className="px-5 py-4 sm:px-6 sm:py-5">
            <dt className="text-xs font-semibold uppercase tracking-wider text-[#080808]/60 dark:text-[#F8F7EF]/60">
              Slang published
            </dt>
            <dd
              className="mt-1.5 font-display text-2xl sm:text-4xl tabular-nums text-[#080808] dark:text-[#F8F7EF]"
              data-testid="stat-published"
            >
              {stats.publishedCount.toLocaleString()}
            </dd>
          </div>
          <div className="px-5 py-4 sm:px-6 sm:py-5">
            <dt className="text-xs font-semibold uppercase tracking-wider text-[#080808]/60 dark:text-[#F8F7EF]/60">
              Total raises received
            </dt>
            <dd
              className="mt-1.5 font-display text-2xl sm:text-4xl tabular-nums text-[#080808] dark:text-[#F8F7EF]"
              data-testid="stat-votes"
            >
              {stats.totalVotesReceived.toLocaleString()}
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
