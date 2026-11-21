# Admin Pages Folder Split — Five Sidebar-Named Folders

> Execution note: this plan requires source-file moves and import edits. Run it in an implementation-capable agent/session, not in read-only plan mode.

## Goal

Reorganize the admin pages so that:

- `frontend/src/pages/admin/` contains **exactly five** College Admin folders, named after the College Admin sidebar links.
- A new `frontend/src/pages/super-admin/` contains **exactly five** Super Admin folders, named after the Super Admin sidebar links.
- Every page/component lives in the folder for its function.
- All imports are updated. Route URLs and behavior stay unchanged.

## Target structure

```text
frontend/src/pages/
├── admin/
│   ├── Dashboard/
│   │   ├── Dashboard.jsx
│   │   └── Dashboard.css
│   ├── Rooms & Amenities/
│   │   ├── ManageRooms.jsx
│   │   ├── ManageRooms.css
│   │   └── amenities.css
│   ├── Reservations & Blackouts/
│   │   ├── ManageReservation.jsx
│   │   ├── managereservations.css
│   │   └── Semesters/
│   │       └── Semesters.jsx
│   ├── Verifications/
│   │   ├── Verifications.jsx          # Student COR Queue
│   │   └── FacultyApprovals.jsx       # Faculty Approvals
│   └── User Control/
│       ├── ManageUsers.jsx
│       ├── ManageUsers.css
│       ├── AssignAdmin/
│       │   ├── AssignAdmin.jsx
│       │   └── AssignAdmin.css
│       └── AuditLogs/
│           └── AuditLogs.jsx
└── super-admin/
    ├── Dashboard/
    │   ├── SuperAdminDashboard.jsx
    │   └── SuperAdminDashboard.css
    ├── Colleges & Programs/
    │   ├── CollegesPage.jsx
    │   └── CollegesPage.css
    ├── College Admin Appointments/
    │   ├── AdminsPage.jsx
    │   ├── AdminsPage.css
    │   └── CreateAdmin/
    │       ├── CreateAdmin.jsx
    │       └── CreateAdmin.css
    ├── Shared University Venues/
    │   ├── SharedVenuesPage.jsx
    │   └── SharedVenuesPage.css
    └── Master System Audit Logs/
        ├── MasterAuditLogsPage.jsx
        └── MasterAuditLogsPage.css
```

Shared admin CSS moves to `frontend/src/components/admin/`:

```text
frontend/src/components/admin/
├── AdminTools.css      # moved from pages/admin/AdminTools.css
├── Buttons.css         # already there
└── Status.css          # already there
```

## Ordered tasks

### 1. Create the new super-admin tree

Create `frontend/src/pages/super-admin/` and move:

| Current location | New location |
| --- | --- |
| `pages/admin/SuperAdminDashboard/SuperAdminDashboard.jsx` | `pages/super-admin/Dashboard/SuperAdminDashboard.jsx` |
| `pages/admin/SuperAdminDashboard/SuperAdminDashboard.css` | `pages/super-admin/Dashboard/SuperAdminDashboard.css` |
| `pages/admin/SuperAdminDashboard/CollegesPage/` | `pages/super-admin/Colleges & Programs/` |
| `pages/admin/SuperAdminDashboard/AdminsPage/` | `pages/super-admin/College Admin Appointments/AdminsPage/` |
| `pages/admin/SuperAdminDashboard/CreateAdmin/` | `pages/super-admin/College Admin Appointments/CreateAdmin/` |
| `pages/admin/SuperAdminDashboard/SharedVenuesPage/` | `pages/super-admin/Shared University Venues/` |
| `pages/admin/SuperAdminDashboard/MasterAuditLogsPage/` | `pages/super-admin/Master System Audit Logs/` |

### 2. Reorganize the college-admin tree into five folders

