# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Admin-Only Portfolio Mutations**: Only verified administrators (`isAdmin()`, authenticated via Firebase Auth with `email_verified == true` and either an `/admins/{uid}` record or a bootstrapped admin email) may create, update, or delete `siteSettings`, `projects`, `experience`, `education`, `media`, or `portfolioMeta`.
2. **Draft & Hidden Item Isolation**: Unauthenticated visitors may only read `projects` where `status == 'published'` and `experience`/`education` entries where `visible == true`. Draft case studies and hidden timeline entries must never leak via `get` or `list`.
3. **Media Library Privacy**: `/media/{mediaId}` is strictly admin-only (`get`, `list`, `create`, `update`, `delete`).
4. **Visitor PII Isolation**: `/visitorLogs/{sessionId}` contains IP addresses, timezones, and navigation histories. Public visitors may only `create` a new session document matching their `{sessionId}` and `update` only the bounded session activity fields (`ipAddress`, `pagePath`, `pagesVisited`, `activities`, `lastActiveAt`) without reading or listing any `visitorLogs` documents. Only `isAdmin()` may `get`, `list`, or `delete` `visitorLogs`.
5. **Path Variable & Payload Boundaries**: Every document ID path variable must pass `isValidId(id)` (`^[a-zA-Z0-9_-]+$`, `<= 128` chars). Every string and array field has explicit `.size()` bounds to prevent Denial-of-Wallet storage abuse, and `hasOnly(...)` / `hasAll(...)` blocks ghost fields.
6. **Temporal Integrity**: `updatedAt` on portfolio documents and `lastActiveAt` / `visitedAt` on `visitorLogs` use Firestore server timestamps (`request.time`) when enforced, and `visitedAt` / `sessionId` are immutable after creation.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Project Creation**: `{ "id": "hack", "title": "Hack", "slug": "hack", "category": "product", "status": "published", "order": 1, "route": "/hack" }` written by `auth == null` -> **PERMISSION_DENIED**.
2. **Unverified Admin Email Spoof**: Signed-in user with `email: "zanewick123@gmail.com"` and `email_verified: false` updating `/siteSettings/primary` -> **PERMISSION_DENIED**.
3. **Draft Project Read Leak**: Unauthenticated visitor calling `getDoc(/projects/draft-case)` where `status == 'draft'` -> **PERMISSION_DENIED**.
4. **Unfiltered Project List Leak**: Unauthenticated visitor listing `/projects` without `where('status', '==', 'published')` -> **PERMISSION_DENIED**.
5. **Visitor Log PII Scrape**: Unauthenticated or non-admin user calling `getDocs(/visitorLogs)` -> **PERMISSION_DENIED**.
6. **Self-Assigned Admin Escalation**: Non-admin authenticated user creating `/admins/{theirUid}` with `{ "uid": "...", "role": "admin" }` -> **PERMISSION_DENIED**.
7. **Shadow Ghost Field on Visitor Log**: Public visitor creating `/visitorLogs/sess-1` with extra `{ "isAdmin": true }` field -> **PERMISSION_DENIED**.
8. **Session ID Hijack / Mismatch on Visitor Log**: Public visitor creating `/visitorLogs/sess-1` with `{ "sessionId": "sess-other", ... }` -> **PERMISSION_DENIED**.
9. **Immutable Timestamp Tampering on Visitor Log Update**: Public visitor updating `/visitorLogs/sess-1` and changing `visitedAt` or `sessionId` -> **PERMISSION_DENIED**.
10. **Array Exhaustion on Visitor Log**: Public visitor updating `/visitorLogs/sess-1` with 101 `activities` (`> 100`) or 51 `pagesVisited` (`> 50`) -> **PERMISSION_DENIED**.
11. **Path ID Poisoning**: Creating `/visitorLogs/bad$id..slash` or a 200-char ID -> **PERMISSION_DENIED**.
12. **Media Library Unauthorized Read/Write**: Non-admin user reading or writing `/media/asset-1` -> **PERMISSION_DENIED**.
