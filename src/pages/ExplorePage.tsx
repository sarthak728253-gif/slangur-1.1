import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { LinkButton } from '../components/Button';
import { CategoryFilters } from '../components/CategoryFilters';
import { SearchBar } from '../components/SearchBar';
import { SlangCard } from '../components/SlangCard';
import { useSlang } from '../context/SlangContext';
import { filterAndSortSlang } from '../lib/slangLogic';
import { SLANG_CATEGORIES, SlangCategory, SortOption } from '../types/slang';

export function ExplorePage() {
  const { entries, watchSlangArchive } = useSlang();
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => watchSlangArchive(), [watchSlangArchive]);

  const initialQuery = searchParams.get('q') ?? '';
  const initialCategoryParam = searchParams.get('category');
  const initialCategory: SlangCategory | 'All' =
    initialCategoryParam && SLANG_CATEGORIES.includes(initialCategoryParam as SlangCategory)
      ? (initialCategoryParam as SlangCategory)
      : 'All';
  const initialSortParam = searchParams.get('sort');
  const initialSort: SortOption =
    initialSortParam === 'newest' || initialSortParam === 'most-voted'
      ? initialSortParam
      : 'trending';

  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState<SlangCategory | 'All'>(initialCategory);
  const [sort, setSort] = useState<SortOption>(initialSort);

  // Sync if URL query changes externally (e.g., from header search modal)
  useEffect(() => {
    const urlQ = searchParams.get('q') ?? '';
    if (urlQ !== query) {
      setQuery(urlQ);
    }
    const urlSort = searchParams.get('sort');
    if (urlSort === 'newest' || urlSort === 'most-voted' || urlSort === 'trending') {
      setSort(urlSort);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const updateParams = (nextQ: string, nextCat: SlangCategory | 'All', nextSort: SortOption) => {
    const params = new URLSearchParams();
    if (nextQ.trim()) params.set('q', nextQ.trim());
    if (nextCat !== 'All') params.set('category', nextCat);
    if (nextSort !== 'trending') params.set('sort', nextSort);
    setSearchParams(params, { replace: true });
  };

  const handleQueryChange = (val: string) => {
    setQuery(val);
    updateParams(val, category, sort);
  };

  const handleCategoryChange = (nextCat: SlangCategory | 'All') => {
    setCategory(nextCat);
    updateParams(query, nextCat, sort);
  };

  const handleSortChange = (nextSort: SortOption) => {
    setSort(nextSort);
    updateParams(query, category, nextSort);
  };

  const filteredEntries = useMemo(
    () => filterAndSortSlang(entries, { query, category, sort }),
    [entries, query, category, sort]
  );

  const resetAll = () => {
    setQuery('');
    setCategory('All');
    setSort('trending');
    setSearchParams({}, { replace: true });
  };

  return (
    <div className="min-h-[75vh] bg-[#F8F7EF] dark:bg-[#101010]">
      {/* Editorial Explore Header */}
      <section className="border-b-2 border-[#080808] dark:border-[#F8F7EF]/20 bg-[#F1F56A] dark:bg-[#1C1C1C]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <div className="max-w-3xl">
            <p className="text-xs font-bold tracking-[0.14em] uppercase text-[#080808]/70 dark:text-[#F1F56A]">
              Community Archive
            </p>
            <h1 className="mt-2 font-display text-4xl sm:text-6xl lg:text-[4.25rem] leading-[0.94] tracking-[-0.03em] text-[#080808] dark:text-[#F8F7EF]">
              THE WORLD OF WORDS.
            </h1>
            <p className="mt-4 text-base sm:text-lg font-medium text-[#080808]/80 dark:text-[#F8F7EF]/80 max-w-xl">
              Discover expressions, meanings and words created by the community.
            </p>
          </div>

          <div className="mt-8 max-w-2xl">
            <SearchBar
              id="explore-search-input"
              value={query}
              onChange={handleQueryChange}
              placeholder="Search words, meanings or vibes..."
            />
          </div>
        </div>
      </section>

      {/* Filters & Results Grid */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
        <CategoryFilters
          selectedCategory={category}
          onCategoryChange={handleCategoryChange}
          sort={sort}
          onSortChange={handleSortChange}
        />

        <div className="mt-6 mb-8 flex flex-wrap items-center justify-between gap-4 text-xs sm:text-sm font-medium text-[#080808]/65 dark:text-[#F8F7EF]/65">
          <p data-testid="explore-result-count">
            Showing <span className="font-mono font-semibold tabular-nums text-[#080808] dark:text-[#F1F56A]">{filteredEntries.length}</span>{' '}
            {filteredEntries.length === 1 ? 'word' : 'words'}
            {category !== 'All' ? ` in ${category}` : ''}
            {query.trim() ? ` matching “${query.trim()}”` : ''}
          </p>
          {(query.trim() || category !== 'All' || sort !== 'trending') && (
            <button
              type="button"
              onClick={resetAll}
              className="font-semibold text-[#080808] dark:text-[#F1F56A] underline underline-offset-4 cursor-pointer"
            >
              Reset filters
            </button>
          )}
        </div>

        {filteredEntries.length === 0 ? (
          <div className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] px-6 py-16 text-center">
            <h2 className="font-display text-2xl sm:text-4xl text-[#080808] dark:text-[#F8F7EF]">
              NO SLANG MATCHES THAT VIBE YET.
            </h2>
            <p className="mt-3 max-w-md mx-auto text-sm sm:text-base text-[#080808]/75 dark:text-[#F8F7EF]/75">
              Try a broader keyword, switch categories, or claim the word yourself before someone
              else does.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-4">
              <button
                type="button"
                onClick={resetAll}
                className="px-5 py-2.5 text-sm font-semibold border-2 border-[#080808] dark:border-[#F8F7EF]/40 text-[#080808] dark:text-[#F8F7EF] hover:bg-[#080808] hover:text-[#FFFFFF] dark:hover:bg-[#F8F7EF] dark:hover:text-[#101010] transition-colors cursor-pointer"
              >
                Clear filters
              </button>
              <LinkButton
                to={query.trim() ? `/submit?term=${encodeURIComponent(query.trim())}` : '/submit'}
                variant="primary"
              >
                Submit a word +
              </LinkButton>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
            {filteredEntries.map((entry, idx) => {
              // Vary card sizes on desktop for an authentic editorial rhythm
              const makeWide = Boolean(entry.imageUrl) && idx % 4 === 0 && filteredEntries.length > 2;
              return (
                <SlangCard
                  key={entry.id}
                  entry={entry}
                  variant={makeWide ? 'wide' : 'standard'}
                  showImage={Boolean(entry.imageUrl)}
                  className={makeWide ? 'md:col-span-2' : ''}
                />
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
