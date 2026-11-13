# RoomReserve — Backend Architecture Specification: Multi-College & Super Admin Phase

This document defines the architectural requirements, database schema design, and API roadmap to be implemented for the **University Multi-College System**, **Super Admin governance**, **COR verification workflow**, **Semester Rollover**, and **Universal Audit/Change History**.

---

## 1. System Vision & Organizational Model

In a university setting with multiple colleges, facility administration cannot be managed by a single central administrator. The system adopts a **decentralized, college-scoped administrative hierarchy** overseen by a **Super Admin**:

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

- **Super Admin:** Manages colleges, programs, appoints/suspends 1 College Admin per college, oversees shared campus-wide facilities, global audit logs, and holds emergency override authority.
- **College Admin (1 per College):** Manages rooms, blackouts, faculty approvals, and student COR reviews **strictly within their assigned college**.
- **Faculty:** Registered under a specific college; approved exclusively by their College Admin.
- **Students:** Enrolled in a specific college/program; verified per semester via Certificate of Registration (COR) by their College Admin.

---

## 2. Database Schema Design (Migration 009)

### 2.1 Role Expansion
- Add `SUPER_ADMIN` to `public.roles`.
- Role set: `'SUPER_ADMIN'`, `'ADMIN'` (College Admin), `'FACULTY'`, `'STUDENT'`.

### 2.2 New Table: `public.colleges`
```sql
CREATE TABLE public.colleges (
    college_id SERIAL PRIMARY KEY,
    college_name VARCHAR(150) NOT NULL UNIQUE,
    college_code VARCHAR(20) NOT NULL UNIQUE,    -- e.g., 'CCS', 'COE', 'CAS', 'CBA'
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
```

### 2.3 New Table: `public.departments` (Academic Programs)
```sql
CREATE TABLE public.departments (
    department_id SERIAL PRIMARY KEY,
    college_id INTEGER NOT NULL REFERENCES public.colleges(college_id) ON DELETE CASCADE,
    department_name VARCHAR(150) NOT NULL,
    program_code VARCHAR(20) NOT NULL,          -- e.g., 'BSCS', 'BSIT', 'BSCE', 'BSEE'
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_college_program UNIQUE (college_id, program_code)
);
```

### 2.4 User Association Updates (`public.users`)
- Add `college_id INTEGER REFERENCES public.colleges(college_id) ON DELETE SET NULL`
  - Required for College Admins, Faculty, and Students.
  - `NULL` for Super Admin (global scope).
- Add `department_id INTEGER REFERENCES public.departments(department_id) ON DELETE SET NULL`
  - Applicable to Students and Faculty.
- Add `is_deleted BOOLEAN DEFAULT FALSE` and `deleted_at TIMESTAMPTZ` (Soft delete pattern).

> **Design Decision on Addresses:** Residential user addresses were evaluated and deliberately excluded as unnecessary over-engineering for room reservation operations.

### 2.5 Room Ownership & Amenities (`public.rooms`)
- Add `college_id INTEGER REFERENCES public.colleges(college_id) ON DELETE SET NULL`
  - **College-Specific Rooms (`college_id IS NOT NULL`):** Managed exclusively by that College Admin.
  - **Shared / University-Wide Venues (`college_id IS NULL`):** e.g., Main Auditorium, Gymnasium, Central Library AVR. Managed by Super Admin, available to all university members.
- Add `amenities JSONB DEFAULT '[]'::jsonb`
  - Standard tags: `["AIR_CONDITIONED", "PROJECTOR", "SOUND_SYSTEM", "WHITEBOARD", "PC_WORKSTATIONS", "SMART_TV"]`.
- Add `is_deleted BOOLEAN DEFAULT FALSE` and `deleted_at TIMESTAMPTZ`.

