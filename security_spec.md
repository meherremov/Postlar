# Security Specification — Mühafizə Nəzarət

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every `Facility` and `AlarmEvent` document contains an immutable `ownerId` matching `request.auth.uid`. Users can only read, list, create, update, or delete their own records.
2. **Verified Identity**: All read and write operations require `request.auth != null && request.auth.token.email_verified == true`.
3. **Referential Integrity**: An `AlarmEvent` cannot exist without a valid `facilityId` pointing to an existing `Facility` document owned by `request.auth.uid`.
4. **Temporal Integrity**: `createdAt` and `updatedAt` are validated against `request.time`; `createdAt` is immutable on update.
5. **Strict Schema & Bounds**: All strings have explicit `.size()` bounds; `lat` is constrained to `[-90, 90]` and `lng` to `[-180, 180]`; `category`, `status`, and `eventType` are restricted to closed allowlists; shadow fields are rejected via `keys().hasOnly(...)` and `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Write**: Create a facility with `request.auth == null`. -> Expect `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: Create a facility with `email_verified: false`. -> Expect `PERMISSION_DENIED`.
3. **Identity Spoofing on Create**: Authenticated user A creates a facility with `ownerId: "user_B"`. -> Expect `PERMISSION_DENIED`.
4. **Shadow Field Injection**: Create a facility with an extra ghost field `isAdmin: true`. -> Expect `PERMISSION_DENIED`.
5. **Cross-Tenant Read/List**: User A queries `/facilities` without `where('ownerId', '==', uidA)` or reads user B's doc. -> Expect `PERMISSION_DENIED`.
6. **ID Poisoning**: Create a facility with `facilityId` containing spaces/slashes or >128 chars. -> Expect `PERMISSION_DENIED`.
7. **Resource Exhaustion**: Create a facility with `notes` > 500 chars or `address` > 300 chars. -> Expect `PERMISSION_DENIED`.
8. **Invalid Coordinate Injection**: Create a facility with `lat: 120` or `lng: "49.8"`. -> Expect `PERMISSION_DENIED`.
9. **Owner Transfer Attack**: Update an existing facility to change `ownerId` or `createdAt`. -> Expect `PERMISSION_DENIED`.
10. **Client Timestamp Forgery**: Create a facility with a backdated client `Date` instead of `serverTimestamp()`. -> Expect `PERMISSION_DENIED`.
11. **Orphaned Alarm Event**: Create an `AlarmEvent` referencing a non-existent or another user's `facilityId`. -> Expect `PERMISSION_DENIED`.
12. **Audit Log Tampering**: Update an existing `AlarmEvent` document. -> Expect `PERMISSION_DENIED`.
