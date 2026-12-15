import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  Compass,
  Home,
  LogIn,
  PlusSquare,
  Search,
  ShieldAlert,
  Sparkles,
  Trophy,
  User,
} from 'lucide-react';
import { useSlang } from '../context/SlangContext';
import { useXp } from '../context/XpContext';
import { NotificationBell } from './NotificationBell';
import { ThemeSwitcher } from './ThemeSwitcher';

interface DesktopSidebarProps {
  onOpenSearch: () => void;
}

/**
 * Persistent Desktop Left Sidebar (visible exclusively at >= 1024px `lg:flex`).
 * Mirrors the exact 5 primary destinations of MobileBottomNav (Home, Explore, Create,
 * Leaderboard, Profile) plus desktop utility actions. Never overlaps MobileBottomNav.
 */
export function DesktopSidebar({ onOpenSearch }: DesktopSidebarProps) {
  const { authReady, firebaseUser, currentUser, isAdmin, openAuthModal } = useSlang();
  const { ownXpProfile } = useXp();
  const location = useLocation();

  const isProfileActive =
    location.pathname === '/profile' ||
    (currentUser &&
      location.pathname.toLowerCase() === `/profile/${currentUser.username.toLowerCase()}`);

  const navLinkClass = (isActive: boolean) =>
    `flex items-center gap-3.5 px-3.5 py-3 text-[15px] font-bold rounded-[2px] border-2 transition-colors ${
      isActive
        ? 'border-[#080808] dark:border-[#F1F56A] bg-[#080808] text-[#F1F56A] dark:bg-[#F1F56A] dark:text-[#080808]'
        : 'border-transparent text-[#080808] dark:text-[#F8F7EF] hover:bg-[#080808]/6 dark:hover:bg-[#F8F7EF]/10'
    }`;

  return (
    <aside
      aria-label="Desktop sidebar navigation"
      data-testid="desktop-sidebar"
      className="hidden lg:flex lg:flex-col justify-between w-[248px] xl:w-[268px] shrink-0 sticky top-0 h-screen border-r-2 border-[#080808] dark:border-[#F8F7EF]/20 bg-[#F8F7EF] dark:bg-[#101010] px-4 py-6 z-30"
    >
      <div className="space-y-6">
        {/* Brand Masthead */}
        <div className="px-2">
          <Link
            to="/"
            className="font-display text-[2rem] leading-none tracking-[-0.04em] text-[#080808] dark:text-[#F1F56A] hover:opacity-80 transition-opacity inline-block"
            aria-label="Slangur Home"
          >
            slangur.
          </Link>
          <p className="mt-1 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#080808]/55 dark:text-[#F8F7EF]/55">
            Living Internet Lexicon
          </p>
        </div>

        {/* Exact 5 Primary Destinations */}
        <nav aria-label="Primary navigation" className="space-y-1.5">
          <NavLink to="/" end className={({ isActive }) => navLinkClass(isActive)}>
            <Home className="h-5 w-5 shrink-0" strokeWidth={2.3} />
            <span>Home</span>
          </NavLink>

          <NavLink to="/explore" className={({ isActive }) => navLinkClass(isActive)}>
            <Compass className="h-5 w-5 shrink-0" strokeWidth={2.3} />
            <span>Explore</span>
          </NavLink>

          <NavLink
            to="/submit"
            className={({ isActive }) =>
              `flex items-center gap-3.5 px-3.5 py-3 text-[15px] font-bold rounded-[2px] border-2 border-[#080808] transition-colors ${
                isActive
                  ? 'bg-[#E95B9C] text-[#080808] dark:border-[#E95B9C]'
                  : 'bg-[#F1F56A] text-[#080808] hover:bg-[#E95B9C] editorial-shadow-sm dark:border-[#F1F56A]'
              }`
            }
          >
            <PlusSquare className="h-5 w-5 shrink-0" strokeWidth={2.4} />
            <span>Create Slang</span>
          </NavLink>

          <NavLink to="/leaderboard" className={({ isActive }) => navLinkClass(isActive)}>
            <Trophy className="h-5 w-5 shrink-0" strokeWidth={2.3} />
            <span>Leaderboard</span>
          </NavLink>

          <Link to="/profile" className={navLinkClass(Boolean(isProfileActive))}>
            {currentUser?.avatarUrl ? (
              <img
                src={currentUser.avatarUrl}
                alt={`@${currentUser.username}`}
                className="h-5 w-5 shrink-0 object-cover border border-current"
              />
            ) : (
              <User className="h-5 w-5 shrink-0" strokeWidth={2.3} />
            )}
            <span>Profile</span>
          </Link>
        </nav>

        {/* Secondary Utility Actions */}
        <div className="pt-4 border-t border-[#080808]/15 dark:border-[#F8F7EF]/15 space-y-1">
          <button
            type="button"
            onClick={onOpenSearch}
            className="flex w-full items-center gap-3 px-3.5 py-2.5 text-sm font-semibold text-[#080808] hover:bg-[#080808]/6 dark:text-[#F8F7EF] dark:hover:bg-[#F8F7EF]/10 rounded-[2px] transition-colors cursor-pointer"
          >
            <Search className="h-[19px] w-[19px] shrink-0" strokeWidth={2.2} />
            <span>Search</span>
          </button>

          <NavLink
            to="/studio"
            data-testid="sidebar-card-studio-link"
            className={({ isActive }) =>
              `flex items-center gap-3 px-3.5 py-2.5 text-sm font-semibold rounded-[2px] transition-colors ${
                isActive
                  ? 'bg-[#080808] text-[#F1F56A] dark:bg-[#F1F56A] dark:text-[#080808] font-bold'
                  : 'text-[#080808] hover:bg-[#080808]/6 dark:text-[#F8F7EF] dark:hover:bg-[#F8F7EF]/10'
              }`
            }
          >
            <Sparkles className="h-[19px] w-[19px] shrink-0" strokeWidth={2.2} />
            <span>Card Studio</span>
          </NavLink>

          {firebaseUser && currentUser && <NotificationBell align="left" showLabel />}

          {isAdmin && (
            <NavLink
              to="/admin"
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 text-sm font-semibold rounded-[2px] transition-colors ${
                  isActive
                    ? 'bg-[#E95B9C] text-[#080808] font-bold'
                    : 'text-[#080808] hover:bg-[#E95B9C]/25 dark:text-[#F8F7EF] dark:hover:bg-[#E95B9C]/25'
                }`
              }
            >
              <ShieldAlert className="h-[19px] w-[19px] shrink-0" strokeWidth={2.2} />
              <span>Moderation</span>
            </NavLink>
          )}
        </div>
      </div>

      {/* Bottom Theme + Account Strip */}
      <div className="space-y-3 pt-4 border-t border-[#080808]/15 dark:border-[#F8F7EF]/15">
        <div className="flex items-center justify-between px-2">
          <span className="text-xs font-bold uppercase tracking-[0.1em] text-[#080808]/55 dark:text-[#F8F7EF]/55">
            Theme
          </span>
          <ThemeSwitcher />
        </div>

        {authReady && firebaseUser && currentUser ? (
          <Link
            to="/profile"
            className="flex items-center gap-3 border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] p-2.5 hover:border-[#E95B9C] dark:hover:border-[#F1F56A] transition-colors"
          >
            <div className="h-9 w-9 shrink-0 overflow-hidden border border-[#080808] dark:border-[#F1F56A] bg-[#080808] text-[#F1F56A] flex items-center justify-center font-display text-xs">
              {currentUser.avatarUrl ? (
                <img
                  src={currentUser.avatarUrl}
                  alt={`@${currentUser.username}`}
                  className="h-full w-full object-cover"
                />
              ) : (
                currentUser.username.slice(0, 2).toUpperCase()
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-[#080808] dark:text-[#F8F7EF] truncate">
                @{currentUser.username}
              </p>
              <p className="font-mono text-[11px] font-semibold text-[#080808]/65 dark:text-[#F1F56A] truncate">
                {ownXpProfile
                  ? `Lv.${ownXpProfile.level} · ${ownXpProfile.xp.toLocaleString()} XP`
                  : 'View profile'}
              </p>
            </div>
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => openAuthModal()}
            className="flex w-full items-center justify-center gap-2 border-2 border-[#080808] dark:border-[#F1F56A] bg-[#080808] text-[#F1F56A] dark:bg-[#F1F56A] dark:text-[#080808] px-4 py-2.5 text-sm font-bold rounded-[2px] hover:bg-[#E95B9C] hover:text-[#080808] hover:border-[#080808] transition-colors cursor-pointer"
          >
            <LogIn className="h-4 w-4" strokeWidth={2.4} />
            <span>Sign in with Google</span>
          </button>
        )}
      </div>
    </aside>
  );
}