### 2.6 Universal Audit & Change History (`public.entity_change_logs`)
Replaces ad-hoc tracking with a unified point-in-time change capture table:
```sql
CREATE TABLE public.entity_change_logs (
    log_id BIGSERIAL PRIMARY KEY,
    table_name VARCHAR(50) NOT NULL,
    record_id VARCHAR(50) NOT NULL,
    action VARCHAR(20) NOT NULL,                -- 'INSERT', 'UPDATE', 'DELETE', 'RESTORE'
    changed_by INTEGER REFERENCES public.users(user_id) ON DELETE SET NULL,
    old_data JSONB,
    new_data JSONB,
    ip_address VARCHAR(45),
    changed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_change_logs_table_record ON public.entity_change_logs (table_name, record_id, changed_at DESC);
CREATE INDEX idx_change_logs_actor ON public.entity_change_logs (changed_by, changed_at DESC);
```

---

## 3. Workflow & Business Logic Specifications

### 3.1 Student Registration & COR Verification Routing
1. **Registration:** Student selects their `college_id` and `department_id` along with school ID, name, email, and password.
2. **Email Verification:** Student clicks link in verification email.
3. **Onboarding Gate (`PENDING_VERIFICATION`):**
   - The student can log in, but the session indicates `is_verified: false`.
   - Access to `/api/reservations` is blocked.
   - Student can only access document upload endpoints to upload their Certificate of Registration (COR).
4. **Automated College Admin Routing:**
   - When the student uploads their COR (`POST /api/institutional-verifications/:id/documents`), the verification record is stamped with `college_id`.
   - The assigned **College Admin for that college** automatically receives the submission in their pending queue.
5. **College Admin Review:**
   - The College Admin reviews the student's COR (`GET /api/institutional-verifications/documents/:docId`).
   - Admin approves (`PATCH /api/institutional-verifications/:id/review` with `status: "APPROVED"`).
   - Once approved, the student is unlocked to reserve rooms for the current semester.

### 3.2 Faculty Verification
- Faculty registration is reviewed and approved exclusively by their **College Admin** (`/api/users/:id/approve`), as the College Admin knows their faculty members personally.

### 3.3 Semester Rollover
- When Super Admin creates and activates a new semester:
  - User accounts are **never deleted**.
  - Student verification state resets to `PENDING` for the new semester.
  - On first login of the new semester, students are directed to upload their new semester COR.
  - College Admin re-verifies enrollment for the new semester.

### 3.4 Scoped Room Suggestions on Rejection
- When a College Admin rejects a room reservation and proposes alternative rooms:
  - The suggested rooms API (`/api/reservations/:id/suggestions`) filters suggestions to **only rooms belonging to that College Admin's college or shared campus venues**.

### 3.5 Super Admin Emergency Override
- If a College Admin is absent or on leave:
  - Super Admin has permission to view and act on any college's verification queue or room reservation requests on behalf of the college.

---

## 4. API Endpoints Roadmap

### Super Admin Endpoints (`requireSuperAdmin`)
- `POST   /api/super-admin/colleges` — Create college.
- `GET    /api/super-admin/colleges` — List colleges with assigned admins.
- `PATCH  /api/super-admin/colleges/:id` — Update college info or active status.
- `POST   /api/super-admin/colleges/:id/departments` — Add academic program.
- `POST   /api/super-admin/admins` — Appoint/assign College Admin to a college.
- `PATCH  /api/super-admin/admins/:id/reassign` — Reassign admin to another college.
- `PATCH  /api/super-admin/admins/:id/suspend` — Suspend College Admin.
- `GET    /api/super-admin/audit/history` — System-wide change data capture logs with JSON diffs.

### College Admin Scoped Endpoints (`requireCollegeAdmin`)
- `GET    /api/rooms` — Filtered automatically by `req.user.college_id` + shared venues (`college_id IS NULL`).
- `POST   /api/rooms` — Room automatically tagged with `req.user.college_id`.
- `GET    /api/institutional-verifications` — Filtered by `college_id = req.user.college_id`.
- `GET    /api/users/faculty/pending` — List pending faculty within their college.
- `GET    /api/reservations` — Filtered to reservations within their college's rooms.

### Change History & Point-in-Time Auditing
- `GET    /api/history?table=rooms&id=:id` — Chronological history showing exact field diffs before and after every modification.
- `POST   /api/history/restore?table=rooms&id=:id` — Revert soft-deleted records.
