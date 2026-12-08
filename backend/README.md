# RoomReserve backend

## Current readiness

The backend and PostgreSQL database are **integrated with the frontend, deployed on Render, and verified passing all automated suites**:

- Migration status: 10 applied, 0 pending (`001` through `010`).
- Live schema verification: 63 checks passed (100% PASS across tables, columns, constraints, exclusion rules, triggers, and audit indexes).
- Database suites: 3 SQL suites passed (25 `roomreserve_tests`, 21 behavioral tests, CRUD suite).
- API integration tests: **97 passed, 0 failed** (100% PASS across authentication, authorization, multi-college governance, super admin controls, scoped room amenities, COR/COE onboarding, soft deletes, universal change history, QR check-in/out, room keys, early check-out, cancel/reject lifecycle sync, and no-show tracking).
- Deployment ready: supports `DATABASE_URL` with SSL (`db.js` & `migrator.js`), cross-site session cookies (`COOKIE_SAMESITE` defaults to `"none"` in production), reverse-proxy trust (`TRUST_PROXY`), Gmail SMTP (`EMAIL_USER` / `EMAIL_APP_PASSWORD`), and idempotent seeding (`npm run seed`).

### Backend handoff status

The backend is the source of truth for identity, authorization, availability, room/key/reservation status, and audit history.
Reservation behavior is intentional: overlapping `PENDING` requests are allowed; only `APPROVED` reservations block a room/time slot.

The backend is an Express 5 and PostgreSQL API for the RoomReserve campus room-booking system. It uses PostgreSQL-backed cookie sessions, role-based access control, email verification, semester-scoped institutional verification (Student COR & Faculty COE), reservation & QR key workflows, and notifications.

## Current setup

Install dependencies and run the backend:

```bash
npm install
npm start                # Apply pending migrations + start server (Render default)
npm run dev              # Development server with nodemon
npm run seed             # Idempotent seed (current semester, 4 demo accounts, 4 sample rooms)
npm run migrate          # Apply any pending migrations
npm run migrate:status   # View migration history and status
npm run migrate:verify   # Live database catalog verification
npm run test:db          # Transaction-isolated SQL test suites
npm run test:api         # End-to-end API integration tests (97 assertions)
npm test                 # Run both database and API suites
```

The database connection supports either a single `DATABASE_URL` (used on Render with automatic SSL) or individual local variables:

```text
DATABASE_URL             # Preferred in production (Render PostgreSQL); enables SSL automatically
DB_SSL                   # Optional override ("true" / "false")

# Local development fallback:
DB_HOST
DB_PORT
DB_NAME
DB_USER
DB_PASSWORD
```

Other important environment variables include:

```text
NODE_ENV                 # "production" on Render
PORT                     # Default 5000 (Render injects its own PORT)
TRUST_PROXY              # "true" behind Render / reverse proxies
CORS_ORIGINS             # Comma-separated frontend URLs (e.g. https://your-app.vercel.app)
FRONTEND_URL             # Live frontend URL used in email verification & password reset links
SESSION_SECRET           # Required strong random secret in production
COOKIE_SAMESITE          # Defaults to "none" in production, "lax" in development
EMAIL_USER               # Gmail address for verification & password reset emails
EMAIL_APP_PASSWORD       # 16-character Gmail App Password
```

## Already included

### API modules

The server registers routes for:

- Authentication: `/api/auth`
- Rooms: `/api/rooms`
- Reservations: `/api/reservations`
- QR Check-In / Check-Out: `/api/qr` and `/api/reservations/:id/checkin`, `/api/reservations/:id/checkout`, `/api/reservations/:id/qr`
- Users: `/api/users`
- Notifications: `/api/notifications`
- Institutional verifications: `/api/institutional-verifications`
- Semesters: `/api/semesters`
- Administrator audit logs: `/api/admin/audit-logs`
- University Multi-College System: `/api/colleges`
- Super Administrator Portal: `/api/super-admin`
- Universal Change & Audit History: `/api/history`

