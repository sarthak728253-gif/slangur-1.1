import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Bookmark, Globe, Lock, LogIn, Sparkles, Trash2, Upload } from 'lucide-react';
import { Button, LinkButton } from '../components/Button';
import { DailyChallengesCard } from '../components/DailyChallengesCard';
import { EditorialModal } from '../components/EditorialModal';
import { editorialInputClass, FormField } from '../components/FormField';
import { ProfileHeader } from '../components/ProfileHeader';
import { SlangCard } from '../components/SlangCard';
import { XpHistoryList } from '../components/XpHistoryList';
import { XpProgressionPanel } from '../components/XpProgressionPanel';
import { useSlang } from '../context/SlangContext';
import { useXp } from '../context/XpContext';
import { DEFAULT_AVATAR_IMAGE } from '../data/seedData';
import { uploadImageFile } from '../lib/imageUpload';
import {
  computeProfileStats,
  formatMonthYear,
  isValidEditorialImageUrl,
} from '../lib/slangLogic';
import { UserProfile } from '../types/slang';

type ProfileTab = 'slang' | 'saved' | 'raised' | 'xp-history' | 'about';

export function ProfilePage() {
  const { username } = useParams();
  const {
    entries,
    authReady,
    firebaseUser,
    currentUser,
    currentUserVotes,
    savedRecords,
    followingUids,
    toggleSaveSlang,
    openAuthModal,
    signOutUser,
    getUserByUsername,
    resolveProfileByUsername,
    fetchCloudSlangByCreator,
    ensureSlangArchiveLoaded,
    updateCurrentUserProfile,
    deleteSlangEntry,
  } = useSlang();

  const {
    ownXpProfile,
    xpTransactions,
    getXpProfileByUid,
    getXpProfileByUsername,
    watchXpProfile,
    checkIsFollowing,
    toggleFollowUser,
  } = useXp();

  const cachedProfile = username ? getUserByUsername(username) : currentUser;
  const [resolvedProfile, setResolvedProfile] = useState<UserProfile | null>(null);
  const [resolvingProfile, setResolvingProfile] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!username || cachedProfile) {
      setResolvedProfile(null);
      setResolvingProfile(false);
      return;
    }
    setResolvingProfile(true);
    resolveProfileByUsername(username)
      .then((found) => {
        if (!cancelled) {
          setResolvedProfile(found);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setResolvingProfile(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [username, cachedProfile, resolveProfileByUsername]);

  const profile = cachedProfile ?? (username ? resolvedProfile : null);
  const profileId = profile?.id ?? null;
  const isOwner = Boolean(profile && currentUser && profile.id === currentUser.id);
  const isPrivateVisitorView = Boolean(profile && !isOwner && !profile.isPublic);
  const profileXp = isPrivateVisitorView
    ? null
    : isOwner
      ? ownXpProfile
      : profile
        ? getXpProfileByUid(profile.id) ?? getXpProfileByUsername(profile.username)
        : null;

  const canFollow = Boolean(
    profile && !isOwner && !isPrivateVisitorView && !profile.id.startsWith('usr_')
  );
  const [confirmedFollowing, setConfirmedFollowing] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [followError, setFollowError] = useState<string | null>(null);

  // Live-watch visited public cloud user's xpProfile so followersCount & followingCount stay real-time
  useEffect(() => {
    if (!profileId || isOwner || isPrivateVisitorView || profileId.startsWith('usr_')) return;
    return watchXpProfile(profileId);
  }, [profileId, isOwner, isPrivateVisitorView, watchXpProfile]);

  // Fetch this creator's cloud slangs on demand (skip for private visitor views)
  useEffect(() => {
    if (!profileId || isPrivateVisitorView || profileId.startsWith('usr_')) return;
    void fetchCloudSlangByCreator(profileId);
  }, [profileId, isPrivateVisitorView, fetchCloudSlangByCreator]);

  const isInFollowingList = Boolean(profileId && followingUids.includes(profileId));

  useEffect(() => {
    let cancelled = false;
    setFollowError(null);
    if (!canFollow || !profileId || !firebaseUser) {
      setConfirmedFollowing(false);
      return;
    }
    if (isInFollowingList) {
      setConfirmedFollowing(true);
      return;
    }
    // If the user follows fewer than 100 accounts, followingUids is authoritative and real-time
    if (followingUids.length < 100) {
      setConfirmedFollowing(false);
      return;
    }
    checkIsFollowing(profileId).then((val) => {
      if (!cancelled) setConfirmedFollowing(val);
    });
    return () => {
      cancelled = true;
    };
  }, [canFollow, profileId, firebaseUser, isInFollowingList, followingUids.length, checkIsFollowing]);

  const isFollowing = Boolean(firebaseUser && (isInFollowingList || confirmedFollowing));

  const handleToggleFollow = async () => {
    if (!profile || followBusy) return;
    const desiredFollowing = !isFollowing;
    setFollowBusy(true);
    setFollowError(null);
    try {
      const res = await toggleFollowUser(profile, desiredFollowing);
      if (res.ok) {
        setConfirmedFollowing(res.following);
      } else if (res.error && res.error !== 'Sign in required.') {
        setFollowError(res.error);
      }
    } finally {
      setFollowBusy(false);
    }
  };

  const [activeTab, setActiveTab] = useState<ProfileTab>('slang');
  const [editOpen, setEditOpen] = useState(false);

  // If the signed-in owner opens Saved or Raised and any ID isn't cached yet, load recent archive once
  useEffect(() => {
    if (!isOwner) return;
    if (activeTab !== 'saved' && activeTab !== 'raised') return;
    const loadedIds = new Set(entries.map((e) => e.id));
    const missingSaved = savedRecords.some((rec) => !loadedIds.has(rec.slangId));
    const missingRaised = Object.entries(currentUserVotes).some(
      ([id, dir]) => dir === 'up' && !loadedIds.has(id)
    );
    if (missingSaved || missingRaised) {
      void ensureSlangArchiveLoaded();
    }
  }, [isOwner, activeTab, entries, savedRecords, currentUserVotes, ensureSlangArchiveLoaded]);

  // Edit profile form state
  const [editUsername, setEditUsername] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editIsPublic, setEditIsPublic] = useState(true);
  const [editAvatarUrl, setEditAvatarUrl] = useState<string>('');
  const [editError, setEditError] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [togglingVisibility, setTogglingVisibility] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const avatarFileRef = useRef<HTMLInputElement>(null);

  const openEditModal = () => {
    if (!currentUser) return;
    setEditUsername(currentUser.username);
    setEditBio(currentUser.bio);
    setEditIsPublic(currentUser.isPublic);
    setEditAvatarUrl(currentUser.avatarUrl ?? '');
    setEditError(null);
    setEditOpen(true);
  };

  const authoredSlang = useMemo(() => {
    if (!profile || isPrivateVisitorView) return [];
    return entries
      .filter((e) => e.creatorUsername.toLowerCase() === profile.username.toLowerCase())
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }, [entries, profile, isPrivateVisitorView]);

  const raisedSlang = useMemo(() => {
    if (!isOwner) return [];
    return entries.filter((e) => currentUserVotes[e.id] === 'up');
  }, [entries, isOwner, currentUserVotes]);

  const savedSlangItems = useMemo(() => {
    if (!isOwner) return [];
    const byId = new Map(entries.map((e) => [e.id, e]));
    return savedRecords.map((rec) => ({
      record: rec,
      entry: byId.get(rec.slangId) ?? null,
    }));
  }, [entries, isOwner, savedRecords]);

  const stats = useMemo(() => {
    if (!profile || isPrivateVisitorView) {
      return { publishedCount: 0, totalVotesReceived: 0, contributionsCount: 0 };
    }
    return computeProfileStats(
      profile.username,
      entries,
      isOwner ? currentUserVotes : {}
    );
  }, [profile, isPrivateVisitorView, entries, isOwner, currentUserVotes]);

  // Visiting /profile without a username while signed out
  if (!username && authReady && !firebaseUser) {
    return (
      <section className="min-h-[75vh] bg-[#F1F56A] dark:bg-[#101010] flex items-center">
        <div className="mx-auto max-w-2xl px-4 sm:px-6 py-16 sm:py-24 w-full">
          <div className="border-2 border-[#080808] dark:border-[#F1F56A] bg-[#FFFFFF] dark:bg-[#1C1C1C] p-8 sm:p-12 editorial-shadow">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#080808]/60 dark:text-[#F1F56A]">
              Contributor Profile
            </p>
            <h1 className="mt-3 font-display text-4xl sm:text-6xl leading-[0.94] tracking-tight text-[#080808] dark:text-[#F8F7EF]">
              CLAIM YOUR HANDLE.
            </h1>
            <p className="mt-4 text-base sm:text-lg text-[#080808]/80 dark:text-[#F8F7EF]/80">
              Sign in with Google to publish new slang, raise words, and track your
              contributions under your own @username.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Button
                type="button"
                variant="primary"
                size="lg"
                onClick={() => openAuthModal('Sign in with Google to open your Slangur profile.')}
              >
                <LogIn className="h-4 w-4" />
                Continue with Google
              </Button>
              <LinkButton to="/profile/maya.wav" variant="secondary" size="lg">
                Preview a public profile →
              </LinkButton>
            </div>
          </div>
        </div>
      </section>
    );
  }

  // Loading auth/profile state on /profile or resolving a cloud profile by handle
  if ((!username && (!authReady || (firebaseUser && !currentUser))) || (username && !profile && resolvingProfile)) {
    return (
      <div className="min-h-[70vh] bg-[#F8F7EF] dark:bg-[#101010] flex items-center justify-center">
        <div className="px-4 py-16 text-center">
          <p className="font-display text-2xl text-[#080808] dark:text-[#F1F56A]">
            LOADING PROFILE...
          </p>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-[70vh] bg-[#F8F7EF] dark:bg-[#101010] flex items-center">
        <div className="mx-auto max-w-2xl px-4 py-20 text-center">
          <h1 className="font-display text-4xl sm:text-5xl text-[#080808] dark:text-[#F8F7EF]">
            USER NOT FOUND.
          </h1>
          <p className="mt-3 text-base text-[#080808]/75 dark:text-[#F8F7EF]/75">
            We couldn’t find a contributor with that username.
          </p>
          <div className="mt-7">
            <LinkButton to="/explore" variant="primary">
              Back to Explore
            </LinkButton>
          </div>
        </div>
      </div>
    );
  }

  const trimmedEditAvatar = editAvatarUrl.trim();
  const avatarPreview = isValidEditorialImageUrl(trimmedEditAvatar) ? trimmedEditAvatar : null;

  const handleAvatarFileUpload = async (file: File | undefined) => {
    if (!file) return;
    setEditError(null);
    setUploadingAvatar(true);
    try {
      const res = await uploadImageFile(file);
      if (!res.ok) {
        setEditError(res.error);
        return;
      }
      setEditAvatarUrl(res.url);
    } finally {
      setUploadingAvatar(false);
      if (avatarFileRef.current) avatarFileRef.current.value = '';
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || uploadingAvatar) return;
    if (trimmedEditAvatar && !isValidEditorialImageUrl(trimmedEditAvatar)) {
      setEditError('Upload an image, paste an https:// URL, or leave blank for monogram initials.');
      return;
    }

    setSaving(true);
    setEditError(null);
    try {
      const res = await updateCurrentUserProfile({
        username: editUsername,
        bio: editBio,
        isPublic: editIsPublic,
        avatarUrl: trimmedEditAvatar || null,
      });
      if (!res.ok) {
        setEditError(res.error ?? 'Could not save changes.');
        return;
      }
      setEditOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleQuickVisibilityToggle = async (nextPublic: boolean) => {
    if (!currentUser || togglingVisibility || currentUser.isPublic === nextPublic) return;
    setTogglingVisibility(true);
    try {
      await updateCurrentUserProfile({
        username: currentUser.username,
        bio: currentUser.bio,
        isPublic: nextPublic,
      });
    } finally {
      setTogglingVisibility(false);
    }
  };

  return (
    <div className="min-h-[75vh] bg-[#F8F7EF] dark:bg-[#101010]">
      <ProfileHeader
        profile={profile}
        xpProfile={profileXp}
        stats={stats}
        isOwner={isOwner}
        canFollow={canFollow}
        isFollowing={isFollowing}
        followBusy={followBusy}
        followError={followError}
        onToggleFollow={() => void handleToggleFollow()}
        onEditClick={openEditModal}
        onSignOutClick={isOwner ? () => void signOutUser() : undefined}
      />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-10">
        {isPrivateVisitorView ? (
          <div className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] px-6 py-16 text-center max-w-2xl mx-auto">
            <Lock className="h-8 w-8 mx-auto text-[#080808] dark:text-[#F1F56A]" />
            <h2 className="mt-4 font-display text-2xl sm:text-3xl text-[#080808] dark:text-[#F8F7EF]">
              THIS PROFILE IS PRIVATE.
            </h2>
            <p className="mt-2 text-sm sm:text-base text-[#080808]/75 dark:text-[#F8F7EF]/75">
              @{profile.username} keeps their profile details private. Their public slang entries
              still live across Explore.
            </p>
            <div className="mt-6">
              <LinkButton to="/explore" variant="primary">
                Browse Explore
              </LinkButton>
            </div>
          </div>
        ) : (
          <>
            {/* XP Progression & Role Title Panel */}
            {profileXp && <XpProgressionPanel xpProfile={profileXp} isOwner={isOwner} />}

            {/* Daily Challenges (Owner Only) */}
            {isOwner && <DailyChallengesCard />}

            {/* Editorial Tabs */}
            <div
              role="tablist"
              aria-label="Profile sections"
              className="flex flex-wrap items-center gap-2 border-b-2 border-[#080808] dark:border-[#F8F7EF]/20 pb-0"
            >
              {(
                [
                  { id: 'slang', label: isOwner ? 'My Slang' : 'Slang', count: authoredSlang.length },
                  ...(isOwner
                    ? [{ id: 'saved' as ProfileTab, label: 'Saved', count: savedSlangItems.length }]
                    : []),
                  { id: 'raised', label: 'Raised', count: isOwner ? raisedSlang.length : null },
                  ...(isOwner
                    ? [{ id: 'xp-history' as ProfileTab, label: 'XP History', count: xpTransactions.length }]
                    : []),
                  { id: 'about', label: 'About', count: null },
                ] as { id: ProfileTab; label: string; count: number | null }[]
              ).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-4 sm:px-5 py-3 text-sm font-bold whitespace-nowrap -mb-[2px] border-t-2 border-x-2 transition-colors cursor-pointer ${
                      active
                        ? 'border-[#080808] dark:border-[#F1F56A] bg-[#FFFFFF] dark:bg-[#1C1C1C] text-[#080808] dark:text-[#F1F56A]'
                        : 'border-transparent text-[#080808]/65 hover:text-[#080808] dark:text-[#F8F7EF]/65 dark:hover:text-[#F8F7EF]'
                    }`}
                  >
                    {tab.label}
                    {tab.count !== null && (
                      <span className="ml-2 font-mono text-xs tabular-nums opacity-75">
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Tab Panel: My Slang */}
            {activeTab === 'slang' && (
              <div role="tabpanel" className="mt-8">
                {authoredSlang.length === 0 ? (
                  <div className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] p-12 text-center">
                    <h2 className="font-display text-2xl sm:text-3xl text-[#080808] dark:text-[#F8F7EF]">
                      NO WORDS PUBLISHED YET.
                    </h2>
                    <p className="mt-2 text-sm sm:text-base text-[#080808]/75 dark:text-[#F8F7EF]/75">
                      {isOwner
                        ? 'Drop your first expression and see the community raise it.'
                        : `@${profile.username} hasn’t published any words yet.`}
                    </p>
                    {isOwner && (
                      <div className="mt-6">
                        <LinkButton to="/submit" variant="primary">
                          Create your first slang +
                        </LinkButton>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
                    {authoredSlang.map((entry) => {
                      const canDelete = Boolean(
                        isOwner && entry.isCloud && firebaseUser && entry.creatorUid === firebaseUser.uid
                      );
                      const confirming = confirmDeleteId === entry.id;
                      return (
                        <div key={entry.id} className="flex flex-col gap-2">
                          <SlangCard
                            entry={entry}
                            showImage={Boolean(entry.imageUrl)}
                            className="flex-1"
                          />
                          <div className="flex items-center justify-between gap-2">
                            <Link
                              to={`/studio/${entry.slug}`}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#080808]/75 hover:text-[#080808] dark:text-[#F1F56A]/85 dark:hover:text-[#F1F56A] transition-colors"
                            >
                              <Sparkles className="h-3.5 w-3.5" />
                              Make card
                            </Link>

                            {canDelete && (
                              <div className="flex items-center justify-end gap-2">
                                {confirming ? (
                                  <>
                                    <span className="text-xs font-semibold text-[#080808]/75 dark:text-[#F8F7EF]/75">
                                      Delete “{entry.term}”?
                                    </span>
                                    <button
                                      type="button"
                                      disabled={deletingId === entry.id}
                                      onClick={async () => {
                                        setDeletingId(entry.id);
                                        try {
                                          await deleteSlangEntry(entry.id);
                                        } finally {
                                          setDeletingId(null);
                                          setConfirmDeleteId(null);
                                        }
                                      }}
                                      className="px-2.5 py-1 text-xs font-bold bg-[#E95B9C] text-[#080808] border border-[#080808] hover:bg-[#080808] hover:text-[#FFFFFF] cursor-pointer disabled:opacity-50"
                                    >
                                      {deletingId === entry.id ? 'Deleting...' : 'Confirm'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(null)}
                                      className="px-2 py-1 text-xs font-semibold text-[#080808] dark:text-[#F8F7EF] hover:underline cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(entry.id)}
                                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#080808]/65 hover:text-[#C2185B] dark:text-[#F8F7EF]/65 dark:hover:text-[#E95B9C] transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    Delete word
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Tab Panel: Saved */}
            {activeTab === 'saved' && isOwner && (
              <div role="tabpanel" className="mt-8">
                {savedSlangItems.length === 0 ? (
                  <div className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] p-12 text-center">
                    <Bookmark className="h-7 w-7 mx-auto text-[#080808]/60 dark:text-[#F1F56A]" />
                    <h2 className="mt-3 font-display text-2xl sm:text-3xl text-[#080808] dark:text-[#F8F7EF]">
                      NO SAVED SLANG YET.
                    </h2>
                    <p className="mt-2 text-sm sm:text-base text-[#080808]/75 dark:text-[#F8F7EF]/75">
                      Tap the Save icon on any slang card in your feed to keep a personal stash here.
                    </p>
                    <div className="mt-6">
                      <LinkButton to="/" variant="primary">
                        Browse feed
                      </LinkButton>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
                    {savedSlangItems.map(({ record, entry }) =>
                      entry ? (
                        <div key={record.slangId} className="flex flex-col gap-2">
                          <SlangCard
                            entry={entry}
                            showImage={Boolean(entry.imageUrl)}
                            className="flex-1"
                          />
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => void toggleSaveSlang(entry)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#080808]/70 hover:text-[#C2185B] dark:text-[#F8F7EF]/70 dark:hover:text-[#E95B9C] cursor-pointer"
                            >
                              <Bookmark className="h-3.5 w-3.5" fill="currentColor" />
                              Remove from Saved
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div
                          key={record.slangId}
                          className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] p-5 flex flex-col justify-between gap-4"
                        >
                          <div>
                            <p className="text-xs font-mono text-[#080808]/55 dark:text-[#F8F7EF]/55">
                              Saved entry
                            </p>
                            <Link
                              to={`/slang/${record.slug}`}
                              className="mt-1 block font-display text-2xl text-[#080808] dark:text-[#F8F7EF] hover:underline"
                            >
                              {record.term}
                            </Link>
                          </div>
                          <div className="flex items-center justify-between pt-3 border-t border-[#080808]/12 dark:border-[#F8F7EF]/12">
                            <Link
                              to={`/slang/${record.slug}`}
                              className="text-xs font-bold text-[#080808] dark:text-[#F1F56A] underline underline-offset-4"
                            >
                              Open entry →
                            </Link>
                            <button
                              type="button"
                              onClick={() =>
                                void toggleSaveSlang({
                                  id: record.slangId,
                                  slug: record.slug,
                                  term: record.term,
                                  definition: '',
                                  category: 'Internet Culture',
                                  creatorUsername: 'member',
                                  createdAt: record.createdAt,
                                  score: 0,
                                })
                              }
                              className="text-xs font-semibold text-[#080808]/65 hover:text-[#C2185B] dark:text-[#F8F7EF]/65 cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      )
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Tab Panel: Raised */}
            {activeTab === 'raised' && (
              <div role="tabpanel" className="mt-8">
                {!isOwner ? (
                  <div className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] p-10 text-center">
                    <p className="text-sm sm:text-base text-[#080808]/75 dark:text-[#F8F7EF]/75">
                      Individual raise history is only visible to the account owner.
                    </p>
                  </div>
                ) : raisedSlang.length === 0 ? (
                  <div className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] p-12 text-center">
                    <h2 className="font-display text-2xl sm:text-3xl text-[#080808] dark:text-[#F8F7EF]">
                      NO RAISES YET.
                    </h2>
                    <p className="mt-2 text-sm sm:text-base text-[#080808]/75 dark:text-[#F8F7EF]/75">
                      Raise words across Slangur to collect your favorites here.
                    </p>
                    <div className="mt-6">
                      <LinkButton to="/explore" variant="primary">
                        Explore slang
                      </LinkButton>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
                    {raisedSlang.map((entry) => (
                      <SlangCard key={entry.id} entry={entry} />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Tab Panel: XP History */}
            {activeTab === 'xp-history' && isOwner && profileXp && (
              <div role="tabpanel" className="mt-8">
                <XpHistoryList xpProfile={profileXp} transactions={xpTransactions} />
              </div>
            )}

            {/* Tab Panel: About */}
            {activeTab === 'about' && (
              <div role="tabpanel" className="mt-8 max-w-3xl space-y-6">
                <div className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] p-6 sm:p-8 space-y-6">
                  <div>
                    <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-[#080808]/60 dark:text-[#F1F56A]">
                      Bio
                    </h2>
                    <p className="mt-2 text-base leading-relaxed text-[#080808]/85 dark:text-[#F8F7EF]/85">
                      {profile.bio || 'No bio added yet.'}
                    </p>
                  </div>

                  <div className="pt-5 border-t border-[#080808]/15 dark:border-[#F8F7EF]/15 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                    <div>
                      <span className="text-xs font-semibold text-[#080808]/55 dark:text-[#F8F7EF]/55 block">
                        Member since
                      </span>
                      <span className="font-semibold text-[#080808] dark:text-[#F8F7EF]">
                        {formatMonthYear(profile.joinedAt)}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs font-semibold text-[#080808]/55 dark:text-[#F8F7EF]/55 block">
                        Handle
                      </span>
                      <span className="font-mono font-semibold text-[#080808] dark:text-[#F8F7EF]">
                        @{profile.username}
                      </span>
                    </div>
                  </div>

                  {isOwner && (
                    <div className="pt-5 border-t border-[#080808]/15 dark:border-[#F8F7EF]/15">
                      <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#080808]/60 dark:text-[#F1F56A]">
                        Profile visibility
                      </p>
                      <p className="mt-1 text-sm text-[#080808]/75 dark:text-[#F8F7EF]/75">
                        Choose whether other readers can view your full profile page.
                      </p>
                      <div className="mt-4 inline-flex border-2 border-[#080808] dark:border-[#F8F7EF]/30">
                        <button
                          type="button"
                          disabled={togglingVisibility}
                          onClick={() => void handleQuickVisibilityToggle(true)}
                          aria-pressed={profile.isPublic}
                          className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold cursor-pointer transition-colors disabled:opacity-60 ${
                            profile.isPublic
                              ? 'bg-[#080808] text-[#F1F56A] dark:bg-[#F1F56A] dark:text-[#080808]'
                              : 'bg-transparent text-[#080808] dark:text-[#F8F7EF]'
                          }`}
                        >
                          <Globe className="h-4 w-4" />
                          Public
                        </button>
                        <button
                          type="button"
                          disabled={togglingVisibility}
                          onClick={() => void handleQuickVisibilityToggle(false)}
                          aria-pressed={!profile.isPublic}
                          className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold cursor-pointer transition-colors disabled:opacity-60 ${
                            !profile.isPublic
                              ? 'bg-[#080808] text-[#F1F56A] dark:bg-[#F1F56A] dark:text-[#080808]'
                              : 'bg-transparent text-[#080808] dark:text-[#F8F7EF]'
                          }`}
                        >
                          <Lock className="h-4 w-4" />
                          Private
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {isOwner && (
                  <div className="border border-[#080808]/25 dark:border-[#F8F7EF]/20 bg-[#FFFFFF] dark:bg-[#1C1C1C] px-6 py-4 text-xs sm:text-sm text-[#080808]/75 dark:text-[#F8F7EF]/75 flex flex-wrap items-center justify-between gap-3">
                    <span>
                      Signed in with Google as <strong>@{profile.username}</strong> — your words,
                      raises, and profile edits sync automatically.
                    </span>
                    <Link
                      to="/profile/maya.wav"
                      className="font-semibold text-[#080808] dark:text-[#F1F56A] underline underline-offset-4 whitespace-nowrap"
                    >
                      Preview another profile →
                    </Link>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Edit Profile Modal */}
      <EditorialModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="EDIT PROFILE."
        subtitle="Keep it minimal — only your username is required."
      >
        <form onSubmit={handleSaveProfile} className="space-y-5">
          <div className="flex items-start gap-4">
            <div className="h-16 w-16 shrink-0 overflow-hidden border-2 border-[#080808] dark:border-[#F1F56A] bg-[#FFFFFF] dark:bg-[#252525]">
              {avatarPreview ? (
                <img
                  src={avatarPreview}
                  alt="Avatar preview"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-[#080808] text-[#F1F56A] font-display text-xl">
                  {editUsername.slice(0, 2).toUpperCase() || 'SL'}
                </div>
              )}
            </div>
            <div className="flex-1 space-y-2">
              <label
                htmlFor="edit-avatar-url"
                className="block text-xs font-bold uppercase tracking-[0.08em] text-[#080808]/70 dark:text-[#F8F7EF]/70"
              >
                Avatar URL (optional)
              </label>
              <input
                id="profile-avatar-file-input"
                ref={avatarFileRef}
                type="file"
                accept="image/*"
                disabled={uploadingAvatar}
                onChange={(e) => void handleAvatarFileUpload(e.target.files?.[0])}
                className="sr-only"
              />
              <input
                id="edit-avatar-url"
                type="text"
                value={editAvatarUrl}
                onChange={(e) => {
                  setEditAvatarUrl(e.target.value);
                  if (editError) setEditError(null);
                }}
                placeholder="Upload a photo or paste an https:// link"
                className={editorialInputClass}
              />
              <div className="flex flex-wrap gap-2 pt-0.5">
                <label
                  htmlFor="profile-avatar-file-input"
                  className={`inline-flex items-center justify-center gap-2 font-semibold tracking-tight whitespace-nowrap rounded-[2px] border-2 border-[#080808] bg-[#080808] text-[#FFFFFF] hover:bg-[#E95B9C] hover:text-[#080808] dark:bg-[#F1F56A] dark:text-[#080808] dark:border-[#F1F56A] dark:hover:bg-[#E95B9C] dark:hover:border-[#E95B9C] px-3.5 py-2 text-xs transition-colors duration-150 ${
                    uploadingAvatar ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
                  }`}
                >
                  <Upload className="h-3.5 w-3.5" />
                  {uploadingAvatar ? 'Uploading...' : 'Upload photo'}
                </label>
                {firebaseUser?.photoURL && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setEditAvatarUrl(firebaseUser.photoURL ?? '')}
                  >
                    Google photo
                  </Button>
                )}
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setEditAvatarUrl(DEFAULT_AVATAR_IMAGE)}
                >
                  Editorial portrait
                </Button>
                {editAvatarUrl && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setEditAvatarUrl('')}
                  >
                    Remove
                  </Button>
                )}
              </div>
            </div>
          </div>

          <FormField
            id="edit-username"
            label="Username"
            required
            error={editError ?? undefined}
          >
            <input
              id="edit-username"
              type="text"
              value={editUsername}
              onChange={(e) => {
                setEditUsername(e.target.value);
                if (editError) setEditError(null);
              }}
              className={editorialInputClass}
            />
          </FormField>

          <FormField
            id="edit-bio"
            label="Bio"
            optionalHint="Optional"
            charCount={editBio.length}
            maxLength={180}
          >
            <textarea
              id="edit-bio"
              rows={3}
              maxLength={180}
              value={editBio}
              onChange={(e) => setEditBio(e.target.value)}
              placeholder="A short line about your vibe..."
              className={editorialInputClass}
            />
          </FormField>

          <div className="space-y-2">
            <span className="block text-sm font-bold text-[#080808] dark:text-[#F8F7EF]">
              Profile visibility
            </span>
            <div className="inline-flex border-2 border-[#080808] dark:border-[#F8F7EF]/30">
              <button
                type="button"
                onClick={() => setEditIsPublic(true)}
                aria-pressed={editIsPublic}
                className={`px-4 py-2 text-xs font-semibold cursor-pointer ${
                  editIsPublic
                    ? 'bg-[#080808] text-[#F1F56A] dark:bg-[#F1F56A] dark:text-[#080808]'
                    : 'text-[#080808] dark:text-[#F8F7EF]'
                }`}
              >
                Public
              </button>
              <button
                type="button"
                onClick={() => setEditIsPublic(false)}
                aria-pressed={!editIsPublic}
                className={`px-4 py-2 text-xs font-semibold cursor-pointer ${
                  !editIsPublic
                    ? 'bg-[#080808] text-[#F1F56A] dark:bg-[#F1F56A] dark:text-[#080808]'
                    : 'text-[#080808] dark:text-[#F8F7EF]'
                }`}
              >
                Private
              </button>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-[#080808]/15 dark:border-[#F8F7EF]/15">
            <Button type="button" variant="secondary" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save changes'}
            </Button>
          </div>
        </form>
      </EditorialModal>
    </div>
  );
}
