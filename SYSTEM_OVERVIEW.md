# RoomReserve — System Overview & General Architecture

## 1. What Is RoomReserve?

**RoomReserve** is a full-stack university campus room-reservation and key-accountability web application. It replaces manual logbooks and spreadsheets with a structured, multi-college governance system that handles:

- **Account verification** (email verification + semester-based Student COR and Faculty Certificate of Employment approval).
- **Conflict-free room scheduling** (enforced at the PostgreSQL database level so double-bookings and maintenance blackout overlaps are impossible).
- **QR-verified room usage & key tracking** (proving a reservation was actually used via check-in/key pick-up, early or on-time check-out/key return, and automatic no-show / late-return detection).
- **Multi-college governance & auditing** (university-wide Super Admin oversight, college-scoped College Admins, and complete audit trails).

---

## 2. Tech Stack & Architecture

```
┌─────────────────────────────────────────┐
│  Frontend (React 19 + Vite)             │
│  Hosted on Vercel / Netlify             │
│  • Role-based portals & route guards    │
│  • Camera QR Scanner (qr-scanner)       │
│  • QR Generator / Print Slip (qrcode)   │
└───────────────────┬─────────────────────┘
                    │ HTTPS REST API (JSON / multipart)
                    │ HttpOnly Session Cookies (credentials: "include")
┌───────────────────▼─────────────────────┐
│  Backend (Node.js + Express 5)          │
│  Hosted on Render Web Service           │
│  • express-session + connect-pg-simple  │
│  • Helmet, CORS, Rate Limiting, Multer  │
│  • Nodemailer (Gmail SMTP)              │
└───────────────────┬─────────────────────┘
                    │ pg Pool (SSL / DATABASE_URL)
┌───────────────────▼─────────────────────┐
│  Database (PostgreSQL 16)               │
│  Hosted on Render PostgreSQL            │
│  • 10 versioned migrations (001–010)    │
│  • Exclusion constraints & DB triggers  │
│  • Persistent sessions & audit tables   │
└─────────────────────────────────────────┘
```

### Core Directories
- `frontend/` — React 19 + Vite single-page application (`src/pages/`, `src/components/`, `src/services/`, `src/context/`).
- `backend/` — Express 5 REST API (`server.js`, `db.js`, `src/routes/`, `src/controllers/`, `src/services/`, `src/middleware/`).
- `backend/database/` — Versioned SQL migrations (`migrations/001`–`010`), `migrator.js`, `seed.js`, and SQL test suites.

---

## 3. User Roles & Governance Hierarchy

RoomReserve uses a 4-tier role hierarchy. **Public registration is strictly limited to Students and Faculty** — administrator accounts cannot be created through signup.

| Role | Scope | Core Responsibilities |
|---|---|---|
| **Super Admin** (`SUPER_ADMIN`) | University-wide | Creates/edits Colleges & Academic Programs; appoints/promotes active Faculty to College Admin (1 admin per college, 1 college per admin); manages Shared University Venues; views Master System Audit Logs. |
| **College Admin** (`ADMIN`) | Assigned College | Manages college rooms, amenities, and maintenance blackouts; reviews Student COR & Faculty Certificate of Employment uploads; approves/declines reservations (with alternative room suggestions); displays/prints reservation QR codes; manages semesters & college users. |
| **Faculty** (`FACULTY`) | Own College + Shared Venues | Registers, verifies email, uploads Certificate of Employment for approval; browses rooms; creates/cancels reservations; scans QR codes for key pick-up (check-in) and key return (check-out). Eligible for promotion to College Admin by Super Admin. |
| **Student** (`STUDENT`) | Own College + Shared Venues | Registers, verifies email, uploads semester COR for approval; browses rooms; creates/cancels reservations; scans QR codes for key pick-up (check-in) and key return (check-out). |

---

## 4. How the Two Core Workflows Work

### A. Onboarding & Semester Verification Flow
1. **Register** (`/register`): Student or Faculty selects their College and Program and creates an account.
2. **Email Verification** (`/verify-email`): Backend emails a 60-minute SHA-256 hashed verification link via Gmail SMTP.
3. **Document Upload** (`/onboarding/upload-cor`): After logging in while `PENDING`, the user uploads their **COR** (Student) or **Certificate of Employment** (Faculty) as a `JPG`, `PNG`, `WEBP`, or `PDF` (max 5 MB). The backend verifies ownership and inspects the file's **magic bytes** to block disguised files.
4. **College Admin Review** (`/admin/student-verifications` or `/admin/faculty-approvals`): The upload is automatically routed to the user's College Admin, who previews/downloads the file and clicks **Approve** or **Reject** (with remarks).
   - If **Rejected**, the user can re-upload a new document (automatically returning status to `PENDING`).
   - If **Approved**, the user clicks **Go to Dashboard** and unlocks room booking for the active semester.

