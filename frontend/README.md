<<<<<<< HEAD
# RoomReserve Frontend — Complete Master Architecture & Integration Guide

## 1. System Readiness: Is the Backend & Database Done?

**YES. The backend and PostgreSQL database are 100% complete, fully implemented, and validated.**

| Validation Suite | Status | What It Validates |
| :--- | :---: | :--- |
| **Database Migrations** | **9 applied, 0 pending** (`001` through `009`) | Full schema: Multi-College hierarchy, Super Admin, Soft-Deletes, Amenities, Blackouts, Semesters, GiST exclusions, and Universal Change History (`entity_change_logs`). |
| **Live Schema Verification** | **57 / 57 PASS** | All tables, extension tables, columns, foreign keys, GiST exclusion constraints, and triggers are healthy. |
| **Database SQL Unit Tests** | **25 / 25 PASS** | Core reservation eligibility, semester boundaries, back-to-back reservations, and exclusion rules. |
| **Database Behavioral Tests** | **21 / 21 PASS** | Rollbacks, state transitions (`PENDING`, `APPROVED`, `DONE`, `REJECTED`, `CANCELLED`), room capacity protections. |
| **API Integration Test Suite** | **72 / 72 PASS** | 100% pass across authentication, password resets, Super Admin routes, college admin scoping, amenities queries, COR upload gate, blackouts, and restore APIs. |

> **Frontend Developer Takeaway:** You do **not** need to touch, write, or fix backend code or database migrations. All endpoints, business rules, RBAC guards, and database transactions are live and ready on `http://localhost:5000`. Your sole task is building the user interface screens, wiring the services, handling API states, and exposing these features to users.

---

## 2. Master Gap Analysis: What Is Missing & Needs to Connect

Below is the complete inventory of all missing or partially connected frontend features across both the **foundational systems (Migrations 001–008)** and the **recent Multi-College additions (Migration 009)**:

