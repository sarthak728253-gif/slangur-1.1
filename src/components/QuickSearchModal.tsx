import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { useSlang } from '../context/SlangContext';
import { filterAndSortSlang } from '../lib/slangLogic';
import { EditorialModal } from './EditorialModal';

interface QuickSearchModalProps {
  open: boolean;
  onClose: () => void;
}

export function QuickSearchModal({ open, onClose }: QuickSearchModalProps) {
  const { entries, ensureSlangArchiveLoaded } = useSlang();
  const [quickQuery, setQuickQuery] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    if (open) {
      void ensureSlangArchiveLoaded();
    } else {
      setQuickQuery('');
    }
  }, [open, ensureSlangArchiveLoaded]);

  const quickResults = quickQuery.trim()
    ? filterAndSortSlang(entries, { query: quickQuery, sort: 'trending' }).slice(0, 6)
    : entries.slice(0, 5);

  const handleQuickSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickQuery.trim();
    onClose();
    navigate(q ? `/explore?q=${encodeURIComponent(q)}` : '/explore');
  };

  return (
    <EditorialModal
      open={open}
      onClose={onClose}
      title="FIND A WORD."
      subtitle="Search live slang, definitions, or contributor handles."
    >
      <form onSubmit={handleQuickSearchSubmit} className="space-y-4">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#080808]/60 dark:text-[#F8F7EF]/60"
            strokeWidth={2.2}
          />
          <input
            type="search"
            autoFocus
            value={quickQuery}
            onChange={(e) => setQuickQuery(e.target.value)}
            placeholder="Try “delulu”, “aura”, “side quest”..."
            className="w-full h-12 pl-10 pr-4 border-2 border-[#080808] dark:border-[#F8F7EF]/35 bg-[#FFFFFF] dark:bg-[#252525] text-sm font-medium text-[#080808] dark:text-[#F8F7EF] placeholder:text-[#080808]/45 dark:placeholder:text-[#F8F7EF]/45 focus:outline-none focus:border-[#E95B9C]"
          />
        </div>

        <div className="divide-y divide-[#080808]/12 dark:divide-[#F8F7EF]/12 border-t border-b border-[#080808]/15 dark:border-[#F8F7EF]/15">
          {quickResults.length === 0 ? (
            <p className="py-6 text-sm text-[#080808]/70 dark:text-[#F8F7EF]/70">
              No matches yet — press Enter to search Explore or define it yourself.
            </p>
          ) : (
            quickResults.map((item) => (
              <Link
                key={item.id}
                to={`/slang/${item.slug}`}
                onClick={onClose}
                className="flex items-baseline justify-between gap-4 py-3 hover:bg-[#F1F56A]/45 dark:hover:bg-[#252525] px-2 -mx-2 transition-colors"
              >
                <div className="min-w-0">
                  <span className="font-display text-base text-[#080808] dark:text-[#F8F7EF]">
                    {item.term}
                  </span>
                  <span className="ml-2 text-xs text-[#080808]/65 dark:text-[#F8F7EF]/65 line-clamp-1">
                    {item.definition}
                  </span>
                </div>
                <span className="font-mono text-xs font-semibold text-[#080808]/70 dark:text-[#F1F56A] shrink-0">
                  +{item.score}
                </span>
              </Link>
            ))
          )}
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          <button
            type="submit"
            className="text-xs font-bold underline underline-offset-4 text-[#080808] dark:text-[#F1F56A] cursor-pointer"
          >
            See all results in Explore →
          </button>
          <Link
            to="/submit"
            onClick={onClose}
            className="text-xs font-semibold text-[#080808]/75 hover:text-[#080808] dark:text-[#F8F7EF]/75 dark:hover:text-[#F1F56A]"
          >
            Can’t find it? Create it +
          </Link>
        </div>
      </form>
    </EditorialModal>
  );
}
