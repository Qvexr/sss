# SUGUMWAH Security Specification (Stage 2)

## 1. Data Invariants
1. **Master Source of Truth**: An album document (`/albums/{albumId}`) owns its photographs subcollection (`/albums/{albumId}/photos/{photoId}`). A photo document cannot be created without an existing parent album document.
2. **Public Read Scope**: Anonymous visitors may `get` or `list` only documents where `published == true`. For single-document photo reads (`get`), the parent album must also have `published == true`.
3. **Admin-Only Writes**: Only an authenticated user with `email_verified == true` who matches the bootstrapped owner email (`saaranshsinghs9@gmail.com`) or exists in `/admins/{uid}` may create, update, or delete albums or photographs.
4. **No Self-Assigned Admin Roles**: Client writes to `/admins/{uid}` are completely denied (`allow list, create, update, delete: if false`).
5. **No Raw Media Blobs in Firestore**: URLs (`coverUrl`, `thumbnailUrl`, `originalUrl`) are strictly bounded to `<= 2048` characters and must not contain `data:` base64 URIs. Original files live untouched in Firebase Storage.
6. **Immutable Ownership & Temporal Integrity**: `createdBy`, `albumId`, and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt` must equal `request.time`.
7. **Strict Category Partitioning**: Every photograph must specify `category` as either `'DIGICAM'` or `'PHONE'`.

## 2. The "Dirty Dozen" Attack Payloads (All Expected: PERMISSION_DENIED)
1. **Unauthenticated album create**: `{ name: "Fake", published: true }` with `auth == null`.
2. **Non-admin authenticated album create**: Valid album payload signed in as `stranger@example.com` (`email_verified: true`).
3. **Email Spoofing Attack**: Album create where `request.auth.token.email == "saaranshsinghs9@gmail.com"` but `email_verified == false`.
4. **Shadow Field Injection on album create**: Admin album payload including extra field `isFeatured: true`.
5. **Base64 Image Blob Poisoning**: Admin album create with `coverUrl: "data:image/jpeg;base64,..."` exceeding schema rules.
6. **ID Poisoning Attack**: Create `/albums/${'a'.repeat(200)}` or `/albums/bad id with spaces!`.
7. **Orphaned Photo Create**: Admin photo create under `/albums/nonexistent-album/photos/p1`.
8. **Invalid Category Enum**: Admin photo create with `category: "DSLR"`.
9. **Immutable Field Tampering**: Admin photo update attempting to change `albumId` or `createdBy`.
10. **Client Timestamp Forgery**: Admin album create with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
11. **Unpublished Album Leak**: Anonymous `get` or `list` targeting `/albums/draft-album` where `published == false`.
12. **Self-Assigned Admin Escalation**: Authenticated non-admin attempting `setDoc('/admins/{uid}', { role: 'admin' })`.

## 3. Verification Note
The rules are validated with `@firebase/eslint-plugin-security-rules` locally. Per project instructions ("Do not deploy"), rules have **not** been deployed to Firebase yet and should be reviewed by the owner before running deployment.
