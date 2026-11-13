# RoomReserve — Frontend Architecture Specification: Multi-College & Super Admin Phase

This document defines the UI specifications, route architecture, component requirements, and user experience flows for the frontend developer/team to implement the **University Multi-College System**, **Super Admin Portal**, **College Admin Scoping**, and **Student COR Onboarding**.

---

## 1. Role-Based Navigation & Layout Architecture

The frontend application must support 4 distinct navigation experiences based on `user.role`:

```mermaid
flowchart TD
    Login[User Logs In] --> CheckRole{user.role}

    CheckRole -->|SUPER_ADMIN| SuperLayout[Super Admin Portal]
    CheckRole -->|ADMIN| CollegeLayout[College Admin Portal]
    CheckRole -->|FACULTY| FacultyLayout[Faculty Portal]
    CheckRole -->|STUDENT| CheckVerif{is_verified for Semester?}

    CheckVerif -->|No / Pending| Onboarding[Mandatory COR Upload Page]
    CheckVerif -->|Yes| StudentLayout[Student Booking Portal]

    subgraph SuperLayout ["Super Admin (/super-admin)"]
        S1[College & Program Management]
        S2[College Admin Appointments]
        S3[Shared University Venues]
        S4[Master System Audit Logs]
    end

    subgraph CollegeLayout ["College Admin (/admin)"]
        C1[My College Rooms & Amenities]
        C2[My College Reservations & Blackouts]
        C3[My College Student COR Queue]
        C4[My College Faculty Approvals]
    end

    subgraph StudentLayout ["Student (/user)"]
        ST1[Browse Rooms with Amenities Filter]
        ST2[Make Reservation]
        ST3[My Reservations & Alternative Suggestions]
    end
```

---

## 2. New & Updated Screens to Implement

### 2.1 Super Admin Portal (`/super-admin/*`)
Accessible only when `user.role === 'SUPER_ADMIN'`.

1. **College & Department Management (`/super-admin/colleges`):**
   - Table of all colleges (College Name, Code, Description, Assigned Admin, Active Status).
   - "Add College" modal (inputs: `college_name`, `college_code`, `description`).
   - Collapsible sub-table for each college's Academic Programs (e.g., BSCS, BSIT).
   - "Add Program" button within each college card.
2. **College Admin Management (`/super-admin/admins`):**
   - View assigned admin for each college (1 admin per college).
   - Appoint Admin modal: Search existing user or invite email, select target college.
   - Action buttons: "Reassign College", "Suspend Admin", "Reset Credentials".
3. **Shared University Venues (`/super-admin/shared-venues`):**
   - Manage campus-wide shared facilities (Auditorium, Gymnasium, Central Library AVR) where `college_id = NULL`.
4. **Master Change History & Audit Viewer (`/super-admin/audit-logs`):**
   - Data table of `entity_change_logs` showing point-in-time diffs (Old Value vs New Value).
   - Filter by Entity (`ROOMS`, `COLLEGES`, `USERS`, `RESERVATIONS`), Date Range, and Actor.

---

### 2.2 College Admin Portal (`/admin/*`)
Accessible when `user.role === 'ADMIN'`. The navbar/sidebar must display a badge with their assigned college (e.g., `[College of Computer Studies Admin]`).

1. **Scoped Room Management (`/admin/manage-rooms`):**
   - Lists only rooms belonging to their college (`college_id === user.college_id`).
   - Room Form includes **Amenities Checklist**:
     - `[x] Air Conditioned`
     - `[x] High-Lumen Projector`
     - `[x] Sound System & Microphones`
     - `[x] PC Workstations`
     - `[x] Whiteboard / Smart Board`
2. **Student COR Verification Queue (`/admin/student-verifications`):**
   - Dedicated table for students belonging to their college whose COR status is `PENDING`.
   - Columns: Student Name, School ID, Program (e.g., BSCS), Submitted Date, Actions.
   - Action modal:
     - Embedded PDF / Image preview of the uploaded Certificate of Registration.
     - "Approve" button with optional remarks.
     - "Reject" button with mandatory rejection reason (triggers notification for re-upload).
3. **Faculty Approval Queue (`/admin/faculty-approvals`):**
   - Review pending faculty applications for their college with "Approve" and "Reject" buttons.
4. **Scoped Reservation Management (`/admin/manage-reservations`):**
   - Only shows bookings for rooms belonging to their college.
   - When rejecting a reservation, the "Suggest Alternative Rooms" dropdown is **automatically filtered to their college's available rooms or shared campus venues**.

---

### 2.3 Student Registration & Onboarding Flow

1. **Registration Form Updates (`/register`):**
   - Include dynamic dropdowns:
     - **Select College:** Fetches `/api/colleges` (e.g., College of Computer Studies).
     - **Select Academic Program:** Populates based on selected college (e.g., BS Computer Science).
   - School ID, Full Name, Email, Password.
2. **Mandatory COR Upload Page (`/onboarding/upload-cor`):**
   - If a student logs in and their semester verification status is `PENDING`:
     - Redirect immediately to `/onboarding/upload-cor`.
     - Message: *"Welcome! Please upload your Certificate of Registration (COR) for [Current Semester] to activate room reservation privileges."*
     - Drag-and-drop file uploader (supports PDF, PNG, JPEG up to 5MB).
     - Display status pill:
       - **Pending Review:** *"Your COR is currently being reviewed by the College of [Name] Admin."*
       - **Rejected:** Shows reason and provides a "Re-upload COR" button.
     - Block navigation to room reservation screens until approved.
3. **Semester Rollover Prompt:**
   - When a new semester begins, display a modal on login:
     - *"A new academic semester ([Academic Year] - [Semester]) has started. Please upload your new COR to continue booking rooms."*

---

### 2.4 Enhanced Room Browsing (`/user/rooms` & `/reservation`)

1. **College & Venue Filter:**
   - Filter pills/dropdown:
     - *"All Accessible Rooms"*
     - *"My College Rooms ([College Code])"*
     - *"University Shared Venues (Auditorium, Gym, AVR)"*
2. **Amenities & Equipment Badges:**
   - Display icons/badges on each room card: ❄️ Air-Conditioned, 📽️ Projector, 🔊 Sound System, 💻 PC Lab.
   - Filter sidebar with checkboxes allowing users to filter by required amenities.

---

## 3. Recommended Frontend Implementation Steps

1. **Update Auth Context (`src/context/Authcontext.jsx`):**
   - Store `user.role` (`SUPER_ADMIN`, `ADMIN`, `FACULTY`, `STUDENT`), `user.college_id`, `user.college_name`, and `user.institutional_status`.
2. **Route Guards (`src/App.jsx`):**
   - Implement `RequireRole` and `RequireApprovedStudent` wrappers.
3. **Build Super Admin Views (`src/pages/super-admin/*`):**
   - College management and Admin appointment forms.
4. **Build Student COR Uploader (`src/pages/user/Onboarding/UploadCOR.jsx`):**
   - Form handling file upload to `POST /api/institutional-verifications/:id/documents`.
5. **Build College Admin Verification Queue (`src/pages/admin/ManageVerifications/*`):**
   - Document preview modal with approval/rejection triggers.
6. **Add Amenities Filters:**
   - Update `BrowseRooms.jsx` to filter by college and equipment tags.
