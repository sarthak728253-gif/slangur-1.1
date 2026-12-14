import { useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { useSlang } from '../context/SlangContext';
import { VoteDirection } from '../types/slang';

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
  const [pulse, setPulse] = useState<'up' | 'down' | null>(null);
  const [busy, setBusy] = useState(false);
  const activeVote = currentUserVotes[slangId];
  const entry = entries.find((e) => e.id === slangId);
  const isOwnCloudSlang = Boolean(
    entry?.isCloud && firebaseUser?.uid && entry.creatorUid === firebaseUser.uid
  );

  const handleVote = async (dir: VoteDirection) => {
    if (busy) return;
    if (dir === 'up' && isOwnCloudSlang) return;
    setBusy(true);
    setPulse(dir);
    window.setTimeout(() => setPulse(null), 180);
    try {
      await voteOnSlang(slangId, dir);
    } finally {
      setBusy(false);
    }
  };

  if (variant === 'prominent') {
    return (
      <div
        className={`inline-flex items-stretch border-2 border-[#080808] dark:border-[#F8F7EF]/40 bg-[#FFFFFF] dark:bg-[#1C1C1C] ${className}`}
        role="group"
        aria-label={`Raise or drag ${term}`}
      >
        <button
          type="button"
          disabled={busy || isOwnCloudSlang}
          onClick={() => void handleVote('up')}
          aria-pressed={activeVote === 'up'}
          aria-label={isOwnCloudSlang ? `Cannot raise your own slang ${term}` : `Raise ${term}`}
          title={isOwnCloudSlang ? 'You cannot raise your own slang' : 'Raise'}
          className={`flex items-center gap-2 px-4 sm:px-5 py-3 text-sm font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#E95B9C] ${
            isOwnCloudSlang
              ? 'opacity-45 cursor-not-allowed text-[#080808] dark:text-[#F8F7EF]'
              : activeVote === 'up'
                ? 'cursor-pointer bg-[#080808] text-[#F1F56A] dark:bg-[#F1F56A] dark:text-[#080808]'
                : 'cursor-pointer text-[#080808] hover:bg-[#F1F56A]/60 dark:text-[#F8F7EF] dark:hover:bg-[#252525]'
          }`}
        >
          <ArrowUp
            className={`h-4 w-4 transition-transform duration-150 ${
              pulse === 'up' ? '-translate-y-0.5 scale-110' : ''
            }`}
            strokeWidth={2.5}
          />
          <span className="whitespace-nowrap">Raise</span>
        </button>

        <div
          className="flex min-w-[76px] items-center justify-center border-x-2 border-[#080808] dark:border-[#F8F7EF]/40 px-4 py-3 font-mono text-lg font-semibold tabular-nums text-[#080808] dark:text-[#F8F7EF]"
          aria-live="polite"
          data-testid={`vote-score-${slangId}`}
        >
          {score.toLocaleString()}
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => void handleVote('down')}
          aria-pressed={activeVote === 'down'}
          aria-label={`Drag ${term}`}
          className={`flex items-center gap-2 px-4 sm:px-5 py-3 text-sm font-semibold transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#E95B9C] ${
            activeVote === 'down'
              ? 'bg-[#E95B9C] text-[#080808]'
              : 'text-[#080808] hover:bg-[#E95B9C]/25 dark:text-[#F8F7EF] dark:hover:bg-[#252525]'
          }`}
        >
          <ArrowDown
            className={`h-4 w-4 transition-transform duration-150 ${
              pulse === 'down' ? 'translate-y-0.5 scale-110' : ''
            }`}
            strokeWidth={2.5}
          />
          <span className="whitespace-nowrap">Drag</span>
        </button>
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center border border-[#080808] dark:border-[#F8F7EF]/30 bg-[#FFFFFF] dark:bg-[#1C1C1C] ${className}`}
      role="group"
      aria-label={`Raise or drag ${term}`}
    >
      <button
        type="button"
        disabled={busy || isOwnCloudSlang}
        onClick={() => void handleVote('up')}
        aria-pressed={activeVote === 'up'}
        aria-label={isOwnCloudSlang ? `Cannot raise your own slang ${term}` : `Raise ${term}`}
        title={isOwnCloudSlang ? 'You cannot raise your own slang' : 'Raise'}
        className={`flex h-10 items-center gap-1 px-2.5 text-xs font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#E95B9C] ${
          isOwnCloudSlang
            ? 'opacity-45 cursor-not-allowed text-[#080808] dark:text-[#F8F7EF]'
            : activeVote === 'up'
              ? 'cursor-pointer bg-[#080808] text-[#F1F56A] dark:bg-[#F1F56A] dark:text-[#080808]'
              : 'cursor-pointer text-[#080808] hover:bg-[#F1F56A] dark:text-[#F8F7EF] dark:hover:bg-[#252525]'
        }`}
      >
        <ArrowUp
          className={`h-3.5 w-3.5 transition-transform duration-150 ${
            pulse === 'up' ? '-translate-y-0.5 scale-110' : ''
          }`}
          strokeWidth={2.4}
        />
        <span className="whitespace-nowrap">Raise</span>
      </button>

      <span
        className="min-w-[46px] border-x border-[#080808]/20 dark:border-[#F8F7EF]/15 px-2 text-center font-mono text-xs font-semibold tabular-nums text-[#080808] dark:text-[#F8F7EF]"
        aria-live="polite"
        data-testid={`vote-score-${slangId}`}
      >
        {score.toLocaleString()}
      </span>

      <button
        type="button"
        disabled={busy}
        onClick={() => void handleVote('down')}
        aria-pressed={activeVote === 'down'}
        aria-label={`Drag ${term}`}
        title="Drag"
        className={`flex h-10 items-center gap-1 px-2.5 text-xs font-semibold transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#E95B9C] ${
          activeVote === 'down'
            ? 'bg-[#E95B9C] text-[#080808]'
            : 'text-[#080808] hover:bg-[#E95B9C]/30 dark:text-[#F8F7EF] dark:hover:bg-[#252525]'
        }`}
      >
        <ArrowDown
          className={`h-3.5 w-3.5 transition-transform duration-150 ${
            pulse === 'down' ? 'translate-y-0.5 scale-110' : ''
          }`}
          strokeWidth={2.4}
        />
        <span className="whitespace-nowrap">Drag</span>
      </button>
    </div>
  );
}
