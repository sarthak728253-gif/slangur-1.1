import React, { useEffect, useState } from 'react';
import { Globe, Lock, LogIn } from 'lucide-react';
import { useSlang } from '../context/SlangContext';
import { Button } from './Button';
import { EditorialModal } from './EditorialModal';
import { editorialInputClass, FormField } from './FormField';

export function AuthModal() {
  const {
    authModalOpen,
    authModalReason,
    closeAuthModal,
    signInWithGoogle,
    needsOnboarding,
    suggestedUsername,
    completeOnboarding,
    signOutUser,
  } = useSlang();

  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Onboarding state
  const [handle, setHandle] = useState('');
  const [bio, setBio] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    if (needsOnboarding && suggestedUsername) {
      setHandle(suggestedUsername);
    }
  }, [needsOnboarding, suggestedUsername]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      const result = await signInWithGoogle();
      if (!result.ok && result.error) {
        setAuthError(result.error);
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleCompleteOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSavingProfile(true);
    try {
      const result = await completeOnboarding({
        username: handle,
        bio,
        isPublic,
      });
      if (!result.ok && result.error) {
        setAuthError(result.error);
      }
    } finally {
      setSavingProfile(false);
    }
  };

  if (needsOnboarding) {
    return (
      <EditorialModal
        open={true}
        onClose={() => {}}
        title="CLAIM YOUR HANDLE."
        subtitle="Pick a unique @username to publish slang, raise or drag words, and join Slangur."
      >
        <form onSubmit={handleCompleteOnboarding} className="space-y-5">
          <FormField
            id="onboarding-username"
            label="Username"
            required
            error={authError ?? undefined}
            helper="3–24 characters. Letters, numbers, dots, underscores, or hyphens."
          >
            <div className="relative flex items-center">
              <span className="pointer-events-none absolute left-4 font-mono text-sm font-semibold text-[#080808]/55 dark:text-[#F8F7EF]/55">
                @
              </span>
              <input
                id="onboarding-username"
                type="text"
                value={handle}
                onChange={(e) => {
                  setHandle(e.target.value);
                  if (authError) setAuthError(null);
                }}
                placeholder="your.handle"
                className={`${editorialInputClass} pl-9`}
                autoFocus
              />
            </div>
          </FormField>

          <FormField
            id="onboarding-bio"
            label="Short bio"
            optionalHint="Optional"
            charCount={bio.length}
            maxLength={180}
          >
            <textarea
              id="onboarding-bio"
              rows={2}
              maxLength={180}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Totally optional — add a quick line about your vibe."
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
                onClick={() => setIsPublic(true)}
                aria-pressed={isPublic}
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer ${
                  isPublic
                    ? 'bg-[#080808] text-[#F1F56A] dark:bg-[#F1F56A] dark:text-[#080808]'
                    : 'text-[#080808] dark:text-[#F8F7EF]'
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                Public
              </button>
              <button
                type="button"
                onClick={() => setIsPublic(false)}
                aria-pressed={!isPublic}
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer ${
                  !isPublic
                    ? 'bg-[#080808] text-[#F1F56A] dark:bg-[#F1F56A] dark:text-[#080808]'
                    : 'text-[#080808] dark:text-[#F8F7EF]'
                }`}
              >
                <Lock className="h-3.5 w-3.5" />
                Private
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#080808]/15 dark:border-[#F8F7EF]/15">
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="text-xs font-semibold text-[#080808]/65 hover:text-[#080808] dark:text-[#F8F7EF]/65 dark:hover:text-[#F1F56A] underline underline-offset-4 cursor-pointer"
            >
              Sign out instead
            </button>
            <Button type="submit" variant="primary" size="md" disabled={savingProfile}>
              {savingProfile ? 'Saving handle...' : 'Enter Slangur →'}
            </Button>
          </div>
        </form>
      </EditorialModal>
    );
  }

  return (
    <EditorialModal
      open={authModalOpen}
      onClose={() => {
        setAuthError(null);
        closeAuthModal();
      }}
      title="JOIN SLANGUR."
      subtitle={
        authModalReason ||
        'Sign in with Google to publish new words, raise or drag entries, and customize your handle.'
      }
      maxWidthClass="max-w-md"
    >
      <div className="space-y-5">
        <div className="border border-[#080808]/20 dark:border-[#F8F7EF]/20 bg-[#FFFFFF] dark:bg-[#252525] p-5 space-y-2 text-sm text-[#080808]/80 dark:text-[#F8F7EF]/80">
          <p className="font-bold text-[#080808] dark:text-[#F8F7EF]">
            One click to participate
          </p>
          <p>
            Your words, raises, drags, and profile sync live across devices. You choose your own
            public or private @username after signing in.
          </p>
        </div>

        {authError && (
          <p role="alert" className="text-xs sm:text-sm font-semibold text-[#C2185B] dark:text-[#E95B9C]">
            {authError}
          </p>
        )}

        <Button
          type="button"
          variant="primary"
          size="lg"
          className="w-full"
          disabled={signingIn}
          onClick={handleGoogleSignIn}
        >
          <LogIn className="h-4 w-4" />
          {signingIn ? 'Opening Google sign-in...' : 'Continue with Google'}
        </Button>

        <p className="text-center text-xs text-[#080808]/55 dark:text-[#F8F7EF]/55">
          Browsing and searching Slangur is always open without an account.
        </p>
      </div>
    </EditorialModal>
  );
}
