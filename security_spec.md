# Security Specification — Sasurie IQAC Course File Manager

## Data Invariants
1. **Strict Owner Isolation**: Every `facultyProfiles`, `timetables`, `courses`, `students`, and `documents` record belongs strictly to the authenticated, email-verified faculty member (`ownerId == request.auth.uid`). No faculty member may read, list, create, update, or delete another faculty member's records.
2. **PII Isolation**: Email addresses are stored solely inside `/facultyProfiles/{uid}`, readable and writable only by `uid == request.auth.uid`.
3. **Parent Master Gate**: Every document inside `/courses/{courseId}/students/{studentId}` and `/courses/{courseId}/documents/{docKey}` must reference an existing parent `/courses/{courseId}` whose `ownerId == request.auth.uid`.
4. **Immutable Ownership & Identity**: `ownerId`, `createdAt`, `courseId`, and `docType` cannot be mutated after document creation.
5. **Temporal Integrity**: `createdAt` must equal `request.time` on create; `updatedAt` must equal `request.time` on create and update.
6. **Strict Schema & Bounds**: Every write validates exact required/allowed keys, types, string lengths, list lengths (`slots <= 42`, `courses <= 20`, `excludedDates <= 80`), and valid `^[a-zA-Z0-9_\-]+$` IDs.

## Dirty Dozen Adversarial Payloads
1. **Unauthenticated read of course binder**: `GET /courses/c1` with `auth == null` -> `PERMISSION_DENIED`.
2. **Cross-faculty profile read**: User B runs `GET /facultyProfiles/userA` -> `PERMISSION_DENIED`.
3. **Cross-faculty list query without filter**: User B runs `LIST /courses` -> `PERMISSION_DENIED`.
4. **Identity spoofing on create**: User A creates `/courses/c2` with `ownerId: "userB"` -> `PERMISSION_DENIED`.
5. **Unverified email write**: User with `email_verified: false` attempts `CREATE /timetables/t1` -> `PERMISSION_DENIED`.
6. **Shadow/ghost field injection**: User A creates `/facultyProfiles/userA` with extra key `isAdmin: true` -> `PERMISSION_DENIED`.
7. **ID poisoning**: User A creates `/courses/` with a 200-char or invalid symbol ID (`bad$id!`) -> `PERMISSION_DENIED`.
8. **Orphaned subcollection write**: User A creates `/courses/nonExistent/documents/syllabus` -> `PERMISSION_DENIED`.
9. **Cross-tenant subcollection write**: User B creates `/courses/userACourse/students/s1` -> `PERMISSION_DENIED`.
10. **Ownership hijack on update**: User A updates `/courses/c1` changing `ownerId` to `"userB"` -> `PERMISSION_DENIED`.
11. **Client timestamp forgery**: User A creates `/timetables/t2` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> `PERMISSION_DENIED`.
12. **List size / value poisoning**: User A writes `/timetables/t3` with `slots` array containing 100 items or `facultyName` > 150 chars -> `PERMISSION_DENIED`.
