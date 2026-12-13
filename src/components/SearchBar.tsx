import React from 'react';
import { Search, X } from 'lucide-react';

interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit?: () => void;
  placeholder?: string;
  autoFocus?: boolean;
  id?: string;
  className?: string;
}

export function SearchBar({
  value,
  onChange,
  onSubmit,
  placeholder = 'Search words, meanings or vibes...',
  autoFocus = false,
  id = 'slang-search-input',
  className = '',
}: SearchBarProps) {
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit?.();
  };

  return (
    <form onSubmit={handleSubmit} className={`relative flex w-full items-center ${className}`}>
      <label htmlFor={id} className="sr-only">
        Search slang terms and definitions
      </label>
      <Search
        className="pointer-events-none absolute left-4 h-4 w-4 text-[#080808]/60 dark:text-[#F8F7EF]/60"
        strokeWidth={2.2}
      />
      <input
        id={id}
        type="search"
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full min-h-[48px] rounded-[2px] border-2 border-[#080808] bg-[#FFFFFF] py-3 pl-11 pr-11 text-sm sm:text-base font-medium text-[#080808] placeholder:text-[#080808]/45 focus:outline-none focus:ring-2 focus:ring-[#E95B9C] dark:border-[#F8F7EF]/35 dark:bg-[#252525] dark:text-[#F8F7EF] dark:placeholder:text-[#F8F7EF]/45 dark:focus:border-[#F1F56A] dark:focus:ring-[#F1F56A]"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="absolute right-2 flex h-9 w-9 items-center justify-center text-[#080808]/70 hover:text-[#080808] dark:text-[#F8F7EF]/70 dark:hover:text-[#F1F56A] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </form>
  );
}
