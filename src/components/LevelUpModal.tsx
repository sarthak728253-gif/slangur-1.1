import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Crown, Sparkles, Trophy, X } from 'lucide-react';
import { useXp } from '../context/XpContext';
import { getRoleConfigForLevel } from '../lib/xpLogic';
import { Button } from './Button';

export function LevelUpModal() {
  const { activeCelebration, dismissCelebration } = useXp();
  const navigate = useNavigate();

  useEffect(() => {
    if (!activeCelebration) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        void dismissCelebration();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeCelebration, dismissCelebration]);

  if (!activeCelebration) return null;

  const handleGoToProfile = async (focusCustomRole = false) => {
    await dismissCelebration();
    navigate(focusCustomRole ? '/profile#custom-role' : '/profile');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#080808]/80 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="level-up-modal-title"
      onClick={() => void dismissCelebration()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="levelup-pop relative w-full max-w-lg border-2 border-[#080808] dark:border-[#F1F56A] bg-[#F1F56A] dark:bg-[#1C1C1C] editorial-shadow overflow-hidden"
      >
        <button
          type="button"
          onClick={() => void dismissCelebration()}
          aria-label="Close level-up celebration"
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center border-2 border-[#080808] dark:border-[#F8F7EF]/40 bg-[#FFFFFF] dark:bg-[#252525] text-[#080808] dark:text-[#F8F7EF] hover:bg-[#080808] hover:text-[#F1F56A] transition-colors cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="p-7 sm:p-9">
          <div className="inline-flex items-center gap-2 border-2 border-[#080808] bg-[#080808] text-[#F1F56A] px-3 py-1.5 text-xs font-mono font-bold uppercase tracking-[0.14em]">
            {activeCelebration.newLevel === 7 ? (
              <Crown className="h-3.5 w-3.5 text-[#F1F56A]" />
            ) : (
              <Trophy className="h-3.5 w-3.5 text-[#E95B9C]" />
            )}
            LEVEL UP!
          </div>

          <p className="mt-5 font-mono text-xs sm:text-sm font-bold uppercase tracking-[0.18em] text-[#080808]/75 dark:text-[#F1F56A]">
            LEVEL{' '}
            {activeCelebration.newLevel < 10
              ? `0${activeCelebration.newLevel}`
              : activeCelebration.newLevel}{' '}
            UNLOCKED
          </p>

          <h2
            id="level-up-modal-title"
            className="mt-1.5 font-display text-4xl sm:text-5xl leading-[0.94] tracking-[-0.03em] text-[#080808] dark:text-[#F8F7EF] uppercase"
          >
            {activeCelebration.defaultRole}
          </h2>

          <div className="mt-5 border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#252525] p-4 flex items-center justify-between gap-4">
            <div>
              <span className="block font-mono text-[11px] font-bold uppercase tracking-wider text-[#080808]/60 dark:text-[#F8F7EF]/60">
                Milestone Achieved
              </span>
              <span className="font-display text-xl sm:text-2xl text-[#080808] dark:text-[#F1F56A]">
                {activeCelebration.requiredXp.toLocaleString()} XP ACHIEVED
              </span>
            </div>
            <div className="text-right">
              <span className="block font-mono text-[11px] font-bold uppercase tracking-wider text-[#080808]/60 dark:text-[#F8F7EF]/60">
                Lifetime XP
              </span>
              <span className="font-mono text-base font-bold text-[#080808] dark:text-[#F8F7EF]">
                {activeCelebration.totalXp.toLocaleString()} XP
              </span>
            </div>
          </div>

          <p className="mt-4 text-sm sm:text-base font-medium leading-relaxed text-[#080808]/85 dark:text-[#F8F7EF]/85">
            {getRoleConfigForLevel(activeCelebration.newLevel).unlockNote}
          </p>

          {activeCelebration.unlockedCustomTitle && (
            <div className="mt-4 border-2 border-[#080808] bg-[#E95B9C] text-[#080808] p-4 flex items-start gap-3">
              <Sparkles className="h-5 w-5 shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm font-semibold leading-snug">
                <strong>Custom Role Title Permanently Unlocked!</strong> Create your own personal
                Slangur role title (up to 20 characters) right on your profile.
              </div>
            </div>
          )}

          <div className="mt-7 flex flex-wrap items-center gap-3">
            {activeCelebration.unlockedCustomTitle ? (
              <Button
                type="button"
                variant="primary"
                size="lg"
                onClick={() => void handleGoToProfile(true)}
              >
                <Sparkles className="h-4 w-4" />
                Customize Role Title
                <ArrowRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button
                type="button"
                variant="primary"
                size="lg"
                onClick={() => void handleGoToProfile(false)}
              >
                View Profile
                <ArrowRight className="h-4 w-4" />
              </Button>
            )}

            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={() => void dismissCelebration()}
            >
              Keep exploring
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