| Current location | New location |
| --- | --- |
| `pages/admin/Dashboard/` | `pages/admin/Dashboard/` (unchanged) |
| `pages/admin/ManageRooms/` | `pages/admin/Rooms & Amenities/` |
| `pages/admin/ManageReservation/` | `pages/admin/Reservations & Blackouts/` |
| `pages/admin/SuperAdminDashboard/Semesters/` | `pages/admin/Reservations & Blackouts/Semesters/` |
| `pages/admin/ManageUsers/Verifications/` | `pages/admin/Verifications/` |
| `pages/admin/ManageUsers/FacultyApprovals/` | `pages/admin/Verifications/` |
| `pages/admin/ManageUsers/ManageUsers.jsx` | `pages/admin/User Control/ManageUsers.jsx` |
| `pages/admin/ManageUsers/ManageUsers.css` | `pages/admin/User Control/ManageUsers.css` |
| `pages/admin/SuperAdminDashboard/AssignAdmin/` | `pages/admin/User Control/AssignAdmin/` |
| `pages/admin/SuperAdminDashboard/AuditLogs/` | `pages/admin/User Control/AuditLogs/` |

The `Verifications` folder holds both `Verifications.jsx` (Student COR Queue) and `FacultyApprovals.jsx` (Faculty Approvals).

After all moves, remove empty leftovers so only the five target folders remain:

- `pages/admin/SuperAdminDashboard/` (moved to `pages/super-admin/`)
- `pages/admin/ManageUsers/` (split into `Verifications/` and `User Control/`)
- `pages/admin/ManageRooms/` (renamed to `Rooms & Amenities/`)
- `pages/admin/ManageReservation/` (renamed to `Reservations & Blackouts/`)
- `pages/admin/AdminTools.css` (moved to `src/components/admin/`)
- Any other empty directory under `pages/admin/` or `pages/super-admin/`.

### 3. Move shared admin CSS

- Move `frontend/src/pages/admin/AdminTools.css` → `frontend/src/components/admin/AdminTools.css`.
- Keep `Buttons.css` and `Status.css` where they are.

### 4. Update `frontend/src/App.jsx` imports

Use these exact specifiers:

```jsx
import AdminDash from "@/pages/admin/Dashboard/Dashboard";
import RoomControl from "@/pages/admin/Rooms & Amenities/ManageRooms";
import ManageReservation from "@/pages/admin/Reservations & Blackouts/ManageReservation";
import Semesters from "@/pages/admin/Reservations & Blackouts/Semesters/Semesters";
import AdminVerifications from "@/pages/admin/Verifications/Verifications";
import FacultyApprovals from "@/pages/admin/Verifications/FacultyApprovals";
import UserControl from "@/pages/admin/User Control/ManageUsers";
import AssignAdmin from "@/pages/admin/User Control/AssignAdmin/AssignAdmin";
import AuditLogs from "@/pages/admin/User Control/AuditLogs/AuditLogs";

import SuperAdminDashboard from "@/pages/super-admin/Dashboard/SuperAdminDashboard";
import CollegesPage from "@/pages/super-admin/Colleges & Programs/CollegesPage";
import AdminsPage from "@/pages/super-admin/College Admin Appointments/AdminsPage";
import SharedVenuesPage from "@/pages/super-admin/Shared University Venues/SharedVenuesPage";
import MasterAuditLogsPage from "@/pages/super-admin/Master System Audit Logs/MasterAuditLogsPage";
import CreateAdmin from "@/pages/super-admin/College Admin Appointments/CreateAdmin/CreateAdmin";
```

Do **not** change route paths or redirects.

### 5. Update imports inside moved files

- Replace every relative or aliased `AdminTools.css` import with:
  ```jsx
  import "@/components/admin/AdminTools.css";
  ```
  Affected files:
  - `Reservations & Blackouts/ManageReservation.jsx` (`../AdminTools.css`)
  - `Reservations & Blackouts/Semesters/Semesters.jsx` (`../../AdminTools.css`)
  - `Verifications/Verifications.jsx` (`../../AdminTools.css`)
  - `Verifications/FacultyApprovals.jsx` (`../../AdminTools.css`)
  - `User Control/AssignAdmin/AssignAdmin.jsx` (`../../AdminTools.css`)
  - `User Control/AuditLogs/AuditLogs.jsx` (`../../AdminTools.css`)
  - `super-admin/College Admin Appointments/CreateAdmin/CreateAdmin.jsx` (`../../AdminTools.css`)

- Keep existing `@/components/admin/Buttons.css` and `@/components/admin/Status.css` imports unchanged.
- Keep component-local CSS imports (`./Dashboard.css`, `./ManageRooms.css`, `./amenities.css`, `./managereservations.css`, `./ManageUsers.css`, `./AssignAdmin.css`, `./CreateAdmin.css`, `./SuperAdminDashboard.css`, `./CollegesPage.css`, `./AdminsPage.css`, `./SharedVenuesPage.css`, `./MasterAuditLogsPage.css`) unchanged — they remain siblings of their components.