| # | Feature Domain | Status in Frontend | Backend Endpoints | Frontend Target Component / Route |
| :-: | :--- | :---: | :--- | :--- |
| **1** | **Password Reset Workflow** | ❌ Missing UI | `POST /api/auth/forgot-password`<br>`POST /api/auth/reset-password` | Create `src/pages/authentication/ForgotPassword.jsx` (`/forgot-password`) and `ResetPassword.jsx` (`/reset-password`) |
| **2** | **Profile & Security Settings** | ⚠️ Placeholder (`Soon`) | `GET /api/users/me`<br>`PATCH /api/users/me`<br>`POST /api/users/me/change-password` | Build `src/pages/user/Profile/Profile.jsx` (`/profile`) and `Settings.jsx` (`/settings`) |
| **3** | **Reservation History Timeline** | ⚠️ Placeholder (`Soon`) | `GET /api/reservations`<br>`GET /api/reservations/:id/history` | Build `src/pages/user/History/History.jsx` (`/history`) showing chronological status transitions |
| **4** | **Room Maintenance Blackouts** | ❌ Missing UI | `GET /api/rooms/:id/blackouts`<br>`POST /api/rooms/:id/blackouts`<br>`DELETE /api/rooms/:id/blackouts/:blackoutId` | Add "Schedule Maintenance" modal to `src/pages/admin/ManageRooms/ManageRooms.jsx` |
| **5** | **Semester Administration & Rollover** | ❌ Missing UI | `GET /api/semesters`<br>`POST /api/semesters`<br>`POST /api/semesters/:id/set-current`<br>`POST /api/semesters/:id/archive` | Create `src/pages/admin/Semesters/Semesters.jsx` (`/admin/semesters`) |
| **6** | **Admin Audit Logs Stream** | ❌ Missing UI | `GET /api/admin/audit-logs`<br>`GET /api/admin/audit-logs/:id` | Create `src/pages/admin/AuditLogs/AuditLogs.jsx` (`/admin/audit-logs`) |
| **7** | **Advanced Analytics & Reports** | ⚠️ Partial / Static | `GET /api/reservations/reports/summary` | Connect `src/pages/admin/Analytics/Analytics.jsx` to live summary aggregation API |
| **8** | **Help & Reservation Policies** | ⚠️ Placeholder (`Soon`) | Static Markdown / Policy docs | Build `src/pages/user/Help/Help.jsx` (`/help`) explaining booking rules, 7am-7pm hours, etc. |
| **9** | **Route Guards & Session Handshake** | ⚠️ Partial | `GET /api/auth/me` | Add `ProtectedRoute`, `AdminRoute`, `SuperAdminRoute` in `src/App.jsx` |
| **10** | **College & Program Registration** | ❌ Missing Dropdowns | `GET /api/colleges`<br>`GET /api/colleges/:id/departments`<br>`POST /api/auth/register` | Update `src/pages/authentication/Register.jsx` with dynamic cascading dropdowns |
| **11** | **Role Routing & Super Admin Support** | ⚠️ Broken for Super Admin | `POST /api/auth/login` | Fix `HOME` role mapping in `Login.jsx` (`SUPER_ADMIN` $\rightarrow$ `/super-admin`); gate unverified students |
| **12** | **Student COR Onboarding Gate** | ❌ Missing UI | `GET /api/institutional-verifications`<br>`POST /api/institutional-verifications/:id/documents`<br>`GET /api/institutional-verifications/documents/:id` | Create `src/pages/user/Onboarding/UploadCOR.jsx` (`/onboarding/upload-cor`) |
| **13** | **College Admin COR Queue** | ❌ Missing UI | `GET /api/institutional-verifications?status=PENDING`<br>`PATCH /api/institutional-verifications/:id/review` | Create `src/pages/admin/CORQueue/CORQueue.jsx` (`/admin/cor-queue` or tab in `ManageUsers.jsx`) |
| **14** | **Super Admin University Portal** | ❌ Missing UI | `GET/POST/PATCH /api/super-admin/colleges`<br>`POST/PATCH /api/super-admin/admins`<br>`GET /api/super-admin/audit/history` | Create `src/pages/superadmin/SuperAdminPortal.jsx` (`/super-admin/*`) |
| **15** | **Room Amenities & Soft Delete** | ⚠️ Disconnected | `POST/PATCH /api/rooms` (`amenities` JSONB)<br>`DELETE /api/rooms/:id`<br>`POST /api/history/restore?table=rooms&id=:id` | Update `ManageRooms.jsx` with amenities checklist, Delete button, and Restore modal |
| **16** | **Room Browsing Filter Mapping** | ⚠️ Disconnected | `GET /api/rooms?amenity=...&college_id=...` | Fix `facilities: []` and `type: "All"` mapping in `BrowseRooms.jsx`; add amenity filter pills |
| **17** | **Scoped Alternative Suggestions** | ⚠️ Partial | `POST /api/reservations/:id/reject`<br>`GET /api/reservations/:id/suggestions` | Filter room options in `ManageReservation.jsx` to admin's college; connect pre-filled booking in `MyReservations.jsx` |
| **18** | **QR Key Pick-Up & Return (Check-In / Check-Out)** | ❌ Missing UI | `GET /api/reservations/:id/qr`<br>`POST /api/reservations/:id/checkin`<br>`POST /api/reservations/:id/checkout`<br>`GET /api/qr/keys` | Add QR code modal to `MyReservations.jsx` for key pick-up / return and early check-out |

---

## 3. Foundation Features Integration Guide (Missing Base UI)

### 3.1 Route Guards & Server-Authenticated Startup Handshake

**Business Purpose:** The browser should not rely purely on `sessionStorage` for user roles, which can be edited via browser DevTools. The backend session and `/api/auth/me` are authoritative.

