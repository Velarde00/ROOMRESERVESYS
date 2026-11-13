# RoomReserve Frontend — Complete Architecture & Integration Guide

## 1. System Readiness: Is Backend and Database Done?

**YES. The backend and PostgreSQL database are 100% complete, fully implemented, and validated.**

| Validation Suite | Status | What It Proves |
| :--- | :---: | :--- |
| **Database Migrations** | **9 applied, 0 pending** (`001` through `009`) | Full database schema including Multi-College, Super Admin, Soft-Deletes, Amenities, Blackouts, Semesters, and Universal Change History (`entity_change_logs`). |
| **Live Schema Verification** | **57 / 57 PASS** | All tables, extension tables, columns, GiST exclusion constraints, foreign keys, and audit triggers are healthy. |
| **Database SQL Unit Tests** | **25 / 25 PASS** | Core reservation eligibility, semester boundaries, back-to-back booking, and exclusion rules. |
| **Database Behavioral Tests** | **21 / 21 PASS** | Rollbacks, state transitions (`PENDING`, `APPROVED`, `DONE`, `REJECTED`, `CANCELLED`), room capacity protections. |
| **API Integration Test Suite** | **72 / 72 PASS** | 100% pass across authentication, authorization, super admin routes, college admin scoping, amenities queries, COR upload gate, and restore APIs. |

> **Frontend Developer Takeaway:** You do **not** need to touch, write, or fix backend code or database migrations. All endpoints, business rules, RBAC guards, and database transactions are live and ready on `http://localhost:5000`. Your goal is to build the UI screens, connect the services, handle states, and expose these features to users.

---

## 2. University Multi-College Model & Scoping Architecture

The university facility management system operates under a **decentralized hierarchy**:

```
                         ┌────────────────────────┐
                         │      SUPER ADMIN       │
                         │ (Global Oversight & IT)│
                         └───────────┬────────────┘
                                     │
           ┌─────────────────────────┼─────────────────────────┐
           ▼                         ▼                         ▼
  ┌──────────────────┐      ┌──────────────────┐      ┌──────────────────┐
  │  COLLEGE ADMIN   │      │  COLLEGE ADMIN   │      │  SHARED VENUES   │
  │ (Computer Studies│      │  (Engineering)   │      │ (Auditorium, Gym,│
  └────────┬─────────┘      └────────┬─────────┘      │   Central AVR)   │
           │                         │                └──────────────────┘
      ┌────┴────┐               ┌────┴────┐
      ▼         ▼               ▼         ▼
    Rooms    Faculty/         Rooms    Faculty/
  & Bookings Students       & Bookings Students
```

### Roles & Responsibilities

1. **`SUPER_ADMIN`:**
   - Manages Colleges and Academic Programs (`/api/super-admin/colleges`).
   - Appoints and suspends **1 College Admin per college** (`/api/super-admin/admins`).
   - Manages University-Wide Shared Venues (`college_id = NULL`, e.g., Main Auditorium, Gymnasium, Central Library AVR).
   - Views master system change logs (`/api/super-admin/audit/history`) with JSON diffs and record restoration.
   - Emergency Acting Authority: Can approve/reject bookings and CORs for any college if the assigned College Admin is absent.

2. **`ADMIN` (College Admin):**
   - Strictly scoped to **one assigned college**.
   - Manages their college's rooms, amenities, and blackout maintenance schedules.
   - Vets and approves their college's faculty members (`/api/users/:id/approve`).
   - Reviews and approves/rejects Certificate of Registration (COR) submissions for students in their college (`/api/institutional-verifications`).
   - Approves/rejects reservation requests for rooms within their college.
   - Proposes alternative room suggestions scoped **exclusively** to their college or shared campus venues.

3. **`FACULTY`:**
   - Affiliated with a college and department.
   - Must be verified via email and approved by their College Admin before booking rooms.

4. **`STUDENT`:**
   - Affiliated with a college and academic program.
   - **Onboarding Gate (`PENDING_VERIFICATION`):** Once email is verified, the student logs in to a restricted onboarding view. They cannot reserve rooms until they upload their Certificate of Registration (COR) and their assigned College Admin approves it.
   - **Semester Rollover:** Student accounts are permanent, but COR approval is required every active semester.

---

## 3. What Is Currently Missing in the Frontend

