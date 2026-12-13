# Slangur Security Specification (Phase 0)

## Data Invariants
1. **Identity & Profiles**: A user can only create or edit their own `/profiles/{uid}` document after verifying email and reserving a matching `/usernames/{usernameLower}` claim. Zero PII (email, phone) is stored in `/profiles`.
2. **Atomic Raise / Drag**: Changing `/slang/{slangId}.score` is strictly paired in one atomic batch with creating, toggling, or deleting `/profiles/{uid}/votes/{slangId}` with exact delta enforcement (`+1`, `-1`, `+2`, `-2`).
3. **Threaded Comments & Replies**: Comments live in `/comments/{commentId}`, require a verified user with a profile, enforce `authorUid == request.auth.uid`, enforce 1–400 character body bounds, and forbid orphaned or nested replies (`parentId` must either be `""` or point to an existing top-level comment on the exact same `slangId`). Only the comment author or an admin can delete a comment.
4. **Admin Moderation RBAC**: Admin status requires `isVerifiedUser()` (so spoofed unverified emails are always denied) plus matching the bootstrapped admin email or `/admins/{uid}`. Clients cannot write to `/admins/{uid}`. Only admins can read all reports, update report status (`open` -> `resolved`/`dismissed`), delete reports, or delete another user's slang or comments.
5. **Safe Image URLs & Creator Media Updates**: `imageUrl` and `avatarUrl` only accept empty strings, `https://...`, curated `/src/assets/images/...`, or validated `/uploads/<uuid>.(png|jpg|jpeg|webp|gif)` paths (<= 500 chars). Only the original verified creator (`existing().creatorUid == request.auth.uid`) may update `imageUrl`, `imageCaption`, and `updatedAt` on a published slang entry.

## Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Self-Promote Admin**: Non-admin creates `/admins/{selfUid}` -> Denied (`allow create: if false`).
2. **Email Spoof Admin**: Unverified token (`email_verified: false`) with admin email reads `/reports` -> Denied (`isVerifiedUser()` fails).
3. **Comment Impersonation**: User A creates `/comments/c1` with `authorUid: "userB"` -> Denied (`data.authorUid == request.auth.uid`).
4. **Orphan Reply**: User creates `/comments/c2` with `parentId: "nonexistent"` -> Denied (`exists(...)` fails).
5. **Deep Nested Reply**: User replies to a reply (`parent.parentId != ""`) -> Denied (`parent.data.parentId == ''`).
6. **Cross-Slang Reply Hijack**: Reply references a parent comment belonging to a different `slangId` -> Denied (`parent.data.slangId == incoming().slangId`).
7. **Shadow Field Injection**: Comment or report payload includes extra key `isModerator: true` -> Denied (`hasOnly(...)`).
8. **Non-Admin Report Resolution**: Regular user updates `/reports/r1` to `status: "dismissed"` -> Denied (`isAdmin()` fails).
9. **Non-Admin Report List Scraping**: Regular user lists all `/reports` without `reporterUid == self` -> Denied.
10. **Non-Admin Delete Slang**: User A deletes User B's `/slang/slg_1` -> Denied (`creatorUid == auth.uid || isAdmin()`).
11. **Non-Admin Delete Comment**: User A deletes User B's `/comments/c1` -> Denied (`authorUid == auth.uid || isAdmin()`).
12. **Malicious Image Scheme**: Slang or profile sets `imageUrl: "javascript:alert(1)"` or `"data:text/html;base64,..."` -> Denied (`isValidImageUrl` fails).
