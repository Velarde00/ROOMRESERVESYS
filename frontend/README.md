# RoomReserve frontend

## Current readiness

The frontend is **fully integrated with the backend, builds cleanly (`npm run build`), and passes ESLint**. The backend/database has **10 migrations applied, 63 schema checks passing, 3 database suites passing, and 97 API tests passing**.

All four role portals (**Student**, **Faculty**, **College Admin**, and **Super Admin**) are implemented and connected to the live Express API, including:
- Student COR & Faculty Certificate of Employment onboarding with document upload, admin review, and **Go to Dashboard** transition upon approval.
- Room browsing, college scoping, amenities, maintenance blackouts, and alternative room suggestions.
- Complete **QR Room Confirmation** workflow: Admin **Show / Print QR** modal (`QrCodeModal.jsx`), in-app camera scanner (`QrScannerModal.jsx`), and direct `/scan?token=...` phone camera support for check-in, early check-out, and key tracking.
- Super Admin University Portal (Colleges & Programs, College Admin Appointments with Faculty-to-Admin promotion, Shared Venues, and Master System Audit Logs).

The frontend is a React 19 application built with Vite. The backend remains the source of truth for identity, authorization, availability, and reservation status.

## Current setup

Install dependencies and start the development server:

```bash
npm install
npm run dev
```

Available scripts:

```bash
npm run dev
npm run build
npm run lint
npm run preview
```

API requests use `/api`. During development, Vite proxies them to
`VITE_API_URL` when set (or `http://localhost:5000` otherwise). Vercel rewrites
`/api` requests to the deployed backend.

## Already included

### Authentication and account access

- Login and registration screens.
- Email-verification messaging and resend flow.
- Session-aware API requests using cookies.
- Shared authentication context.
- Role-aware sidebar navigation for users and administrators.
- Logout controls.

Relevant files include:

- `src/pages/authentication/Login.jsx`
- `src/pages/authentication/Register.jsx`
- `src/context/Authcontext.jsx`
- `src/services/authService.js`
- `src/components/sidebar.jsx`

### User reservation experience

- Room browsing.
- Room availability lookup.
- Reservation form.
- Attendee-count and room-capacity feedback.
- Reservation list.
- Reservation cancellation.
- Reservation status display.
- Suggested alternative rooms and times after rejection.
- Booking a suggested alternative.

Relevant files include:

- `src/pages/user/BrowseRooms/BrowseRooms.jsx`
- `src/pages/user/Reservation/reservation.jsx`
- `src/pages/user/MyReservations/MyReservations.jsx`
- `src/services/reservationService.js`

### Administrator experience

- Administrator dashboard.
- Reservation-management page.
- Approve and reject actions.
- Rejection reasons.
- Alternative reservation suggestions.
- Room creation and editing.
- Room status management.
- User directory, account suspension and restoration.
- Student COR verification queue and Faculty Certificate of Employment approval queue (with document preview/download).
- Semester administration (create, set current, archive) and Room maintenance blackout management.
- Reservation QR confirmation modal (**Show / Print QR**) with live Check-In, Check-Out, No-Show, and Key status tracking.
- Super Admin portal (Colleges & Programs, College Admin Appointments with Faculty promotion, Shared University Venues, and Master Audit Logs).

Relevant files include:

- `src/pages/admin/Dashboard/Dashboard.jsx`
- `src/pages/admin/Rooms & Amenities/ManageRooms.jsx`
- `src/pages/admin/Reservations & Blackouts/ManageReservation.jsx`
- `src/pages/admin/Reservations & Blackouts/Semesters/Semesters.jsx`
- `src/pages/admin/Verifications/Verifications.jsx`
- `src/pages/admin/Verifications/FacultyApprovals.jsx`
- `src/pages/admin/User Control/ManageUsers.jsx`
- `src/pages/admin/User Control/AssignAdmin/AssignAdmin.jsx`
- `src/pages/admin/User Control/AuditLogs/AuditLogs.jsx`
- `src/pages/super-admin/Dashboard/SuperAdminDashboard.jsx`
- `src/pages/super-admin/Colleges & Programs/CollegesPage.jsx`
- `src/pages/super-admin/College Admin Appointments/AdminsPage.jsx`
- `src/pages/super-admin/College Admin Appointments/CreateAdmin/CreateAdmin.jsx`
- `src/pages/super-admin/Shared University Venues/SharedVenuesPage.jsx`
- `src/pages/super-admin/Master System Audit Logs/MasterAuditLogsPage.jsx`

### Notifications

- Notification dropdown in the sidebar.
- Unread notification badge.
- Notification polling.
- Mark-all-as-read behavior.

## Remaining frontend features to add

## Frontend integration handoff

The backend is ready for frontend integration. Do not duplicate its business
rules in browser-only state. In particular:

