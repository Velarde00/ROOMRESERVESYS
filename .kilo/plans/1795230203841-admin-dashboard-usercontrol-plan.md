# RoomReserve — Admin Dashboard Links + User Control + Functional Fixes

## Goal

Add a **Dashboard** primary nav link for both portals, add a **User Control** (students & faculty: view + ban/unban) section for the College Admin, and make the **Student COR Queue** and **Faculty Approvals** sections functional using existing backend APIs. Remove the standalone Analytics concept (its charts are dropped, not relocated).

## Decisions (confirmed with user)

- College Admin sidebar = **6 primary links**: Dashboard, Rooms & Amenities, Reservations & Blackouts, Student COR Queue, Faculty Approvals, User Control.
- Super Admin sidebar = **5 primary links**: Dashboard, Colleges & Programs, College Admin Appointments, Shared University Venues, Master System Audit Logs.
- **Analytics is removed** as a concept/page (no nav, no embed). The College Admin dashboard keeps its existing stats + reservations + room-status panels; no charts added.
- **Create Admin**: skip for now — backend `/auth/register` rejects non-STUDENT/FACULTY (403) and no admin-creation endpoint exists. Do NOT wire it. Keep the preserved route but make the page clearly unavailable. Report limitation.
- **User Control edit**: view + ban/unban only (no edit of other users — no backend endpoint). Students & faculty only (exclude Admin/Super Admin).
- No backend/DB changes. Use existing endpoints only.

## Backend endpoints this plan relies on (verified, unchanged)

- `GET /users` (college-scoped) → returns `id, name, email, school_id, role_name, account_status, status, institutional_status, verification_id, college_name, department_name, program_code`.
- `PATCH /users/:id/status` body `{status: "ACTIVE"|"SUSPENDED"}` → ban/unban; suspending deletes sessions.
- `POST /users/:id/approve` and `POST /users/:id/reject` → faculty approval (audit + notify). NOTE: reject does not accept a reason.
- `PATCH /institutional-verifications/:id/review` body `{status, remarks}` → student/faculty verification review WITH remarks (used by Student COR Queue; also usable for faculty but the dedicated faculty endpoints already exist and notify).
- Documents: `GET /institutional-verifications/:id/documents`, `GET /institutional-verifications/documents/:documentId` (blob).

## Files to modify

1. `frontend/src/components/sidebar.jsx`
   - `adminLinks` → 6 entries (prepend Dashboard → `/AdminDash`, then existing 4, then User Control → `/admin/users`).
   - `superAdminLinks` → 5 entries (prepend Dashboard → `/super-admin`, then existing 4).
   - Update `home`/`isAdmin` logic: `/admin/users` must resolve as an admin path (add to `adminOnlyPaths`). Ensure Dashboard links are active-highlighted (`/AdminDash` for admin, `/super-admin` for super admin).
   - Mobile nav currently shows `slice(0,4)` + More. With 5–6 links, keep the "More" overflow pattern (already implemented). No change needed to overflow logic, but verify labels fit.

2. `frontend/src/App.jsx`
   - No new page components required (all targets already exist). Confirm routes:
     - `/AdminDash` (exists), `/admin/manage-rooms`, `/admin/manage-reservations`, `/admin/student-verifications`, `/admin/faculty-approvals` (exist).
     - Add `/admin/users` → `<UserControl />` (currently only at `/user-control`). Keep `/user-control` as an alias → redirect to `/admin/users`.
   - Keep `/admin-analytics` route but make it a redirect to `/AdminDash` (since Analytics is dropped) OR remove the import/route. Recommended: redirect `/admin-analytics` → `/AdminDash` and drop the `AdminAnalytics` import to avoid dead code.

3. `frontend/src/pages/admin/ManageUsers/ManageUsers.jsx` (becomes User Control)
   - Filter role list to **Student + Faculty only** (remove "Admin" filter and any Admin rows).
   - **Remove the "Pending faculty applications" table block** (faculty review now lives only in Faculty Approvals) to avoid duplication. Keep `decideFaculty`? No — remove it and the faculty-approve/reject actions from the detail modal (faculty approval moves to Faculty Approvals). Keep only view + ban/unban.
   - Keep view-details modal and `toggleAccess` (ban/unban) via `PATCH /users/:id/status`.
   - Update heading to "User Control" / "Students & Faculty".
   - Route stays college-scoped via `GET /users` (backend scoping unchanged).

4. `frontend/src/pages/admin/FacultyApprovals/FacultyApprovals.jsx`
   - Already rewired to `/users` + `reviewVerification` in prior turn. Confirm it uses `verification_id` + remarks. Keep as-is (functional). Optionally align to use `POST /users/:id/approve|reject` for consistency with backend notifications — recommended: keep `reviewVerification` (supports remarks) since notifications are secondary. No change required unless lint/build fails.

5. `frontend/src/pages/admin/Verifications/Verifications.jsx` (Student COR Queue)
   - Already rewired to student-only + preview/download + remarks in prior turn. Confirm functional. No change unless build fails.

6. `frontend/src/pages/admin/CreateAdmin/CreateAdmin.jsx`
   - Make the page clearly report unavailability (e.g., show an alert: "Admin account creation is not available; assign an existing admin via College Admin Appointments"). Do NOT submit to `/auth/register` with ADMIN role. Keep the route reachable but inert. (Minimal change; optional if time-constrained — at least do not present a working-looking form.)

## Out of scope / explicitly not done

- No new Analytics page or charts.
- No backend/DB/migration changes.
- No admin-creation endpoint.
- No edit-other-user capability.

## Validation

- `npm run lint` (must pass).
- `npm run build` (must pass).
- Manual/route checks:
  - College Admin sidebar shows 6 links; Super Admin shows 5; correct active highlight.
  - `/admin/users` (and `/user-control` alias) lists students & faculty only; ban/unban works via `PATCH /users/:id/status`.
  - `/admin/student-verifications` lists students, preview/download documents, approve/reject with remarks.
  - `/admin/faculty-approvals` lists faculty, approve/reject with remarks.
  - `/admin-analytics` redirects to `/AdminDash`.
  - Create Admin page shows unavailability notice (no fake submit).

## Risks

- Removing the faculty-review block from ManageUsers changes that page's behavior; confirm no other route depends on it (only `/admin/users` uses `UserControl`).
- Mobile bottom nav with 6 links: 4 tabs + "More" (2 items). Verify CSS handles 2-item overflow menu (already generic).
- `reviewVerification` (faculty) vs `POST /users/:id/approve` (faculty): both update the same verification; using `reviewVerification` skips the "faculty approved" notification. Acceptable per prior decision; note in report.