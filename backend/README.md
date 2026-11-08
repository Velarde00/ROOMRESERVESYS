# RoomReserve backend

## Current readiness

The backend and live PostgreSQL database are currently **functionally healthy
for development and controlled testing**, but are not yet a complete production
release. The latest validation results are:

- Migration status: 6 applied, 0 pending.
- Live schema verification: 34 checks passed.
- Database suites: 3 suites passed.
- API integration tests: 34 passed.

The main remaining release blockers are frontend integration, destructive legacy
data handling, archive-state duplication, document-upload hardening, and
production security/operations.

The backend is an Express and PostgreSQL API for the RoomReserve campus
room-booking system. It uses cookie-based sessions, role-based access, email
verification, institutional verification, reservation workflows, and
notifications.

## Current setup

Install dependencies and start the development server:

```bash
npm install
npm run dev              # Development server with nodemon
npm run migrate          # Apply any pending migrations
npm run migrate:status   # View migration history and status
npm run migrate:verify   # Live database catalog verification
npm run test:db          # Transaction-isolated SQL test suites
npm run test:api         # End-to-end API integration tests
npm test                 # Run both database and API suites
```

The database connection is configured with:

```text
DB_HOST
DB_PORT
DB_NAME
DB_USER
DB_PASSWORD
```

Other important environment variables include:

```text
PORT
CORS_ORIGINS
SESSION_SECRET
APP_BASE_URL
EMAIL_USER
EMAIL_PASSWORD
SMTP_HOST
SMTP_PORT
```

## Already included

### API modules

The server registers routes for:

- Authentication: `/api/auth`
- Rooms: `/api/rooms`
- Reservations: `/api/reservations`
- Users: `/api/users`
- Notifications: `/api/notifications`
- Institutional verifications: `/api/institutional-verifications`
- Semesters: `/api/semesters`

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

## Remaining backend work

### 1. Migration safety and legacy data

Add:

- Versioned migration files.
- A `schema_migrations` table.
- Idempotent migration behavior.
- Migration checksums or equivalent tracking.
- Rollback or recovery instructions.
- A documented production migration command.
- A schema verification command.

The migration runner exists and is working. Remaining work:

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

Remaining requirements:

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

The database has consistency checks, but the API should also explicitly reject
invalid transitions and return clear conflict responses. Add transition tests
for every allowed and disallowed state change.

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

The backend now has a reservation summary/report endpoint and audit data
storage. Remaining work:

- Date-range filters.
- Room filters.
- Status filters.
- User/role filters.
- Aggregated counts.
- Export endpoints.
- Pagination.
- An administrator audit-log listing endpoint with filters and pagination.
- Consistent authorization and response schemas for reports.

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

## Recommended implementation order

1. Connect the frontend to the current backend APIs.
2. Remove destructive legacy-table migration behavior.
3. Choose one canonical semester archive model.
4. Remove duplicate reservation-history writes.
5. Harden blackout and document validation.
6. Enforce production secrets, CSRF, session invalidation, and cleanup jobs.
7. Add audit-log viewing and filtered reporting.
8. Add deployment monitoring, backup/restore drills, and durable jobs.
