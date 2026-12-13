import { Globe, Lock, LogOut, Pencil } from 'lucide-react';
import { formatMonthYear } from '../lib/slangLogic';
import { ProfileStats, UserProfile } from '../types/slang';
import { Button } from './Button';

interface ProfileHeaderProps {
  profile: UserProfile;
  stats: ProfileStats;
  isOwner: boolean;
  onEditClick?: () => void;
  onSignOutClick?: () => void;
}

export function ProfileHeader({
  profile,
  stats,
  isOwner,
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

              <h1 className="mt-2 font-display text-3xl sm:text-5xl leading-none tracking-tight text-[#080808] dark:text-[#F8F7EF] break-all">
                @{profile.username}
              </h1>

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

          {isOwner && (
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {onEditClick && (
                <Button variant="primary" size="md" onClick={onEditClick}>
                  <Pencil className="h-4 w-4" />
                  Edit profile
                </Button>
              )}
              {onSignOutClick && (
                <Button variant="secondary" size="md" onClick={onSignOutClick}>
                  <LogOut className="h-4 w-4" />
                  Sign out
                </Button>
              )}
            </div>
          )}
        </div>

        {/* Statistics strip */}
        <dl className="mt-10 grid grid-cols-1 sm:grid-cols-3 border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#252525] divide-y-2 sm:divide-y-0 sm:divide-x-2 divide-[#080808] dark:divide-[#F8F7EF]/20">
          <div className="px-6 py-5">
            <dt className="text-xs font-semibold uppercase tracking-wider text-[#080808]/60 dark:text-[#F8F7EF]/60">
              Slang published
            </dt>
            <dd
              className="mt-1.5 font-display text-3xl sm:text-4xl tabular-nums text-[#080808] dark:text-[#F1F56A]"
              data-testid="stat-published"
            >
              {stats.publishedCount.toLocaleString()}
            </dd>
          </div>
          <div className="px-6 py-5">
            <dt className="text-xs font-semibold uppercase tracking-wider text-[#080808]/60 dark:text-[#F8F7EF]/60">
              Total raises received
            </dt>
            <dd
              className="mt-1.5 font-display text-3xl sm:text-4xl tabular-nums text-[#080808] dark:text-[#F8F7EF]"
              data-testid="stat-votes"
            >
              {stats.totalVotesReceived.toLocaleString()}
            </dd>
          </div>
          <div className="px-6 py-5">
            <dt className="text-xs font-semibold uppercase tracking-wider text-[#080808]/60 dark:text-[#F8F7EF]/60">
              Community contributions
            </dt>
            <dd
              className="mt-1.5 font-display text-3xl sm:text-4xl tabular-nums text-[#080808] dark:text-[#F8F7EF]"
              data-testid="stat-contributions"
            >
              {stats.contributionsCount.toLocaleString()}
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
