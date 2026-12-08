# Security Specification — 교실톡 (Firestore Rules)

## 1. Data Invariants
1. **Master Parent Gate**: No subcollection document under `/users/{userId}/*` may be created, read, updated, or deleted unless the parent `/users/{userId}` document exists and `userId == request.auth.uid`.
2. **Verified Identity & Strict PII Isolation**: Every operation requires an authenticated, email-verified user (`request.auth.token.email_verified == true`). No user may read or list another user's profile, student roster, student notes, timetable, or settings.
3. **Immutable Ownership & Timestamps**: `ownerId` (or `uid`) and `createdAt` cannot be modified after creation. `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
4. **Strict Keys & Action-Based Updates**: Every `create` enforces `hasAll` + `hasOnly`; every `update` validates the full incoming entity via `isValid[Entity]()` and restricts mutations to allowlisted `affectedKeys().hasOnly(...)` action branches.
5. **Bounded Sizes & Arrays**: All strings enforce `.size()` ceilings matching `firebase-blueprint.json`; `students.allergies` is bounded to `<= 19` integer items.
6. **Path Variable Hardening**: Single-document operations validate `isValidId()` (`^[a-zA-Z0-9_\-]+$`, `<= 128` chars) to block ID poisoning.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unverified Email Spoof**: Write `/users/uid1` with `request.auth.token.email_verified == false`.
2. **Cross-Tenant PII Read**: Authenticated `uid2` attempts `get` on `/users/uid1/students/s-1` or `/users/uid1/studentNotes/n-1`.
3. **Orphaned Subcollection Write**: Authenticated `uid1` creates `/users/uid1/tasks/t-1` before `/users/uid1` parent document exists.
4. **Shadow / Ghost Field Injection**: Create `/users/uid1/tasks/t-1` with extra field `isAdmin: true`.
5. **Owner Spoofing**: Authenticated `uid1` creates `/users/uid1/studentNotes/n-1` with `ownerId: "uid2"`.
6. **Client Timestamp Tampering**: Create `/users/uid1/calendarEvents/e-1` with client-supplied past timestamp instead of `serverTimestamp()`.
7. **Immutable Field Mutation**: Update `/users/uid1/tasks/t-1` attempting to alter `createdAt` or `ownerId`.
8. **ID Poisoning**: Create `/users/uid1/tasks/bad$id..with!spaces` or a 200-char document ID.
9. **String Overflow (Denial of Wallet)**: Update `/users/uid1/studentNotes/n-1` with a 500-char `content` (limit 300).
10. **Array Overflow / Type Poisoning**: Update `/users/uid1/students/s-1` with `allergies` containing 25 elements or `["peanut"]` instead of integers.
11. **Invalid Enum Value**: Update `/users/uid1/configs/main` with `role: "superadmin"` or `opacity: 2.5`.
12. **Unscoped List Scraping**: Authenticated `uid2` lists `/users/uid1/studentNotes` or `/users` root collection.
