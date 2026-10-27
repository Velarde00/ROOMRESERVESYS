CREATE TABLE
	roles (
		role_id SERIAL PRIMARY KEY,
		role_name VARCHAR(50) NOT NULL UNIQUE
	);

INSERT INTO
	roles (role_name)
VALUES
	('ADMIN'),
	('FACULTY'),
	('STUDENT');

CREATE TABLE
	users (
		user_id SERIAL PRIMARY KEY,
		first_name VARCHAR(100) NOT NULL,
		last_name VARCHAR(100) NOT NULL,
		middle_name VARCHAR(100),
		email VARCHAR(255) NOT NULL UNIQUE,
		school_id VARCHAR(50),
		phone_number VARCHAR(20),
		password_hash TEXT NOT NULL,
		role_id INTEGER NOT NULL,
		account_status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
		CONSTRAINT chk_account_status CHECK (account_status IN ('ACTIVE', 'SUSPENDED')),
		CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles (role_id)
	);

CREATE UNIQUE INDEX IF NOT EXISTS users_school_id_unique_idx
	ON users (school_id)
	WHERE school_id IS NOT NULL;

CREATE TABLE
	rooms (
		room_id SERIAL PRIMARY KEY,
		room_name VARCHAR(100) NOT NULL,
		capacity INTEGER NOT NULL,
		location VARCHAR(100) NOT NULL,
		status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
		CONSTRAINT chk_room_capacity CHECK (capacity > 0),
		CONSTRAINT chk_room_status CHECK (status IN ('ACTIVE', 'MAINTENANCE', 'INACTIVE'))
	);

CREATE TABLE
	reservations (
		reservation_id SERIAL PRIMARY KEY,
		user_id INTEGER NOT NULL,
		room_id INTEGER NOT NULL,
		reservation_date DATE NOT NULL,
		start_time TIME NOT NULL,
		end_time TIME NOT NULL,
		purpose TEXT NOT NULL,
		attendee_count INTEGER NOT NULL DEFAULT 1 CHECK (attendee_count > 0),
		status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
		created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
		updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
		approved_by INTEGER,
		approved_at TIMESTAMP,
		cancelled_by INTEGER,
		cancelled_at TIMESTAMP,
		cancellation_reason TEXT,
		rejection_reason TEXT,
		CONSTRAINT fk_reservation_user FOREIGN KEY (user_id) REFERENCES users (user_id),
		CONSTRAINT fk_reservation_room FOREIGN KEY (room_id) REFERENCES rooms (room_id),
		CONSTRAINT fk_reservation_approved_by FOREIGN KEY (approved_by) REFERENCES users (user_id),
		CONSTRAINT fk_reservation_cancelled_by FOREIGN KEY (cancelled_by) REFERENCES users (user_id),
		CONSTRAINT chk_reservation_time CHECK (end_time > start_time),
		CONSTRAINT chk_reservation_status CHECK (
			status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')
		)
	);

	
-- Stores student email verification tokens.
CREATE TABLE IF NOT EXISTS email_verifications (
    verification_id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    verification_code VARCHAR(64) NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    verified_at TIMESTAMP NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Stores faculty applications for administrator approval.
CREATE TABLE IF NOT EXISTS faculty_requests (
    request_id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    request_status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    requested_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewed_by INTEGER REFERENCES users(user_id),
    reviewed_at TIMESTAMP,
    remarks TEXT,
    CONSTRAINT chk_faculty_request_status
        CHECK (request_status IN ('PENDING', 'APPROVED', 'REJECTED'))
);

CREATE TABLE IF NOT EXISTS notifications (
    notification_id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    title VARCHAR(120) NOT NULL,
    message TEXT NOT NULL,
    link VARCHAR(255) NOT NULL DEFAULT '/my-reservations',
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    read_at TIMESTAMP NULL
);

CREATE INDEX IF NOT EXISTS notifications_user_created_idx
    ON notifications (user_id, created_at DESC);
