import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { SlangEntry } from '../types/slang';
import { CommentsSection } from './CommentsSection';
import { EditorialModal } from './EditorialModal';

interface FeedCommentDrawerProps {
  entry: SlangEntry | null;
  onClose: () => void;
}

/**
 * Reusable modal drawer connecting the Home feed's Comment action directly
 * to Slangur's live Firestore CommentsSection without losing feed scroll position.
 */
export function FeedCommentDrawer({ entry, onClose }: FeedCommentDrawerProps) {
  if (!entry) return null;

  return (
    <EditorialModal
      open={Boolean(entry)}
      onClose={onClose}
      title={entry.term.toUpperCase()}
      subtitle={`By @${entry.creatorUsername} · ${entry.category}`}
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-5">
        <div className="flex items-start justify-between gap-4 border-l-2 border-[#080808] dark:border-[#F1F56A] pl-3.5">
          <p className="text-sm leading-relaxed text-[#080808]/85 dark:text-[#F8F7EF]/85">
            {entry.definition}
          </p>
          <Link
            to={`/slang/${entry.slug}`}
            onClick={onClose}
            className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-[#080808] dark:text-[#F1F56A] underline underline-offset-4 whitespace-nowrap"
          >
            Full entry
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <CommentsSection entry={entry} />
      </div>
    </EditorialModal>
  );
}