- **Component to Create:** `src/components/ProtectedRoute.jsx`
- **Backend Endpoint:** `GET /api/auth/me`
- **Implementation Logic:**
  ```jsx
  // src/components/ProtectedRoute.jsx
  import { Navigate, Outlet } from "react-router-dom";
  import { useAuth } from "@/context/Authcontext.jsx";

  export function ProtectedRoute({ allowedRoles = [] }) {
    const { user, loading, isAuthenticated } = useAuth();

    if (loading) return <div className="loading-spinner">Verifying session...</div>;
    if (!isAuthenticated) return <Navigate to="/login" replace />;

    const role = String(user?.role || "").toUpperCase();
    if (allowedRoles.length > 0 && !allowedRoles.includes(role)) {
      return <Navigate to="/unauthorized" replace />;
    }

    return <Outlet />;
  }
  ```
- **Updates to `App.jsx`:**
  Wrap routes with `<ProtectedRoute allowedRoles={['STUDENT', 'FACULTY']} />`, `<ProtectedRoute allowedRoles={['ADMIN']} />`, and `<ProtectedRoute allowedRoles={['SUPER_ADMIN']} />`.

---

### 3.2 Self-Service Password Reset Workflow

**Business Purpose:** Allow students and faculty to securely regain account access without administrative intervention.

- **Components to Create:**
  - `src/pages/authentication/ForgotPassword.jsx` (Route: `/forgot-password`)
  - `src/pages/authentication/ResetPassword.jsx` (Route: `/reset-password?token=...`)
- **Backend Endpoints:**
  - `POST /api/auth/forgot-password`:
    * Request Body: `{ "email": "student@university.edu" }`
    * Response: Always returns HTTP 200 with `{ "message": "If this email is registered, a password reset link has been sent." }` (anti-enumeration protection).
  - `POST /api/auth/reset-password`:
    * Request Body: `{ "token": "abc123token...", "password": "NewSecurePassword123!" }`
    * Responses:
      - HTTP 200: `{ "message": "Password has been successfully reset. You can now log in." }`
      - HTTP 400: `{ "message": "This password reset link is invalid, expired, or has already been used." }`
- **UI Requirements:**
  1. `ForgotPassword.jsx`: Email input form styled identically to `Login.jsx` using `AuthHero.jsx`.
  2. `ResetPassword.jsx`: Extracts `?token=...` from URL query parameters. Inputs for "New Password" and "Confirm Password". Validates minimum 8 characters before submitting.

---

### 3.3 User Profile & Security Settings

**Business Purpose:** Allow users to view their institutional details (name, email, school ID, college, department) and update their password.

- **Components to Update:**
  - Replace `<Soon title="Profile" />` with `src/pages/user/Profile/Profile.jsx` (`/profile`)
  - Replace `<Soon title="Settings" />` with `src/pages/user/Settings/Settings.jsx` (`/settings`)
- **Backend Endpoints:**
  - `GET /api/users/me` — Fetches current user record:
    ```json
    {
      "user": {
        "user_id": 15,
        "school_id": "2024-00123",
        "first_name": "Jane",
        "last_name": "Smith",
        "email": "jane@university.edu",
        "role": "STUDENT",
        "college_name": "College of Computer Studies",
        "department_name": "BS Computer Science",
        "status": "ACTIVE"
      }
    }
    ```
  - `PATCH /api/users/me` — Updates profile info (`first_name`, `last_name`, `middle_name`).
  - `POST /api/users/me/change-password` — Change password:
    ```json
    {
      "currentPassword": "OldPassword123!",
      "newPassword": "NewPassword123!"
    }
    ```
- **UI Requirements:**
  - Institutional badge showing College, Program, and Verification status.
  - Form with inputs for Current Password, New Password, and Confirm Password with validation alerts.

---

### 3.4 Reservation History & Status Transition Timeline

**Business Purpose:** Users and admins need full visibility into the lifecycle of past bookings, including who approved, rejected, or cancelled them.

