# RoomReserve — Complete Features List & Presentation Guide

## Part 1: Complete System Features

### 1. Authentication, Security & Account Management
- **Student & Faculty Registration** with College & Academic Program selection (admin signup blocked).
- **Email Verification** via Gmail SMTP with 60-minute single-use hashed token + resend option.
- **Forgot Password & Reset Password** via Gmail SMTP with automatic invalidation of all active sessions.
- **Profile & Security Settings** (`/settings`) — edit profile details and change password (invalidates other sessions).
- **Role-Based Route Guards** — automatically routes users to their portal (`Student`, `Faculty`, `College Admin`, `Super Admin`) and gates booking pages until institutional verification is approved.

### 2. Semester-Scoped Institutional Verification (COR & COE)
- **Student COR Onboarding** (`/onboarding/upload-cor`, `/verification`) — upload `JPG`, `PNG`, `WEBP`, or `PDF` (up to 5 MB, magic-byte verified).
- **Faculty Certificate of Employment (COE) Onboarding** — identical upload & approval workflow tailored for Faculty.
- **College-Scoped Admin Queues** (`/admin/student-verifications`, `/admin/faculty-approvals`) — automatic routing to the applicant's College Admin, inline document preview/download, Approve/Reject with remarks, and student/faculty re-upload after rejection.
- **Go to Dashboard Transition** — approved users immediately unlock their booking portal without logging out.

### 3. Room Browsing, Management & Maintenance
- **Room Directory & Filtering** (`/userRoom`, `/faculty-dashboard`) — filter by room type, capacity, amenities (`AIR_CONDITIONED`, `PROJECTOR`, `WIFI`, etc.), and live availability.
- **College Scoping & Shared Venues** — users see rooms in their own college plus university-wide shared venues (e.g., Main Auditorium).
- **Room CRUD, Soft Delete & Restore** (`/admin/manage-rooms`, `/super-admin/shared-venues`) — create/edit rooms, assign amenities, soft-delete without breaking historical bookings, and restore from change history.
- **Room Maintenance Blackouts** — schedule maintenance windows that automatically block new bookings at the database level.

### 4. Reservation Workflow & Alternative Suggestions
- **Conflict-Aware Booking Form** (`/reservation`, `/faculty-reservation`) — real-time slot availability, capacity validation, and campus-hours enforcement.
- **Admin Approval Queue** (`/admin/manage-reservations`) — overlapping conflict alerts, one-click Approve, or Decline with required reason + suggested alternative rooms/times.
- **One-Click Alternative Booking** — requesters can book an admin-suggested alternative directly.
- **Reservation Cancellation & Status Timeline** (`/my-reservations`, `/history`) — full audit history of every status change; cancelling an approved booking syncs QR status; cancelling a checked-in booking is blocked until the key is returned.

### 5. QR Room Confirmation, Key Tracking & No-Show Detection
- **Admin Show / Print QR Modal** — generates a scannable QR code (`<origin>/scan?token=<qr_token>`), displays live Reservation/Key/Room statuses, offers manual token copy, and prints a clean QR desk/door slip.
- **Universal Scanning** — works with **any normal phone camera** (opens `/scan?token=...`) or the **built-in in-app camera scanner** (`QrScannerModal.jsx`) + manual token fallback.
- **Separate Status Tracking** — independently tracks **Reservation** (`APPROVED` → `CHECKED_IN` → `CHECKED_OUT` / `NO_SHOW`), **Key** (`AVAILABLE` → `RELEASED` → `RETURNED` / `OVERDUE`), and **Room** (`AVAILABLE` → `IN_USE` → `AVAILABLE`).
- **Early Check-Out (No Penalty)** — records `actual_checkout_time` while preserving original `start_time`/`end_time`.
- **Late Key-Return & Automatic No-Show Tracking** — flags overdue/late keys with `late_minutes` and automatically marks un-checked-in past bookings as `NO_SHOW`.
- **Ownership Security** — rejects scans from any other logged-in user (`403`), even if they copy the QR code.

### 6. Administration, Analytics & University Governance
- **Super Admin Portal** (`/super-admin`):
  - **Colleges & Academic Programs** (`/super-admin/colleges`) — full CRUD + activate/deactivate.
  - **College Admin Appointments** (`/super-admin/admins`) — appoint & **automatically promote active Faculty to College Admin**, reassign across colleges (enforcing 1 admin per college), or suspend/reactivate (revoking sessions).
  - **Shared University Venues** (`/super-admin/shared-venues`).
  - **Master System Audit Logs** (`/super-admin/audit-logs`).
- **Semester Administration** (`/admin/semesters`) — create semesters, switch current semester, and archive past semesters (protected by DB archive guards).
- **Dashboard Analytics & Reports** (`/AdminDash`) — reservation status breakdown, room utilization, monthly trends, and recent audit activity.
- **In-App Notifications** — live notification bell for approvals, rejections, cancellations, and verifications.

---

## Part 2: Presentation & Live Demo Process (10–15 Minutes)

### Pre-Presentation Checklist (Do 10 Minutes Before Presenting)
1. **Wake up Render** (if using free tier): open `https://roomreserve-iv2p.onrender.com/api/rooms` in a browser tab so the backend is warm and responds instantly.
2. **Prepare 2 browser profiles** (or 1 normal window + 1 Incognito window) so you can stay logged in as **Admin** in one window and **Student/Faculty** in the other without logging out repeatedly.
3. **Have a sample image ready** on your desktop (e.g., `sample_cor.png` or `sample_coe.jpg`) for the live upload demo.
4. **Have a phone ready** (logged into the student account on the deployed URL) if you want to scan the Admin's QR code live on camera!

