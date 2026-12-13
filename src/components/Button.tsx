import React from 'react';
import { Link } from 'react-router-dom';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'accent';
type ButtonSize = 'sm' | 'md' | 'lg';

const BASE_CLASSES =
  'inline-flex items-center justify-center gap-2 font-semibold whitespace-nowrap shrink-0 rounded-[2px] border transition-all duration-150 ease-out active:translate-y-[1px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E95B9C] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#080808] text-[#FFFFFF] border-[#080808] hover:bg-[#252525] dark:bg-[#F1F56A] dark:text-[#080808] dark:border-[#F1F56A] dark:hover:bg-[#e5ea52]',
  secondary:
    'bg-[#FFFFFF] text-[#080808] border-[#080808] hover:bg-[#F1F56A] dark:bg-[#252525] dark:text-[#F8F7EF] dark:border-[#F8F7EF]/30 dark:hover:border-[#F1F56A] dark:hover:text-[#F1F56A]',
  outline:
    'bg-transparent text-[#080808] border-[#080808] hover:bg-[#080808] hover:text-[#FFFFFF] dark:text-[#F8F7EF] dark:border-[#F8F7EF]/40 dark:hover:bg-[#F8F7EF] dark:hover:text-[#101010]',
  accent:
    'bg-[#080808] text-[#FFFFFF] border-[#080808] hover:bg-[#E95B9C] hover:border-[#080808] hover:text-[#080808]',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'px-3.5 py-2 text-xs min-h-[36px]',
  md: 'px-5 py-2.5 text-sm min-h-[42px]',
  lg: 'px-7 py-3.5 text-sm sm:text-base min-h-[48px] tracking-wide',
};

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      className={`${BASE_CLASSES} ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

interface LinkButtonProps {
  to: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  children: React.ReactNode;
}

export function LinkButton({
  to,
  variant = 'primary',
  size = 'md',
  className = '',
  children,
}: LinkButtonProps) {
  return (
    <Link
      to={to}
      className={`${BASE_CLASSES} ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
    >
      {children}
    </Link>
  );
}
