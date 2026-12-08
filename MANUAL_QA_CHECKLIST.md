# RoomReserve — Manual QA Testing & Validation Checklist

Use this checklist to validate every feature, security rule, and edge case across **Student**, **Faculty**, **College Admin**, and **University Super Admin** before presentation or release.

Mark each item `[x]` when verified, or log any failure in the **Bug / Issue Tracker** at the bottom.

---

## 0. Pre-QA Environment Check

- [ ] **Backend live:** Open `https://<render-url>/api/colleges` → returns JSON list of colleges (`CCS` = `College of Computing Studies`).
- [ ] **Seeded rooms live:** Open `https://<render-url>/api/rooms` → returns active rooms with `amenities`, `room_status`, and `key_status`.
- [ ] **Frontend live:** Open `https://<vercel-or-netlify-url>` → login page loads with zero console/CORS errors.
- [ ] **SPA refresh check:** Navigate to `/login`, `/my-reservations`, `/AdminDash`, `/super-admin` and press **F5 / Refresh** → page reloads cleanly (no `404 Not Found`).
- [ ] **Two browser sessions ready:** Normal Chrome window (Admin / Super Admin) + Incognito window (Student / Faculty).
- [ ] **Test files ready on desktop:**
  - `valid_cor.png` (or `.jpg` / `.pdf` under 5 MB)
  - `fake_cor.jpg` (a plain `.txt` file renamed to `.jpg` to test magic-byte rejection)
  - `oversized.jpg` (optional, > 5 MB to test size limit)

### Demo Accounts
| Role | Email | Password |
|---|---|---|
| **University Super Admin** | `demo.superadmin@roomreserve.edu` | `SuperAdmin#2026` |
| **College Admin (CCS)** | `demo.admin@roomreserve.edu` | `Admin#2026` |
| **Faculty (CCS / BSIT)** | `demo.faculty@roomreserve.edu` | `Faculty#2026` |
| **Student (CCS / BSIT)** | `demo.student@roomreserve.edu` | `Student#2026` |

---

## 1. Authentication, Sessions & Security

- [ ] **Student registration:** Register a new Student under **College of Computing Studies (CCS)** + a program → returns success and sends verification email.
- [ ] **Faculty registration:** Register a new Faculty member under **CCS** → returns success and sends verification email.
- [ ] **Email verification:** Open the Gmail inbox, click the verification link (`/verify-email?token=...`) → confirms email verified.
- [ ] **Login blocked before email verification:** Attempting to log in with an unverified account shows a clear `403` message.
- [ ] **Login & session persistence:** Log in → refresh browser (`F5`) → user remains logged in (proves cross-site `HttpOnly` cookie works between Vercel/Netlify and Render).
- [ ] **Logout:** Click **Log Out** → redirects to `/login`; pressing browser **Back** does not expose protected pages.
- [ ] **Forgot & Reset Password:** Request reset email on `/forgot-password` → receive Gmail link → set new password on `/reset-password` → old password fails, new password works, and previous sessions are invalidated.
- [ ] **Profile & Change Password (`/settings`):** Update name/phone → persists after reload; change password → succeeds.
- [ ] **Route guard enforcement:**
  - [ ] Student manually visiting `/AdminDash` or `/super-admin` → redirected back to `/userRoom`.
  - [ ] College Admin manually visiting `/super-admin` → redirected back to `/AdminDash`.
  - [ ] Unauthenticated user visiting `/my-reservations` → redirected to `/login`.

---

## 2. Student COR & Faculty COE Onboarding

### Student COR Flow
- [ ] **Pending gate:** Newly registered & email-verified Student logs in → automatically redirected to `/onboarding/upload-cor` and cannot access `/userRoom` or `/reservation`.
- [ ] **Fake file rejected:** Upload `fake_cor.jpg` (renamed `.txt`) → rejected with `400` ("Invalid file content").
- [ ] **Valid image upload:** Upload `valid_cor.png` → succeeds (`201`), filename and timestamp appear, status shows *Awaiting College Admin Approval*.
- [ ] **Admin review (CCS Admin → Student COR Queue):**
  - [ ] Student appears automatically in CCS Admin's **Pending** queue.
  - [ ] Admin clicks to preview/download the uploaded picture → image opens clearly.
  - [ ] **Reject test:** Admin clicks **Reject** with remarks (e.g., *"Blurry image"*) → Student sees rejected state and can re-upload a new file (status returns to `PENDING`).
  - [ ] **Approve test:** Admin clicks **Approve** → status updates to `APPROVED`.
