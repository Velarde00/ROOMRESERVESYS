# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary:** Students and faculty at a university who need to find an eligible room, request a reservation, and track approval, status, and check-in/out.
- **College admins:** Staff scoped to a college who review student COR/faculty verifications, manage college rooms/blackouts, and approve/reject reservations.
- **Super admins:** University-level staff who manage colleges/programs, appoint college admins, manage shared venues, and review master audit/change history.
- **Situation:** Semester-based campus operations where access depends on verification and room availability is governed to prevent conflicts.

## Product Purpose

RoomReserve is a campus room-booking system for a single multi-college university. It lets eligible students/faculty reserve rooms with low friction while making status and next steps clear, and gives admins the controls needed to prevent conflicts and enforce access rules. Success means users can confidently complete booking/check-in tasks and admins can govern rooms, verifications, and reservations with trustworthy records.

## Positioning

A semester-aware, multi-college reservation system that combines onboarding gates (email + institutional/COR verification), role-scoped administration, and server-enforced availability (only approved reservations block slots) so booking stays simple without losing governance.

## Operating Context

- University has multiple colleges/departments and campus-wide shared venues (e.g., auditorium/gym/library AVR).
- Academic semesters gate eligibility; students may need to (re)upload a current-semester COR before booking.
- Workflows span: account registration/login, verification/onboarding, room discovery, reservation request/approval/rejection/cancellation, QR check-in/out, notifications, and audit/history review.
- Used via web browser by requesters and administrators; backend is the source of truth for identity, authorization, availability, and status.

## Capabilities and Constraints

- **In-scope (current phase):** student/faculty booking (browse rooms, reserve, status/history, check-in/out); college admin ops (COR/faculty verification, room/blackout management, reservation approvals/rejections/suggestions); super admin governance (colleges/programs, admin appointments, shared venues, master audit logs); onboarding gates (email verification + semester COR upload/approval before booking).
- **Confirmed constraints:** cookie-session auth with RBAC (STUDENT, FACULTY, ADMIN, SUPER_ADMIN); overlapping PENDING requests allowed but only APPROVED reservations block a slot; approval may conflict (409) if another request was approved first; frontend must not duplicate backend business rules.
- **Tech (existing):** React 19 + Vite frontend; Express + PostgreSQL backend; REST API under `/api` (`VITE_API_URL`, default `/api`).
- **Undecided/open:** official institution name, logo and colors; deployment environment details; production hardening/policy choices beyond documented backend notes (e.g., notification preferences, reporting scope).

## Brand Commitments

- The product name is RoomReserve. Use it everywhere (never "Roomly").
- Institution name, logo and official colors are undecided. Do not invent them. Use plain, neutral language.

## Evidence on Hand

- Codebase and specs in repo: `frontend/`, `backend/`, `frontend.md`, `backend.md`, `frontend/README.md`, `backend/README.md`, `update.md`.
- No real testimonials, metrics, customer logos, or official university assets provided. Do not fabricate.

## Product Principles

1. **Trust the server, show it clearly.** Backend/session is authoritative; UI reflects real status, conflicts, and next steps without hiding rules.
2. **Low friction, gated when required.** Make booking fast for eligible users, but enforce verification/semester gates with clear guidance.
3. **Prevent conflicts transparently.** Availability and approvals must make blocking vs. non-blocking states (approved vs. pending) understandable.
4. **Scoped control.** Admin actions and data are scoped by role/college; shared venues and super-admin overrides are explicit.
5. **Traceable actions.** Key decisions (verification, approvals, changes) remain auditable and legible.

## Accessibility & Inclusion

Target WCAG 2.2 AA: keyboard-usable, visible focus, AA contrast, status shown in text and never by color alone, reduced motion respected.

## Design direction

- Brand: RoomReserve. One name everywhere.
- Accessibility: WCAG 2.2 AA.
- Personality: modest, calm, plain-spoken. A campus utility, not a startup site.
- Anti-references: gradient blobs, glassmorphism, emoji icons, cards inside cards, pill-shaped everything, all-caps monospace eyebrow labels, decorative hatching, three-card feature rows, filler copy, invented statistics.
- Rules: one accent color, warm-neutral surfaces, 1px borders instead of shadows, 6-8px radius, tables for admin data, sentence-case labels, real copy only.
- Type: one sans family, five sizes, two weights.
- Devices: phone-first for students and faculty; dense, desktop-first tables for admins.
- Copy: plain sentences, sentence case, no exclamation marks, no marketing language.