### Demo Accounts (Seeded via `npm run seed`)
| Role | Email | Password |
|---|---|---|
| **Super Admin** | `demo.superadmin@roomreserve.edu` | `SuperAdmin#2026` |
| **College Admin (CCS)** | `demo.admin@roomreserve.edu` | `Admin#2026` |
| **Faculty (CCS / BSIT)** | `demo.faculty@roomreserve.edu` | `Faculty#2026` |
| **Student (CCS / BSIT)** | `demo.student@roomreserve.edu` | `Student#2026` |

---

### Step-by-Step Presentation Script

#### Act 1: Problem & System Overview (1–2 min)
- Introduce the problem: manual room logbooks lead to double-bookings, unverified users, missing room keys, and ghost reservations ("no-shows").
- Highlight the 4-tier architecture: **Super Admin → College Admin → Faculty & Student**, backed by PostgreSQL constraints and QR room confirmation.

#### Act 2: Super Admin Governance & Faculty Promotion (2 min)
- Log in as **Super Admin** (`demo.superadmin@roomreserve.edu`).
- Show **Colleges & Programs** (`/super-admin/colleges`) and **Shared University Venues** (`/super-admin/shared-venues`).
- Open **College Admin Appointments** (`/super-admin/admins`) and click **Appoint administrator**:
  - Point out: *There is no public admin signup.* Super Admin searches active **Faculty** accounts (labeled `Faculty (will be promoted)`) and appoints one per college — automatically elevating their role to `ADMIN`.
- Briefly show **Master System Audit Logs** (`/super-admin/audit-logs`).

#### Act 3: Student/Faculty Onboarding & COR/COE Verification (2–3 min)
- Open the Incognito window → **Register** a new Student (or Faculty) under **College of Computing Studies (CCS)**.
- Show the real **Gmail verification email** arriving → click the link → log in.
- Show that the user is automatically gated to `/onboarding/upload-cor` (cannot book rooms yet) → upload `sample_cor.png`.
- Switch to the **College Admin** window (`demo.admin@roomreserve.edu`) → open **Student Verifications** (or **Faculty Approvals**):
  - Preview/download the uploaded picture to prove it's stored and retrievable.
  - Click **Approve**.
- Switch back to the Student window → refresh → click **Go to Dashboard** to unlock room browsing immediately.

#### Act 4: Room Browsing, Booking & Admin Approval (2 min)
- As **Student** (`demo.student@roomreserve.edu`), open **Browse Rooms** → filter by amenity (e.g. `PROJECTOR` / `AIR_CONDITIONED`).
- Open **Reserve a Room** → book **CCS Computer Lab 101** for **today** (a slot starting soon so you can demonstrate QR check-in live!).
- Switch to **College Admin** → **Manage Reservations**:
  - Show the pending request, conflict check, and status history.
  - Click **Approve reservation**.

#### Act 5: Live QR Room Confirmation — The Highlight! (3 min)
- Still in **College Admin → Manage Reservations**, click the approved booking and click **Show / Print QR**:
  - Show the generated QR code, live statuses (`Reservation: APPROVED`, `Key: AVAILABLE`, `Room: AVAILABLE`), and the **Print QR Slip** button.
- **Check-In (Key Pick-Up):**
  - Scan the QR code with a phone camera (or copy the token into **My Reservations → Scan Check-In QR**).
  - Show the confirmation: **Reservation → `CHECKED_IN`**, **Key → `RELEASED`**, **Room → `IN_USE`**.
  - *(Optional security flex: try scanning the same QR on a different student account to show the `403 Access Denied` rejection!)*
- **Early Check-Out (Key Return):**
  - Scan the QR code a second time (before the scheduled end time).
  - Show: **Reservation → `CHECKED_OUT`**, **Key → `RETURNED`**, **Room → `AVAILABLE`**, actual check-out time saved, scheduled end time preserved, **no penalty**.
- Switch back to **College Admin → Manage Reservations** → show that the Admin now sees the **Checked Out** badge, exact **Checked in / Checked out** timestamps, and **Key status: RETURNED**.

#### Act 6: Analytics, Semesters & Wrap-Up (1–2 min)
- Show **Admin Dashboard** (`/AdminDash`) analytics and **Semesters** (`/admin/semesters`).
- Mention automated test coverage: **10 migrations, 63 live schema checks, 3 SQL database test suites, and 97 passing API integration tests**.

---

### Common Panel Q&A Cheat Sheet

| Likely Question | Ready Answer |
|---|---|
| *"What stops two people from booking the same room at the same time?"* | PostgreSQL `EXCLUDE` constraints enforce non-overlapping `APPROVED` reservations and maintenance blackouts at the database level — even under concurrent requests. |
| *"What if someone screenshots another student's QR code and scans it?"* | Rejected with `403 Forbidden`. The backend checks the logged-in session user against `reservation.user_id` on every scan and logs the failed attempt in `qr_scan_logs`. |
| *"Does the student get penalized if they finish early and return the key?"* | No — early check-out records `actual_checkout_time`, keeps the scheduled `end_time` for audit records, returns the key, and frees the room immediately. |
| *"What if a student gets approved but never shows up?"* | The lifecycle service automatically marks un-checked-in past reservations as `NO_SHOW` after the grace window (excluding cancelled bookings) and releases the room. |
| *"How are College Admins created if there's no admin signup?"* | By design, only Students and Faculty can register. A Super Admin appoints and automatically promotes an active Faculty member to College Admin (enforcing 1 admin per college). |
| *"What if someone uploads a fake file renamed to `.jpg`?"* | The backend validates both MIME type and actual file **magic bytes** (`%PDF-`, PNG, JPEG, WEBP headers) and rejects forged files before saving them to the database. |