A thorough review of `frontend/src` reveals the following gaps between frontend and backend:

| Area | Current Frontend State | What Needs to Be Added |
| :--- | :--- | :--- |
| **Authentication & Role Navigation** | `Login.jsx` only recognizes `student`, `faculty`, `admin`. Super Admin login fails with *"This account type is not supported yet."*. | Add `SUPER_ADMIN` routing to `/super-admin`. Detect `requiresVerification: true` and redirect students to `/onboarding/upload-cor`. |
| **Registration Affiliation** | `Register.jsx` has no dropdowns for College or Academic Program. | Fetch `GET /api/colleges` and `GET /api/colleges/:id/departments` to populate College and Program dropdowns in the signup form. |
| **Student COR Onboarding** | Completely missing. No upload page or document status tracking. | Create `/onboarding/upload-cor` with file dropzone, preview, and status card (`PENDING`, `APPROVED`, `REJECTED`). |
| **College Admin COR Queue** | Completely missing. `/api/institutional-verifications` is never called. | Create `/admin/cor-queue` (or tab in `/user-control`) where College Admins preview COR documents and approve/reject with feedback. |
| **Super Admin Portal** | Completely missing. No routes or navigation exist for Super Admin. | Create `/super-admin` with tabs for Colleges, Academic Programs, College Admin Assignments, and Master Audit Change Logs. |
| **Room Amenities & Soft Delete** | `ManageRooms.jsx` has no checkboxes for amenities, no soft-delete button, no restore action, and no college assignment. | Add amenities checklist (Aircon, Projector, Sound System, PC Lab, Whiteboard, Smart TV). Add college picker (or "Shared Venue" for Super Admin). Add Delete & Restore buttons. |
| **Room Blackouts** | Completely missing. Backend `/api/rooms/:id/blackouts` is never called. | Add a "Maintenance / Blackout" modal in `ManageRooms.jsx` to schedule maintenance windows and view active blackouts. |
| **Room Browsing Filters** | `BrowseRooms.jsx` hardcodes `facilities: []` and `type: "All"`. | Map `room.amenities` and `room.room_type`. Add amenity filter checkboxes (❄️ Aircon, 📽️ Projector, 💻 PCs) and College filter. |
| **Semester Management** | Completely missing. `/api/semesters` is never called. | Create `/admin/semesters` to view, create, activate, and archive semesters. |
| **Admin Audit Logs** | Completely missing. `/api/admin/audit-logs` is never called. | Create `/admin/audit-logs` to view chronological admin actions. |
| **Account & Password Management** | `/history`, `/profile`, `/settings`, `/help` in `App.jsx` are placeholders (`Soon`). | Build actual Profile edit, Password change (`/api/users/me`), and Password reset screens (`/forgot-password`, `/reset-password`). |

---

## 4. Feature-by-Feature Frontend Implementation Guide

### Feature 1: Registration with College & Department Affiliation

**Business Purpose:** Every student and faculty member belongs to an academic college and degree program so their verification and room bookings are routed to the proper administrator.

- **Component:** `src/pages/authentication/Register.jsx`
- **Backend Endpoints:**
  - `GET /api/colleges` — Fetch list of active colleges: `[{ college_id: 1, college_name: "College of Computer Studies", college_code: "CCS" }, ...]`.
  - `GET /api/colleges/:collegeId/departments` — Fetch degree programs for the selected college: `[{ department_id: 1, department_name: "BS Computer Science", program_code: "BSCS" }, ...]`.
  - `POST /api/auth/register` — Submit registration with college info.
- **Request Payload:**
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
  1. On mount, fetch active colleges from `GET /api/colleges` and populate `<select name="college_id">`.
  2. When the user selects a college, fetch that college's programs from `GET /api/colleges/${collegeId}/departments` and populate `<select name="department_id">`.
  3. Include `college_id` and `department_id` in form submission.

---

### Feature 2: Role-Based Routing & Session Startup

**Business Purpose:** The system has 4 roles with distinct navigation hierarchies. Unverified students must be intercepted and sent to upload their COR before they can access room booking.

- **Components:** `src/App.jsx`, `src/pages/authentication/Login.jsx`, `src/components/sidebar.jsx`
- **Backend Endpoints:**
  - `POST /api/auth/login`
  - `GET /api/auth/me` (or `GET /api/users/me`)