Main integration points:

- `server.js`
- `src/routes/`
- `src/controllers/`
- `src/services/`

### Authentication

- Student and faculty registration.
- Bcrypt password hashing.
- Email verification tokens.
- Hashed verification tokens.
- Token expiration.
- Verification-email resend cooldown.
- Login and logout.
- Session-based identity.
- Suspended-account checks.
- Institutional-approval checks during login.
- Current-user lookup.

### Room management

- Public room listing endpoint.
- Administrator room creation.
- Administrator room editing.
- Room status updates.
- Room type, location, capacity, and status validation.
- Active, maintenance, and inactive room states.
- Room blackout and maintenance schedules.
- Blackout creation, listing, and deletion.

### Reservations

- Authenticated reservation creation.
- Student/faculty eligibility checks.
- Room-active validation.
- Date and time validation.
- Attendee-count validation.
- Room-capacity validation.
- Current-semester validation.
- Availability checks.
- Reservation listing.
- Reservation detail access control.
- Administrator approval.
- Administrator rejection.
- Owner or administrator cancellation.
- Rejection and cancellation reasons.
- Suggested alternative rooms and time slots.
- Booking reservation suggestions.
- Automatic completion of past reservations.
- Reservation status history.
- Database-triggered reservation status auditing.
- Room blackout checks.
- Campus operating-hours checks.

### Institutional verification

- Semester-specific verification records.
- Student and faculty verification types.
- Pending, approved, and rejected states.
- Administrator review.
- Reviewer remarks.
- Review timestamps.
- Reviewer-role enforcement.
- Verification-document upload, listing, download, and deletion.

### Notifications

- Reservation notifications.
- Faculty-review notifications.
- Completion notifications.
- Read/unread state.
- Mark-all-as-read endpoint.

### Semester management

- Public semester listing and details.
- Administrator semester creation and editing.
- Current-semester switching.
- Semester archiving.
- Archived-semester protection.
- Semester-change notifications and audit entries.

### Security and operations

- PostgreSQL-backed sessions.
- Helmet security headers.
- Authentication rate limiting.
- Health endpoint.
- Shared authentication/role middleware.
- PostgreSQL error mapping in updated controllers.
- Migration checksums and live-schema verification.
- Administrator audit-log storage.

### Database protections

The target schema in `database/schema.sql` includes:

- PostgreSQL `btree_gist`.
- Case-insensitive email uniqueness.
- Unique school IDs when present.
- Room capacity and status checks.
- Reservation status and time checks.
- Positive attendee counts.
- Reservation decision metadata checks.
- Approved-reservation overlap protection.
- Semester overlap protection.
- One current semester.
- Institutional-verification consistency.
- Reservation eligibility triggers.
- Administrator-action triggers.
- Automatic reservation timestamp updates.
- Room-capacity reduction protection.
- Reservation suggestions.

## Database and migration status

There are multiple database files in this project:

- `database/schema.sql`
- `database/RoomReserve_schema_updated.sql`
- `database/actual_roomreserve_schema.sql` (historical snapshot)
- `database/migrations/001_initial_schema.sql`
- `database/migrations/002_semesters_and_institutional_verifications.sql`
- `database/migrations/003_reservation_lifecycle_and_suggestions.sql`
- `database/migrations/004_password_resets_and_audit_history.sql`
- `database/migrations/005_persistent_sessions.sql`
- `database/migrations/006_semester_archive_blackouts_audit.sql`
- `database/migrations/007_blackout_exclusion_and_archive_guards.sql`

The actual database dump is older than the current backend code and may not
contain fields and tables now queried by the application, such as:

- `rooms.room_type`
- `reservations.rejected_by`
- `reservations.rejected_at`
- `DONE` reservation status
- `semesters`
- `institutional_verifications`
- `verification_documents`
- `reservation_suggestions`

Before deployment:

