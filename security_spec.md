# DJALIL AI Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Identity Isolation**: Every user-owned document (`projects`, `tasks`, `bots`, `memories`, `chatMessages`, `aiTools`, `devWorkspaces`, `externalNodes`) must contain `ownerId == request.auth.uid` on creation, and `ownerId` is immutable on update.
2. **PII Isolation**: `/users/{userId}` stores `email` and preferences; `list` is strictly forbidden and `get`/`create`/`update`/`delete` are restricted strictly to `userId == request.auth.uid` with verified email.
3. **Referential Integrity**: When `tasks` or `memories` specify a non-empty `projectId`, `exists(/databases/$(database)/documents/projects/$(projectId))` and the project's `ownerId == request.auth.uid` must hold on creation; `projectId` is immutable on update.
4. **Temporal & Shape Integrity**: `createdAt == request.time` on create and is immutable on update; `updatedAt == request.time` on create and update. All keys are strictly allowlisted via `hasAll` + `hasOnly` on create and `affectedKeys().hasOnly(...)` on update.
5. **Terminal State Locking**: Once a `task` reaches `'completed'` or `'rejected'`, updates are blocked (read/delete only) so AI execution audit records cannot be silently tampered with.

## 2. The Dirty Dozen Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated `get` on `/users/uid1`
2. Authenticated User B reading `/users/uid1` (PII theft)
3. Authenticated User A listing `/users` collection (PII scraping)
4. Shadow field injection `{ ...validProject, isAdmin: true }` on `/projects/p1`
5. Spoofed `ownerId` on create `{ ...validTask, ownerId: "otherUser" }` on `/tasks/t1`
6. Unverified email user creating `/projects/p1` (`email_verified: false`)
7. Client-forged `createdAt` timestamp on create (`createdAt: Timestamp(2020-01-01)`)
8. Orphaned task referencing non-existent `projectId: "ghost_project"`
9. Cross-tenant task referencing User B's `projectId`
10. Over-sized path variable ID (> 128 chars or invalid chars) on `/projects/bad$id`
11. Mutating an immutable `ownerId` or `createdAt` during `update` on `/bots/b1`
12. Mutating a `completed` task's `result` or `status` (terminal state bypass)