- **Component to Update:** Replace `<Soon title="History" />` with `src/pages/user/History/History.jsx` (`/history`)
- **Backend Endpoints:**
  - `GET /api/reservations?status=all` — Lists all user reservations across all statuses (`DONE`, `CANCELLED`, `REJECTED`, `APPROVED`).
  - `GET /api/reservations/:id/history` — Fetches the finite-state-machine audit log for a specific booking:
    ```json
    {
      "history": [
        { "from_status": null, "to_status": "PENDING", "actor_role": "STUDENT", "created_at": "2026-11-10T08:00:00Z" },
        { "from_status": "PENDING", "to_status": "APPROVED", "actor_role": "ADMIN", "created_at": "2026-11-10T10:15:00Z" },
        { "from_status": "APPROVED", "to_status": "DONE", "actor_role": "SYSTEM", "created_at": "2026-11-12T16:00:00Z" }
      ]
    }
    ```
- **UI Requirements:**
  - Vertical timeline component showing each status step, actor, and timestamp.
  - Search filter by date range, room name, and status badge.

---

### 3.5 Room Maintenance Blackout Management

**Business Purpose:** Facilities management needs to schedule maintenance windows (painting, rewiring, disinfection, exams) that physically prevent students from booking rooms during those times.

- **Component to Update:** `src/pages/admin/ManageRooms/ManageRooms.jsx`
- **Backend Endpoints:**
  - `GET /api/rooms/:id/blackouts` — Fetch active blackouts for a room:
    ```json
    {
      "blackouts": [
        {
          "blackout_id": 3,
          "room_id": 5,
          "start_date": "2026-11-20",
          "end_date": "2026-11-20",
          "start_time": "08:00:00",
          "end_time": "12:00:00",
          "reason": "Air conditioner overhaul"
        }
      ]
    }
    ```
  - `POST /api/rooms/:id/blackouts` — Create a blackout schedule:
    ```json
    {
      "start_date": "2026-11-20",
      "end_date": "2026-11-20",
      "start_time": "08:00",
      "end_time": "12:00",
      "reason": "Air conditioner overhaul"
    }
    ```
    *(Backend uses PostgreSQL GiST exclusion constraint; returns `409 Conflict` if the blackout conflicts with an approved booking or another blackout).*
  - `DELETE /api/rooms/:id/blackouts/:blackoutId` — Cancel/remove a blackout schedule.
- **UI Requirements:**
  1. Add a **"Maintenance / Blackouts"** button on each room row in `ManageRooms.jsx`.
  2. Modal opens displaying:
     - Table of upcoming blackout periods with date, time, reason, and a Delete/Cancel button.
     - Form to add a new blackout window with Date Picker, Start/End Time pickers, and Reason text box.

---

### 3.6 Academic Semester Administration & Rollover

**Business Purpose:** Configure university academic terms (e.g. First Semester 2024–2025). When a new semester is activated, all student accounts rollover and require a fresh COR upload.

- **Component to Create:** `src/pages/admin/Semesters/Semesters.jsx` (Route: `/admin/semesters`)
- **Backend Endpoints:**
  - `GET /api/semesters` — List all semesters.
  - `GET /api/semesters?current=true` — Get active semester.
  - `POST /api/semesters`:
    ```json
    {
      "semester_name": "Second Semester",
      "academic_year": "2024-2025",
      "start_date": "2025-01-15",
      "end_date": "2025-05-30"
    }
    ```
  - `POST /api/semesters/:id/set-current` — Make this semester active (triggers rollover).
  - `POST /api/semesters/:id/archive` — Archive a completed semester.
- **UI Requirements:**
  1. Active semester banner displayed across the top of admin dashboards.
  2. Table of semesters with status badges (`CURRENT`, `UPCOMING`, `ARCHIVED`).
  3. Action buttons: "Set as Active Term" (prompts confirmation modal explaining rollover) and "Archive Term".

---

### 3.7 Admin Audit Logs Viewer

**Business Purpose:** Permanent audit trail for compliance and security forensics (who approved/rejected reservations, suspended users, or created blackouts).