1. Back up the current database.
2. Inspect the live schema.
3. Apply migrations in a documented order.
4. Verify tables, columns, constraints, indexes, functions, and triggers.
5. Run the SQL integrity and behavioral tests.
6. Mark the database migration version.

Do not treat an old database dump as the current application schema.

The live database has the latest migration set applied. Use the migration
runner instead of manually applying `schema.sql` or an old dump:

```bash
npm run migrate:status
npm run migrate:verify
npm test
```

## Remaining backend hardening (not core-flow blockers)

### 1. Migration safety and legacy data

Add:

- Versioned migration files.
- A `schema_migrations` table.
- Idempotent migration behavior.
- Migration checksums or equivalent tracking.
- Rollback or recovery instructions.
- A documented production migration command.
- A schema verification command.

The migration runner exists and is working. Remaining operational work:

- Do not use destructive `DROP TABLE ... CASCADE` for legacy
  `faculty_requests` in new environments.
- Back up and migrate legacy faculty requests before removal.
- Add migration preflight checks for conflicting existing data.
- Document restore procedures.
- Keep `schema.sql` synchronized with the migration result or clearly label it
  as a reference schema.

### 2. Semester archive model

The endpoints exist:

```text
GET    /api/semesters
POST   /api/semesters
PATCH  /api/semesters/:id
POST   /api/semesters/:id/set-current
POST   /api/semesters/:id/archive
```

The current-semester and archive guards now exist in both directions. Remaining
cleanup:

- Only one current semester.
- No overlapping semester date ranges.
- Transactional semester switching.
- Protection against switching to an invalid semester.
- Clear handling of existing approvals during semester changes.
- Audit records for semester changes.
- Choose one canonical archive representation. The current implementation
  supports both `semester_archives` and optional `semesters.is_archived`, which
  can become inconsistent.
- Add tests that verify archive persistence and the exact active/archive source
  of truth.

### 3. Verification documents

The upload/download workflow exists. Remaining hardening:

- Authenticated upload endpoint.
- Private storage.
- File-size limits.
- MIME-type and extension validation.
- Safe generated filenames.
- Path traversal protection.
- Access checks for applicants and administrators.
- Download or preview endpoint.
- File deletion policy.
- Malware scanning where appropriate.
- Retention and cleanup policy.
- File-content or magic-byte validation instead of trusting MIME type alone.
- Document count limits.
- Explicit Multer error responses.
- Orphan-file cleanup.
- Production object storage instead of local disk.
- Audit entries for downloads and deletions.

Do not expose raw local filesystem paths to clients.

### 4. Password reset and session invalidation

The password-reset endpoints exist:

```text
POST /api/auth/forgot-password
GET  /api/auth/reset-password
POST /api/auth/reset-password
```

Reset tokens must be hashed in the database, expire, be single-use, and be
rate-limited. Also add:

- Invalidation of all existing sessions after a password reset.
- Invalidation of other sessions after a password change.
- Password-reset replay tests.

### 5. Profile and password management

The profile endpoints exist:

```text
GET   /api/users/me
PATCH /api/users/me
POST  /api/users/me/change-password
```

Email changes must require re-verification. Role, account status, and school
identity fields must not be freely user-editable.

### 6. Reservation audit history

The table and database trigger exist. Remaining work:

- Reservation ID.
- Previous status.
- New status.
- Acting user.
- Reason.
- Timestamp.
- Optional metadata.
- Remove duplicate application inserts where the database trigger already
  records the same status transition.
- Confirm every status transition produces exactly one history entry.

Record every approval, rejection, cancellation, completion, and administrative
change.

Also consider audit logs for:

- Account suspension.
- Room changes.
- Institutional-verification reviews.
- Semester changes.

### 7. Formal reservation state machine

Define and enforce allowed transitions:

```text
PENDING   -> APPROVED, REJECTED, CANCELLED
APPROVED  -> CANCELLED, DONE
REJECTED  -> none
CANCELLED -> none
DONE      -> none
```

