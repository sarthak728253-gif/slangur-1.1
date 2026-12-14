import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Award, Bell, CheckCheck, Sparkles, Trophy, X, Zap } from 'lucide-react';
import { useXp } from '../context/XpContext';
import { formatIstTimestamp } from '../lib/xpLogic';
import { UserNotification } from '../types/xp';

function NotificationIcon({ kind }: { kind: UserNotification['kind'] }) {
  if (kind === 'level_up') return <Trophy className="h-4 w-4 text-[#E95B9C] shrink-0" />;
  if (kind === 'custom_role_unlock')
    return <Sparkles className="h-4 w-4 text-[#080808] dark:text-[#F1F56A] shrink-0" />;
  if (kind === 'milestone') return <Award className="h-4 w-4 text-[#8CCBFA] shrink-0" />;
  return <Zap className="h-4 w-4 text-[#080808] dark:text-[#F1F56A] shrink-0" />;
}

interface NotificationBellProps {
  align?: 'right' | 'left';
  showLabel?: boolean;
}

export function NotificationBell({ align = 'right', showLabel = false }: NotificationBellProps) {
  const { notifications, unreadNotificationsCount, markNotificationRead, markAllNotificationsRead } =
    useXp();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const inTrigger = triggerRef.current?.contains(target);
      const inPanel = panelRef.current?.contains(target);
      if (!inTrigger && !inPanel) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const handleOpenNotification = async (item: UserNotification) => {
    setOpen(false);
    if (!item.read) {
      await markNotificationRead(item.id);
    }
    navigate(item.linkTo || '/profile');
  };

  const panelContent = (
    <div
      ref={panelRef}
      role="region"
      aria-label="In-app notifications"
      data-testid="notifications-panel"
      className={
        align === 'left'
          ? 'fixed left-3 right-3 top-[64px] lg:absolute lg:left-full lg:right-auto lg:top-auto lg:bottom-0 lg:ml-3 lg:w-[360px] border-2 border-[#080808] dark:border-[#F1F56A] bg-[#F8F7EF] dark:bg-[#1C1C1C] editorial-shadow z-50'
          : 'fixed left-3 right-3 top-[64px] sm:left-auto sm:right-4 sm:w-[360px] border-2 border-[#080808] dark:border-[#F1F56A] bg-[#F8F7EF] dark:bg-[#1C1C1C] editorial-shadow z-50'
      }
    >
      <div className="flex items-center justify-between gap-2 border-b-2 border-[#080808] dark:border-[#F8F7EF]/20 bg-[#F1F56A] dark:bg-[#252525] px-4 py-3">
        <span className="font-display text-sm tracking-tight text-[#080808] dark:text-[#F1F56A]">
          NOTIFICATIONS
        </span>
        <div className="flex items-center gap-2.5">
          {unreadNotificationsCount > 0 && (
            <button
              type="button"
              onClick={() => void markAllNotificationsRead()}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#080808] dark:text-[#F8F7EF] hover:underline underline-offset-4 cursor-pointer"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all read
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close notifications"
            className="flex h-7 w-7 items-center justify-center border border-[#080808]/35 dark:border-[#F8F7EF]/30 text-[#080808] dark:text-[#F8F7EF] hover:bg-[#080808] hover:text-[#F1F56A] dark:hover:bg-[#F1F56A] dark:hover:text-[#080808] transition-colors cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="max-h-[min(380px,calc(100vh-190px))] overflow-y-auto divide-y divide-[#080808]/15 dark:divide-[#F8F7EF]/15">
        {notifications.length === 0 ? (
          <div className="px-4 py-8 text-center">
            <p className="text-sm font-semibold text-[#080808] dark:text-[#F8F7EF]">
              All caught up.
            </p>
            <p className="mt-1 text-xs text-[#080808]/65 dark:text-[#F8F7EF]/65">
              Publish slang, earn raises, and unlock new levels to see alerts here.
            </p>
          </div>
        ) : (
          notifications.slice(0, 20).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => void handleOpenNotification(item)}
              className={`w-full text-left px-4 py-3.5 flex items-start gap-3 transition-colors cursor-pointer ${
                item.read
                  ? 'bg-[#FFFFFF] dark:bg-[#1C1C1C] hover:bg-[#F8F7EF] dark:hover:bg-[#252525]'
                  : 'bg-[#F1F56A]/25 dark:bg-[#F1F56A]/10 hover:bg-[#F1F56A]/45 dark:hover:bg-[#F1F56A]/15'
              }`}
            >
              <div className="mt-0.5">
                <NotificationIcon kind={item.kind} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-bold text-[#080808] dark:text-[#F8F7EF]">
                    {item.title}
                  </p>
                  {!item.read && (
                    <span className="mt-1 h-2 w-2 shrink-0 bg-[#E95B9C]" aria-label="Unread" />
                  )}
                </div>
                <p className="mt-0.5 text-xs leading-relaxed text-[#080808]/80 dark:text-[#F8F7EF]/80">
                  {item.message}
                </p>
                <span className="mt-1.5 block font-mono text-[10px] text-[#080808]/55 dark:text-[#F8F7EF]/55">
                  {formatIstTimestamp(item.createdAt)} IST
                </span>
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );

  return (
    <div ref={triggerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`Notifications${unreadNotificationsCount > 0 ? ` (${unreadNotificationsCount} unread)` : ''}`}
        aria-expanded={open}
        className={
          showLabel
            ? 'relative flex w-full items-center gap-3 px-3.5 py-2.5 text-sm font-semibold text-[#080808] hover:bg-[#080808]/6 dark:text-[#F8F7EF] dark:hover:bg-[#F8F7EF]/10 rounded-[2px] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E95B9C]'
            : 'relative flex h-10 w-10 items-center justify-center rounded-[2px] border border-transparent text-[#080808] hover:border-[#080808] hover:bg-[#080808]/5 dark:text-[#F8F7EF] dark:hover:border-[#F1F56A] dark:hover:text-[#F1F56A] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E95B9C]'
        }
      >
        <span className="relative inline-flex shrink-0">
          <Bell className="h-[19px] w-[19px]" strokeWidth={2.2} />
          {unreadNotificationsCount > 0 && (
            <span
              data-testid="unread-notifications-badge"
              className="absolute -right-2 -top-1.5 flex min-w-[17px] h-[17px] items-center justify-center border border-[#080808] bg-[#E95B9C] px-1 font-mono text-[10px] font-bold leading-none text-[#080808]"
            >
              {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
            </span>
          )}
        </span>
        {showLabel && <span>Notifications</span>}
      </button>

      {open &&
        (align === 'right' && typeof document !== 'undefined'
          ? createPortal(panelContent, document.body)
          : panelContent)}
    </div>
  );
}
