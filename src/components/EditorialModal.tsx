import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface EditorialModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidthClass?: string;
}

export function EditorialModal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidthClass = 'max-w-xl',
}: EditorialModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = originalOverflow;
      document.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#080808]/70 p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="editorial-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`relative w-full ${maxWidthClass} max-h-[88vh] overflow-y-auto border-2 border-[#080808] dark:border-[#F1F56A] bg-[#F8F7EF] dark:bg-[#1C1C1C] editorial-shadow`}
      >
        <div className="flex items-start justify-between gap-4 border-b-2 border-[#080808] dark:border-[#F8F7EF]/20 px-6 py-5 bg-[#FFFFFF] dark:bg-[#252525]">
          <div>
            <h2
              id="editorial-modal-title"
              className="font-display text-2xl sm:text-3xl leading-tight tracking-tight text-[#080808] dark:text-[#F8F7EF]"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="mt-1 text-sm text-[#080808]/70 dark:text-[#F8F7EF]/70">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-10 w-10 shrink-0 items-center justify-center border border-[#080808] dark:border-[#F8F7EF]/30 text-[#080808] hover:bg-[#080808] hover:text-[#FFFFFF] dark:text-[#F8F7EF] dark:hover:bg-[#F1F56A] dark:hover:text-[#080808] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}
