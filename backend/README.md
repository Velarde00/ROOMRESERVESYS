# RoomReserve backend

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
npm run migrate:verify   # 30-point live database catalog verification
npm run test:db          # Transaction-isolated SQL test suites (25/25 + 21/21 + CRUD)
npm run test:api         # End-to-end API integration tests (26/26)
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

### Institutional verification

- Semester-specific verification records.
- Student and faculty verification types.
- Pending, approved, and rejected states.
- Administrator review.
- Reviewer remarks.
- Review timestamps.
- Reviewer-role enforcement.

### Notifications

- Reservation notifications.
- Faculty-review notifications.
- Completion notifications.
- Read/unread state.
- Mark-all-as-read endpoint.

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

## Critical database task

There are multiple database files in this project:

- `database/schema.sql`
- `database/RoomReserve_schema_updated.sql`
- `database/actual_roomreserve_schema.sql`
- `database/migrations/20261103_reservation_lifecycle.sql`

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

## Missing backend features to add

### 1. Proper migration system

Add:

- Versioned migration files.
- A `schema_migrations` table.
- Idempotent migration behavior.
- Migration checksums or equivalent tracking.
- Rollback or recovery instructions.
- A documented production migration command.
- A schema verification command.

The full schema and incremental migrations should have one canonical source of
truth. Historical dumps should be clearly labeled as snapshots.

### 2. Semester administration

Add administrator endpoints for:

```text
GET    /api/semesters
POST   /api/semesters
PATCH  /api/semesters/:id
POST   /api/semesters/:id/set-current
POST   /api/semesters/:id/archive
```

Requirements:

- Only one current semester.
- No overlapping semester date ranges.
- Transactional semester switching.
- Protection against switching to an invalid semester.
- Clear handling of existing approvals during semester changes.
- Audit records for semester changes.

### 3. Verification documents

Complete the verification-document workflow with:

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

Do not expose raw local filesystem paths to clients.

### 4. Password reset

Add:

```text
POST /api/auth/forgot-password
GET  /api/auth/reset-password
POST /api/auth/reset-password
```

Reset tokens must be hashed in the database, expire, be single-use, and be
rate-limited.

### 5. Profile and password management

Add:

```text
GET   /api/users/me
PATCH /api/users/me
POST  /api/users/me/change-password
```

Email changes must require re-verification. Role, account status, and school
identity fields must not be freely user-editable.

### 6. Reservation audit history

Add a reservation status-history table containing:

- Reservation ID.
- Previous status.
- New status.
- Acting user.
- Reason.
- Timestamp.
- Optional metadata.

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

The API should reject invalid transitions and return clear conflict responses.

### 8. Room availability rules

Add support for:

- Room blackout periods.
- Maintenance schedules.
- Holidays and campus closures.
- Operating hours.
- Minimum reservation duration.
- Maximum reservation duration.
- Minimum advance notice.
- Maximum booking horizon.

A possible table is:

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

### 10. Reporting endpoints

Move large analytics queries to backend endpoints instead of loading all
reservations into the browser. Add:

- Date-range filters.
- Room filters.
- Status filters.
- User/role filters.
- Aggregated counts.
- Export endpoints.
- Pagination.

## Backend improvements

### Security

Before production:

- Replace the default in-memory session store.
- Require `SESSION_SECRET` in production.
- Regenerate the session after login.
- Use secure, environment-aware cookies.
- Add CSRF protection for cookie-authenticated state changes.
- Add login, registration, resend, reset, and reservation rate limits.
- Add security headers.
- Validate allowed CORS origins strictly.
- Avoid logging tokens, passwords, session IDs, and unnecessary personal data.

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

The primary operation and its audit record should be atomic. Notification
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

## Testing requirements

The repository includes SQL test scripts, but `package.json` does not yet
provide an automated backend test command. Add a test runner and cover:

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

### API quality

- Consistent response shapes.
- Correct HTTP status codes.
- Pagination.
- Filtering.
- Error messages.
- Transaction rollback behavior.

## Recommended implementation order

1. Reconcile the live database with `database/schema.sql`.
2. Create one canonical, versioned migration path.
3. Add schema verification and automated backend tests.
4. Harden sessions, secrets, CSRF, CORS, rate limits, and headers.
5. Add shared authentication, authorization, and validation middleware.
6. Add password reset and profile management.
7. Add semester administration.
8. Complete verification-document handling.
9. Add reservation audit history and formal transitions.
10. Add room blackout and operating-hour rules.
11. Add reporting, health checks, monitoring, and durable jobs.