### 6. Update documentation

Update the admin file list in `frontend/README.md` to the new paths.

### 7. Verify link/route connectivity

Route URLs are intentionally unchanged; only import paths and file locations change. Prove that every sidebar link still maps to a route:

```bash
cd frontend
node - <<'NODE'
const fs = require('fs');
const sidebar = fs.readFileSync('src/components/sidebar.jsx', 'utf8');
const app = fs.readFileSync('src/App.jsx', 'utf8');
const links = [...sidebar.matchAll(/\["[^"]+",\s*"([^"]+)",\s*"[^"]+"\]/g)].map((m) => m[1]);
const routes = [...app.matchAll(/path="([^"]+)"/g)].map((m) => m[1]);
const missing = [...new Set(links.filter((link) => !routes.includes(link)))];
console.log(`sidebar links: ${links.length}, routes: ${routes.length}`);
console.log(missing.length ? `MISSING ROUTES: ${missing.join(', ')}` : 'All sidebar links resolve to routes.');
if (missing.length) process.exit(1);
NODE
```

Also list every admin/super-admin import specifier and confirm each target file exists:

```bash
grep -rho "@/pages/\(admin\|super-admin\)/[^\"']*" src | sort -u
```

The production build is the authoritative check that all of these resolve.

### 8. Run the test

`frontend/package.json` has no `test` script and the repo has no test runner. Do not add one. Run:

```bash
cd frontend
npm run lint
npm run build
find src/pages/admin -maxdepth 1 -mindepth 1 -type d | sort
find src/pages/super-admin -maxdepth 1 -mindepth 1 -type d | sort
```

Expected:

- `src/pages/admin` returns exactly: `Dashboard`, `Reservations & Blackouts`, `Rooms & Amenities`, `User Control`, `Verifications`.
- `src/pages/super-admin` returns exactly: `College Admin Appointments`, `Colleges & Programs`, `Dashboard`, `Master System Audit Logs`, `Shared University Venues`.

Stale-import grep (expect no output):

```bash
grep -rn "@/pages/admin/SuperAdminDashboard\|@/pages/admin/ManageUsers/\|@/pages/admin/ManageRooms\|@/pages/admin/ManageReservation\|@/pages/admin/AdminTools.css" src
```

### 9. Manual smoke test

With the backend running:

- College Admin sidebar shows 6 links, each navigating to:
  - Dashboard → `/AdminDash`
  - Rooms & Amenities → `/admin/manage-rooms`
  - Reservations & Blackouts → `/admin/manage-reservations`
  - Student COR Queue → `/admin/student-verifications`
  - Faculty Approvals → `/admin/faculty-approvals`
  - User Control → `/admin/users`
- Super Admin sidebar shows 5 links, each navigating to:
  - Dashboard → `/super-admin`
  - Colleges & Programs → `/super-admin/colleges`
  - College Admin Appointments → `/super-admin/admins`
  - Shared University Venues → `/super-admin/shared-venues`
  - Master System Audit Logs → `/super-admin/audit-logs`
- Preserved routes still load: `/admin/semesters`, `/admin/assign-admin`, `/admin/audit-logs`, `/super-admin/create-admin`, `/admin/create-admin`.
- Redirects still work: `/user-control` → `/admin/users`, `/admin-analytics` → `/AdminDash`.

## Risks / notes

- Folder names contain spaces and `&`; quote them in shell commands and use the exact specifiers above in imports.
- Moving `AdminTools.css` is a cross-cutting change; any missed importer will fail the build.
- `AssignAdmin`, `AuditLogs`, and `Semesters` are college-admin routes; their new folders are organizational only.
- `CreateAdmin` is Super Admin-only; placing it under `College Admin Appointments` is organizational only.
- No route URL, backend, DB, or behavior changes.
- No automated test runner exists; validation is `npm run lint` + `npm run build` + the route-link check + the manual smoke test above.

## Out of scope

- No route URL changes.
- No backend/DB/migration changes.
- No feature/behavior changes.
- No deletion of the preserved pages.
- No new test framework or test files.