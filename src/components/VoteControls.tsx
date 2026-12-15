import { useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { useSlang } from '../context/SlangContext';

interface VoteControlsProps {
  slangId: string;
  term: string;
  score: number;
  variant?: 'compact' | 'prominent';
  className?: string;
}

export function VoteControls({
  slangId,
  term,
  score,
  variant = 'compact',
  className = '',
}: VoteControlsProps) {
  const { entries, firebaseUser, currentUserVotes, voteOnSlang } = useSlang();
  const [pulsing, setPulsing] = useState(false);
  const [busy, setBusy] = useState(false);
  const isRaised = currentUserVotes[slangId] === 'up';
  const entry = entries.find((e) => e.id === slangId);
  const isOwnCloudSlang = Boolean(
    entry?.isCloud && firebaseUser?.uid && entry.creatorUid === firebaseUser.uid
  );

  const handleRaise = async () => {
    if (busy || isOwnCloudSlang) return;
    setBusy(true);
    setPulsing(true);
    window.setTimeout(() => setPulsing(false), 180);
    try {
      await voteOnSlang(slangId);
    } finally {
      setBusy(false);
    }
  };

  if (variant === 'prominent') {
    return (
      <button
        type="button"
        disabled={busy || isOwnCloudSlang}
        onClick={() => void handleRaise()}
        aria-pressed={isRaised}
        aria-label={isOwnCloudSlang ? `Cannot raise your own slang ${term}` : `Raise ${term}`}
        title={isOwnCloudSlang ? 'You cannot raise your own slang' : isRaised ? 'Remove raise' : 'Raise'}
        data-testid={`raise-btn-${slangId}`}
        className={`inline-flex items-stretch border-2 border-[#080808] dark:border-[#F8F7EF]/40 bg-[#FFFFFF] dark:bg-[#1C1C1C] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#E95B9C] ${
          isOwnCloudSlang ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer group'
        } ${className}`}
      >
        <span
          className={`flex items-center gap-2 px-4 sm:px-5 py-3 text-sm font-semibold transition-colors duration-150 ${
            isOwnCloudSlang
              ? 'text-[#080808] dark:text-[#F8F7EF]'
              : isRaised
                ? 'bg-[#080808] text-[#F1F56A] dark:bg-[#F1F56A] dark:text-[#080808]'
                : 'text-[#080808] group-hover:bg-[#F1F56A]/60 dark:text-[#F8F7EF] dark:group-hover:bg-[#252525]'
          }`}
        >
          <ArrowUp
            className={`h-4 w-4 transition-transform duration-150 ${
              pulsing ? '-translate-y-0.5 scale-110' : ''
            }`}
            strokeWidth={2.5}
          />
          <span className="whitespace-nowrap">{isRaised ? 'Raised' : 'Raise'}</span>
        </span>

        <span
          className="flex min-w-[72px] items-center justify-center border-l-2 border-[#080808] dark:border-[#F8F7EF]/40 px-4 py-3 font-mono text-lg font-semibold tabular-nums text-[#080808] dark:text-[#F8F7EF]"
          aria-live="polite"
          data-testid={`vote-score-${slangId}`}
        >
          {score.toLocaleString()}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled={busy || isOwnCloudSlang}
      onClick={() => void handleRaise()}
      aria-pressed={isRaised}
      aria-label={isOwnCloudSlang ? `Cannot raise your own slang ${term}` : `Raise ${term}`}
      title={isOwnCloudSlang ? 'You cannot raise your own slang' : isRaised ? 'Remove raise' : 'Raise'}
      data-testid={`raise-btn-${slangId}`}
      className={`inline-flex items-stretch border border-[#080808] dark:border-[#F8F7EF]/30 bg-[#FFFFFF] dark:bg-[#1C1C1C] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#E95B9C] ${
        isOwnCloudSlang ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer group'
      } ${className}`}
    >
      <span
        className={`flex h-10 items-center gap-1.5 px-3 text-xs font-semibold transition-colors duration-150 ${
          isOwnCloudSlang
            ? 'text-[#080808] dark:text-[#F8F7EF]'
            : isRaised
              ? 'bg-[#080808] text-[#F1F56A] dark:bg-[#F1F56A] dark:text-[#080808]'
              : 'text-[#080808] group-hover:bg-[#F1F56A] dark:text-[#F8F7EF] dark:group-hover:bg-[#252525]'
        }`}
      >
        <ArrowUp
          className={`h-3.5 w-3.5 transition-transform duration-150 ${
            pulsing ? '-translate-y-0.5 scale-110' : ''
          }`}
          strokeWidth={2.4}
        />
        <span className="whitespace-nowrap">{isRaised ? 'Raised' : 'Raise'}</span>
      </span>

      <span
        className="flex h-10 min-w-[46px] items-center justify-center border-l border-[#080808]/20 dark:border-[#F8F7EF]/15 px-2.5 text-center font-mono text-xs font-semibold tabular-nums text-[#080808] dark:text-[#F8F7EF]"
        aria-live="polite"
        data-testid={`vote-score-${slangId}`}
      >
        {score.toLocaleString()}
      </span>
    </button>
  );
}