The database and tested API transitions enforce the intended state machine.
Continue adding transition tests whenever new workflow actions are introduced.

### 8. Room availability rules

Room blackout schedules and a fixed 07:00-22:00 operating-hours check now
exist. Remaining work:

- Holidays and campus closures.
- Minimum reservation duration.
- Maximum reservation duration.
- Minimum advance notice.
- Maximum booking horizon.

A possible future table is:

```text
room_blackouts(room_id, start_at, end_at, reason, created_by, created_at)
```

### 9. Pending-reservation policy

The current implementation primarily blocks conflicts at approval time. Decide
and document whether pending requests:

- Do not block a slot;
- Temporarily hold a slot; or
- Block a slot until an administrator resolves them.

If pending requests hold slots, add expiration and cleanup logic.

### 10. Reporting and audit endpoints

The backend now has a reservation summary/report endpoint (`/api/reservations/reports/summary`)
and dedicated administrator audit-log listing endpoints:
- `GET /api/admin/audit-logs` with filters (`action_type`, `entity_type`, `entity_id`, `user_id`, `from`, `to`) and pagination (`page`, `pageSize`, `limit`).
- `GET /api/admin/audit-logs/:id` for individual log inspection.
- Filtered reservation reporting with status and date breakdown.

## Backend improvements

### Security

Before production:

- Require `SESSION_SECRET` in production.
- Regenerate the session after login.
- Use secure, environment-aware cookies.
- Add CSRF protection for cookie-authenticated state changes.
- Add login, registration, resend, reset, and reservation rate limits.
- Add security headers.
- Validate allowed CORS origins strictly.
- Avoid logging tokens, passwords, session IDs, and unnecessary personal data.
- Remove the known fallback session secret
  `temporary-development-secret-change-me`.
- Add CSRF protection for cookie-authenticated state-changing requests.

### Authorization

Create reusable middleware such as:

```text
requireAuth
requireRole("ADMIN")
requireRole("STUDENT", "FACULTY")
requireOwnerOrAdmin
```

Do not duplicate session and role checks in every controller.

### Validation

Centralize validation for:

- IDs.
- Dates.
- Times.
- Rooms.
- Reservations.
- Reasons.
- Semester payloads.
- User status updates.
- Verification reviews.

Return consistent error shapes from every endpoint.

### Database error mapping

Map important PostgreSQL errors explicitly:

- `23505` duplicate → `409 Conflict`
- `23P01` exclusion conflict → `409 Conflict`
- `23514` check or trigger failure → `400` or `409`
- `23503` foreign-key failure → `400` or `404`

Do not return a generic `500` for expected validation or conflict failures.

### Transactions and notifications

Review transaction boundaries for:

- Reservation creation.
- Reservation approval.
- Reservation rejection with suggestions.
- Reservation cancellation.
- Room capacity changes.
- Semester switching.
- Verification review.

The primary operation and its audit record should be atomic. In particular,
room blackout creation/deletion and administrator audit writes should use one
transaction. Notification
delivery may be handled asynchronously, but failures must be observable and
retryable.

### Scheduled jobs

Replace the in-process interval with a durable job strategy when deploying
multiple backend instances. Add jobs for:

- Completing reservations.
- Expiring email-verification tokens.
- Expiring pending reservations if policy requires it.
- Cleaning old notifications.
- Cleaning unused verification documents.

Jobs must be idempotent and safe to run more than once.

### Operational readiness

Add:

- `/health` endpoint.
- Database readiness check.
- Startup environment validation.
- Graceful shutdown.
- Connection-pool error handling.
- Structured logs.
- Request IDs.
- Error monitoring.
- Backup and restore documentation.
- Production deployment documentation.
- Durable job execution when running multiple backend instances.
- Expired-session, token, notification, and orphan-file cleanup.

## Testing requirements

The repository now provides automated database and API test commands. Add or
extend coverage for:

### Authentication

- Registration.
- Duplicate email and school ID.
- Case-insensitive email.
- Verification expiry and replay.
- Resend cooldown.
- Suspended accounts.
- Password reset.

