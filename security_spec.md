# Slangur Security Specification (XP, Roles, Leaderboard & Core Platform)

## Core Security Invariants
1. **Default Deny**: All unmatched Firestore paths deny read and write.
2. **Zero PII in Public Collections**: `/profiles`, `/xpProfiles`, `/slang`, `/comments`, and `/usernames` never store email, phone, or private account data.
3. **Zero Client XP Manipulation**:
   - Newly initialized `/xpProfiles/{uid}` documents MUST start at strictly `xp: 0, level: 1, unlockedLevels: [1], defaultRole: 'Newbie', customRoleTitle: '', customRoleUnlocked: false`.
   - Every XP increment on `/xpProfiles/{userId}` MUST pair atomically with a brand-new, deterministic `/xpEvents/{eventId}` created in the same batch (`!exists` + `existsAfter`).
   - `/xpEvents` and `/xpTransactions` are create-only (`update: false, delete: false`).
4. **Anti-Farming & Deduplication**:
   - Publish slang (+50 XP): deterministic `publish_{slangId}`, atomic with new `/slang/{slangId}`; edits never re-award; deleting slang never removes `xpEvents/publish_{slangId}`.
   - Share slang (+5 XP): deterministic `share_{slangId}_{sharerUid}`; restricted to existing cloud `/slang/{id}` or the exact 14 inaugural editorial slang IDs.
   - Creator slang shared (+10 XP): deterministic `creator_share_{slangId}_{sharerUid}`; strictly requires `creatorUid != request.auth.uid`.
   - 10 unique raises (+20 XP): deterministic `raise_milestone_{slangId}`; backed by immutable `/slang/{slangId}/uniqueRaisers/{raiserUid}` (blocks self-raise and raise/unraise farming).
   - Daily login (+5 XP): deterministic `daily_login_{uid}_{istDate}` verified against server `request.time + 330m` (IST).
   - Daily challenges (+25 XP): deterministic `challenge_{type}_{istDate}_{uid}` verified against real Firestore proof documents created today (IST).
   - Follower milestones (+20 XP at 10/25/50/100/250): deterministic `follower_milestone_{targetUid}_{milestone}` backed by immutable `/profiles/{targetUid}/uniqueFollowers/{followerUid}`.
5. **Custom Role Title Hardening (Level 4+ Only)**:
   - Blocked in both UI, Express (`POST /api/roles/validate-title` with verified Firebase ID token), and Firestore Rules before `level >= 4 && xp >= 800`.
   - Max 20 chars, safe charset, profanity filter, and anti-impersonation blocklist (`admin`, `moderator`, `mod`, `staff`, `official`, `slangur`, `founder`, `owner`, `system`, `support`, `verified`, `developer`).
6. **Bounded Public Queries**: All public list queries (`/slang`, `/xpProfiles`, `/comments`) enforce `request.query.limit <= 100`.
7. **Atomic Follower & Following Count Synchronization**:
   - Every follow/unfollow write must atomically keep `/profiles/{targetUid}/followers/{actorUid}`, `/profiles/{actorUid}/following/{targetUid}`, `/xpProfiles/{targetUid}.followersCount`, and `/xpProfiles/{actorUid}.followingCount` in sync via `existsAfter` verification.
   - Non-owners cannot arbitrarily alter another user's `followersCount` outside a verified +/-1 follow/unfollow edge transition; owners cannot arbitrarily alter `followingCount` outside a verified +/-1 edge transition or one-time witness-verified legacy reconciliation (`countsReconciled: false -> true`).
8. **Raise-Only Voting**:
   - New vote documents (`/profiles/{uid}/votes/{slangId}` and `/editorialVotes/{slangId}`) strictly require `direction == 'up'`; drag (`down`) votes are rejected at the security-rules layer.
   - Pre-existing legacy `down` votes may only upgrade directly to `up` (`delta == +2`), and active raises toggle off (`delta == -1`) via atomic delete.