- **Login Response Structure:**
  ```json
  {
    "message": "Login successful.",
    "user": {
      "id": 15,
      "email": "student@university.edu",
      "firstName": "Jane",
      "lastName": "Smith",
      "role": "STUDENT",
      "collegeId": 1,
      "collegeName": "College of Computer Studies",
      "collegeCode": "CCS",
      "departmentId": 2,
      "isVerified": false,
      "emailVerified": true,
      "requiresVerification": true
    }
  }
  ```
- **Navigation Logic:**
  ```javascript
  // src/pages/authentication/Login.jsx
  const HOME = {
    student: "/userRoom",
    faculty: "/faculty-dashboard",
    admin: "/AdminDash",
    super_admin: "/super-admin"
  };

  const role = String(user.role || "").toLowerCase();

  // If student email is verified but institutional verification (COR) is pending:
  if (role === "student" && user.requiresVerification) {
    navigate("/onboarding/upload-cor");
    return;
  }

  navigate(HOME[role] || "/login");
  ```
- **Sidebar Navigation by Role:**
  - **`SUPER_ADMIN`:** Colleges & Programs (`/super-admin/colleges`), College Admins (`/super-admin/admins`), Shared Venues (`/super-admin/venues`), System Audit History (`/super-admin/audit`), Semesters (`/admin/semesters`).
  - **`ADMIN` (College Admin):** Dashboard (`/AdminDash`), Manage Reservations (`/manage-reservations`), Room Control (`/room-control`), Student COR Queue (`/admin/cor-queue`), Faculty Review (`/user-control`), Analytics (`/admin-analytics`).
  - **`STUDENT`:** Browse Rooms (`/userRoom`), Make Reservation (`/reservation`), My Reservations (`/my-reservations`), COR Status (`/onboarding/upload-cor`).
  - **`FACULTY`:** Browse Rooms (`/userRoom`), Make Reservation (`/reservation`), My Reservations (`/my-reservations`).

---

### Feature 3: Student COR Upload & Onboarding Gate (`/onboarding/upload-cor`)

**Business Purpose:** Students must submit proof of current semester enrollment (Certificate of Registration). Booking is locked until approved by their College Admin.

- **Component:** `src/pages/user/Onboarding/UploadCOR.jsx`
- **Route:** `/onboarding/upload-cor`
- **Backend Endpoints:**
  - `GET /api/institutional-verifications` — Check current semester verification status:
    ```json
    {
      "verifications": [
        {
          "verification_id": 42,
          "semester_name": "First Semester 2024-2025",
          "status": "PENDING",
          "rejection_reason": null,
          "documents": [
            {
              "document_id": 10,
              "file_name": "cor_first_sem.pdf",
              "uploaded_at": "2026-11-13T10:00:00Z"
            }
          ]
        }
      ]
    }
    ```
  - `POST /api/institutional-verifications/:id/documents` — Upload COR file (`multipart/form-data` with field name `document`).
  - `GET /api/institutional-verifications/documents/:documentId` — View/download document.
  - `DELETE /api/institutional-verifications/:id/documents/:documentId` — Remove uploaded document before review.
- **UI States:**
  1. **Not Submitted:** Large drag-and-drop file upload zone (accepts PDF, JPG, PNG up to 10MB). Information banner: *"Upload your Certificate of Registration (COR) for the active semester. Your College Admin will review your document within 24–48 hours."*
  2. **Pending Review:** Status badge `PENDING` (yellow). Message: *"Your COR has been submitted to the College of [Name] Admin for review. Room reservations will unlock once approved."* Shows uploaded document name, preview link, and a "Replace Document" button.
  3. **Approved:** Status badge `APPROVED` (green). Success card with button: *"Proceed to Book Rooms"*, redirecting to `/userRoom`.
  4. **Rejected:** Status badge `REJECTED` (red). Prominently displays the admin's `rejection_reason` (e.g., *"Uploaded document is blurry / from past semester"*), with an "Upload New Document" button.

---

### Feature 4: College Admin COR Review Queue (`/admin/cor-queue`)

**Business Purpose:** College Admins review COR documents submitted by students in their college to approve or reject their access for the semester.