- **Component to Create:** `src/pages/admin/AuditLogs/AuditLogs.jsx` (Route: `/admin/audit-logs`)
- **Backend Endpoints:**
  - `GET /api/admin/audit-logs?page=1&limit=20&action_type=...`:
    ```json
    {
      "logs": [
        {
          "log_id": 105,
          "admin_name": "Dr. Alan Turing",
          "action_type": "RESERVATION_APPROVE",
          "details": { "reservation_id": 42, "room_name": "CCS Lab 3" },
          "ip_address": "127.0.0.1",
          "created_at": "2026-11-13T10:30:00Z"
        }
      ],
      "pagination": { "page": 1, "limit": 20, "total": 105 }
    }
    ```
- **UI Requirements:**
  - Paginated table showing Date/Time, Administrator, Action Type, Target Record, IP Address.
  - Filter dropdown by Action Type (`RESERVATION_APPROVE`, `RESERVATION_REJECT`, `USER_SUSPEND`, `BLACKOUT_CREATE`).

---

### 3.8 Advanced Analytics & Utilization Reports

**Business Purpose:** Provide facilities planning metrics (peak utilization hours, most booked rooms, cancellation rates) so deans and chairs can allocate room budgets.

- **Component to Update:** `src/pages/admin/Analytics/Analytics.jsx`
- **Backend Endpoint:** `GET /api/reservations/reports/summary`
- **Response Structure:**
  ```json
  {
    "summary": {
      "total_reservations": 142,
      "approved_count": 98,
      "rejected_count": 18,
      "cancelled_count": 12,
      "completed_count": 14,
      "peak_hours": [
        { "hour": "10:00", "booking_count": 34 },
        { "hour": "14:00", "booking_count": 29 }
      ],
      "most_requested_rooms": [
        { "room_name": "Main Auditorium", "bookings": 45 },
        { "room_name": "CCS Lab 1", "bookings": 32 }
      ]
    }
  }
  ```
- **UI Requirements:**
  - Stat cards: Total Bookings, Approval Rate %, Cancellation Rate %.
  - Visual bar charts / graphs for Peak Hours and Most Requested Rooms.

---

### 3.9 Help & Reservation Policies

**Business Purpose:** Clear documentation of booking rules (7 AM – 7 PM hours, 30-min minimum duration, cancellation rules) so users do not submit invalid requests.

- **Component to Update:** Replace `<Soon title="Help" />` with `src/pages/user/Help/Help.jsx` (`/help`)
- **Content:**
  - Operating Hours: Monday through Saturday, 7:00 AM to 7:00 PM.
  - Booking Limits: Minimum 30 minutes, maximum 4 hours per reservation.
  - Booking Horizon: Reservations accepted up to 30 days in advance.
  - Cancellation Policy: Cancel at least 2 hours before the start time with a documented reason.
  - Institutional Verification: How to obtain and upload your Certificate of Registration (COR).

---

## 4. Multi-College & Super Admin Features Integration Guide

### 4.1 Registration with College & Program Affiliation

- **Component:** `src/pages/authentication/Register.jsx`
- **Backend Endpoints:**
  - `GET /api/colleges`
  - `GET /api/colleges/:id/departments`
  - `POST /api/auth/register`
- **Request Body:**
  ```json
  {
    "firstName": "John",
    "middleName": "A.",
    "lastName": "Doe",
    "email": "johndoe@university.edu",
    "schoolId": "2024-00123",
    "password": "Password123!",
    "role": "STUDENT",
    "college_id": 1,
    "department_id": 2
  }
  ```
- **UI Requirements:**
  1. On mount, fetch active colleges from `GET /api/colleges` to populate `<select name="college_id">`.
  2. When the college changes, fetch programs from `GET /api/colleges/${collegeId}/departments` to populate `<select name="department_id">`.
  3. Include both IDs in the registration payload.

---

