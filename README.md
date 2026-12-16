# RoomReserve

**Campus Room Reservation and Key Accountability System**

RoomReserve is a web-based campus room reservation system designed for universities with multiple colleges. It allows students and faculty to find available rooms, submit reservation requests, and track their bookings.

It also provides college administrators and super administrators with tools to manage rooms, verify users, approve reservations, and monitor room usage and key accountability.

## Features

### 1. User Authentication and Account Management
- Student and faculty registration.
- Email verification.
- Login and logout.
- Forgot password and password reset.
- Profile and password management.
- Role-based access to system features.

### 2. Student and Faculty Verification
- Students upload their Certificate of Registration (COR).
- Faculty members upload their Certificate of Employment (COE).
- College administrators review submitted documents.
- Administrators can approve or reject verification requests with remarks.
- Users can submit a new document after rejection.
- Students must have approved verification for the active semester before booking rooms.

### 3. Room Browsing and Availability
- Browse available college rooms and shared university venues.
- View room details and capacity.
- Filter rooms by type, capacity, and amenities.
- Check room availability by date and time.
- View available facilities and equipment.

### 4. Room Reservation
- Submit room reservation requests.
- Specify reservation date, time, purpose, and attendee count.
- View reservation status.
- Cancel eligible reservations.
- Receive alternative room and time suggestions when a request is declined.
- Book suggested alternatives directly.

### 5. Room and Facility Management
- Add and edit rooms.
- Manage room information and amenities.
- Update room availability.
- Schedule room maintenance and blackout periods.
- Manage shared university venues.
- Restore previously removed rooms where supported.

### 6. Reservation Approval
- View submitted reservation requests.
- Review booking details and room availability.
- Approve or reject reservation requests.
- Provide rejection reasons.
- Suggest alternative rooms and schedules.
- View reservation status history.

### 7. QR Room Confirmation and Key Accountability
- Generate QR codes for approved reservations.
- Display and print reservation QR slips.
- Scan QR codes using a mobile camera.
- Check in when collecting the room key.
- Check out when returning the key.
- Track room and key status.
- Record actual check-in and check-out times.
- Detect reservations that become no-shows.

### 8. Notifications and Activity History
- Receive reservation-related notifications.
- View reservation status updates.
- Track reservation history.
- Review administrative activities.
- View system audit records.

### 9. Semester and College Management
- Create and manage academic semesters.
- Set the active semester.
- Archive previous semesters.
- Manage colleges and academic programs.
- Appoint college administrators.
- Manage university-wide shared venues.

## User Roles

RoomReserve has four main user roles. Each role has access to features appropriate to its responsibilities.

### Student

Students can:
- Register and verify their email.
- Upload their current-semester COR.
- View their verification status.
- Browse available rooms.
- Filter rooms by capacity, type, and amenities.
- Submit room reservation requests.
- View and cancel eligible reservations.
- Review reservation history.
- Book administrator-suggested alternatives.
- Scan QR codes for room check-in and key return.
- View notifications.

### Faculty

Faculty members can:
- Register and verify their email.
- Upload their Certificate of Employment.
- View their verification status.
- Browse college rooms and shared university venues.
- Submit room reservation requests.
- View and cancel eligible reservations.
- Review reservation history.
- Book administrator-suggested alternatives.
- Scan QR codes for room check-in and key return.
- View notifications.

### College Administrator

College administrators manage the facilities and reservation activities of their assigned college.

They can:
- View the college dashboard.
- Manage college rooms and amenities.
- Schedule room maintenance and blackouts.
- Review student COR submissions.
- Review faculty COE submissions.
- Approve or reject verification requests.
- View and manage reservation requests.
- Approve or reject reservations.
- Provide rejection reasons and alternative room suggestions.
- Generate and print reservation QR codes.
- Monitor check-in, check-out, key status, and no-shows.
- Manage academic semesters.
- Manage college users.
- Review relevant activity records.

### Super Administrator

The super administrator manages university-wide settings and administrative assignments.

They can:
- Manage colleges.
- Manage academic programs.
- Appoint faculty members as college administrators.
- Manage college administrator assignments.
- Manage shared university venues.
- View the master system audit logs.
- Review university-wide administrative activities.

## How RoomReserve Works

### 1. Account Registration and Verification

1. A student or faculty member creates an account.
2. The user selects their college and academic program.
3. The system sends an email verification link.
4. After verifying their email, the user logs in.
5. The student uploads their current-semester COR, or the faculty member uploads their COE.
6. The college administrator reviews the submitted document.
7. Once approved, the user can access the room reservation features.

**Important:** Students and faculty cannot book rooms until their required institutional verification is approved.

### 2. Browsing and Requesting a Room

1. The user opens the room browsing page.
2. The user searches or filters available rooms.
3. The user selects a room.
4. The user chooses a reservation date and time.
5. The user enters the reservation purpose and attendee count.
6. The user submits the reservation request.
7. The reservation appears in the user's reservation list with its current status.

### 3. Reservation Review and Approval

1. The college administrator opens the reservation management page.
2. The administrator reviews the submitted request.
3. The administrator checks the room, schedule, and reservation details.
4. The administrator approves or rejects the request.

If approved, the reservation becomes confirmed and receives a unique QR token.

If rejected, the administrator provides a reason and may suggest another room or schedule. The user can review and book the suggested alternative.

**Reservation rule:** Multiple pending requests may exist for the same time slot, but only approved reservations block the room. Conflicting approvals are prevented.

### 4. QR Check-In and Key Collection

1. The administrator opens the approved reservation.
2. The administrator displays or prints its QR code.
3. The user scans the QR code using a mobile camera or the application's scanner.
4. The system validates the reservation and the logged-in user.
5. The reservation changes to `CHECKED_IN`.
6. The key status changes to `RELEASED`.
7. The room status changes to `IN_USE`.

Only the reservation owner can complete the check-in.

### 5. QR Check-Out and Key Return

1. The user scans the same reservation QR code when returning the key.
2. The system records the actual check-out time.
3. The reservation changes to `CHECKED_OUT`.
4. The key status changes to `RETURNED`.
5. The room becomes `AVAILABLE`.

Early check-out is supported. Returning the key before the scheduled end time does not incur an early check-out penalty.

### 6. Reservation History and Monitoring

Users can review their reservation records and status updates.

College administrators can monitor reservation activity, room usage, key accountability, and check-in/check-out records.

Super administrators can review university-wide administrative activity through the master audit logs.

## Main System Workflow

```mermaid
flowchart TD
    A[Register Account] --> B[Verify Email]
    B --> C[Upload COR or COE]
    C --> D[College Admin Reviews Document]
    D --> E{Verification Approved?}
    E -->|No| F[Re-upload Document]
    F --> D
    E -->|Yes| G[Browse Rooms]
    G --> H[Submit Reservation]
    H --> I[College Admin Reviews Request]
    I --> J{Reservation Approved?}
    J -->|No| K[View Rejection Reason or Alternative]
    K --> H
    J -->|Yes| L[Generate Reservation QR]
    L --> M[Scan QR for Check-In]
    M --> N[Collect Room Key]
    N --> O[Use Reserved Room]
    O --> P[Scan QR for Check-Out]
    P --> Q[Return Room Key]
    Q --> R[Reservation Completed]
```

## System Purpose

RoomReserve aims to make university room reservations more organized and manageable by providing a centralized platform for students, faculty, and administrators.

It combines room discovery, institutional verification, reservation approval, QR-based check-in and check-out, and key accountability in one system.

**RoomReserve — Campus Room Reservation and Key Accountability System.**