- **Component:** `src/pages/admin/CORQueue/CORQueue.jsx`
- **Route:** `/admin/cor-queue` (or a dedicated tab in `ManageUsers.jsx`)
- **Backend Endpoints:**
  - `GET /api/institutional-verifications?status=PENDING` — Automatically scoped by the backend to the College Admin's assigned college.
  - `PATCH /api/institutional-verifications/:id/review` — Submit approval or rejection:
    ```json
    // Approval:
    { "status": "APPROVED" }

    // Rejection:
    {
      "status": "REJECTED",
      "rejection_reason": "The uploaded COR is for the 2023 semester, please upload the current 2024-2025 COR."
    }
    ```
- **UI Requirements:**
  1. Table listing pending student submissions: Student Name, School ID, Program/Degree, Upload Date, Document link.
  2. Click document link to preview in a modal or new tab (`GET /api/institutional-verifications/documents/:docId`).
  3. Action buttons:
     - **Approve:** One-click approval with confirmation toast.
     - **Decline:** Opens a modal requiring a mandatory rejection reason text box before submitting.

---

### Feature 5: Super Admin University Oversight Portal (`/super-admin`)

**Business Purpose:** Central oversight for university leadership and IT admins to configure colleges, degree programs, appoint 1 College Admin per college, oversee shared venues, and inspect the master audit trail.

- **Components:**
  - `src/pages/superadmin/SuperAdminPortal.jsx`
  - `src/pages/superadmin/CollegeManagement.jsx`
  - `src/pages/superadmin/AdminAppointments.jsx`
  - `src/pages/superadmin/MasterAuditHistory.jsx`
- **Backend Endpoints:**
  - `GET /api/super-admin/colleges` — List all colleges and degree programs.
  - `POST /api/super-admin/colleges` — Add a college (`{ college_name, college_code, description }`).
  - `PATCH /api/super-admin/colleges/:id` — Update college info or toggle active status.
  - `POST /api/super-admin/colleges/:id/departments` — Add an academic program (`{ department_name, program_code }`).
  - `POST /api/super-admin/admins` — Appoint College Admin:
    ```json
    { "user_id": 12, "college_id": 1 }
    ```
    *(Backend strictly enforces 1 active admin per college; returns 409 if a college already has an active admin).*
  - `PATCH /api/super-admin/admins/:id/reassign` — Reassign admin to another college (`{ "college_id": 2 }`).
  - `PATCH /api/super-admin/admins/:id/suspend` — Suspend College Admin (`{ "is_suspended": true }`).
  - `GET /api/super-admin/audit/history?table=rooms&limit=50` — Master change log with point-in-time JSON diffs.
  - `POST /api/history/restore?table=rooms&id=5` — One-click restore for accidentally deleted records.

---

### Feature 6: Room Management, Amenities & Maintenance Blackouts

**Business Purpose:** Allow College Admins to tag room equipment (Projector, Aircon, etc.), schedule maintenance blackout windows, and soft-delete/restore rooms.

- **Component:** `src/pages/admin/ManageRooms/ManageRooms.jsx`
- **Backend Endpoints:**
  - `GET /api/rooms` — Load rooms.
  - `POST /api/rooms` — Create room with amenities:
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
  - `PATCH /api/rooms/:id` — Update room fields and amenities.
  - `DELETE /api/rooms/:id` — Soft-delete room (moves to inactive, preserves all history).
  - `GET /api/rooms/:id/blackouts` — List active maintenance blackouts.
  - `POST /api/rooms/:id/blackouts` — Schedule blackout:
    ```json
    {
      "start_date": "2026-11-20",
      "end_date": "2026-11-20",
      "start_time": "08:00",
      "end_time": "12:00",
      "reason": "Air conditioner maintenance & rewiring"
    }
    ```
  - `DELETE /api/rooms/:id/blackouts/:blackoutId` — Cancel maintenance blackout.
- **UI Requirements:**
  1. **Amenities Checklist in Room Create/Edit Modal:** Add checkboxes for:
     - ❄️ `AIR_CONDITIONED` (Air Conditioned)
     - 📽️ `PROJECTOR` (LCD / Laser Projector)
     - 🔊 `SOUND_SYSTEM` (Microphone & Audio System)
     - 💻 `PC_WORKSTATIONS` (Desktop Computers)
     - 📝 `WHITEBOARD` (Whiteboard & Markers)
     - 📺 `SMART_TV` (Smart Television / Display)
  2. **Soft-Delete & Restore UI:**
     - Replace hard-delete with a "Delete Room" button that prompts confirmation and calls `DELETE /api/rooms/:id`.
     - Add a toggle checkbox: *"Show deleted rooms"*. For soft-deleted rooms, show a "Restore" button that calls `POST /api/history/restore?table=rooms&id=:id`.
  3. **Blackout Schedule Modal:**
     - Add a "Schedule Maintenance" button on each room row.
     - Modal displays active blackouts with date, time, and reason, plus a form to schedule a new blackout window.

