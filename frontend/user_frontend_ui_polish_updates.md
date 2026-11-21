# RoomReserve — User Frontend & UI Polish Updates

## 1. Visual Design System & Polish
* **Color Palette:**
  * **Canvas Background:** Warm light-cream (`#F6F5EE`)
  * **Cards & Modals:** Crisp white (`#FFFFFF`) with `#D6DDD2` 1px borders (`#B8C4B2` on hover)
  * **Primary Brand Accent:** Deep forest green (`#123C24`)
  * **Tinted Surface Depth:** Subtle forest-tinted shadows (`0 1px 2px rgba(18, 60, 36, 0.04), 0 8px 24px -12px rgba(18, 60, 36, 0.08)`)
* **Architectural Hierarchy (Replacing Decorative Waves):**
  * Featured **`Next Reservation`** card uses a `3px` top `#123C24` accent strip and a subtle radial green wash (`radial-gradient(circle at top right, rgba(18, 60, 36, 0.05), transparent 60%)`).
  * Standardized 12-hour `AM/PM` time formatting across all room slots, reservation cards, and modals.
  * Standardized right-aligned action buttons (`Scan Check-In QR` / `Scan Check-Out QR`, `View Details`, `Cancel`) and icon-paired card metadata.
* **Motion & Micro-Interactions:**
  * **Staggered Entrance:** Smooth upward fade-in (`translateY(6px)` $\rightarrow$ `0` over `220ms`, `cubic-bezier(0.16, 1, 0.3, 1)`) for headers, room cards, and agenda items (respecting `prefers-reduced-motion`).
  * **Tactile Press & Modal Transitions:** `active:scale-[0.98]` on primary buttons; `scale(0.97)` $\rightarrow$ `scale(1)` transitions on modals and notification popovers.
  * **Live Indicators & Skeletons:** Pulsing status dot on active `CHECKED_IN` badges and unlocked check-in actions; warm-cream (`#ECEAE1`) skeleton cards during API fetches.

---

## 2. Completed User-Side Functionalities

### A. Onboarding, Verification & Notifications
* **Student & Faculty Account Flow:** Registration, email verification with resend, password reset, and session-guarded routes.
* **Institutional Document (COR) Verification:** `multipart/form-data` upload (`document` field) with preview/retake, pending review screen, and rejected resubmission view.
* **Header Notifications:** Notification bell positioned alongside `+ Book a room` with unread indicators and a **Mark all as read** action.

### B. Reservation Lifecycle & Virtual Cancellation
* **Virtual `PENDING_CANCELLATION` Status:** Cancelling an `APPROVED` reservation preserves the base status in the database (protecting room slot availability) while displaying a `Pending Cancellation` pill, timeline entry, and disabled duplicate-cancel button until Admin review.
* **Separate Status Display:** Supports `APPROVED`, `CHECKED_IN`, `CHECKED_OUT`, `DONE`, `NO_SHOW`, and `CANCELLED` alongside key states (`RELEASED`, `RETURNED`, `OVERDUE`) and actual check-in/check-out timestamps in the **Reservation Details** modal.

### C. End-to-End QR Check-In & Check-Out (Frontend)
* **Time-Gated `Next Reservation` Button:**
  * Displays **`Scan Check-In QR`** in a disabled state (`Opens 30 mins before start`) while `APPROVED` and more than 30 minutes prior to start time.
  * Automatically unlocks in solid `#123C24` within **30 minutes before scheduled start time** through the check-in cutoff.
  * Hidden on `Upcoming agenda` rows until a reservation becomes the active turn.
* **Early Check-Out Support:**
  * Once `CHECKED_IN`, the button switches immediately to **`Scan Check-Out QR`** so users can check out early without penalty while preserving the original scheduled end time.
* **In-App Camera Scanner Modal & `/scan` Deep-Link Route:**
  * Uses `qr-scanner` for cross-browser camera decoding plus a manual `qr_token` input fallback for desktop testing.
  * `/scan?token=...` authenticates the session, matches `qr_token` against the logged-in user's reservations (`/reservations`) to verify ownership, and automatically triggers check-in (`APPROVED`) or check-out (`CHECKED_IN`).

---

## 3. Next Steps
* **Admin Portal Alignment:** Ensure Admin queues surface `PENDING_CANCELLATION` requests, live key/room statuses (`RELEASED` / `IN_USE`), and late key-return flags.
* **End-to-End QA:** Run a full lifecycle test (Book $\rightarrow$ Approve $\rightarrow$ 30-min Check-In $\rightarrow$ Early/On-Time Check-Out $\rightarrow$ History) across desktop and mobile viewports (`375px`).