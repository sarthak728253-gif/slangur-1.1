import { Link, NavLink, useLocation } from 'react-router-dom';
import { Compass, Home, Plus, Trophy, User } from 'lucide-react';
import { useSlang } from '../context/SlangContext';

/**
 * Instagram-style fixed bottom navigation bar for Mobile & Tablet (< 1024px `lg:hidden`).
 * Contains exactly 5 destinations: Home, Explore, Create (prominent center), Leaderboard, Profile.
 * Never rendered simultaneously with DesktopSidebar.
 */
export function MobileBottomNav() {
  const { currentUser } = useSlang();
  const location = useLocation();

  const isProfileActive =
    location.pathname === '/profile' ||
    (currentUser &&
      location.pathname.toLowerCase() === `/profile/${currentUser.username.toLowerCase()}`);

  const itemClass = (isActive: boolean) =>
    `relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-[10px] font-bold tracking-tight transition-colors ${
      isActive
        ? 'text-[#080808] dark:text-[#F1F56A]'
        : 'text-[#080808]/60 dark:text-[#F8F7EF]/60 hover:text-[#080808] dark:hover:text-[#F8F7EF]'
    }`;

  return (
    <nav
      aria-label="Mobile bottom navigation"
      data-testid="mobile-bottom-nav"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#F8F7EF]/98 dark:bg-[#101010]/98 backdrop-blur-sm pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-5 items-center h-16 max-w-xl mx-auto px-1">
        {/* 1. Home */}
        <NavLink to="/" end className={({ isActive }) => itemClass(isActive)}>
          {({ isActive }) => (
            <>
              <Home className="h-5 w-5" strokeWidth={isActive ? 2.6 : 2} />
              <span>Home</span>
              {isActive && (
                <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[3px] bg-[#080808] dark:bg-[#F1F56A]" />
              )}
            </>
          )}
        </NavLink>

        {/* 2. Explore */}
        <NavLink to="/explore" className={({ isActive }) => itemClass(isActive)}>
          {({ isActive }) => (
            <>
              <Compass className="h-5 w-5" strokeWidth={isActive ? 2.6 : 2} />
              <span>Explore</span>
              {isActive && (
                <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[3px] bg-[#080808] dark:bg-[#F1F56A]" />
              )}
            </>
          )}
        </NavLink>

        {/* 3. Create (Prominent Central Action) */}
        <NavLink
          to="/submit"
          aria-label="Create slang"
          className="flex flex-col items-center justify-center min-h-[48px]"
        >
          {({ isActive }) => (
            <span
              className={`flex h-11 w-12 items-center justify-center rounded-[2px] border-2 border-[#080808] transition-transform active:scale-95 ${
                isActive
                  ? 'bg-[#E95B9C] text-[#080808] dark:border-[#E95B9C]'
                  : 'bg-[#F1F56A] text-[#080808] dark:border-[#F1F56A] editorial-shadow-sm'
              }`}
            >
              <Plus className="h-6 w-6" strokeWidth={2.8} />
            </span>
          )}
        </NavLink>

        {/* 4. Leaderboard */}
        <NavLink to="/leaderboard" className={({ isActive }) => itemClass(isActive)}>
          {({ isActive }) => (
            <>
              <Trophy className="h-5 w-5" strokeWidth={isActive ? 2.6 : 2} />
              <span className="truncate max-w-full">Leaderboard</span>
              {isActive && (
                <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[3px] bg-[#080808] dark:bg-[#F1F56A]" />
              )}
            </>
          )}
        </NavLink>

        {/* 5. Profile */}
        <Link to="/profile" className={itemClass(Boolean(isProfileActive))}>
          {currentUser?.avatarUrl ? (
            <img
              src={currentUser.avatarUrl}
              alt={`@${currentUser.username}`}
              className={`h-5 w-5 object-cover border ${
                isProfileActive
                  ? 'border-[#080808] dark:border-[#F1F56A]'
                  : 'border-[#080808]/40 dark:border-[#F8F7EF]/40'
              }`}
            />
          ) : (
            <User className="h-5 w-5" strokeWidth={isProfileActive ? 2.6 : 2} />
          )}
          <span>Profile</span>
          {isProfileActive && (
            <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[3px] bg-[#080808] dark:bg-[#F1F56A]" />
          )}
        </Link>
      </div>
    </nav>
  );
}