### 4.2 Role Routing & Student COR Onboarding Interceptor

- **Component:** `src/pages/authentication/Login.jsx`
- **Backend Endpoint:** `POST /api/auth/login`
- **Implementation:**
  ```javascript
  const HOME = {
    student: "/userRoom",
    faculty: "/faculty-dashboard",
    admin: "/AdminDash",
    super_admin: "/super-admin"
  };

  const role = String(user.role || "").toLowerCase();

  // If student email is verified but semester COR is pending:
  if (role === "student" && user.requiresVerification) {
    navigate("/onboarding/upload-cor");
    return;
  }

  navigate(HOME[role] || "/login");
  ```

---

### 4.3 Mandatory Student COR Upload Screen (`/onboarding/upload-cor`)

- **Component to Create:** `src/pages/user/Onboarding/UploadCOR.jsx` (Route: `/onboarding/upload-cor`)
- **Backend Endpoints:**
  - `GET /api/institutional-verifications` — Current semester status.
  - `POST /api/institutional-verifications/:id/documents` — File upload (`multipart/form-data`, field name `document`).
  - `GET /api/institutional-verifications/documents/:documentId` — View/download document.
  - `DELETE /api/institutional-verifications/:id/documents/:documentId` — Remove uploaded document before review.
- **UI States:**
  1. **Not Submitted:** File drag-and-drop area (PDF, JPG, PNG up to 10MB).
  2. **Pending Review:** Yellow badge `PENDING`. Document preview link. Info message explaining review takes 24–48 hours.
  3. **Approved:** Green badge `APPROVED`. "Proceed to Book Rooms" button linking to `/userRoom`.
  4. **Rejected:** Red badge `REJECTED`. Prominent display of `rejection_reason` with an "Upload New Document" button.

---

### 4.4 College Admin Scoped COR Review Queue (`/admin/cor-queue`)

- **Component to Create:** `src/pages/admin/CORQueue/CORQueue.jsx` (Route: `/admin/cor-queue` or tab in `ManageUsers.jsx`)
- **Backend Endpoints:**
  - `GET /api/institutional-verifications?status=PENDING` — Scoped by backend strictly to the admin's college.
  - `PATCH /api/institutional-verifications/:id/review`:
    * Approve: `{ "status": "APPROVED" }`
    * Reject: `{ "status": "REJECTED", "rejection_reason": "Uploaded document is illegible / from previous term." }`
- **UI Requirements:**
  - Table of pending students: Name, School ID, Program, Upload Date, Preview link.
  - Click to preview document in a modal.
  - "Approve" button and "Decline" button (opens reason prompt modal).

---

### 4.5 Super Admin University Oversight Portal (`/super-admin/*`)

- **Components to Create:**
  - `src/pages/superadmin/SuperAdminPortal.jsx`
  - `src/pages/superadmin/CollegeManagement.jsx`
  - `src/pages/superadmin/AdminAppointments.jsx`
  - `src/pages/superadmin/MasterAuditHistory.jsx`
- **Backend Endpoints:**
  - `GET /api/super-admin/colleges` — List all colleges and departments.
  - `POST /api/super-admin/colleges` — Create college (`{ college_name, college_code, description }`).
  - `PATCH /api/super-admin/colleges/:id` — Edit college.
  - `POST /api/super-admin/colleges/:id/departments` — Add academic program.
  - `POST /api/super-admin/admins` — Appoint College Admin (`{ user_id, college_id }`). Enforces 1 admin per college.
  - `PATCH /api/super-admin/admins/:id/reassign` — Reassign admin to another college.
  - `PATCH /api/super-admin/admins/:id/suspend` — Suspend College Admin.
  - `GET /api/super-admin/audit/history?table=rooms` — Universal change logs with before/after JSON diffs.
  - `POST /api/history/restore?table=rooms&id=5` — Restore soft-deleted records.

---

### 4.6 Room Amenities, College Assignment & Soft Delete