- [ ] **Go to Dashboard:** Refresh `/onboarding/upload-cor` as the Student → shows **COR approved** + **Go to Dashboard** button → clicking it opens `/userRoom` immediately (no logout required).
- [ ] **Post-approval lock:** Attempting to upload another COR once `APPROVED` is blocked (`400`).

### Faculty Certificate of Employment (COE) Flow
- [ ] **Pending Faculty login:** Newly registered & email-verified Faculty logs in → routed to `/onboarding/upload-cor` (labeled **Certificate of Employment**).
- [ ] **Upload & Admin review:** Faculty uploads a valid image/PDF → appears in CCS Admin's **Faculty Approvals** queue (`/admin/faculty-approvals`) → Admin previews/downloads the file → clicks **Approve**.
- [ ] **Unlock dashboard:** Faculty clicks **Go to Dashboard** → lands on `/faculty-dashboard`.

---

## 3. Rooms, Amenities, College Scoping & Blackouts

- [ ] **Room browsing & filters (`/userRoom`):** Search by room name, filter by room type, capacity, and amenity tags (`AIR_CONDITIONED`, `PROJECTOR`, `WIFI`).
- [ ] **College scoping:**
  - [ ] Student sees **CCS rooms + Shared University Venues** (cannot book another college's specialized room).
  - [ ] Faculty can browse and reserve rooms across colleges and Shared Venues.
- [ ] **Admin Room CRUD (`/admin/manage-rooms`):**
  - [ ] Create a new room with amenities → appears in room list with default key created (`AVAILABLE`).
  - [ ] Edit room details/capacity/amenities → changes persist.
  - [ ] Toggle room status (`ACTIVE` / `MAINTENANCE` / `INACTIVE`) → non-active rooms cannot be booked.
- [ ] **Maintenance Blackouts:** Schedule a blackout window on a room → verify booking during that blackout window is rejected.
- [ ] **Soft Delete & Restore:** Soft-delete a test room → disappears from public room list; restore from change history → reappears cleanly.

---

## 4. Reservations, Approvals, Suggestions & Cancellations

- [ ] **Create reservation (`/reservation`):** Book an active CCS room for **today** (starting soon, e.g., within 10–30 minutes) → status is `PENDING`.
- [ ] **Validation guards:**
  - [ ] Booking a past date/time → rejected (`400`).
  - [ ] Entering attendee count > room capacity → rejected (`400`).
- [ ] **Overlapping `PENDING` allowed, overlapping `APPROVED` blocked:**
  - [ ] Create 2 overlapping `PENDING` requests for the same room & time → both submit (`201`).
  - [ ] Admin sees overlapping conflict warning on `/admin/manage-reservations`.
  - [ ] Admin approves Request #1 → succeeds (`200`).
  - [ ] Admin tries to approve conflicting Request #2 → blocked by conflict/DB exclusion constraint.
- [ ] **Decline with Alternative Suggestion:** Admin declines a request with a reason and suggests an alternative room/time → requester sees the reason + suggestion and can book the alternative in 1 click.
- [ ] **Cancellation sync:**
  - [ ] Student cancels a `PENDING` reservation with a reason → status becomes `CANCELLED`.
  - [ ] Student cancels an `APPROVED` reservation → status updates to `CANCELLED` in My Reservations and Admin Reservations, and its QR code can no longer be checked in.
- [ ] **History Timeline:** Open reservation details / `/history` → shows full status history (`PENDING` → `APPROVED` / `CANCELLED` / etc.).

---

## 5. QR Room Confirmation, Key Tracking & No-Show

- [ ] **Admin Show / Print QR (`/admin/manage-reservations`):**
  - [ ] Select an `APPROVED` reservation for **today** → click **Show / Print QR**.
  - [ ] Modal displays scannable QR image, live statuses (`Reservation: APPROVED`, `Key: AVAILABLE`, `Room: AVAILABLE`), **Copy** token button, and **Print QR Slip** button.
  - [ ] Click **Print QR Slip** → clean print preview opens.
- [ ] **Security check — Wrong user rejected:**
  - [ ] While logged in as a **different** Student/Faculty account, scan or open `/scan?token=<token>` → rejected (`403` / not found in your reservations).
- [ ] **Check-In (Key Pick-Up):**
  - [ ] Logged in as the **reservation owner**, scan the QR code with a phone camera (opening `/scan?token=...`) OR use **My Reservations → Scan Check-In QR** (camera or manual token).
  - [ ] Result confirms: **Reservation: `CHECKED_IN`**, **Key: `RELEASED`**, **Room: `IN_USE`**, and `actual_checkin_time` recorded.
- [ ] **Duplicate Check-In blocked:** Scanning check-in again returns `400` ("already checked in").
- [ ] **Cancel while Checked-In blocked:** Trying to cancel a `CHECKED_IN` reservation returns `400` telling the user to return the key via check-out instead.
- [ ] **Early Check-Out (Key Return — No Penalty):**
  - [ ] Before scheduled `end_time`, scan the same QR code again (via phone camera or **My Reservations → Scan Check-Out QR**).
  - [ ] Result confirms: **Reservation: `CHECKED_OUT`**, **Key: `RETURNED`**, **Room: `AVAILABLE`**, `actual_checkout_time` saved, original `end_time` preserved, and no penalty.
- [ ] **Duplicate Check-Out blocked:** Scanning again returns `400` / already checked out.
- [ ] **Admin visibility:** On `/admin/manage-reservations`, the reservation shows the **Checked Out** badge, **Checked in** timestamp, **Checked out** timestamp, and **Key status: RETURNED**.

---

## 6. Semester Administration & Rollover

- [ ] **Sidebar link:** Logged in as College Admin, click **Semesters** (`/admin/semesters`) in the sidebar → page loads.
- [ ] **Create & Edit Semester:** Create a test semester (e.g., `2026-2027 2ND SEMESTER`) and edit its dates → saves cleanly.
- [ ] **Switch Current Semester (test carefully, then switch back!):**
  - [ ] Set a new semester as **Current** → verify a student logging in is prompted for a fresh `PENDING` verification for the new semester.
  - [ ] Switch `2026-2027 1ST SEMESTER` back to **Current** after testing.
- [ ] **Archive Semester:** Archive a past/non-current semester → marked `ARCHIVED` and protected from edits.

---

## 7. University Super Admin Portal

Log in as **University Super Admin** (`demo.superadmin@roomreserve.edu` / `SuperAdmin#2026`):

- [ ] **Dashboard (`/super-admin`):** Loads global metrics cleanly without errors.
- [ ] **Colleges & Programs (`/super-admin/colleges`):**
  - [ ] Create a new College and edit its name/code/description → persists.
  - [ ] Add an Academic Program under a College and edit/deactivate/restore it → persists.
- [ ] **College Admin Appointments (`/super-admin/admins`):**
  - [ ] Click **Appoint administrator** → search an active **Faculty** account → appears labeled `Faculty (will be promoted)`.
  - [ ] Selecting a college that already has an admin requires ticking the **replace** checkbox (`409` protection).
  - [ ] Appointing/promoting a Faculty member assigns them to the college and elevates their role to `ADMIN`.
  - [ ] **Reassign** an admin to another college → updates cleanly.
  - [ ] **Suspend** an admin → immediately revokes their active session; **Reactivate** restores login access.
- [ ] **Shared University Venues (`/super-admin/shared-venues`):** Create, edit, toggle status, soft-delete, and restore a shared venue (`college_id = null`).
- [ ] **Master System Audit Logs (`/super-admin/audit-logs`):** Verify recent changes (college edits, admin appointments, room changes) appear with timestamp, actor, and before/after data.

---

## 8. Notifications, Analytics & Responsive UI

- [ ] **Notifications bell:** Approving/rejecting/cancelling a reservation increments unread notifications; clicking **Mark as read** clears the badge.
- [ ] **Admin Dashboard Analytics (`/AdminDash`):** Status counts, room utilization, and recent activity load without errors.
- [ ] **Mobile responsiveness:** Test key pages (`/login`, `/userRoom`, `/my-reservations`, `/scan`) on a phone screen or Chrome DevTools mobile view → no broken layouts or cut-off buttons.

---

## 9. Bug / Issue Tracker

Record any failures found during manual QA here:

| # | Area / Page | Role | Steps to Reproduce | Expected vs. Actual | Severity | Status |
|---|---|---|---|---|---|---|
| 1 | | | | | High / Med / Low | Open |
| 2 | | | | | High / Med / Low | Open |
| 3 | | | | | High / Med / Low | Open |
