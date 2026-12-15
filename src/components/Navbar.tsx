import { Link } from 'react-router-dom';
import { LogIn, Search, ShieldAlert, Sparkles } from 'lucide-react';
import { useSlang } from '../context/SlangContext';
import { NotificationBell } from './NotificationBell';
import { ThemeSwitcher } from './ThemeSwitcher';

interface NavbarProps {
  onOpenSearch: () => void;
}

/**
 * Compact sticky top utility bar for Mobile & Tablet (< 1024px `lg:hidden`).
 * Primary 5 destinations live in MobileBottomNav; desktop uses DesktopSidebar.
 * Combined mobile sticky height (56px top + 64px bottom = 120px) stays well under 15% of viewport.
 */
export function Navbar({ onOpenSearch }: NavbarProps) {
  const { authReady, firebaseUser, currentUser, isAdmin, openAuthModal } = useSlang();

  return (
    <header
      data-testid="mobile-top-bar"
      className="lg:hidden sticky top-0 z-30 border-b-2 border-[#080808] dark:border-[#F8F7EF]/20 bg-[#F8F7EF]/98 dark:bg-[#101010]/98 backdrop-blur-sm"
    >
      <div className="px-4 h-14 flex items-center justify-between gap-2">
        <Link
          to="/"
          className="font-display text-[1.6rem] leading-none tracking-[-0.04em] text-[#080808] dark:text-[#F1F56A] hover:opacity-80 transition-opacity shrink-0"
          aria-label="Slangur Home"
        >
          slangur.
        </Link>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search slang"
            className="flex h-10 w-10 items-center justify-center rounded-[2px] text-[#080808] hover:bg-[#080808]/6 dark:text-[#F8F7EF] dark:hover:text-[#F1F56A] transition-colors cursor-pointer"
          >
            <Search className="h-[19px] w-[19px]" strokeWidth={2.2} />
          </button>

          <Link
            to="/studio"
            aria-label="Open Slangur Card Studio"
            title="Card Studio"
            className="flex h-10 w-10 items-center justify-center rounded-[2px] text-[#080808] hover:bg-[#080808]/6 dark:text-[#F8F7EF] dark:hover:text-[#F1F56A] transition-colors"
          >
            <Sparkles className="h-[19px] w-[19px]" strokeWidth={2.2} />
          </Link>

          {firebaseUser && currentUser && <NotificationBell align="right" />}

          {isAdmin && (
            <Link
              to="/admin"
              aria-label="Admin moderation"
              className="flex h-10 w-10 items-center justify-center rounded-[2px] text-[#080808] hover:bg-[#E95B9C]/25 dark:text-[#F8F7EF] dark:hover:text-[#E95B9C] transition-colors"
            >
              <ShieldAlert className="h-[19px] w-[19px]" strokeWidth={2.2} />
            </Link>
          )}

          <ThemeSwitcher />

          {authReady && !firebaseUser && (
            <button
              type="button"
              onClick={() => openAuthModal()}
              className="ml-1 inline-flex h-9 items-center gap-1.5 px-3 text-xs font-bold border-2 border-[#080808] dark:border-[#F1F56A] bg-[#080808] text-[#F1F56A] dark:bg-[#F1F56A] dark:text-[#080808] rounded-[2px] cursor-pointer whitespace-nowrap"
            >
              <LogIn className="h-3.5 w-3.5" strokeWidth={2.4} />
              <span>Sign in</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
