# Frontend update (work in progress)

Branch: `master-frontend`. Frontend only, no backend files changed.

## Done
1. **Foundation:** protected and admin routes, `/api/auth/me` on startup with a loading screen, role redirects, one session-expired flow for any 401, user data normalized in `Authcontext.jsx`, every logout button uses the shared `logout()`, shared API helper, error banner/toast.
2. **Pages and routes:** forgot/reset password, profile, settings, help, history, verification, admin semesters, admin audit logs, room blackouts.
3. **Services:** auth, users, semesters, room blackouts, verification documents, reservation history, audit logs.
4. **Verification and documents:** applicant upload, admin review.
5. **Room discovery:** search, type and capacity filters, active/maintenance state, date and time selection, schedule view.
6. **UI:** sidebar layout with mobile top bar and bottom tabs, notification dropdown, account card.
7. **Reservation form (partly):** multiple reservation cards in one submission. Click a start slot then an end slot on the time bar. Times the user already requested show in orange and can't be picked again.

## Still to do
**6. Reservation form**
- Limits from the current semester
- Duration, booking-window and operating-hours feedback from the backend
- Blackout and maintenance warnings
- Eligibility messages for unverified or unapproved users
- Confirmation before submit
- Duplicate-submit prevention
- Accessible validation summary
- Show 409 conflicts on the card that caused them
- Only APPROVED blocks a slot, PENDING can overlap

**7. Notifications**
- Mark one as read, refresh button
- Empty, error and offline states
- Deep links that stay valid
- Notification preferences
- Pause polling when logged out or the tab is hidden

**8. Performance**
- Server-side pagination for users and reservations
- Don't download every reservation for analytics
- Debounced search, request cancellation, refresh only changed data

**9. Accessibility and consistency**
- Keyboard navigation, visible focus, labels on form controls
- Modal focus trap and Escape to close
- Screen-reader announcements, color contrast, mobile tables
- Standard status labels, buttons, modals, toasts, date formats

**10. Before release**
- End-to-end tests against the backend
- Test student, faculty and admin access, session expiry and suspended accounts
- Production security hardening and deployment checks

## Known issues
- The orange "You requested" blocking only survives a refresh once the backend returns `is_mine` on `/reservations/availability`.
- Approving an account in admin verification still shows "awaiting approval" at login.
- `npm run lint` reports about 100 problems. Run `npm run build` to confirm the app still compiles.
- Semester archive rules and error messages need checking against the backend.

## Backend work needed
- `POST /reservations`: return 409 `{ "error": "You already requested this time." }` when the same user already has an overlapping PENDING or APPROVED reservation for that room and date.
- `GET /reservations/availability`: add `is_mine: true` to the logged-in user's own PENDING and APPROVED rows. Never expose other users' pending rows.
- Verification approval must activate the account.
- Reject a new password that equals the current one.
- Return 403 to students on admin APIs.

## How to test
1. `npm install` then `npm run dev` (backend running).
2. Log in as a student: submit a reservation, close the modal, and confirm that time shows orange and can't be picked.
3. Log in as admin: confirm student pages redirect and admin pages open.
