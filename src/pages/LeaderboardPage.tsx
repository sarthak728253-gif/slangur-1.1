import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Calendar, Crown, Flame, LogIn, Medal, Trophy, Users } from 'lucide-react';
import { Button, LinkButton } from '../components/Button';
import { RoleBadge } from '../components/RoleBadge';
import { HandUnderline } from '../components/Stickers';
import { useSlang } from '../context/SlangContext';
import { useXp } from '../context/XpContext';
import { LeaderboardPeriod, LeaderboardRow } from '../types/xp';

const PAGE_SIZE = 25;

const TABS: Array<{ id: LeaderboardPeriod; label: string; subtitle: string }> = [
  { id: 'weekly', label: 'Weekly', subtitle: 'Resets Monday 00:00 IST' },
  { id: 'monthly', label: 'Monthly', subtitle: 'Resets 1st of Month 00:00 IST' },
  { id: 'all-time', label: 'All-Time', subtitle: 'Lifetime cumulative XP' },
];

const XP_GUIDE = [
  { label: 'Publish a slang', xp: '+50 XP' },
  { label: 'Daily challenge', xp: '+25 XP' },
  { label: '10 unique raises', xp: '+20 XP' },
  { label: 'Follower milestone', xp: '+20 XP' },
  { label: 'Your slang shared', xp: '+10 XP' },
  { label: 'Share a slang', xp: '+5 XP' },
  { label: 'Daily login (IST)', xp: '+5 XP' },
];

