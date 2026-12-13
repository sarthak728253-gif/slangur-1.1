import React from 'react';

interface FormFieldProps {
  id: string;
  label: string;
  required?: boolean;
  optionalHint?: string;
  charCount?: number;
  maxLength?: number;
  error?: string;
  helper?: React.ReactNode;
  children: React.ReactNode;
}

export function FormField({
  id,
  label,
  required = false,
  optionalHint,
  charCount,
  maxLength,
  error,
  helper,
  children,
}: FormFieldProps) {
  const overLimit = typeof charCount === 'number' && typeof maxLength === 'number' && charCount > maxLength;

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-4">
        <label
          htmlFor={id}
          className="block text-sm font-bold tracking-tight text-[#080808] dark:text-[#F8F7EF]"
        >
          {label}
          {required && <span className="ml-1 text-[#E95B9C]" aria-hidden="true">*</span>}
          {!required && optionalHint && (
            <span className="ml-2 text-xs font-normal text-[#080808]/55 dark:text-[#F8F7EF]/55">
              ({optionalHint})
            </span>
          )}
        </label>

        {typeof charCount === 'number' && typeof maxLength === 'number' && (
          <span
            className={`font-mono text-xs tabular-nums ${
              overLimit
                ? 'font-semibold text-[#E95B9C]'
                : 'text-[#080808]/55 dark:text-[#F8F7EF]/55'
            }`}
          >
            {charCount}/{maxLength}
          </span>
        )}
      </div>

      {children}

      {error && (
        <p role="alert" className="text-xs sm:text-sm font-semibold text-[#C2185B] dark:text-[#E95B9C]">
          {error}
        </p>
      )}
      {!error && helper && (
        <div className="text-xs text-[#080808]/60 dark:text-[#F8F7EF]/60">{helper}</div>
      )}
    </div>
  );
}

export const editorialInputClass =
  'w-full rounded-[2px] border-2 border-[#080808] bg-[#FFFFFF] px-4 py-3 text-sm sm:text-base font-medium text-[#080808] placeholder:text-[#080808]/40 focus:outline-none focus:ring-2 focus:ring-[#E95B9C] dark:border-[#F8F7EF]/35 dark:bg-[#252525] dark:text-[#F8F7EF] dark:placeholder:text-[#F8F7EF]/40 dark:focus:border-[#F1F56A] dark:focus:ring-[#F1F56A] transition-colors';