### B. Reservation & QR Room Confirmation Flow
1. **Book a Room** (`/reservation`): User picks an active room (within their college or a shared venue), date, time slot, purpose, and attendee count.
   - Overlapping `PENDING` requests are allowed so multiple requesters can apply; only `APPROVED` reservations lock the slot.
   - Database constraints automatically block bookings that exceed room capacity, fall in the past, overlap an approved booking, or fall inside a maintenance blackout.
2. **Admin Decision** (`/admin/manage-reservations`):
   - **Approve** → locks the time slot and generates a unique `qr_token` in `reservation_lifecycle`.
   - **Decline** → requires a reason and can attach alternative room/time suggestions the user can book in one click.
3. **QR Check-In / Key Pick-Up**:
   - Admin opens **Show / Print QR** on the approved reservation (encoding `<frontend-url>/scan?token=<qr_token>`).
   - The reservation holder scans it using **any normal phone camera** or the **in-app scanner** in **My Reservations**.
   - Backend validates login, ownership (rejects other users with `403` even with a valid QR), approved status, scheduled date, grace period, and token match.
   - On success, **3 separate statuses** update atomically:
     - **Reservation:** `CHECKED_IN` *(saves `actual_checkin_time`)*
     - **Key:** `RELEASED`
     - **Room:** `IN_USE`
4. **QR Check-Out / Key Return**:
   - The same reservation holder scans the QR again when returning the key.
   - **Early check-out** (leaving before scheduled `end_time`) is allowed with **no penalty** — saves `actual_checkout_time` while preserving scheduled `start_time` / `end_time`.
   - **Late return** (past scheduled `end_time`) flags `is_late_return = true` with `late_minutes` for Admin review.
   - Updates: **Reservation → `CHECKED_OUT`**, **Key → `RETURNED`**, **Room → `AVAILABLE`** (unless under maintenance).
5. **No-Show Tracking**:
   - Approved reservations with no check-in past the grace window are automatically marked **`NO_SHOW`** (excluding cancelled bookings), freeing up the room and recording `no_show_recorded_at`.

---

## 5. Security & Data Integrity Design

- **Server-Side Sessions:** `express-session` stored in PostgreSQL (`public.session`), `HttpOnly` cookies, `secure: true` + `sameSite: "none"` in production for cross-domain Vercel/Netlify ↔ Render communication, and automatic session invalidation on password reset, password change, or account suspension.
- **Defense in Depth:**
  - `helmet` HTTP security headers, strict `CORS_ORIGINS` allowlist, and `express-rate-limit` on login, registration, password reset, file uploads, and reservation creation.
  - `bcrypt` password hashing and SHA-256 hashed single-use email/password-reset tokens.
  - Magic-byte file validation + UUID filenames for uploaded COR/COE documents.
  - Database-level `CHECK` constraints, PostgreSQL `EXCLUDE` constraints (double-booking & blackout prevention), and triggers.
- **Full Auditability:**
  - `reservation_status_history` (every reservation transition)
  - `qr_scan_logs` (every QR scan attempt — successful or rejected, with reason & IP)
  - `admin_audit_logs` & `entity_change_logs` (universal change log with point-in-time restore for soft-deleted rooms)

---

## 6. Running Locally & Production Deployment

### Local Development
```bash
# Terminal 1 — Backend (http://localhost:5000)
cd backend && npm install && npm start

# Terminal 2 — Frontend (http://localhost:5173)
cd frontend && npm install && npm run dev
```

### Automated Verification
```bash
cd backend
npm run migrate:verify   # 63 schema integrity checks
npm test                 # 3 SQL DB suites + 97 API integration tests

cd ../frontend
npm run build            # Production Vite bundle check
npm run lint             # ESLint check
```

### Production Architecture (Deployed)
- **Database:** Render PostgreSQL (10 migrations auto-applied by `npm start`; clean seed via `DATABASE_URL="..." node database/seed.js`).
- **Backend:** Render Web Service (`Root Directory: backend`, `Start Command: npm start`, Gmail SMTP via `EMAIL_USER` & `EMAIL_APP_PASSWORD`).
- **Frontend:** Vercel / Netlify (`Root Directory: frontend`, `VITE_API_URL=https://<render-url>/api`, SPA rewrite to `index.html`).
- **Note on Render Free Tier:** Uploaded COR/COE files are stored on local disk (`backend/uploads/verification_documents/`) and reset when a free-tier instance restarts; upload fresh files during live demos after the service wakes up.
