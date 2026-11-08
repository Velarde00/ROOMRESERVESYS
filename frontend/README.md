# RoomReserve frontend

The frontend is a React 19 application built with Vite. It provides the user
and administrator interfaces for the RoomReserve room-booking system.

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

The API base URL is configured through `VITE_API_URL`. If it is not set, the
frontend uses `/api`.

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
- User directory.
- Account suspension and restoration.
- Faculty application review.
- Analytics page.

Relevant files include:

- `src/pages/admin/Dashboard/Dashboard.jsx`
- `src/pages/admin/ManageReservation/ManageReservation.jsx`
- `src/pages/admin/ManageRooms/ManageRooms.jsx`
- `src/pages/admin/ManageUsers/ManageUsers.jsx`
- `src/pages/admin/Analytics/Analytics.jsx`

### Notifications

- Notification dropdown in the sidebar.
- Unread notification badge.
- Notification polling.
- Mark-all-as-read behavior.

## Missing frontend features to add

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
2. Fix logout so it always calls the backend.
3. Implement profile, settings, history, and help pages.
4. Add password-reset screens.
5. Add institutional-verification status and review pages.
6. Add verification-document upload and review.
7. Improve room filtering and reservation validation UX.
8. Add accessibility and responsive audits.
9. Add frontend component and integration tests.
10. Add server-side pagination and reporting APIs.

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

