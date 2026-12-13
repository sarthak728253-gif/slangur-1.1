import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { formatShortDate } from '../lib/slangLogic';
import { SlangEntry } from '../types/slang';
import { EditorialImage } from './EditorialImage';
import { TapeLabelSticker } from './Stickers';
import { VoteControls } from './VoteControls';

interface FeaturedSlangProps {
  entry: SlangEntry;
}

export function FeaturedSlang({ entry }: FeaturedSlangProps) {
  return (
    <article className="group relative flex flex-col justify-between border-2 border-[#080808] dark:border-[#F1F56A] bg-[#FFFFFF] dark:bg-[#1C1C1C] editorial-shadow overflow-hidden">
      <div className="relative">
        {entry.imageUrl && (
          <Link to={`/slang/${entry.slug}`} className="block overflow-hidden border-b-2 border-[#080808] dark:border-[#F8F7EF]/25">
            <EditorialImage
              src={entry.imageUrl}
              alt={`Featured editorial photograph for ${entry.term}`}
              fallbackLabel={entry.term}
              accent="pink"
              className="aspect-[16/10] w-full"
              imgClassName="group-hover:scale-[1.03]"
            />
          </Link>
        )}
        <TapeLabelSticker
          label="WORD OF THE WEEK"
          bgColor="#F1F56A"
          className="absolute top-4 left-4 -rotate-2"
        />
      </div>

      <div className="flex flex-1 flex-col justify-between p-6 sm:p-8 lg:p-9 gap-6">
        <div>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold text-[#080808]/65 dark:text-[#F8F7EF]/65">
            <span>{entry.category}</span>
            <span aria-hidden="true">/</span>
            <Link
              to={`/profile/${entry.creatorUsername}`}
              className="hover:text-[#080808] dark:hover:text-[#F1F56A] hover:underline underline-offset-2"
            >
              @{entry.creatorUsername}
            </Link>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[11px]">{formatShortDate(entry.createdAt)}</span>
          </div>

          <Link to={`/slang/${entry.slug}`} className="mt-3 block">
            <h3 className="font-display text-4xl sm:text-5xl lg:text-6xl leading-[0.94] tracking-tight text-[#080808] dark:text-[#F8F7EF] group-hover:underline decoration-[#E95B9C] decoration-4 underline-offset-4">
              {entry.term}
            </h3>
          </Link>

          <p className="mt-4 text-base sm:text-lg leading-relaxed text-[#080808]/85 dark:text-[#F8F7EF]/85 max-w-xl">
            {entry.definition}
          </p>

          {entry.example && (
            <p className="mt-4 pt-4 border-t border-[#080808]/15 dark:border-[#F8F7EF]/15 text-sm sm:text-base italic text-[#080808]/75 dark:text-[#F8F7EF]/75">
              “{entry.example}”
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-5 border-t-2 border-[#080808]/15 dark:border-[#F8F7EF]/15">
          <VoteControls slangId={entry.id} term={entry.term} score={entry.score} />
          <Link
            to={`/slang/${entry.slug}`}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#080808] dark:text-[#F1F56A] hover:underline underline-offset-4 whitespace-nowrap"
          >
            Read full feature
            <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </article>
  );
}