- `PENDING` reservations may overlap other requests.
- Only `APPROVED` reservations block a room/time slot.
- Approval can return `409 Conflict` if another request was approved first.
- The server session and `/api/auth/me` are authoritative for identity and
  role.
- Treat `401` as session expiry, `403` as authorization failure, `409` as a
  conflict, and validation responses as form errors.
- Send cookies with API requests (`credentials: "include"`).

The frontend team should complete the following integration surfaces:

1. Route/page implementation.
2. API service functions.
3. Loading, empty, validation, conflict, unauthorized, and server-error states.
4. Role-based navigation and protected routes.
5. End-to-end tests against the running backend.

### 1. Protected routes and server-authenticated startup

`App.jsx` currently renders authenticated and administrator routes without a
dedicated route guard. Add:

- A `ProtectedRoute` component.
- An `AdminRoute` component.
- A startup call to `/api/auth/me`.
- A loading screen while the session is checked.
- Redirects for unauthenticated users.
- Redirects for users who do not have the required role.
- A consistent session-expired flow for API `401` responses.

The browser-stored user object should not be treated as the source of truth.
The backend session and `/api/auth/me` response should determine the current
identity and role.

### 2. Complete account pages

The following routes currently use placeholder content in `App.jsx`:

- `/history`
- `/profile`
- `/help`
- `/settings`

Add:

- Reservation history with date, room, status, and search filters.
- Profile details and editable fields allowed by the backend.
- Password-change form.
- Notification preferences.
- Help and reservation-policy documentation.
- Account and verification status.

### 3. Password reset screens

Add frontend screens for:

- Requesting a password-reset email.
- Opening a reset link.
- Setting a new password.
- Expired or already-used reset-token states.
- Success and failure feedback.

### 4. Semester and institutional-verification screens

Add user-facing pages that show:

- Current semester.
- Email-verification status.
- Institutional-verification status.
- Submission date.
- Approval or rejection remarks.
- Required next steps.
- Resubmission controls where allowed.

Add administrator screens for:

- Pending student verifications.
- Pending faculty verifications.
- Verification filters.
- Reviewer remarks.
- Document preview/download.
- Approval and rejection actions.

### 5. Verification-document upload

The database has verification-document support, but the frontend does not
provide a complete upload and review workflow. Add:

- File picker and drag-and-drop upload.
- Allowed file-type and file-size messages.
- Upload progress.
- Retry and removal controls.
- Document list for applicants.
- Private document viewing for authorized administrators.

### 6. Better room discovery

Improve room browsing with:

- Search by room name and location.
- Room-type filter.
- Capacity filter.
- Active/maintenance availability state.
- Date and time selection before showing availability.
- Room schedule/calendar view.
- Clear distinction between available, pending, approved, and blocked times.

### 7. Reservation form improvements

Add:

- Current-semester date limits.
- Minimum and maximum booking duration feedback.
- Booking-window feedback.
- Operating-hours feedback.
- Room blackout and maintenance warnings.
- Clear eligibility messages for unverified or unapproved users.
- Confirmation before submission.
- Duplicate-submit prevention.
- Accessible validation summaries.

### 8. Notification improvements

Improve notifications with:

- Per-notification read state.
- Mark-one-as-read.
- Refresh control.
- Empty, error, and offline states.
- Deep links that remain valid after navigation.
- Notification preferences.
- Avoiding polling when the user is logged out or the tab is hidden.

### 9. Accessibility and responsive behavior

Audit all screens for:

- Keyboard navigation.
- Visible focus states.
- Labels associated with form controls.
- Modal focus trapping.
- Escape-to-close behavior.
- Screen-reader announcements for errors and success messages.
- Adequate color contrast.
- Mobile table behavior.
- Responsive reservation and admin forms.

### 10. Consistent API and data handling

Add shared frontend utilities for:

- API errors.
- Authentication expiration.
- Loading states.
- Empty states.
- Request cancellation.
- Retry policy for safe GET requests.
- Normalizing backend `snake_case` data into frontend models.

The current code reads user data from several possible property names. Normalize
the response once in the authentication context instead of making each
component handle different shapes.

### 11. New backend features with no frontend route

The following backend capabilities need matching frontend services and pages:

| Backend capability | Suggested frontend route |
|---|---|
| Password reset | `/forgot-password`, `/reset-password` |
| Semester administration | `/admin/semesters` |
| Room blackout schedules | Room-control blackout modal or `/admin/room-blackouts` |
| Verification documents | `/verification` and admin verification modal |
| Reservation history timeline | `/history` |
| Administrator audit logs | `/admin/audit-logs` |
| Reservation summary reports | Analytics/report filters |

Currently, the reset link target `/reset-password` and the semester notification
target `/admin/semesters` are not defined in `App.jsx`, so they will be caught
by the wildcard redirect until those routes are added.

## Frontend improvements

### Authentication state