- **Component:** `src/pages/admin/ManageRooms/ManageRooms.jsx`
- **Backend Endpoints:**
  - `POST /api/rooms` & `PATCH /api/rooms/:id`:
    ```json
    {
      "room_name": "CCS Lab 301",
      "room_type": "LABORATORY",
      "location": "IT Building, 3rd Floor",
      "capacity": 40,
      "status": "ACTIVE",
      "amenities": ["AIR_CONDITIONED", "PROJECTOR", "PC_WORKSTATIONS", "WHITEBOARD"],
      "college_id": 1
    }
    ```
  - `DELETE /api/rooms/:id` — Soft-delete room (hides room, preserves booking history).
  - `POST /api/history/restore?table=rooms&id=:id` — Restore soft-deleted room.
- **UI Requirements:**
  1. Add equipment checkboxes in Room Create/Edit modal:
     - ❄️ `AIR_CONDITIONED`
     - 📽️ `PROJECTOR`
     - 🔊 `SOUND_SYSTEM`
     - 💻 `PC_WORKSTATIONS`
     - 📝 `WHITEBOARD`
     - 📺 `SMART_TV`
  2. If user is Super Admin, display a College dropdown or a checkbox: `[ ] Shared University Venue (Auditorium/Gym/AVR)`.
  3. Replace hard delete with soft-delete "Delete Room" button.
  4. Add a "Show Deleted Rooms" toggle with a "Restore" button.

---

### 4.7 Room Browsing with Amenities & College Filters

- **Component:** `src/pages/user/BrowseRooms/BrowseRooms.jsx`
- **Backend Endpoints:**
  - `GET /api/rooms` (supports query params: `?amenity=PROJECTOR`, `?college_id=1`, `?shared_only=true`).
- **Data Mapping Fix in `BrowseRooms.jsx`:**
  ```javascript
  // Replace hardcoded empty array with live data
  const mappedRooms = data.map((room) => ({
    id: room.room_id,
    code: room.room_name,
    name: room.room_name,
    building: room.location,
    facilities: Array.isArray(room.amenities) ? room.amenities : [],
    capacity: room.capacity,
    type: room.room_type || "Lecture",
    active: room.status === "ACTIVE",
    isShared: Boolean(room.is_shared),
    collegeName: room.college_name || "Shared Campus Venue"
  }));
  ```
- **UI Requirements:**
  - Amenity filter pills: Clickable tags for Air-con, Projector, PCs, Sound System.
  - Distinct badge: `🏛️ University Shared Venue` on rooms with `is_shared === true`.

---

### 4.8 Scoped Alternative Suggestions on Rejection

- **Components:** `src/pages/admin/ManageReservation/ManageReservation.jsx`, `src/pages/user/MyReservations/MyReservations.jsx`
- **Backend Endpoints:**
  - `POST /api/reservations/:id/reject` with `{ reason, suggestions: [...] }`.
  - `GET /api/reservations/:id/suggestions`.
- **UI Requirements:**
  - In `ManageReservation.jsx`, when the admin declines with alternatives, the room selector dropdown only contains rooms from the admin's college or shared venues.
  - In `MyReservations.jsx`, render the proposed alternatives under the rejected booking with an "Accept & Book Alternative" button.

---

## 5. Complete Step-by-Step Feature Verification Checklist

Use this testing plan to verify every feature in the browser:

### Part 1: Foundation Features
1. **Password Reset:**
   - Go to `/forgot-password`, enter email, check backend log for reset URL.
   - Open reset URL, enter new password $\rightarrow$ verify successful login with new password.
2. **Profile & Settings:**
   - Go to `/profile` $\rightarrow$ verify institutional details (School ID, College, Program) match database.
   - Go to `/settings` $\rightarrow$ change password and verify updated password works on next login.
3. **Room Availability & Operating Hours:**
   - Open `/reservation` $\rightarrow$ verify time pickers strictly enforce 7:00 AM to 7:00 PM in 30-min steps.
   - Try booking overlapping times $\rightarrow$ verify immediate availability conflict feedback.