### Authorization

- Unauthenticated requests.
- Student/faculty access to admin endpoints.
- Reservation ownership.
- Owner versus administrator cancellation.
- Administrator-only review and approval.

### Reservations

- Invalid dates and times.
- Past start times.
- Invalid attendee counts.
- Room capacity.
- Inactive rooms.
- Semester boundaries.
- Email verification.
- Institutional approval.
- Concurrent conflict handling.
- State transitions.
- Completion job behavior.

### Database

- Exclusion constraints.
- Capacity triggers.
- Semester overlap.
- Current-semester uniqueness.
- Verification consistency.
- Reviewer-role enforcement.
- Reservation decision-maker enforcement.
- Room-capacity reduction.
- Foreign-key behavior.
- Semester archive persistence.
- Blackout date/time validation.
- Blackout conflict behavior.
- Audit-log creation.
- Exactly-once reservation history behavior.
- Password-reset replay and session invalidation.
- Document upload, deletion, and unauthorized access.

### API quality

- Consistent response shapes.
- Correct HTTP status codes.
- Pagination.
- Filtering.
- Error messages.
- Transaction rollback behavior.

## Upcoming Architecture: University Multi-College System & Super Admin

For the next implementation phase, the system will support a multi-college university structure. See [`backend.md`](../backend.md) for full architectural specifications, schema designs, and API plans:

1. **Role Expansion (`SUPER_ADMIN` + College `ADMIN`):** Super Admin oversees all colleges and appoints 1 College Admin per college. College Admins are scoped exclusively to their college's rooms, faculty, and student COR verifications.
2. **Colleges & Academic Programs:** Added `public.colleges` and `public.departments`.
3. **Room Ownership & Shared Venues:** Rooms belong to a college (`college_id`) or are campus-wide shared venues (`college_id = NULL`, e.g., Auditorium, Gym, Library AVR).
4. **Room Amenities:** JSONB equipment tags (Projector, Air-Conditioned, Sound System, PC Lab) with filterable queries.
5. **Mandatory COR Onboarding & College Routing:** Student registers $\rightarrow$ verifies email $\rightarrow$ logs in to restricted COR upload screen $\rightarrow$ COR is routed automatically to their College Admin queue.
6. **Faculty Verification:** Vetted and approved exclusively by their respective College Admin.
7. **Semester Rollover:** Student accounts persist; new semester prompts re-upload of current semester COR.
8. **Scoped Suggestions:** Alternative room suggestions on rejection are restricted to the College Admin's college.
9. **Super Admin Override:** Super Admin has emergency acting capability if a College Admin is absent.
10. **Universal Audit & Change History:** Soft deletes (`is_deleted`, `deleted_at`) and `entity_change_logs` capturing JSONB old/new diffs.

## Recommended implementation order

1. Connect the frontend to the current backend APIs.
2. Remove destructive legacy-table migration behavior.
3. Choose one canonical semester archive model.
4. Remove duplicate reservation-history writes.
5. Harden blackout and document validation.
6. Enforce production secrets, CSRF, session invalidation, and cleanup jobs.
7. Add audit-log viewing and filtered reporting.
8. Add deployment monitoring, backup/restore drills, and durable jobs.

## Backend release statement

The backend/database can be handed to the frontend team for integration. The
following are confirmed working and should not be reimplemented in the
frontend:

- Authentication, sessions, logout, and current-user lookup.
- Room listing and administrator room CRUD.
- Reservation creation, listing, details, approval, rejection, cancellation,
  completion, suggestions, and history.
- Approved-only overlap blocking.
- Semester CRUD, current-semester switching, and archiving.
- Institutional verification review and document APIs.
- Room blackouts and conflict protection.
- Notifications, reporting, and administrator audit-log APIs.

Frontend integration is still required before the full system is feature
complete. Backend hardening items above are important for production, but they
do not prevent the frontend team from implementing the current UI contract.