---

### Feature 7: Student Room Browsing with College & Amenities Filters

**Business Purpose:** Allow students and faculty to find suitable rooms by filtering for equipment (e.g. rooms with Projector and Aircon) and viewing Shared University Venues.

- **Component:** `src/pages/user/BrowseRooms/BrowseRooms.jsx`
- **Backend Endpoints:**
  - `GET /api/rooms` — Supports query parameters:
    - `?amenity=PROJECTOR` — Filter by amenity tag.
    - `?college_id=1` — Filter by college.
    - `?shared_only=true` — Show only campus-wide shared venues (Auditorium, Gym).
- **Data Model Mapping in `BrowseRooms.jsx`:**
  ```javascript
  // Fix the mapping: Replace AMENITY_FALLBACK with actual room amenities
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
  1. **Amenity Filter Pills:** Add clickable filter badges above room cards for ❄️ Air-Con, 📽️ Projector, 💻 PC Lab, 🔊 Audio System.
  2. **Shared Venue Badge:** Display a distinct badge: `🏛️ University Shared Venue` on rooms where `is_shared === true`.
  3. **College Badge:** Display the owning college (e.g., `CCS`, `Engineering`).

---

### Feature 8: Scoped Alternative Suggestions on Rejection

**Business Purpose:** When a College Admin rejects a reservation, they can propose alternative times and rooms. These alternatives must belong strictly to their college or shared campus venues.

- **Components:** `src/pages/admin/ManageReservation/ManageReservation.jsx`, `src/pages/user/MyReservations/MyReservations.jsx`
- **Backend Endpoints:**
  - `POST /api/reservations/:id/reject` — Submit rejection with scoped suggestions:
    ```json
    {
      "reason": "Room booked for departmental conference.",
      "suggestions": [
        {
          "room_id": 4,
          "suggested_date": "2026-11-18",
          "suggested_start_time": "14:00",
          "suggested_end_time": "16:00",
          "message": "Alternative room CCS Lab 302 available at 2 PM."
        }
      ]
    }
    ```
  - `GET /api/reservations/:id/suggestions` — User retrieves suggestions.
- **UI Requirements:**
  1. In `ManageReservation.jsx`, populate the alternative room dropdown only with rooms from the admin's college or shared venues (`GET /api/rooms`).
  2. In `MyReservations.jsx`, render the proposed alternatives under the rejected booking with a one-click **"Accept & Book Alternative"** button that pre-fills the reservation form.

---

### Feature 9: Semester Administration & Rollover UI (`/admin/semesters`)

**Business Purpose:** Super Admins configure university academic terms (e.g., First Semester 2024-2025). When a new semester is set as current, all students must upload a fresh COR for the new term.

- **Component:** `src/pages/admin/Semesters/Semesters.jsx`
- **Route:** `/admin/semesters`
- **Backend Endpoints:**
  - `GET /api/semesters` — List all semesters.
  - `GET /api/semesters?current=true` — Get current active semester.
  - `POST /api/semesters` — Create semester:
    ```json
    {
      "semester_name": "Second Semester",
      "academic_year": "2024-2025",
      "start_date": "2025-01-15",
      "end_date": "2025-05-30"
    }
    ```
  - `POST /api/semesters/:id/set-current` — Make this semester active (triggers rollover).
  - `POST /api/semesters/:id/archive` — Archive an old completed semester.
- **UI Requirements:**
  1. Header banner indicating the currently active semester across the app.
  2. Semester list with badges for `ACTIVE`, `UPCOMING`, `ARCHIVED`.
  3. Action buttons to "Set as Active Term" and "Archive Term".

---

### Feature 10: Admin Audit Logs & Universal History

**Business Purpose:** Transparent audit logging of every admin action and database modification.

- **Components:** `src/pages/admin/AuditLogs/AuditLogs.jsx`, `src/pages/admin/History/EntityHistoryModal.jsx`
- **Backend Endpoints:**
  - `GET /api/admin/audit-logs?page=1&limit=20` — Chronological administrative logs.
  - `GET /api/history?table=rooms&id=5` — Field-by-field JSON diffs for a specific room or reservation.
- **UI Requirements:**
  1. Table showing timestamp, administrator name, action type (`APPROVE`, `REJECT`, `BLACKOUT_CREATE`, `ROOM_UPDATE`), affected record, and IP address.
  2. "View Changes" modal that shows JSON diff comparisons (old value vs new value).

---

## 5. Complete Step-by-Step Verification & Testing Guide

Use this checklist to test each feature in the browser and verify full integration with the backend.

### Test 1: Public Registration with College & Program
1. Navigate to `http://localhost:5173/register`.
2. Verify the **College** dropdown is loaded from `GET /api/colleges` (e.g., CCS, COE, CAS, CBA).
3. Select "College of Computer Studies (CCS)".
4. Verify the **Degree Program** dropdown immediately updates with programs for CCS (BSCS, BSIT).
5. Fill out the form as a student and click "Create Account".
6. Verify success toast and check backend terminal for the verification email log.

