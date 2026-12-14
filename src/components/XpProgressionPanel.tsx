import React, { useEffect, useState } from 'react';
import { Check, Crown, Lock, RotateCcw, Sparkles, Trophy } from 'lucide-react';
import { useXp } from '../context/XpContext';
import {
  CUSTOM_ROLE_MAX_LENGTH,
  CUSTOM_ROLE_UNLOCK_LEVEL,
  CUSTOM_ROLE_UNLOCK_XP,
  getProgressionSnapshot,
  ROLE_LEVELS,
  validateCustomRoleTitle,
} from '../lib/xpLogic';
import { XpProfile } from '../types/xp';
import { Button } from './Button';
import { editorialInputClass } from './FormField';
import { RoleBadge } from './RoleBadge';

interface XpProgressionPanelProps {
  xpProfile: XpProfile;
  isOwner: boolean;
}

export function XpProgressionPanel({ xpProfile, isOwner }: XpProgressionPanelProps) {
  const { saveCustomRoleTitle } = useXp();
  const snapshot = getProgressionSnapshot(xpProfile.xp, xpProfile.unlockedLevels);

  const [draftTitle, setDraftTitle] = useState(xpProfile.customRoleTitle ?? '');
  const [savingTitle, setSavingTitle] = useState(false);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [titleSuccess, setTitleSuccess] = useState<string | null>(null);

  useEffect(() => {
    setDraftTitle(xpProfile.customRoleTitle ?? '');
  }, [xpProfile.customRoleTitle]);

  const handleSaveCustomTitle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner || !snapshot.customRoleUnlocked || savingTitle) return;

    const localCheck = validateCustomRoleTitle(draftTitle);
    if (!localCheck.valid) {
      setTitleError(localCheck.error ?? 'Invalid custom role title.');
      setTitleSuccess(null);
      return;
    }

    setSavingTitle(true);
    setTitleError(null);
    setTitleSuccess(null);
    try {
      const res = await saveCustomRoleTitle(localCheck.sanitized);
      if (!res.ok) {
        setTitleError(res.error ?? 'Could not save custom role title.');
        return;
      }
      setTitleSuccess('Custom role title saved!');
    } finally {
      setSavingTitle(false);
    }
  };

  const handleRestoreDefault = async () => {
    if (!isOwner || !snapshot.customRoleUnlocked || savingTitle) return;
    setSavingTitle(true);
    setTitleError(null);
    setTitleSuccess(null);
    try {
      const res = await saveCustomRoleTitle(null);
      if (!res.ok) {
        setTitleError(res.error ?? 'Could not restore default role.');
        return;
      }
      setDraftTitle('');
      setTitleSuccess(`Restored default title (${snapshot.defaultRole}).`);
    } finally {
      setSavingTitle(false);
    }
  };

  return (
    <section
      aria-labelledby="xp-progression-heading"
      className="border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#FFFFFF] dark:bg-[#1C1C1C] p-6 sm:p-8 editorial-shadow-sm space-y-7"
    >
      {/* Top Level & Lifetime XP Summary */}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#080808]/60 dark:text-[#F1F56A]">
              Creator Progression
            </span>
            <RoleBadge
              level={snapshot.level}
              title={xpProfile.activeRoleTitle}
              isCustom={Boolean(xpProfile.customRoleTitle && snapshot.customRoleUnlocked)}
              size="md"
            />
          </div>

          <h2
            id="xp-progression-heading"
            className="font-display text-2xl sm:text-3xl leading-tight text-[#080808] dark:text-[#F8F7EF]"
          >
            LEVEL {snapshot.level < 10 ? `0${snapshot.level}` : snapshot.level} ·{' '}
            {xpProfile.activeRoleTitle.toUpperCase()}
          </h2>

          {xpProfile.customRoleTitle && snapshot.customRoleUnlocked && (
            <p className="text-xs font-semibold text-[#080808]/65 dark:text-[#F8F7EF]/65">
              Official system rank: <span className="text-[#080808] dark:text-[#F1F56A]">Level {snapshot.level} — {snapshot.defaultRole}</span>
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4 border-2 border-[#080808] dark:border-[#F8F7EF]/25 bg-[#F8F7EF] dark:bg-[#252525] px-5 py-3.5 shrink-0">
          <div>
            <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#080808]/60 dark:text-[#F8F7EF]/60">
              Lifetime XP
            </span>
            <span
              data-testid="profile-lifetime-xp"
              className="font-display text-2xl sm:text-3xl tabular-nums text-[#080808] dark:text-[#F1F56A]"
            >
              {snapshot.xp.toLocaleString()} XP
            </span>
          </div>
          <div className="h-9 w-[2px] bg-[#080808]/15 dark:bg-[#F8F7EF]/15" />
          <div>
            <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#080808]/60 dark:text-[#F8F7EF]/60">
              {snapshot.isMaxLevel ? 'Status' : 'Next Level'}
            </span>
            <span className="font-mono text-sm font-bold text-[#080808] dark:text-[#F8F7EF]">
              {snapshot.isMaxLevel
                ? 'MAX REACHED'
                : `${snapshot.nextLevel?.requiredXp.toLocaleString()} XP`}
            </span>
          </div>
        </div>
      </div>

      {/* Progress Bar Toward Next Level */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-semibold">
          {snapshot.isMaxLevel ? (
            <span className="inline-flex items-center gap-1.5 text-[#080808] dark:text-[#F1F56A] font-bold">
              <Crown className="h-4 w-4 text-[#E95B9C]" />
              Hall of Fame complete — all 7 creator levels permanently unlocked!
            </span>
          ) : (
            <span className="text-[#080808]/80 dark:text-[#F8F7EF]/80">
              Progress to <strong>Level {snapshot.nextLevel?.level} ({snapshot.nextLevel?.defaultRole})</strong>
            </span>
          )}
          <span className="font-mono text-xs font-bold tabular-nums text-[#080808] dark:text-[#F1F56A]">
            {snapshot.isMaxLevel
              ? '100% COMPLETE'
              : `${snapshot.xpRemainingToNext.toLocaleString()} XP needed`}
          </span>
        </div>

        <div
          className="h-5 w-full border-2 border-[#080808] dark:border-[#F8F7EF]/40 bg-[#F8F7EF] dark:bg-[#101010] overflow-hidden"
          role="progressbar"
          aria-valuenow={snapshot.progressPercent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Level progression"
        >
          <div
            className="h-full bg-[#080808] dark:bg-[#F1F56A] transition-all duration-500"
            style={{ width: `${Math.max(snapshot.progressPercent, snapshot.xp > 0 ? 4 : 0)}%` }}
          />
        </div>

        {!snapshot.isMaxLevel && snapshot.nextLevel && (
          <div className="flex items-center justify-between font-mono text-[11px] text-[#080808]/60 dark:text-[#F8F7EF]/60">
            <span>{snapshot.currentLevelMinXp.toLocaleString()} XP (Lv {snapshot.level})</span>
            <span>{snapshot.xp.toLocaleString()} / {snapshot.nextLevel.requiredXp.toLocaleString()} XP</span>
          </div>
        )}
      </div>

      {/* Permanent 7-Level Role Roadmap / Unlocked Achievements */}
      <div className="pt-5 border-t border-[#080808]/15 dark:border-[#F8F7EF]/15">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#080808]/60 dark:text-[#F8F7EF]/60 mb-3.5">
          Unlocked Role Milestones (Permanent)
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
          {ROLE_LEVELS.map((cfg) => {
            const unlocked = snapshot.unlockedLevels.includes(cfg.level);
            const isCurrent = snapshot.level === cfg.level;
            return (
              <div
                key={cfg.level}
                className={`border-2 p-2.5 flex flex-col justify-between gap-1.5 transition-colors ${
                  isCurrent
                    ? 'border-[#080808] dark:border-[#F1F56A] bg-[#F1F56A] dark:bg-[#F1F56A] text-[#080808]'
                    : unlocked
                      ? 'border-[#080808] dark:border-[#F8F7EF]/35 bg-[#F8F7EF] dark:bg-[#252525] text-[#080808] dark:text-[#F8F7EF]'
                      : 'border-[#080808]/20 dark:border-[#F8F7EF]/15 bg-transparent text-[#080808]/45 dark:text-[#F8F7EF]/40'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono text-[10px] font-bold">LV 0{cfg.level}</span>
                  {unlocked ? (
                    cfg.level === 7 ? (
                      <Crown className="h-3.5 w-3.5" />
                    ) : (
                      <Check className="h-3.5 w-3.5" />
                    )
                  ) : (
                    <Lock className="h-3 w-3 opacity-60" />
                  )}
                </div>
                <p className="text-xs font-bold leading-tight">{cfg.defaultRole}</p>
                <span className="font-mono text-[10px] opacity-75">
                  {cfg.requiredXp.toLocaleString()} XP
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Custom Role Title Section (Owner Only — strictly gated at Level 4 / 800 XP) */}
      {isOwner && (
        <div
          id="custom-role"
          className="pt-5 border-t-2 border-[#080808] dark:border-[#F8F7EF]/20"
        >
          {!snapshot.customRoleUnlocked ? (
            <div className="border-2 border-dashed border-[#080808]/35 dark:border-[#F8F7EF]/25 bg-[#F8F7EF] dark:bg-[#252525] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-start gap-3">
                <Lock className="h-5 w-5 shrink-0 mt-0.5 text-[#080808]/60 dark:text-[#F1F56A]" />
                <div>
                  <p className="text-sm font-bold text-[#080808] dark:text-[#F8F7EF]">
                    Custom Role Title — Unlocks at Level {CUSTOM_ROLE_UNLOCK_LEVEL} ({CUSTOM_ROLE_UNLOCK_XP.toLocaleString()} XP)
                  </p>
                  <p className="mt-1 text-xs text-[#080808]/70 dark:text-[#F8F7EF]/70">
                    Reach <strong>Culture Contributor</strong> to craft your own custom display title
                    (up to {CUSTOM_ROLE_MAX_LENGTH} characters). Only{' '}
                    <strong>{Math.max(0, CUSTOM_ROLE_UNLOCK_XP - snapshot.xp).toLocaleString()} XP</strong> to go!
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold px-3 py-1.5 border border-[#080808]/30 dark:border-[#F8F7EF]/25 text-[#080808]/70 dark:text-[#F8F7EF]/70 shrink-0">
                <Trophy className="h-3.5 w-3.5" />
                {snapshot.xp.toLocaleString()} / {CUSTOM_ROLE_UNLOCK_XP} XP
              </span>
            </div>
          ) : (
            <form onSubmit={handleSaveCustomTitle} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-[#080808] dark:text-[#F1F56A]">
                    <Sparkles className="h-3.5 w-3.5 text-[#E95B9C]" />
                    Custom Role Title (Unlocked Permanently)
                  </p>
                  <p className="mt-1 text-xs sm:text-sm text-[#080808]/75 dark:text-[#F8F7EF]/75">
                    Personalize the role badge shown beside your @username. Does not change your
                    official Level {snapshot.level} ({snapshot.defaultRole}) rank.
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-[#080808]/65 dark:text-[#F8F7EF]/65">
                  {draftTitle.trim().length}/{CUSTOM_ROLE_MAX_LENGTH}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  id="custom-role-title-input"
                  type="text"
                  maxLength={CUSTOM_ROLE_MAX_LENGTH}
                  value={draftTitle}
                  onChange={(e) => {
                    setDraftTitle(e.target.value);
                    if (titleError) setTitleError(null);
                    if (titleSuccess) setTitleSuccess(null);
                  }}
                  placeholder={`e.g. Lore Keeper, Vibe Curator (default: ${snapshot.defaultRole})`}
                  className={editorialInputClass}
                />
                <Button type="submit" variant="primary" size="md" disabled={savingTitle}>
                  {savingTitle ? 'Validating...' : 'Save title'}
                </Button>
                {xpProfile.customRoleTitle && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    disabled={savingTitle}
                    onClick={() => void handleRestoreDefault()}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restore default
                  </Button>
                )}
              </div>

              {titleError && (
                <p
                  role="alert"
                  className="border-2 border-[#E95B9C] bg-[#E95B9C]/10 px-3 py-2 text-xs font-semibold text-[#C2185B] dark:text-[#E95B9C]"
                >
                  {titleError}
                </p>
              )}
              {titleSuccess && (
                <p className="text-xs font-bold text-[#080808] dark:text-[#A6DDAA]">
                  {titleSuccess}
                </p>
              )}
            </form>
          )}
        </div>
      )}
    </section>
  );
}