function AvatarSquare({
  username,
  avatarUrl,
  size = 'md',
}: {
  username: string;
  avatarUrl: string | null;
  size?: 'sm' | 'md' | 'lg';
}) {
  const dim =
    size === 'lg' ? 'h-16 w-16 text-xl' : size === 'sm' ? 'h-9 w-9 text-xs' : 'h-11 w-11 text-sm';
  return (
    <div
      className={`${dim} shrink-0 overflow-hidden border-2 border-[#080808] dark:border-[#F1F56A] bg-[#FFFFFF] dark:bg-[#252525]`}
    >
      {avatarUrl ? (
        <img
          src={avatarUrl}
          alt={`@${username}`}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-[#080808] text-[#F1F56A] dark:bg-[#F1F56A] dark:text-[#080808] font-display uppercase">
          {username.slice(0, 2)}
        </div>
      )}
    </div>
  );
}

export function LeaderboardPage() {
  const { firebaseUser, openAuthModal } = useSlang();
  const { fetchLeaderboard, istWeekKey, istMonthKey } = useXp();

  const [period, setPeriod] = useState<LeaderboardPeriod>('weekly');
  const [rows, setRows] = useState<LeaderboardRow[]>([]);
  const [currentUserRow, setCurrentUserRow] = useState<LeaderboardRow | null>(null);
  const [outsideTop100, setOutsideTop100] = useState(false);
  const [loading, setLoading] = useState(true);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setVisibleCount(PAGE_SIZE);

    fetchLeaderboard(period)
      .then((res) => {
        if (cancelled) return;
        setRows(res.rows);
        setCurrentUserRow(res.currentUserRow);
        setOutsideTop100(res.outsideTop100);
      })
      .catch(() => {
        if (cancelled) return;
        setRows([]);
        setCurrentUserRow(null);
        setOutsideTop100(false);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [period, fetchLeaderboard]);

  const topThree = rows.slice(0, 3);
  const visibleRows = rows.slice(0, visibleCount);
  const hasMore = visibleCount < rows.length;

  const activePeriodLabel =
    period === 'weekly'
      ? `Week ${istWeekKey} (IST)`
      : period === 'monthly'
        ? `Month ${istMonthKey} (IST)`
        : 'All-Time Hall';

  // Arrange podium visually as [#2, #1, #3] on desktop when 3 exist
  const podiumDisplayOrder =
    topThree.length === 3 ? [topThree[1], topThree[0], topThree[2]] : topThree;

  return (
    <div className="min-h-[78vh] bg-[#F8F7EF] dark:bg-[#101010]">
      {/* Masthead */}
      <section className="border-b-2 border-[#080808] dark:border-[#F8F7EF]/20 bg-[#F1F56A] dark:bg-[#1C1C1C]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[#080808]/75 dark:text-[#F1F56A]">
                <Trophy className="h-4 w-4 text-[#E95B9C]" />
                Community Standings · {activePeriodLabel}
              </p>
              <h1 className="mt-2 font-display text-4xl sm:text-6xl leading-[0.94] tracking-[-0.03em] text-[#080808] dark:text-[#F8F7EF]">
                CREATOR LEADERBOARD.
              </h1>
              <div className="mt-2 w-44">
                <HandUnderline color="#E95B9C" />
              </div>
              <p className="mt-4 max-w-2xl text-sm sm:text-base font-medium text-[#080808]/80 dark:text-[#F8F7EF]/80">
                Real community creators ranked by verified XP earned from publishing slang,
                inspiring raises and shares, completing daily challenges, and growing followers.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              {firebaseUser ? (
                <LinkButton to="/submit" variant="primary" size="md">
                  Publish Slang (+50 XP)
                </LinkButton>
              ) : (
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  onClick={() => openAuthModal('Sign in with Google to earn XP and climb the leaderboard.')}
                >
                  <LogIn className="h-4 w-4" />
                  Sign in to compete
                </Button>
              )}
              <LinkButton to="/profile" variant="secondary" size="md">
                My XP &amp; Roles
              </LinkButton>
            </div>
          </div>

          {/* Period Tabs */}
          <div
            role="tablist"
            aria-label="Leaderboard timeframe"
            className="mt-9 grid grid-cols-1 sm:inline-grid sm:grid-cols-3 gap-2.5 w-full sm:w-auto"
          >
            {TABS.map((tab) => {
              const active = period === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setPeriod(tab.id)}
                  className={`flex flex-col items-start px-5 py-3 border-2 text-left transition-colors cursor-pointer w-full ${
                    active
                      ? 'border-[#080808] bg-[#080808] text-[#F1F56A] dark:border-[#F1F56A] dark:bg-[#F1F56A] dark:text-[#080808] editorial-shadow-sm'
                      : 'border-[#080808] dark:border-[#F8F7EF]/30 bg-[#FFFFFF] dark:bg-[#252525] text-[#080808] dark:text-[#F8F7EF] hover:bg-[#F8F7EF] dark:hover:bg-[#1C1C1C]'
                  }`}
                >
                  <span className="font-display text-sm sm:text-base tracking-tight uppercase">
                    {tab.label}
                  </span>
                  <span
                    className={`mt-0.5 font-mono text-[10px] ${
                      active ? 'opacity-85' : 'opacity-60'
                    }`}
                  >
                    {tab.subtitle}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-10">
        {/* Signed-in User's Own Standing Banner (always shown even outside top 100) */}
        {currentUserRow && (
          <div
            data-testid="current-user-rank-banner"
            className="border-2 border-[#080808] dark:border-[#F1F56A] bg-[#FFFFFF] dark:bg-[#1C1C1C] p-5 sm:p-6 editorial-shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
          >
            <div className="flex items-center gap-4 min-w-0">
              <div className="flex h-12 min-w-[54px] items-center justify-center border-2 border-[#080808] bg-[#F1F56A] px-2 font-display text-lg text-[#080808]">
                {outsideTop100 ? '#100+' : `#${currentUserRow.rank}`}
              </div>
              <AvatarSquare
                username={currentUserRow.profile.username}
                avatarUrl={currentUserRow.profile.avatarUrl}
                size="md"
              />
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#080808]/60 dark:text-[#F1F56A]">
                  Your Current Standing ({period === 'all-time' ? 'All-Time' : period})
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <Link
                    to="/profile"
                    className="font-display text-lg text-[#080808] dark:text-[#F8F7EF] hover:underline underline-offset-4 truncate"
                  >
                    @{currentUserRow.profile.username}
                  </Link>
                  <RoleBadge
                    level={currentUserRow.profile.level}
                    title={currentUserRow.profile.activeRoleTitle}
                    isCustom={Boolean(
                      currentUserRow.profile.customRoleTitle &&
                        currentUserRow.profile.customRoleUnlocked
                    )}
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-5 pt-3 sm:pt-0 border-t sm:border-t-0 border-[#080808]/15 dark:border-[#F8F7EF]/15">
              <div className="text-left sm:text-right">
                <span className="block font-mono text-[10px] font-bold uppercase text-[#080808]/60 dark:text-[#F8F7EF]/60">
                  {period === 'all-time' ? 'Lifetime XP' : `${period} XP`}
                </span>
                <span className="font-display text-2xl tabular-nums text-[#080808] dark:text-[#F1F56A]">
                  {currentUserRow.score.toLocaleString()} XP
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Loading State */}
        {loading ? (
          <div className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] p-14 text-center">
            <p className="font-display text-2xl text-[#080808] dark:text-[#F1F56A]">
              LOADING STANDINGS...
            </p>
          </div>
        ) : rows.length === 0 ? (
          <div className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] p-12 sm:p-16 text-center editorial-shadow-sm">
            <Flame className="h-10 w-10 mx-auto text-[#E95B9C]" />
            <h2 className="mt-4 font-display text-3xl sm:text-4xl text-[#080808] dark:text-[#F8F7EF]">
              BE THE FIRST ON THE {period.toUpperCase()} BOARD.
            </h2>
            <p className="mt-3 max-w-lg mx-auto text-sm sm:text-base text-[#080808]/75 dark:text-[#F8F7EF]/75">
              No creators have recorded XP in this {period} window yet. Weekly and monthly
              leaderboards reset automatically in Indian Standard Time (IST) while lifetime XP and
              levels stay permanent.
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <LinkButton to="/submit" variant="primary" size="lg">
                Publish a slang (+50 XP)
              </LinkButton>
              {period !== 'all-time' && (
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  onClick={() => setPeriod('all-time')}
                >
                  View All-Time Board
                </Button>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Top 3 Podium */}
            <section aria-label="Top three creators">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-end">
                {podiumDisplayOrder.map((row) => {
                  const isFirst = row.rank === 1;
                  const isSecond = row.rank === 2;
                  const accentBg = isFirst
                    ? 'bg-[#F1F56A] dark:bg-[#252525] border-[#080808] dark:border-[#F1F56A]'
                    : isSecond
                      ? 'bg-[#8CCBFA]/45 dark:bg-[#1C1C1C] border-[#080808] dark:border-[#8CCBFA]'
                      : 'bg-[#E95B9C]/30 dark:bg-[#1C1C1C] border-[#080808] dark:border-[#E95B9C]';

                  return (
                    <div
                      key={row.profile.uid}
                      className={`border-2 p-6 editorial-shadow flex flex-col justify-between gap-5 ${accentBg} ${
                        isFirst ? 'md:-mt-4 md:py-8' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <span className="inline-flex items-center gap-1.5 border-2 border-[#080808] bg-[#080808] text-[#F1F56A] px-3 py-1 font-display text-sm">
                          {isFirst ? (
                            <Crown className="h-4 w-4 text-[#F1F56A]" />
                          ) : isSecond ? (
                            <Medal className="h-4 w-4 text-[#8CCBFA]" />
                          ) : (
                            <Award className="h-4 w-4 text-[#E95B9C]" />
                          )}
                          #{row.rank}
                        </span>
                        <span className="font-mono text-xs font-bold text-[#080808]/75 dark:text-[#F8F7EF]/75">
                          LVL {row.profile.level < 10 ? `0${row.profile.level}` : row.profile.level}
                        </span>
                      </div>

                      <div className="flex items-center gap-4 min-w-0">
                        <AvatarSquare
                          username={row.profile.username}
                          avatarUrl={row.profile.avatarUrl}
                          size={isFirst ? 'lg' : 'md'}
                        />
                        <div className="min-w-0 space-y-1.5">
                          <Link
                            to={`/profile/${row.profile.username}`}
                            className="block font-display text-xl sm:text-2xl leading-none text-[#080808] dark:text-[#F8F7EF] hover:underline underline-offset-4 truncate"
                          >
                            @{row.profile.username}
                          </Link>
                          <RoleBadge
                            level={row.profile.level}
                            title={row.profile.activeRoleTitle}
                            isCustom={Boolean(
                              row.profile.customRoleTitle && row.profile.customRoleUnlocked
                            )}
                          />
                        </div>
                      </div>

                      <div className="pt-4 border-t-2 border-[#080808]/20 dark:border-[#F8F7EF]/15 flex items-baseline justify-between gap-3">
                        <span className="font-mono text-xs uppercase font-semibold text-[#080808]/70 dark:text-[#F8F7EF]/70">
                          {period === 'all-time' ? 'Lifetime XP' : `${period} XP`}
                        </span>
                        <span className="font-display text-2xl sm:text-3xl tabular-nums text-[#080808] dark:text-[#F1F56A]">
                          {row.score.toLocaleString()} XP
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Ranked Table */}
            <section aria-label="Full leaderboard standings" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-2xl text-[#080808] dark:text-[#F8F7EF]">
                  RANKED CREATORS
                </h2>
                <span className="inline-flex items-center gap-1.5 font-mono text-xs text-[#080808]/65 dark:text-[#F8F7EF]/65">
                  <Users className="h-3.5 w-3.5" />
                  Showing {visibleRows.length} of {rows.length} active creators
                </span>
              </div>

              <div className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b-2 border-[#080808] dark:border-[#F8F7EF]/20 bg-[#F8F7EF] dark:bg-[#252525] font-mono text-[11px] uppercase tracking-wider text-[#080808]/70 dark:text-[#F8F7EF]/70">
                      <th className="py-3.5 px-4 w-20">Rank</th>
                      <th className="py-3.5 px-4">Creator</th>
                      <th className="py-3.5 px-4">Role &amp; Level</th>
                      <th className="py-3.5 px-4 text-right">
                        {period === 'all-time' ? 'Lifetime XP' : `${period} XP`}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#080808]/15 dark:divide-[#F8F7EF]/15 text-sm">
                    {visibleRows.map((row) => {
                      const isSelf = firebaseUser?.uid === row.profile.uid;
                      return (
                        <tr
                          key={row.profile.uid}
                          className={`transition-colors ${
                            isSelf
                              ? 'bg-[#F1F56A]/35 dark:bg-[#F1F56A]/10'
                              : 'hover:bg-[#F8F7EF] dark:hover:bg-[#252525]'
                          }`}
                        >
                          <td className="py-3.5 px-4 font-display text-base tabular-nums text-[#080808] dark:text-[#F1F56A]">
                            #{row.rank}
                          </td>
                          <td className="py-3.5 px-4">
                            <Link
                              to={`/profile/${row.profile.username}`}
                              className="inline-flex items-center gap-3 group"
                            >
                              <AvatarSquare
                                username={row.profile.username}
                                avatarUrl={row.profile.avatarUrl}
                                size="sm"
                              />
                              <span className="font-bold text-[#080808] dark:text-[#F8F7EF] group-hover:underline underline-offset-4">
                                @{row.profile.username}
                              </span>
                              {isSelf && (
                                <span className="border border-[#080808] bg-[#080808] text-[#F1F56A] px-1.5 py-0.5 font-mono text-[10px] font-bold">
                                  YOU
                                </span>
                              )}
                            </Link>
                          </td>
                          <td className="py-3.5 px-4">
                            <RoleBadge
                              level={row.profile.level}
                              title={row.profile.activeRoleTitle}
                              isCustom={Boolean(
                                row.profile.customRoleTitle && row.profile.customRoleUnlocked
                              )}
                            />
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono font-bold tabular-nums text-[#080808] dark:text-[#F1F56A]">
                            {row.score.toLocaleString()} XP
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {hasMore && (
                <div className="flex justify-center pt-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                  >
                    Load more creators ({rows.length - visibleCount} more)
                  </Button>
                </div>
              )}
            </section>
          </>
        )}

        {/* How XP & Resets Work Footer Strip */}
        <section className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-[#080808]/60 dark:text-[#F1F56A]">
                <Calendar className="h-3.5 w-3.5" />
                Slangur XP Economy (IST · Asia/Kolkata)
              </p>
              <h2 className="mt-1 font-display text-2xl text-[#080808] dark:text-[#F8F7EF]">
                HOW CREATORS EARN XP.
              </h2>
            </div>
            <p className="text-xs text-[#080808]/65 dark:text-[#F8F7EF]/65 max-w-md">
              Weekly and monthly standings reset automatically in IST without ever reducing your
              lifetime XP, level, or unlocked role titles.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {XP_GUIDE.map((item) => (
              <div
                key={item.label}
                className="border border-[#080808]/25 dark:border-[#F8F7EF]/20 bg-[#F8F7EF] dark:bg-[#252525] p-3 flex flex-col justify-between gap-1.5"
              >
                <span className="font-mono text-sm font-bold text-[#080808] dark:text-[#F1F56A]">
                  {item.xp}
                </span>
                <span className="text-xs font-semibold leading-snug text-[#080808]/80 dark:text-[#F8F7EF]/80">
                  {item.label}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