### Test 2: Email Verification & Student COR Onboarding Gate
1. Copy the email verification link logged in the backend terminal (e.g. `http://localhost:5000/api/auth/verify-email?token=...`).
2. Open it in the browser — verify it redirects to `/login?verification=success`.
3. Log in with the newly registered student account.
4. Verify the student is **not** taken to `/userRoom`, but is intercepted and redirected to `/onboarding/upload-cor`.
5. Try navigating directly to `/reservation` — verify the backend rejects booking creation with a 403 Forbidden (*"Student requires institutional approval"*).

### Test 3: Upload COR Document
1. On `/onboarding/upload-cor`, upload a sample PDF or image document.
2. Verify the document uploads successfully to `POST /api/institutional-verifications/:id/documents`.
3. Verify the page updates to display status badge `PENDING` with the uploaded file name and preview link.

### Test 4: College Admin Reviews COR
1. Open an incognito/secondary browser window and log in as the College Admin for CCS.
2. Navigate to the COR Queue (`/admin/cor-queue`).
3. Verify the student registered under CCS appears in the queue.
4. Click to preview the uploaded document.
5. Click **Approve**.
6. Switch back to the student window and refresh `/onboarding/upload-cor`: verify status updates to `APPROVED` and shows the "Proceed to Book Rooms" button.
7. Click "Proceed to Book Rooms" — verify the student can now successfully access `/reservation` and book a room.

### Test 5: Super Admin Portal & 1-Admin-Per-College Enforcement
1. Log in as Super Admin (`superadmin@roomreserve.edu` / `Admin@123456`).
2. Verify sidebar displays Super Admin controls (`/super-admin`).
3. Open College Management: create a new college "College of Architecture" (`COA`).
4. Add degree program "BS Architecture" (`BSARCH`).
5. In Admin Appointments, attempt to appoint an admin to a college that already has an assigned admin: verify the UI warns and the backend returns `409 Conflict`.
6. Assign an admin to the new college (`COA`).

### Test 6: Room Amenities & Filtering
1. Log in as a College Admin and go to `/room-control`.
2. Click "Add Room". Check the amenities checkboxes: `[x] Air-Conditioned`, `[x] Projector`. Save the room.
3. Log in as a student and go to `/userRoom`.
4. Click the `Projector` amenity filter pill: verify the newly created room appears with the projector tag.
5. Click `Sound System`: verify the room is filtered out if it lacks that amenity.

### Test 7: Soft Delete & History Restore
1. In `/room-control`, click "Delete" on a test room.
2. Verify the room disappears from the public student listing on `/userRoom`.
3. In `/room-control`, enable "Show Deleted Rooms".
4. Click "Restore" on the deleted room: verify it calls `POST /api/history/restore?table=rooms&id=:id` and reappears in both admin and student views.

### Test 8: Room Blackout Maintenance
1. In `/room-control`, select a room and click "Schedule Maintenance".
2. Pick tomorrow's date from `09:00` to `12:00` with reason *"AC Filter Replacement"*.
3. Verify the blackout is saved (`POST /api/rooms/:id/blackouts`).
4. Attempt to book that room during the blackout window as a student: verify the reservation is blocked with a 409 Conflict.
