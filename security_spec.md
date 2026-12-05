# MamaCare Uganda Security Specification

## 1. Core Data Invariants
1. **Default Deny**: All unspecified Firestore paths default to `allow read, write: if false;`.
2. **PII Isolation**:
   - `users/{userId}` and `familyProfiles/{userId}` contain emails, Ugandan phone numbers, and private home addresses. Read access (`get` and `list`) is strictly restricted to the owning UID (`request.auth.uid == userId`) or the verified admin (`mukiibijohnpaul98@gmail.com`).
   - `providerPrivate/{providerId}` contains National ID files, selfies, payout Mobile Money numbers, and referee phone numbers. Read access is strictly restricted to the owning provider or the admin.
   - `agencies/{agencyId}` contains office contact phones, payout Mobile Money numbers, and staff phone numbers. Read access is restricted to the owning agency or the admin.
   - `publicProviders/{providerId}` and `publicAgencies/{agencyId}` expose zero private contact or payout details. Approved active profiles are publicly readable by families and visitors.
3. **Privilege & Role Escalation Prevention**:
   - Only `mukiibijohnpaul98@gmail.com` may hold `role: "admin"` (`isAdmin()`). No other user can sign up as admin or be promoted to admin.
   - On `users/{userId}` creation for all other emails, only `'family'`, `'provider'`, or `'agency'` roles are allowed.
   - `isVerified` must be `1` for `'family'`/`'admin'` and `0` for `'provider'`/`'agency'` on creation, and `status` must be `'active'`.
   - On `users/{userId}` update, non-admins may only update `['fullName', 'phone', 'phoneNumber', 'status', 'updatedAt']` (and if changing `status`, only `'removed'`); `uid`, `email`, `role`, `isVerified`, and `createdAt` are strictly immutable to the user.
   - On `publicProviders/{providerId}`, providers cannot set `isVerified == 1`, `verificationStatus == 'approved'`, `badges`, `averageRating`, or `completedBookingsCount` directly; only admin may approve/verify or grant badges.
4. **Input & Schema Hygiene**:
   - All path IDs (`userId`, `providerId`, `agencyId`, `bookingId`, etc.) pass `isValidId(id)` (`[a-zA-Z0-9_-]{1,128}`).
   - `fullName`, `email`, `phone`, `phoneNumber`, `payoutMomoNumber`, `district`, `notes`, and `body` enforce strict `is string`, format, and `size()` bounds.
   - `createdAt` must equal `request.time` (`serverTimestamp()`) on creation and remain immutable on update; `updatedAt` must equal `request.time` on creation and update.
5. **Booking, Manual Mobile Money Payment & Chat Privacy**:
   - `settings/payments` stores `commissionPercent`, `paymentMode`, `platformMomoNumber`, and `platformMomoName`. Only the admin (`mukiibijohnpaul98@gmail.com`) may edit `settings/payments`.
   - `bookings/{bookingId}` and `bookingMessages/{messageId}` can only be read by `familyId`, `providerId`, or admin.
   - On booking creation, `status == 'requested'`, `paymentStatus == 'unpaid'`, `quantity >= 1`, `unitPrice >= 0`, and `total == unitPrice * quantity` in whole UGX.
   - Only the booking's `providerId` (provider or agency) may transition `requested` -> `accepted` or `declined`.
   - `payments/{paymentId}` records contain `payerPhone` PII and can only be read by the owning `familyId` or admin. Families can only create a payment with `status == 'awaiting_confirmation'` matching their own accepted booking (`paymentStatus in ['unpaid', 'rejected']`) and exact whole-UGX `total`.
   - Only admin (`mukiibijohnpaul98@gmail.com`) may confirm or reject payments (`payments.status` updates), set `paymentStatus` to `'paid_held'` / `'paid_out'` / `'rejected'`, set `commissionAmount` / `providerAmount` / `commissionPercentUsed`, or record `payoutTransactionId` and `payoutDate`.
   - Providers/agencies may only set booking `status == 'completed'` on their own bookings where `paymentStatus in ['paid_held', 'confirmed']`.
   - `reviews/{reviewId}` may only be created by the booking's `familyId` with `rating` between 1 and 5.
6. **Quick Care Guest Flow, Private Storage & Rate Limiting**:
   - Anonymous guests receive a Firebase UID via Anonymous Auth (`signInAnonymously`) and may link that UID to Email/Password without losing bookings.
   - `quickCareVerifications/{bookingId}` stores private Storage paths (`quickCarePrivate/{uid}/...`), GPS coordinates, landmark, guest email, and explicit verification consent. Read access is strictly restricted to `familyId == request.auth.uid` or `isAdmin()`—never caregivers or the public.
   - Firebase Storage `quickCarePrivate/{userId}/**` enforces `request.auth.uid == userId || isAdmin()` on reads, and max 5MB `image/jpeg | image/png | application/pdf` on writes.
   - `quickCareTracking/{trackId}` is keyed by a SHA-256 hash of `referenceCode + normalizedPhone` and contains zero PII; `allow list` is disabled (`false`) to prevent enumeration.
   - `quickCareRateLimits/{rateKey}` is keyed by a SHA-256 hash of `normalizedPhone + UTC date` (`allow list: if false`) and atomically enforces at most `3` Quick Care bookings per phone number per day via `getAfter(...)`.

## 2. Adversarial Test Vectors ("Dirty Dozen")
1. Unauthenticated read of `users/{uid}` -> **DENY**.
2. Authenticated user A reading `users/{uidB}` -> **DENY**.
3. Unauthenticated `list` on `users` -> **DENY**.
4. User signup attempting `role: "admin"` -> **DENY**.
5. Provider attempting `isVerified: 1` or `verificationStatus: "approved"` on self-create/update -> **DENY**.
6. User updating `users/{uid}` to escalate `role: "admin"` or `isVerified: 1` -> **DENY**.
7. Forged `createdAt` backdated to 2020 on `users/{uid}` create -> **DENY**.
8. Tampering `createdAt` on `users/{uid}` update -> **DENY**.
9. Oversized `bio` (> 5000 chars) or `fullName` (< 2 or > 120 chars) -> **DENY**.
10. Invalid Ugandan phone format (> 25 chars or missing) or wrong type -> **DENY**.
11. Unauthenticated user listing unverified `publicProviders` (`verificationStatus == 'draft'`) -> **DENY**.
12. User C reading or posting into `bookingMessages` belonging to Family A & Provider B -> **DENY**.
13. Caregiver or another user reading `quickCareVerifications/{bookingId}` or Storage `/quickCarePrivate/{uidA}/...` -> **DENY**.
14. Guest attempting a 4th Quick Care booking on the same phone number on the same day -> **DENY**.