The sidebar currently contains its own logout behavior. Make every logout
control call the shared `logout()` function so the backend session is ended
as well as the browser state.

### Error handling

Use a consistent error-banner or toast system. Every failed request should
provide:

- A user-friendly message.
- A retry action where appropriate.
- A technical error in development only.
- An accessible `role="alert"` announcement.

### Performance

- Add server-side pagination for users and reservations.
- Avoid downloading every reservation for analytics.
- Debounce search inputs.
- Refresh only the data that changed after an action.
- Pause polling when the page is hidden.
- Use request cancellation when leaving a page.

### Backend contract handling

Add frontend services for the new APIs:

```text
POST /api/auth/forgot-password
POST /api/auth/reset-password
GET  /api/users/me
PATCH /api/users/me
POST /api/users/me/change-password
GET  /api/semesters
POST /api/semesters
PATCH /api/semesters/:id
POST /api/semesters/:id/set-current
POST /api/semesters/:id/archive
GET  /api/rooms/:id/blackouts
POST /api/rooms/:id/blackouts
DELETE /api/rooms/blackouts/:blackoutId
POST /api/institutional-verifications/:id/documents
GET  /api/institutional-verifications/:id/documents
GET  /api/institutional-verifications/documents/:documentId
GET  /api/reservations/:id/history
```

Every service should handle `401`, `403`, `404`, `409`, validation errors, and
upload-specific errors consistently.

### 12. Backend endpoint checklist

Implement or verify frontend service functions for these existing endpoints:

| Area | Endpoints |
|---|---|
| Auth | `GET /api/auth/me`, `POST /api/auth/logout`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password` |
| Profile | `GET/PATCH /api/users/me`, `POST /api/users/me/change-password` |
| Rooms | `GET /api/rooms`, room CRUD, `GET/POST /api/rooms/:id/blackouts`, `DELETE /api/rooms/blackouts/:blackoutId` |
| Reservations | availability, CRUD/list/detail, approve, reject, cancel, history, suggestions, reports |
| Semesters | list/detail, create, update, set-current, archive |
| Verification | review list/actions, document upload/list/download/delete |
| Notifications | list and mark read |
| Audit logs | `GET /api/admin/audit-logs`, `GET /api/admin/audit-logs/:id` |

Use the route files in the backend as the authoritative endpoint contract:
[backend routes](/home/nori/room-reserve-system/ROOMRESERVESYS/backend/src/routes).

### State management

Keep authentication, notifications, rooms, and reservations in predictable
shared hooks or services. Avoid duplicating fetch logic across pages.

### Visual consistency

Standardize:

- Status labels and colors.
- Button states.
- Modal behavior.
- Toast messages.
- Date and time formatting.
- Empty and loading states.

## Recommended implementation order

1. Add protected routes and server-authenticated startup.
2. Add `/forgot-password` and `/reset-password`.
3. Implement profile and settings using the existing backend APIs.
4. Implement reservation history and status timelines.
5. Add `/admin/semesters` and semester actions.
6. Add room blackout management.
7. Add user/admin verification and document workflows.
8. Add audit-log and report views.
9. Improve room filtering and reservation validation UX.
10. Add accessibility, responsive, component, and integration tests.

## Testing checklist

Before release, test:

- Login, logout, session expiry, and suspended accounts.
- Student, faculty, and administrator route access.
- Registration and verification states.
- Room browsing and availability.
- Reservation validation and duplicate submission.
- Approval, rejection, cancellation, and completion display.
- Suggested alternatives and booking them.
- Notifications and read state.
- Empty, loading, error, and offline states.
- Mobile, keyboard, and screen-reader workflows.
- Password-reset links and expired tokens.
- Semester switching and archiving.
- Blackout creation, conflict warnings, and deletion.
- Verification-document upload, preview, download, and authorization.
- Audit-log and reservation-history display.

## Is the system good enough now?

### Backend/database

The backend/database is good enough for a controlled development or pilot
environment. The migration runner, schema verification, database tests, and API
tests are passing. No known core-flow database or backend blocker remains in
the tested areas. Production hardening remains documented in the backend
README.

### Full system

The complete system is not ready to be called feature-complete because the
frontend does not yet expose the latest backend functionality. Before a
production release, implement at least:

1. Protected routes and server-authenticated startup.
2. Password-reset pages.
3. Profile and settings pages.
4. Reservation history.
5. Semester administration.
6. Room blackout management.
7. Verification-document UI.
8. Administrator audit-log viewing.
9. End-to-end testing against the backend.
10. Production security hardening and deployment validation.

## Features intentionally not yet required

These are useful future enhancements, but should follow completion of the
current backend/frontend contract:

- Recurring reservations.
- Waitlists.
- Calendar integration.
- QR-code check-in.
- No-show tracking.
- Department or organization quotas.
- Bulk room/user imports.
- Advanced email and notification preferences.
