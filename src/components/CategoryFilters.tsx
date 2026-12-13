import { SLANG_CATEGORIES, SlangCategory, SortOption } from '../types/slang';

interface CategoryFiltersProps {
  selectedCategory: SlangCategory | 'All';
  onCategoryChange: (category: SlangCategory | 'All') => void;
  sort: SortOption;
  onSortChange: (sort: SortOption) => void;
  countsByCategory?: Record<string, number>;
}

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: 'trending', label: 'Trending' },
  { value: 'newest', label: 'Newest' },
  { value: 'most-voted', label: 'Most raised' },
];

export function CategoryFilters({
  selectedCategory,
  onCategoryChange,
  sort,
  onSortChange,
}: CategoryFiltersProps) {
  const categories: Array<SlangCategory | 'All'> = ['All', ...SLANG_CATEGORIES];

  return (
    <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between border-b border-[#080808]/20 dark:border-[#F8F7EF]/15 pb-5">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by category">
        {categories.map((cat) => {
          const active = selectedCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => onCategoryChange(cat)}
              aria-pressed={active}
              className={`px-3.5 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 rounded-[2px] border transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E95B9C] ${
                active
                  ? 'bg-[#080808] text-[#F1F56A] border-[#080808] dark:bg-[#F1F56A] dark:text-[#080808] dark:border-[#F1F56A]'
                  : 'bg-[#FFFFFF] text-[#080808] border-[#080808]/25 hover:border-[#080808] dark:bg-[#1C1C1C] dark:text-[#F8F7EF]/85 dark:border-[#F8F7EF]/20 dark:hover:border-[#F1F56A]'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      <div
        className="inline-flex self-start lg:self-auto border border-[#080808] dark:border-[#F8F7EF]/30 bg-[#FFFFFF] dark:bg-[#1C1C1C] shrink-0"
        role="group"
        aria-label="Sort slang"
      >
        {SORT_OPTIONS.map((opt) => {
          const active = sort === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onSortChange(opt.value)}
              aria-pressed={active}
              className={`px-3.5 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#E95B9C] ${
                active
                  ? 'bg-[#080808] text-[#FFFFFF] dark:bg-[#F1F56A] dark:text-[#080808]'
                  : 'text-[#080808]/75 hover:text-[#080808] hover:bg-[#F8F7EF] dark:text-[#F8F7EF]/75 dark:hover:text-[#F8F7EF] dark:hover:bg-[#252525]'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
