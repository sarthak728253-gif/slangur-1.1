import { useMemo, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { LogIn, Menu, Search, Shield, Trophy, User, X } from 'lucide-react';
import { useSlang } from '../context/SlangContext';
import { filterAndSortSlang } from '../lib/slangLogic';
import { EditorialModal } from './EditorialModal';
import { NotificationBell } from './NotificationBell';
import { SearchBar } from './SearchBar';
import { ThemeSwitcher } from './ThemeSwitcher';

export function Navbar() {
  const { currentUser, firebaseUser, isAdmin, entries, openAuthModal, signOutUser } = useSlang();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState('');

  const isHome = location.pathname === '/';

  const quickResults = useMemo(() => {
    if (!quickQuery.trim()) return entries.slice(0, 4);
    return filterAndSortSlang(entries, { query: quickQuery, sort: 'trending' }).slice(0, 5);
  }, [entries, quickQuery]);

  const handleQuickSearchSubmit = () => {
    const trimmed = quickQuery.trim();
    setSearchOpen(false);
    setQuickQuery('');
    navigate(trimmed ? `/explore?q=${encodeURIComponent(trimmed)}` : '/explore');
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-semibold whitespace-nowrap shrink-0 underline-offset-4 transition-colors ${
      isActive
        ? 'text-[#080808] underline decoration-2 dark:text-[#F1F56A]'
        : 'text-[#080808]/80 hover:text-[#080808] hover:underline dark:text-[#F8F7EF]/80 dark:hover:text-[#F1F56A]'
    }`;

  return (
    <>
      {/* Minimal top announcement strip — scrolls away to keep mobile sticky bar super lean */}
      <div className="w-full bg-[#080808] text-[#F1F56A] dark:bg-[#F1F56A] dark:text-[#080808] px-3 sm:px-4 py-2 text-center text-[10px] sm:text-xs font-semibold tracking-[0.06em] sm:tracking-[0.14em] uppercase whitespace-nowrap overflow-hidden text-ellipsis">
        THE INTERNET IS MAKING NEW WORDS — DISCOVER THEM.
      </div>

      {/* Clean editorial top navigation bar */}
      <header
        className={`sticky top-0 z-40 transition-colors duration-200 ${
          isHome
            ? 'border-b border-[#080808]/20 dark:border-[#F8F7EF]/15 bg-[#F1F56A]/95 dark:bg-[#101010]/95 backdrop-blur-sm'
            : 'border-b-2 border-[#080808] dark:border-[#F8F7EF]/20 bg-[#F8F7EF]/95 dark:bg-[#101010]/95 backdrop-blur-sm'
        }`}
      >
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 sm:gap-6 px-4 sm:px-6 lg:px-8">
          {/* Left: lowercase typographic wordmark */}
          <Link
            to="/"
            onClick={() => setMobileMenuOpen(false)}
            className="font-display text-2xl sm:text-[26px] leading-none tracking-[-0.04em] text-[#080808] dark:text-[#F1F56A] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E95B9C]"
          >
            slangur.
          </Link>

          {/* Right: navigation links + utility controls */}
          <div className="flex items-center gap-2 sm:gap-5">
            <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7">
              <NavLink to="/" end className={navLinkClass}>
                Home
              </NavLink>
              <NavLink to="/explore" className={navLinkClass}>
                Explore
              </NavLink>
              <NavLink to="/leaderboard" className={navLinkClass}>
                <span className="inline-flex items-center gap-1.5">
                  <Trophy className="h-3.5 w-3.5" />
                  Leaderboard
                </span>
              </NavLink>
              {isAdmin && (
                <NavLink to="/admin" className={navLinkClass}>
                  <span className="inline-flex items-center gap-1.5">
                    <Shield className="h-3.5 w-3.5 text-[#E95B9C]" />
                    Moderation
                  </span>
                </NavLink>
              )}
              <NavLink
                to="/submit"
                className={({ isActive }) =>
                  `px-3.5 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 rounded-[2px] border transition-colors ${
                    isActive
                      ? 'bg-[#E95B9C] text-[#080808] border-[#080808]'
                      : 'bg-[#080808] text-[#FFFFFF] border-[#080808] hover:bg-[#252525] dark:bg-[#F1F56A] dark:text-[#080808] dark:border-[#F1F56A] dark:hover:bg-[#e5ea52]'
                  }`
                }
              >
                Create +
              </NavLink>
            </nav>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                aria-label="Search slang"
                className="flex h-10 w-10 items-center justify-center rounded-[2px] border border-transparent text-[#080808] hover:border-[#080808] hover:bg-[#080808]/5 dark:text-[#F8F7EF] dark:hover:border-[#F1F56A] dark:hover:text-[#F1F56A] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E95B9C]"
              >
                <Search className="h-[18px] w-[18px]" strokeWidth={2.2} />
              </button>

              <div className="hidden sm:block">
                <ThemeSwitcher />
              </div>

              {firebaseUser && currentUser && <NotificationBell />}

              {firebaseUser && currentUser ? (
                <Link
                  to="/profile"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label={`Profile (@${currentUser.username})`}
                  className="flex h-10 w-10 items-center justify-center rounded-[2px] border border-[#080808]/35 dark:border-[#F8F7EF]/35 overflow-hidden bg-[#FFFFFF] dark:bg-[#252525] text-[#080808] dark:text-[#F8F7EF] hover:border-[#080808] dark:hover:border-[#F1F56A] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E95B9C]"
                >
                  {currentUser.avatarUrl ? (
                    <img
                      src={currentUser.avatarUrl}
                      alt={`@${currentUser.username}`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="font-display text-xs uppercase">
                      {currentUser.username.slice(0, 2)}
                    </span>
                  )}
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => openAuthModal()}
                  className="inline-flex h-10 items-center gap-1.5 px-3 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 rounded-[2px] border border-[#080808] bg-[#FFFFFF] text-[#080808] hover:bg-[#080808] hover:text-[#FFFFFF] dark:border-[#F8F7EF]/35 dark:bg-[#252525] dark:text-[#F8F7EF] dark:hover:border-[#F1F56A] dark:hover:text-[#F1F56A] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E95B9C]"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>Sign in</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                aria-expanded={mobileMenuOpen}
                aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
                className="flex md:hidden h-10 w-10 items-center justify-center rounded-[2px] border border-[#080808] dark:border-[#F8F7EF]/30 text-[#080808] dark:text-[#F8F7EF] cursor-pointer"
              >
                {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile menu panel */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t-2 border-[#080808] dark:border-[#F1F56A] bg-[#F8F7EF] dark:bg-[#1C1C1C] px-4 py-5 space-y-4">
            <nav aria-label="Mobile navigation" className="flex flex-col gap-2">
              <NavLink
                to="/"
                end
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `block px-3 py-2.5 text-base font-display tracking-tight ${
                    isActive
                      ? 'bg-[#F1F56A] text-[#080808]'
                      : 'text-[#080808] dark:text-[#F8F7EF]'
                  }`
                }
              >
                Home
              </NavLink>
              <NavLink
                to="/explore"
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `block px-3 py-2.5 text-base font-display tracking-tight ${
                    isActive
                      ? 'bg-[#F1F56A] text-[#080808]'
                      : 'text-[#080808] dark:text-[#F8F7EF]'
                  }`
                }
              >
                Explore
              </NavLink>
              <NavLink
                to="/leaderboard"
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2 px-3 py-2.5 text-base font-display tracking-tight ${
                    isActive
                      ? 'bg-[#F1F56A] text-[#080808]'
                      : 'text-[#080808] dark:text-[#F8F7EF]'
                  }`
                }
              >
                <Trophy className="h-4 w-4" />
                Leaderboard
              </NavLink>
              <NavLink
                to="/submit"
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `block px-3 py-2.5 text-base font-display tracking-tight ${
                    isActive
                      ? 'bg-[#E95B9C] text-[#080808]'
                      : 'bg-[#080808] text-[#FFFFFF] dark:bg-[#F1F56A] dark:text-[#080808]'
                  }`
                }
              >
                Create +
              </NavLink>
              {isAdmin && (
                <NavLink
                  to="/admin"
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-2 px-3 py-2.5 text-base font-display tracking-tight ${
                      isActive
                        ? 'bg-[#F1F56A] text-[#080808]'
                        : 'text-[#080808] dark:text-[#F8F7EF]'
                    }`
                  }
                >
                  <Shield className="h-4 w-4 text-[#E95B9C]" />
                  Moderation Desk
                </NavLink>
              )}

              {firebaseUser && currentUser ? (
                <>
                  <NavLink
                    to="/profile"
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-2 px-3 py-2.5 text-base font-display tracking-tight ${
                        isActive
                          ? 'bg-[#F1F56A] text-[#080808]'
                          : 'text-[#080808] dark:text-[#F8F7EF]'
                      }`
                    }
                  >
                    <User className="h-4 w-4" />
                    @{currentUser.username}
                  </NavLink>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      void signOutUser();
                    }}
                    className="text-left px-3 py-2 text-sm font-semibold text-[#080808]/75 dark:text-[#F8F7EF]/75 cursor-pointer"
                  >
                    Sign out
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    openAuthModal();
                  }}
                  className="text-left px-3 py-2.5 text-base font-display tracking-tight text-[#080808] dark:text-[#F1F56A] cursor-pointer"
                >
                  Sign in with Google →
                </button>
              )}
            </nav>
            <div className="pt-3 border-t border-[#080808]/15 dark:border-[#F8F7EF]/15">
              <p className="mb-2 text-xs font-semibold text-[#080808]/60 dark:text-[#F8F7EF]/60">
                Appearance
              </p>
              <ThemeSwitcher compact />
            </div>
          </div>
        )}
      </header>

      {/* Quick Search Modal */}
      <EditorialModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        title="SEARCH SLANG."
        subtitle="Jump straight to a word or browse full results in Explore."
      >
        <SearchBar
          id="quick-search-input"
          value={quickQuery}
          onChange={setQuickQuery}
          onSubmit={handleQuickSearchSubmit}
          autoFocus
        />

        <div className="mt-5">
          <p className="text-xs font-semibold text-[#080808]/60 dark:text-[#F8F7EF]/60 mb-3">
            {quickQuery.trim() ? 'Matching words' : 'Trending right now'}
          </p>
          {quickResults.length === 0 ? (
            <div className="border border-[#080808]/20 dark:border-[#F8F7EF]/20 p-5 text-center">
              <p className="text-sm font-medium text-[#080808]/80 dark:text-[#F8F7EF]/80">
                Nothing matched “{quickQuery}” yet.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchOpen(false);
                  navigate(`/submit?term=${encodeURIComponent(quickQuery.trim())}`);
                }}
                className="mt-3 inline-flex items-center px-4 py-2 text-xs font-semibold bg-[#080808] text-[#FFFFFF] dark:bg-[#F1F56A] dark:text-[#080808] cursor-pointer"
              >
                Define “{quickQuery.trim()}” yourself →
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[#080808]/15 dark:divide-[#F8F7EF]/15 border border-[#080808]/20 dark:border-[#F8F7EF]/20 bg-[#FFFFFF] dark:bg-[#252525]">
              {quickResults.map((item) => (
                <li key={item.id}>
                  <Link
                    to={`/slang/${item.slug}`}
                    onClick={() => {
                      setSearchOpen(false);
                      setQuickQuery('');
                    }}
                    className="flex items-start justify-between gap-4 px-4 py-3.5 hover:bg-[#F1F56A]/45 dark:hover:bg-[#1C1C1C] transition-colors"
                  >
                    <div className="min-w-0">
                      <span className="font-display text-lg text-[#080808] dark:text-[#F8F7EF] block">
                        {item.term}
                      </span>
                      <span className="text-xs text-[#080808]/70 dark:text-[#F8F7EF]/70 line-clamp-1">
                        {item.definition}
                      </span>
                    </div>
                    <span className="font-mono text-xs font-semibold tabular-nums text-[#080808]/60 dark:text-[#F1F56A] shrink-0 mt-1">
                      {item.score}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-4 flex justify-end">
            <button
              type="button"
              onClick={handleQuickSearchSubmit}
              className="text-xs font-semibold text-[#080808] dark:text-[#F1F56A] underline underline-offset-4 cursor-pointer"
            >
              View all results in Explore →
            </button>
          </div>
        </div>
      </EditorialModal>
    </>
  );
}
