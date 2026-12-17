import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ExternalLink,
  Flag,
  LogIn,
  MessageSquare,
  Shield,
  Trash2,
  XCircle,
} from 'lucide-react';
import { Button, LinkButton } from '../components/Button';
import { editorialInputClass } from '../components/FormField';
import { HandUnderline } from '../components/Stickers';
import { useSlang } from '../context/SlangContext';
import { formatShortDate } from '../lib/slangLogic';
import { ReportStatus } from '../types/slang';

type AdminTab = 'reports' | 'slang' | 'comments';
type ReportFilter = 'open' | 'resolved' | 'dismissed' | 'all';

export function AdminModerationPage() {
  const {
    authReady,
    firebaseUser,
    isAdmin,
    openAuthModal,
    cloudEntries,
    entries,
    adminReports,
    adminComments,
    moderateReport,
    deleteSlangEntry,
    removeSlangAndResolveReport,
    deleteComment,
    watchSlangArchive,
    watchAdminQueues,
  } = useSlang();

  useEffect(() => {
    if (!isAdmin) return;
    const unsubArchive = watchSlangArchive();
    const unsubQueues = watchAdminQueues();
    return () => {
      unsubArchive();
      unsubQueues();
    };
  }, [isAdmin, watchSlangArchive, watchAdminQueues]);

  const [activeTab, setActiveTab] = useState<AdminTab>('reports');
  const [reportFilter, setReportFilter] = useState<ReportFilter>('open');
  const [slangSearch, setSlangSearch] = useState('');
  const [notesByReport, setNotesByReport] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmKey, setConfirmKey] = useState<string | null>(null);

  const openReportsCount = useMemo(
    () => adminReports.filter((r) => r.status === 'open').length,
    [adminReports]
  );

  const reviewedReportsCount = adminReports.length - openReportsCount;

  const filteredReports = useMemo(() => {
    if (reportFilter === 'all') return adminReports;
    return adminReports.filter((r) => r.status === reportFilter);
  }, [adminReports, reportFilter]);

  const filteredCloudSlang = useMemo(() => {
    const q = slangSearch.trim().toLowerCase();
    if (!q) return cloudEntries;
    return cloudEntries.filter(
      (item) =>
        item.term.toLowerCase().includes(q) ||
        item.creatorUsername.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
    );
  }, [cloudEntries, slangSearch]);

  const slugBySlangId = useMemo(() => {
    const map = new Map<string, { slug: string; isCloud: boolean }>();
    entries.forEach((e) => map.set(e.id, { slug: e.slug, isCloud: Boolean(e.isCloud) }));
    return map;
  }, [entries]);

  if (!authReady) {
    return (
      <div className="min-h-[70vh] bg-[#F8F7EF] dark:bg-[#101010] flex items-center justify-center">
        <p className="font-display text-2xl text-[#080808] dark:text-[#F1F56A]">
          CHECKING ACCESS...
        </p>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <section className="min-h-[75vh] bg-[#F1F56A] dark:bg-[#101010] flex items-center">
        <div className="mx-auto max-w-2xl px-4 sm:px-6 py-16 sm:py-24 w-full">
          <div className="border-2 border-[#080808] dark:border-[#F1F56A] bg-[#FFFFFF] dark:bg-[#1C1C1C] p-8 sm:p-12 editorial-shadow">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[#080808]/65 dark:text-[#F1F56A]">
              <Shield className="h-4 w-4 text-[#E95B9C]" />
              Editorial Moderation Desk
            </div>
            <h1 className="mt-3 font-display text-4xl sm:text-5xl leading-[0.94] text-[#080808] dark:text-[#F8F7EF]">
              ADMIN SIGN-IN REQUIRED.
            </h1>
            <p className="mt-4 text-base text-[#080808]/80 dark:text-[#F8F7EF]/80">
              Sign in with your verified Slangur admin Google account to review community reports,
              moderate live slang submissions, and manage comments.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Button
                type="button"
                variant="primary"
                size="lg"
                onClick={() => openAuthModal('Sign in with your admin Google account.')}
              >
                <LogIn className="h-4 w-4" />
                Sign in with Google
              </Button>
              <LinkButton to="/explore" variant="secondary" size="lg">
                Back to Explore
              </LinkButton>
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (!isAdmin) {
    return (
      <section className="min-h-[75vh] bg-[#F8F7EF] dark:bg-[#101010] flex items-center">
        <div className="mx-auto max-w-2xl px-4 sm:px-6 py-20 text-center">
          <Shield className="h-10 w-10 mx-auto text-[#E95B9C]" />
          <h1 className="mt-4 font-display text-4xl sm:text-5xl text-[#080808] dark:text-[#F8F7EF]">
            ADMIN ACCESS ONLY.
          </h1>
          <p className="mt-3 text-base text-[#080808]/75 dark:text-[#F8F7EF]/75">
            This moderation desk is restricted to Slangur administrators.
          </p>
          <div className="mt-8">
            <LinkButton to="/explore" variant="primary">
              Return to Explore
            </LinkButton>
          </div>
        </div>
      </section>
    );
  }

  const handleModerateReport = async (reportId: string, status: ReportStatus) => {
    setBusyId(reportId);
    try {
      await moderateReport(reportId, status, notesByReport[reportId] ?? '');
      setConfirmKey(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveSlangAndResolve = async (slangId: string, reportId: string) => {
    setBusyId(reportId);
    try {
      await removeSlangAndResolveReport(
        slangId,
        reportId,
        notesByReport[reportId] || 'Removed flagged slang entry.'
      );
      setConfirmKey(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteSlang = async (slangId: string) => {
    setBusyId(slangId);
    try {
      await deleteSlangEntry(slangId);
      setConfirmKey(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    setBusyId(commentId);
    try {
      await deleteComment(commentId);
      setConfirmKey(null);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="min-h-[75vh] bg-[#F8F7EF] dark:bg-[#101010]">
      {/* Masthead */}
      <section className="border-b-2 border-[#080808] dark:border-[#F8F7EF]/20 bg-[#F1F56A] dark:bg-[#1C1C1C]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[#080808]/70 dark:text-[#F1F56A]">
            <Shield className="h-4 w-4" />
            Trust &amp; Safety · Admin Desk
          </div>
          <h1 className="mt-2 font-display text-4xl sm:text-6xl leading-[0.94] tracking-[-0.03em] text-[#080808] dark:text-[#F8F7EF]">
            MODERATION DESK.
          </h1>
          <div className="mt-2 w-40">
            <HandUnderline color="#E95B9C" />
          </div>

          {/* KPI Strip */}
          <div className="mt-8 grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#252525] p-4">
              <p className="text-xs font-bold uppercase tracking-[0.1em] text-[#080808]/60 dark:text-[#F8F7EF]/60">
                Open Reports
              </p>
              <p className="mt-1 font-display text-3xl text-[#E95B9C] tabular-nums">
                {openReportsCount}
              </p>
            </div>
            <div className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#252525] p-4">
              <p className="text-xs font-bold uppercase tracking-[0.1em] text-[#080808]/60 dark:text-[#F8F7EF]/60">
                Reviewed
              </p>
              <p className="mt-1 font-display text-3xl text-[#080808] dark:text-[#F8F7EF] tabular-nums">
                {reviewedReportsCount}
              </p>
            </div>
            <div className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#252525] p-4">
              <p className="text-xs font-bold uppercase tracking-[0.1em] text-[#080808]/60 dark:text-[#F8F7EF]/60">
                Live Cloud Slang
              </p>
              <p className="mt-1 font-display text-3xl text-[#080808] dark:text-[#F1F56A] tabular-nums">
                {cloudEntries.length}
              </p>
            </div>
            <div className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#252525] p-4">
              <p className="text-xs font-bold uppercase tracking-[0.1em] text-[#080808]/60 dark:text-[#F8F7EF]/60">
                Live Comments
              </p>
              <p className="mt-1 font-display text-3xl text-[#080808] dark:text-[#8CCBFA] tabular-nums">
                {adminComments.length}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Moderation Content */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
        {/* Tabs */}
        <div
          role="tablist"
          aria-label="Moderation sections"
          className="flex flex-wrap items-center gap-2 border-b-2 border-[#080808] dark:border-[#F8F7EF]/20"
        >
          {(
            [
              { id: 'reports', label: 'Reports Queue', count: openReportsCount },
              { id: 'slang', label: 'Live Slang', count: cloudEntries.length },
              { id: 'comments', label: 'Recent Comments', count: adminComments.length },
            ] as { id: AdminTab; label: string; count: number }[]
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`px-5 py-3 text-sm font-bold whitespace-nowrap -mb-[2px] border-t-2 border-x-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-[#080808] dark:border-[#F1F56A] bg-[#FFFFFF] dark:bg-[#1C1C1C] text-[#080808] dark:text-[#F1F56A]'
                    : 'border-transparent text-[#080808]/65 hover:text-[#080808] dark:text-[#F8F7EF]/65 dark:hover:text-[#F8F7EF]'
                }`}
              >
                {tab.label}
                <span className="ml-2 font-mono text-xs tabular-nums opacity-75">{tab.count}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: REPORTS QUEUE */}
        {activeTab === 'reports' && (
          <div role="tabpanel" className="mt-8 space-y-6">
            <div className="flex flex-wrap items-center gap-2">
              {(['open', 'resolved', 'dismissed', 'all'] as ReportFilter[]).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setReportFilter(status)}
                  aria-pressed={reportFilter === status}
                  className={`px-3.5 py-2 text-xs font-bold uppercase tracking-[0.08em] border transition-colors cursor-pointer ${
                    reportFilter === status
                      ? 'border-[#080808] bg-[#080808] text-[#F1F56A] dark:border-[#F1F56A] dark:bg-[#F1F56A] dark:text-[#080808]'
                      : 'border-[#080808]/30 dark:border-[#F8F7EF]/25 text-[#080808]/75 dark:text-[#F8F7EF]/75 hover:border-[#080808]'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>

            {filteredReports.length === 0 ? (
              <div className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] p-12 text-center">
                <Flag className="h-7 w-7 mx-auto text-[#080808]/45 dark:text-[#F1F56A]/60" />
                <h2 className="mt-3 font-display text-2xl text-[#080808] dark:text-[#F8F7EF]">
                  QUEUE CLEAR.
                </h2>
                <p className="mt-1 text-sm text-[#080808]/70 dark:text-[#F8F7EF]/70">
                  No {reportFilter === 'all' ? '' : `${reportFilter} `}reports right now.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredReports.map((report) => {
                  const target = slugBySlangId.get(report.slangId);
                  const isBusy = busyId === report.id;
                  const removeConfirmKey = `remove-${report.id}`;

                  return (
                    <div
                      key={report.id}
                      className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] p-5 sm:p-6 space-y-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span
                              className={`px-2 py-0.5 font-bold uppercase tracking-[0.08em] border ${
                                report.status === 'open'
                                  ? 'border-[#080808] bg-[#E95B9C] text-[#080808]'
                                  : report.status === 'resolved'
                                    ? 'border-[#080808] bg-[#A6DDAA] text-[#080808]'
                                    : 'border-[#080808]/35 bg-[#F8F7EF] text-[#080808]/75 dark:bg-[#252525] dark:text-[#F8F7EF]/75'
                              }`}
                            >
                              {report.status}
                            </span>
                            <span className="font-mono text-[#080808]/60 dark:text-[#F8F7EF]/60">
                              {formatShortDate(report.createdAt)}
                            </span>
                            <span className="text-[#080808]/65 dark:text-[#F8F7EF]/65">
                              Reported by{' '}
                              <Link
                                to={`/profile/${report.reportedBy}`}
                                className="font-bold text-[#080808] dark:text-[#F1F56A] underline underline-offset-2"
                              >
                                @{report.reportedBy}
                              </Link>
                            </span>
                          </div>

                          <h3 className="font-display text-2xl text-[#080808] dark:text-[#F8F7EF] flex items-center gap-2">
                            {report.slangTerm}
                            {target && (
                              <Link
                                to={`/slang/${target.slug}`}
                                className="inline-flex items-center gap-1 text-xs font-sans font-semibold text-[#080808]/70 hover:text-[#080808] dark:text-[#F1F56A] underline underline-offset-4"
                              >
                                View entry
                                <ExternalLink className="h-3.5 w-3.5" />
                              </Link>
                            )}
                          </h3>
                          <p className="text-sm font-bold text-[#C2185B] dark:text-[#E95B9C]">
                            Reason: {report.reason}
                          </p>
                          {report.details && (
                            <p className="text-sm text-[#080808]/80 dark:text-[#F8F7EF]/80">
                              “{report.details}”
                            </p>
                          )}
                          {report.resolutionNote && report.status !== 'open' && (
                            <p className="text-xs font-medium text-[#080808]/65 dark:text-[#F8F7EF]/65 pt-1">
                              Moderation note: {report.resolutionNote}
                            </p>
                          )}
                        </div>
                      </div>

                      {report.status === 'open' && (
                        <div className="pt-4 border-t border-[#080808]/15 dark:border-[#F8F7EF]/15 space-y-3">
                          <input
                            type="text"
                            maxLength={200}
                            value={notesByReport[report.id] ?? ''}
                            onChange={(e) =>
                              setNotesByReport((prev) => ({
                                ...prev,
                                [report.id]: e.target.value,
                              }))
                            }
                            placeholder="Optional moderation note (internal record)..."
                            className={editorialInputClass}
                          />

                          <div className="flex flex-wrap items-center gap-2.5">
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              disabled={isBusy}
                              onClick={() => void handleModerateReport(report.id, 'dismissed')}
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Dismiss report
                            </Button>

                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={isBusy}
                              onClick={() => void handleModerateReport(report.id, 'resolved')}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Mark resolved
                            </Button>

                            {target?.isCloud &&
                              (confirmKey === removeConfirmKey ? (
                                <span className="inline-flex items-center gap-2 ml-auto">
                                  <Button
                                    type="button"
                                    variant="accent"
                                    size="sm"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleRemoveSlangAndResolve(report.slangId, report.id)
                                    }
                                  >
                                    {isBusy ? 'Removing...' : 'Confirm delete slang'}
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => setConfirmKey(null)}
                                  >
                                    Cancel
                                  </Button>
                                </span>
                              ) : (
                                <Button
                                  type="button"
                                  variant="primary"
                                  size="sm"
                                  disabled={isBusy}
                                  onClick={() => setConfirmKey(removeConfirmKey)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Remove slang &amp; resolve
                                </Button>
                              ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: LIVE CLOUD SLANG */}
        {activeTab === 'slang' && (
          <div role="tabpanel" className="mt-8 space-y-5">
            <div className="max-w-md">
              <input
                type="search"
                value={slangSearch}
                onChange={(e) => setSlangSearch(e.target.value)}
                placeholder="Filter live cloud slang by term, handle, or category..."
                className={editorialInputClass}
              />
            </div>

            {filteredCloudSlang.length === 0 ? (
              <div className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] p-10 text-center">
                <p className="font-display text-xl text-[#080808] dark:text-[#F8F7EF]">
                  NO LIVE SUBMISSIONS MATCH.
                </p>
                <p className="mt-1 text-sm text-[#080808]/70 dark:text-[#F8F7EF]/70">
                  Community-published cloud slang entries will appear here for moderation.
                </p>
              </div>
            ) : (
              <div className="divide-y-2 divide-[#080808]/15 dark:divide-[#F8F7EF]/15 border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C]">
                {filteredCloudSlang.map((entry) => {
                  const delKey = `slang-${entry.id}`;
                  const isBusy = busyId === entry.id;
                  return (
                    <div
                      key={entry.id}
                      className="p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#080808]/65 dark:text-[#F8F7EF]/65">
                          <span className="font-bold text-[#080808] dark:text-[#F1F56A]">
                            {entry.category}
                          </span>
                          <span>·</span>
                          <span>@{entry.creatorUsername}</span>
                          <span>·</span>
                          <span className="font-mono">{formatShortDate(entry.createdAt)}</span>
                          <span>·</span>
                          <span className="font-mono font-semibold">Score {entry.score}</span>
                        </div>
                        <Link
                          to={`/slang/${entry.slug}`}
                          className="font-display text-xl text-[#080808] dark:text-[#F8F7EF] hover:underline underline-offset-4 inline-block"
                        >
                          {entry.term}
                        </Link>
                        <p className="text-sm text-[#080808]/80 dark:text-[#F8F7EF]/80 line-clamp-2">
                          {entry.definition}
                        </p>
                      </div>

                      <div className="shrink-0">
                        {confirmKey === delKey ? (
                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              variant="accent"
                              size="sm"
                              disabled={isBusy}
                              onClick={() => void handleDeleteSlang(entry.id)}
                            >
                              {isBusy ? 'Deleting...' : 'Confirm delete'}
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => setConfirmKey(null)}
                            >
                              Cancel
                            </Button>
                          </div>
                        ) : (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setConfirmKey(delKey)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Remove
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: RECENT COMMENTS */}
        {activeTab === 'comments' && (
          <div role="tabpanel" className="mt-8">
            {adminComments.length === 0 ? (
              <div className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] p-12 text-center">
                <MessageSquare className="h-7 w-7 mx-auto text-[#080808]/45 dark:text-[#F1F56A]/60" />
                <h2 className="mt-3 font-display text-2xl text-[#080808] dark:text-[#F8F7EF]">
                  NO COMMENTS YET.
                </h2>
                <p className="mt-1 text-sm text-[#080808]/70 dark:text-[#F8F7EF]/70">
                  New comments and replies posted across Slangur will appear here live.
                </p>
              </div>
            ) : (
              <div className="divide-y-2 divide-[#080808]/15 dark:divide-[#F8F7EF]/15 border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C]">
                {adminComments.map((comment) => {
                  const delKey = `cmt-${comment.id}`;
                  const isBusy = busyId === comment.id;
                  return (
                    <div
                      key={comment.id}
                      className="p-5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4"
                    >
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <Link
                            to={`/profile/${comment.authorUsername}`}
                            className="font-bold text-[#080808] dark:text-[#F1F56A] hover:underline"
                          >
                            @{comment.authorUsername}
                          </Link>
                          <span className="text-[#080808]/50 dark:text-[#F8F7EF]/50">on</span>
                          <Link
                            to={`/slang/${comment.slangSlug}`}
                            className="font-bold text-[#080808] dark:text-[#8CCBFA] underline underline-offset-2"
                          >
                            {comment.slangTerm}
                          </Link>
                          {comment.parentId && (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase border border-[#080808]/35 dark:border-[#F8F7EF]/30">
                              Reply
                            </span>
                          )}
                          <span className="font-mono text-[#080808]/55 dark:text-[#F8F7EF]/55">
                            {formatShortDate(comment.createdAt)}
                          </span>
                        </div>
                        <p className="text-sm text-[#080808]/85 dark:text-[#F8F7EF]/85 whitespace-pre-wrap break-words">
                          {comment.body}
                        </p>
                      </div>

                      <div className="shrink-0">
                        {confirmKey === delKey ? (
                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              variant="accent"
                              size="sm"
                              disabled={isBusy}
                              onClick={() => void handleDeleteComment(comment.id)}
                            >
                              {isBusy ? 'Deleting...' : 'Confirm'}
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => setConfirmKey(null)}
                            >
                              Cancel
                            </Button>
                          </div>
                        ) : (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setConfirmKey(delKey)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