4. **Maintenance Blackouts:**
   - Go to `/room-control`, click "Schedule Maintenance" on a room from 9:00 AM to 11:00 AM.
   - Try booking that room during that window as a student $\rightarrow$ verify 409 Conflict with maintenance reason.
5. **Semester Rollover:**
   - Go to `/admin/semesters`, create a new semester, and click "Set as Active Term".
   - Verify active semester banner updates across all screens.
6. **Admin Audit Logs:**
   - Go to `/admin/audit-logs` $\rightarrow$ verify every approval, rejection, and blackout appears with IP address and timestamp.
7. **Analytics Summary:**
   - Go to `/admin-analytics` $\rightarrow$ verify stat cards and peak hour charts match live booking data.

### Part 2: Multi-College & Super Admin Features
8. **Registration Cascading Dropdowns:**
   - Open `/register` $\rightarrow$ select College $\rightarrow$ verify Program dropdown cascades immediately.
9. **Student COR Onboarding Gate:**
   - Register a student $\rightarrow$ verify email $\rightarrow$ log in $\rightarrow$ verify user is gated to `/onboarding/upload-cor`.
   - Verify attempting to open `/reservation` returns 403 Forbidden.
10. **COR Document Upload & College Admin Review:**
    - Student uploads COR document on `/onboarding/upload-cor` (via `GET /api/institutional-verifications` and `POST /api/institutional-verifications/:id/documents`).
    - College Admin opens `/admin/cor-queue` $\rightarrow$ previews document $\rightarrow$ clicks "Approve".
    - Student refreshes $\rightarrow$ status changes to `APPROVED` $\rightarrow$ room booking unlocks.
11. **Super Admin 1-Admin-Per-College Enforcement:**
    - Log in as Super Admin (`superadmin@roomreserve.edu`).
    - Attempt to appoint a second admin to an existing college $\rightarrow$ verify system blocks with 409 Conflict.
12. **Room Amenities & Scoped Browsing:**
    - Admin creates room with `[x] Projector` and `[x] Air-Conditioned`.
    - Student filters rooms by `Projector` on `/userRoom` $\rightarrow$ verify room appears.
13. **Soft Delete & Restore:**
    - Admin soft-deletes a room $\rightarrow$ verify it disappears from student view.
    - Admin toggles "Show Deleted" $\rightarrow$ clicks "Restore" $\rightarrow$ verify room reappears in student browser.
14. **QR Key Pick-Up & Check-In:**
    - Student opens reservation in `/my-reservations` $\rightarrow$ clicks "Show QR Code".
    - Student scans check-in QR code $\rightarrow$ `POST /api/reservations/:id/checkin`.
    - System verifies owner identity, marks reservation `CHECKED_IN`, key `RELEASED`, room `IN_USE`.
15. **Early Check-Out & Key Return:**
    - Student scans check-out QR code before scheduled end time $\rightarrow$ `POST /api/reservations/:id/checkout`.
    - System saves `actual_checkout_time`, keeps original scheduled `end_time`, does NOT penalize early departure, marks reservation `CHECKED_OUT`, key `RETURNED`, room `AVAILABLE`.
=======
# RoomReserve frontend

## Current readiness

The frontend builds successfully, but it does not yet expose all of the
capabilities now available in the backend. The backend/database currently has
8 migrations applied, 47 schema checks passing, 3 database suites passing, and
57 API tests passing. The remaining feature gap is primarily frontend
integration: several backend workflows have no page, route, service, or UI.

The frontend is therefore suitable for continued development and testing, but
not yet feature-complete for the updated backend. The backend is the source of
truth for identity, authorization, availability, and reservation status.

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
- Existing backend features for semester and blackout management are not yet
  represented by frontend pages.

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
>>>>>>> 0075ce11e9b4b420ded7d061e8d4147bd94a57f3
