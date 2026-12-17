import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Flame, RefreshCw } from 'lucide-react';
import { useXp } from '../context/XpContext';
import { DailyChallengeType } from '../types/xp';
import { Button } from './Button';

export function DailyChallengesCard() {
  const {
    dailyChallenges,
    challengesLoading,
    istDateKey,
    claimDailyChallenge,
    refreshDailyChallenges,
  } = useXp();
  const [claimingType, setClaimingType] = useState<DailyChallengeType | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    void refreshDailyChallenges();
  }, [refreshDailyChallenges]);

  const handleClaim = async (type: DailyChallengeType, title: string) => {
    if (claimingType) return;
    setClaimingType(type);
    setFeedback(null);
    try {
      const res = await claimDailyChallenge(type);
      if (!res.ok) {
        setFeedback({ type: 'err', text: res.error ?? 'Could not claim reward.' });
      } else {
        setFeedback({ type: 'ok', text: `+25 XP claimed for "${title}"!` });
      }
    } finally {
      setClaimingType(null);
    }
  };

  return (
    <section
      aria-labelledby="daily-challenges-heading"
      className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] p-6 sm:p-8 editorial-shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-[#080808]/65 dark:text-[#F1F56A]">
            <Flame className="h-3.5 w-3.5 text-[#E95B9C]" />
            Daily Challenges · {istDateKey} (IST)
          </p>
          <h2
            id="daily-challenges-heading"
            className="mt-1 font-display text-2xl text-[#080808] dark:text-[#F8F7EF]"
          >
            EARN BONUS +25 XP TODAY.
          </h2>
        </div>

        <button
          type="button"
          onClick={() => void refreshDailyChallenges()}
          disabled={challengesLoading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold border border-[#080808] dark:border-[#F8F7EF]/30 text-[#080808] dark:text-[#F8F7EF] hover:bg-[#F1F56A] hover:text-[#080808] transition-colors cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${challengesLoading ? 'animate-spin' : ''}`} />
          Verify progress
        </button>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`mb-4 border-2 px-4 py-2.5 text-xs sm:text-sm font-semibold ${
            feedback.type === 'err'
              ? 'border-[#E95B9C] bg-[#E95B9C]/10 text-[#C2185B] dark:text-[#E95B9C]'
              : 'border-[#080808] bg-[#A6DDAA] text-[#080808]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {dailyChallenges.map((challenge) => {
          const isClaiming = claimingType === challenge.type;
          return (
            <div
              key={challenge.id}
              className={`border-2 p-4 flex flex-col justify-between gap-4 ${
                challenge.claimed
                  ? 'border-[#080808]/30 dark:border-[#A6DDAA]/40 bg-[#A6DDAA]/20 dark:bg-[#A6DDAA]/10'
                  : challenge.completed
                    ? 'border-[#080808] dark:border-[#F1F56A] bg-[#F1F56A]/35 dark:bg-[#F1F56A]/10'
                    : 'border-[#080808]/25 dark:border-[#F8F7EF]/20 bg-[#F8F7EF] dark:bg-[#252525]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold px-2 py-0.5 border border-[#080808] bg-[#FFFFFF] dark:bg-[#1C1C1C] text-[#080808] dark:text-[#F1F56A]">
                    +{challenge.xpReward} XP
                  </span>
                  {challenge.claimed ? (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#080808] dark:text-[#A6DDAA]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Claimed
                    </span>
                  ) : challenge.completed ? (
                    <span className="text-xs font-bold text-[#080808] dark:text-[#F1F56A]">
                      Ready to claim
                    </span>
                  ) : (
                    <span className="text-[11px] font-semibold text-[#080808]/55 dark:text-[#F8F7EF]/55">
                      Incomplete
                    </span>
                  )}
                </div>

                <h3 className="mt-3 font-display text-lg leading-tight text-[#080808] dark:text-[#F8F7EF]">
                  {challenge.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#080808]/75 dark:text-[#F8F7EF]/75">
                  {challenge.description}
                </p>
              </div>

              <div>
                {challenge.claimed ? (
                  <p className="text-xs font-mono font-semibold text-[#080808]/65 dark:text-[#F8F7EF]/65">
                    Completed today · Resets 00:00 IST
                  </p>
                ) : challenge.completed ? (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    className="w-full"
                    disabled={isClaiming}
                    onClick={() => void handleClaim(challenge.type, challenge.title)}
                  >
                    {isClaiming ? 'Claiming...' : `Claim +${challenge.xpReward} XP`}
                  </Button>
                ) : (
                  <Link
                    to={challenge.actionTo}
                    className="inline-flex w-full items-center justify-center gap-1.5 border-2 border-[#080808] dark:border-[#F8F7EF]/35 bg-[#FFFFFF] dark:bg-[#1C1C1C] px-3 py-2 text-xs font-bold text-[#080808] dark:text-[#F8F7EF] hover:bg-[#080808] hover:text-[#FFFFFF] dark:hover:bg-[#F1F56A] dark:hover:text-[#080808] transition-colors"
                  >
                    {challenge.actionLabel}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
