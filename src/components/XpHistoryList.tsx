import { useState } from 'react';
import { History, Lock } from 'lucide-react';
import { formatIstTimestamp } from '../lib/xpLogic';
import { XpProfile, XpTransaction } from '../types/xp';
import { Button } from './Button';
import { RoleBadge } from './RoleBadge';

interface XpHistoryListProps {
  xpProfile: XpProfile;
  transactions: XpTransaction[];
}

const PAGE_SIZE = 15;

export function XpHistoryList({ xpProfile, transactions }: XpHistoryListProps) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const visible = transactions.slice(0, visibleCount);
  const hasMore = visibleCount < transactions.length;

  return (
    <div className="space-y-6">
      {/* Summary Header Strip */}
      <div className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#080808]/60 dark:text-[#F8F7EF]/60">
              Total Lifetime XP
            </span>
            <span className="font-display text-2xl sm:text-3xl tabular-nums text-[#080808] dark:text-[#F1F56A]">
              {xpProfile.xp.toLocaleString()} XP
            </span>
          </div>
          <div className="h-8 w-[2px] bg-[#080808]/15 dark:bg-[#F8F7EF]/15" />
          <div>
            <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#080808]/60 dark:text-[#F8F7EF]/60">
              Current Role
            </span>
            <div className="mt-1">
              <RoleBadge
                level={xpProfile.level}
                title={xpProfile.activeRoleTitle}
                isCustom={Boolean(xpProfile.customRoleTitle && xpProfile.customRoleUnlocked)}
                size="md"
              />
            </div>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#080808]/60 dark:text-[#F8F7EF]/60">
          <Lock className="h-3.5 w-3.5" />
          Read-only verified ledger
        </span>
      </div>

      {/* Transaction Feed */}
      {transactions.length === 0 ? (
        <div className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] p-12 text-center">
          <History className="h-8 w-8 mx-auto text-[#080808]/50 dark:text-[#F1F56A]" />
          <h3 className="mt-4 font-display text-2xl text-[#080808] dark:text-[#F8F7EF]">
            NO XP TRANSACTIONS YET.
          </h3>
          <p className="mt-2 text-sm text-[#080808]/70 dark:text-[#F8F7EF]/70">
            Publish a slang word (+50 XP), share slang (+5 XP), or complete a daily challenge
            (+25 XP) to start building your XP history.
          </p>
        </div>
      ) : (
        <div className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] divide-y divide-[#080808]/15 dark:divide-[#F8F7EF]/15">
          {visible.map((tx) => (
            <div
              key={tx.id}
              className="px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
            >
              <div className="flex items-baseline gap-3 min-w-0">
                <span className="inline-flex shrink-0 items-center border border-[#080808] bg-[#A6DDAA] px-2 py-0.5 font-mono text-xs font-bold tabular-nums text-[#080808]">
                  +{tx.amount} XP
                </span>
                <span className="text-sm font-semibold text-[#080808] dark:text-[#F8F7EF] break-words">
                  {tx.reason}
                </span>
              </div>
              <time
                dateTime={tx.createdAt}
                className="font-mono text-xs text-[#080808]/55 dark:text-[#F8F7EF]/55 shrink-0"
              >
                {formatIstTimestamp(tx.createdAt)} IST
              </time>
            </div>
          ))}
        </div>
      )}

      {hasMore && (
        <div className="flex justify-center">
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
          >
            Load more transactions ({transactions.length - visibleCount} remaining)
          </Button>
        </div>
      )}
    </div>
  );
}
