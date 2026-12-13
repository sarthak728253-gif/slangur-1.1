import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { formatShortDate } from '../lib/slangLogic';
import { SlangEntry } from '../types/slang';
import { EditorialImage } from './EditorialImage';
import { VoteControls } from './VoteControls';

interface SlangCardProps {
  entry: SlangEntry;
  variant?: 'standard' | 'wide';
  showImage?: boolean;
  showExample?: boolean;
  className?: string;
}

const ACCENT_UNDERLINE: Record<NonNullable<SlangEntry['accentColor']>, string> = {
  pink: 'decoration-[#E95B9C]',
  blue: 'decoration-[#8CCBFA]',
  mint: 'decoration-[#A6DDAA]',
  acid: 'decoration-[#080808] dark:decoration-[#F1F56A]',
};

export function SlangCard({
  entry,
  variant = 'standard',
  showImage = true,
  showExample = false,
  className = '',
}: SlangCardProps) {
  const accentUnderline = ACCENT_UNDERLINE[entry.accentColor ?? 'pink'];

  if (variant === 'wide' && entry.imageUrl && showImage) {
    return (
      <article
        className={`group grid grid-cols-1 md:grid-cols-12 border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#252525] transition-transform duration-200 hover:-translate-y-0.5 ${className}`}
      >
        <Link
          to={`/slang/${entry.slug}`}
          className="md:col-span-5 block overflow-hidden border-b-2 md:border-b-0 md:border-r-2 border-[#080808] dark:border-[#F8F7EF]/25"
        >
          <EditorialImage
            src={entry.imageUrl}
            alt={`Editorial visual for ${entry.term}`}
            fallbackLabel={entry.term}
            accent={entry.accentColor}
            className="h-56 md:h-full w-full"
            imgClassName="group-hover:scale-[1.03]"
          />
        </Link>

        <div className="md:col-span-7 flex flex-col justify-between p-6 sm:p-7 gap-5">
          <div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold tracking-wide text-[#080808]/65 dark:text-[#F8F7EF]/65">
              <span>{entry.category}</span>
              <span aria-hidden="true">/</span>
              <Link
                to={`/profile/${entry.creatorUsername}`}
                className="hover:text-[#080808] dark:hover:text-[#F1F56A] underline-offset-2 hover:underline"
              >
                @{entry.creatorUsername}
              </Link>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-[11px]">{formatShortDate(entry.createdAt)}</span>
            </div>

            <Link to={`/slang/${entry.slug}`} className="mt-3 block group/title">
              <h3
                className={`font-display text-3xl sm:text-4xl leading-[0.98] tracking-tight text-[#080808] dark:text-[#F8F7EF] underline decoration-transparent group-hover/title:${accentUnderline} decoration-4 underline-offset-4 transition-colors`}
              >
                {entry.term}
              </h3>
            </Link>

            <p className="mt-3.5 text-sm sm:text-base leading-relaxed text-[#080808]/85 dark:text-[#F8F7EF]/85">
              {entry.definition}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#080808]/15 dark:border-[#F8F7EF]/15">
            <VoteControls slangId={entry.id} term={entry.term} score={entry.score} />
            <Link
              to={`/slang/${entry.slug}`}
              className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-[#080808] dark:text-[#F1F56A] hover:underline underline-offset-4 whitespace-nowrap"
            >
              Read entry
              <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article
      className={`group flex flex-col justify-between border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#252525] transition-transform duration-200 hover:-translate-y-0.5 ${className}`}
    >
      <div>
        {showImage && entry.imageUrl && (
          <Link
            to={`/slang/${entry.slug}`}
            className="block overflow-hidden border-b-2 border-[#080808] dark:border-[#F8F7EF]/25"
          >
            <EditorialImage
              src={entry.imageUrl}
              alt={`Editorial visual for ${entry.term}`}
              fallbackLabel={entry.term}
              accent={entry.accentColor}
              className="aspect-[4/3] w-full"
              imgClassName="group-hover:scale-[1.03]"
            />
          </Link>
        )}

        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-[#080808]/60 dark:text-[#F8F7EF]/60">
            <span>{entry.category}</span>
            <span aria-hidden="true">·</span>
            <Link
              to={`/profile/${entry.creatorUsername}`}
              className="hover:text-[#080808] dark:hover:text-[#F1F56A] underline-offset-2 hover:underline"
            >
              @{entry.creatorUsername}
            </Link>
          </div>

          <Link to={`/slang/${entry.slug}`} className="mt-2.5 block">
            <h3
              className={`font-display text-2xl sm:text-[28px] leading-[1.02] tracking-tight text-[#080808] dark:text-[#F8F7EF] group-hover:underline ${accentUnderline} decoration-4 underline-offset-4`}
            >
              {entry.term}
            </h3>
          </Link>

          <p className="mt-3 text-sm sm:text-[15px] leading-relaxed text-[#080808]/80 dark:text-[#F8F7EF]/80 line-clamp-3">
            {entry.definition}
          </p>

          {showExample && entry.example && (
            <p className="mt-4 pt-4 border-t border-[#080808]/12 dark:border-[#F8F7EF]/12 text-sm italic leading-relaxed text-[#080808]/70 dark:text-[#F8F7EF]/70">
              “{entry.example}”
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 px-5 sm:px-6 pb-5 pt-3 border-t border-[#080808]/12 dark:border-[#F8F7EF]/12">
        <VoteControls slangId={entry.id} term={entry.term} score={entry.score} />
        <Link
          to={`/slang/${entry.slug}`}
          aria-label={`Read full entry for ${entry.term}`}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#080808] dark:text-[#F1F56A] hover:underline underline-offset-4 whitespace-nowrap"
        >
          Open
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </article>
  );
}
