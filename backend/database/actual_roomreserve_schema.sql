--
-- PostgreSQL database dump
--

\restrict hCotBqf0IZiPZUfJAiafmgxxU2ORr7DwdifkCPPenUFhf03Gj78EZRUIeI9g5ee

-- Dumped from database version 18.6 (Ubuntu 18.6-0ubuntu0.26.04.1)
-- Dumped by pg_dump version 18.6 (Ubuntu 18.6-0ubuntu0.26.04.1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: roomreserve_user
--

-- *not* creating schema, since initdb creates it


ALTER SCHEMA public OWNER TO roomreserve_user;

--
-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: roomreserve_user
--

COMMENT ON SCHEMA public IS '';


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: email_verifications; Type: TABLE; Schema: public; Owner: roomreserve_user
--

CREATE TABLE public.email_verifications (
    verification_id integer NOT NULL,
    user_id integer NOT NULL,
    verification_code character varying(64) NOT NULL,
    expires_at timestamp without time zone NOT NULL,
    verified_at timestamp without time zone,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.email_verifications OWNER TO roomreserve_user;

--
-- Name: email_verifications_verification_id_seq; Type: SEQUENCE; Schema: public; Owner: roomreserve_user
--

CREATE SEQUENCE public.email_verifications_verification_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.email_verifications_verification_id_seq OWNER TO roomreserve_user;

--
-- Name: email_verifications_verification_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: roomreserve_user
--

ALTER SEQUENCE public.email_verifications_verification_id_seq OWNED BY public.email_verifications.verification_id;


--
-- Name: faculty_requests; Type: TABLE; Schema: public; Owner: roomreserve_user
--

CREATE TABLE public.faculty_requests (
    request_id integer NOT NULL,
    user_id integer NOT NULL,
    status character varying(20) DEFAULT 'PENDING'::character varying NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_faculty_request_status CHECK (((status)::text = ANY (ARRAY[('PENDING'::character varying)::text, ('APPROVED'::character varying)::text, ('REJECTED'::character varying)::text])))
);


ALTER TABLE public.faculty_requests OWNER TO roomreserve_user;

--
-- Name: faculty_requests_request_id_seq; Type: SEQUENCE; Schema: public; Owner: roomreserve_user
--

CREATE SEQUENCE public.faculty_requests_request_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.faculty_requests_request_id_seq OWNER TO roomreserve_user;

--
-- Name: faculty_requests_request_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: roomreserve_user
--

ALTER SEQUENCE public.faculty_requests_request_id_seq OWNED BY public.faculty_requests.request_id;


--
-- Name: notifications; Type: TABLE; Schema: public; Owner: roomreserve_user
--

CREATE TABLE public.notifications (
    notification_id integer NOT NULL,
    user_id integer NOT NULL,
    title character varying(120) NOT NULL,
    message text NOT NULL,
    link character varying(255) DEFAULT '/my-reservations'::character varying NOT NULL,
    is_read boolean DEFAULT false NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    read_at timestamp without time zone
);


ALTER TABLE public.notifications OWNER TO roomreserve_user;

--
-- Name: notifications_notification_id_seq; Type: SEQUENCE; Schema: public; Owner: roomreserve_user
--

CREATE SEQUENCE public.notifications_notification_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.notifications_notification_id_seq OWNER TO roomreserve_user;

--
-- Name: notifications_notification_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: roomreserve_user
--

ALTER SEQUENCE public.notifications_notification_id_seq OWNED BY public.notifications.notification_id;


--
-- Name: reservations; Type: TABLE; Schema: public; Owner: roomreserve_user
--

CREATE TABLE public.reservations (
    reservation_id integer NOT NULL,
    user_id integer NOT NULL,
    room_id integer NOT NULL,
    reservation_date date NOT NULL,
    start_time time without time zone NOT NULL,
    end_time time without time zone NOT NULL,
    purpose text NOT NULL,
    status character varying(20) DEFAULT 'PENDING'::character varying NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    approved_by integer,
    approved_at timestamp without time zone,
    cancelled_by integer,
    cancelled_at timestamp without time zone,
    cancellation_reason text,
    attendee_count integer,
    rejection_reason text,
    CONSTRAINT chk_attendee_count_positive CHECK (((attendee_count IS NULL) OR (attendee_count > 0))),
    CONSTRAINT chk_reservation_status CHECK (((status)::text = ANY (ARRAY[('PENDING'::character varying)::text, ('APPROVED'::character varying)::text, ('REJECTED'::character varying)::text, ('CANCELLED'::character varying)::text]))),
    CONSTRAINT chk_reservation_time CHECK ((end_time > start_time))
);


ALTER TABLE public.reservations OWNER TO roomreserve_user;

--
-- Name: reservations_reservation_id_seq; Type: SEQUENCE; Schema: public; Owner: roomreserve_user
--

CREATE SEQUENCE public.reservations_reservation_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.reservations_reservation_id_seq OWNER TO roomreserve_user;

--
-- Name: reservations_reservation_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: roomreserve_user
--

ALTER SEQUENCE public.reservations_reservation_id_seq OWNED BY public.reservations.reservation_id;


--
-- Name: roles; Type: TABLE; Schema: public; Owner: roomreserve_user
--

CREATE TABLE public.roles (
    role_id integer NOT NULL,
    role_name character varying(50) NOT NULL
);


ALTER TABLE public.roles OWNER TO roomreserve_user;

--
-- Name: roles_role_id_seq; Type: SEQUENCE; Schema: public; Owner: roomreserve_user
--

CREATE SEQUENCE public.roles_role_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.roles_role_id_seq OWNER TO roomreserve_user;

--
-- Name: roles_role_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: roomreserve_user
--

ALTER SEQUENCE public.roles_role_id_seq OWNED BY public.roles.role_id;


--
-- Name: rooms; Type: TABLE; Schema: public; Owner: roomreserve_user
--

CREATE TABLE public.rooms (
    room_id integer NOT NULL,
    room_name character varying(100) NOT NULL,
    capacity integer NOT NULL,
    location character varying(100) NOT NULL,
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    CONSTRAINT chk_room_capacity CHECK ((capacity > 0)),
    CONSTRAINT chk_room_status CHECK (((status)::text = ANY (ARRAY[('ACTIVE'::character varying)::text, ('MAINTENANCE'::character varying)::text, ('INACTIVE'::character varying)::text])))
);


ALTER TABLE public.rooms OWNER TO roomreserve_user;

--
-- Name: rooms_room_id_seq; Type: SEQUENCE; Schema: public; Owner: roomreserve_user
--

CREATE SEQUENCE public.rooms_room_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.rooms_room_id_seq OWNER TO roomreserve_user;

--
-- Name: rooms_room_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: roomreserve_user
--

ALTER SEQUENCE public.rooms_room_id_seq OWNED BY public.rooms.room_id;


--
-- Name: users; Type: TABLE; Schema: public; Owner: roomreserve_user
--

CREATE TABLE public.users (
    user_id integer NOT NULL,
    first_name character varying(100) NOT NULL,
    last_name character varying(100) NOT NULL,
    middle_name character varying(100),
    email character varying(255) NOT NULL,
    phone_number character varying(20),
    password_hash text NOT NULL,
    role_id integer NOT NULL,
    account_status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    school_id character varying(50),
    CONSTRAINT chk_account_status CHECK (((account_status)::text = ANY (ARRAY[('ACTIVE'::character varying)::text, ('SUSPENDED'::character varying)::text]))),
    CONSTRAINT users_account_status_check CHECK (((account_status)::text = ANY (ARRAY[('ACTIVE'::character varying)::text, ('SUSPENDED'::character varying)::text])))
);


ALTER TABLE public.users OWNER TO roomreserve_user;

--
-- Name: users_user_id_seq; Type: SEQUENCE; Schema: public; Owner: roomreserve_user
--

CREATE SEQUENCE public.users_user_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.users_user_id_seq OWNER TO roomreserve_user;

--
-- Name: users_user_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: roomreserve_user
--

ALTER SEQUENCE public.users_user_id_seq OWNED BY public.users.user_id;


--
-- Name: email_verifications verification_id; Type: DEFAULT; Schema: public; Owner: roomreserve_user
--

ALTER TABLE ONLY public.email_verifications ALTER COLUMN verification_id SET DEFAULT nextval('public.email_verifications_verification_id_seq'::regclass);


--
-- Name: faculty_requests request_id; Type: DEFAULT; Schema: public; Owner: roomreserve_user
--

ALTER TABLE ONLY public.faculty_requests ALTER COLUMN request_id SET DEFAULT nextval('public.faculty_requests_request_id_seq'::regclass);


--
-- Name: notifications notification_id; Type: DEFAULT; Schema: public; Owner: roomreserve_user
--

ALTER TABLE ONLY public.notifications ALTER COLUMN notification_id SET DEFAULT nextval('public.notifications_notification_id_seq'::regclass);


--
-- Name: reservations reservation_id; Type: DEFAULT; Schema: public; Owner: roomreserve_user
--

ALTER TABLE ONLY public.reservations ALTER COLUMN reservation_id SET DEFAULT nextval('public.reservations_reservation_id_seq'::regclass);


--
-- Name: roles role_id; Type: DEFAULT; Schema: public; Owner: roomreserve_user
--

ALTER TABLE ONLY public.roles ALTER COLUMN role_id SET DEFAULT nextval('public.roles_role_id_seq'::regclass);


--
-- Name: rooms room_id; Type: DEFAULT; Schema: public; Owner: roomreserve_user
--

ALTER TABLE ONLY public.rooms ALTER COLUMN room_id SET DEFAULT nextval('public.rooms_room_id_seq'::regclass);


--
-- Name: users user_id; Type: DEFAULT; Schema: public; Owner: roomreserve_user
--

ALTER TABLE ONLY public.users ALTER COLUMN user_id SET DEFAULT nextval('public.users_user_id_seq'::regclass);


--
-- Name: email_verifications email_verifications_pkey; Type: CONSTRAINT; Schema: public; Owner: roomreserve_user
--

ALTER TABLE ONLY public.email_verifications
    ADD CONSTRAINT email_verifications_pkey PRIMARY KEY (verification_id);


--
-- Name: faculty_requests faculty_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: roomreserve_user
--

ALTER TABLE ONLY public.faculty_requests
    ADD CONSTRAINT faculty_requests_pkey PRIMARY KEY (request_id);


--
-- Name: notifications notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: roomreserve_user
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_pkey PRIMARY KEY (notification_id);


--
-- Name: reservations reservations_pkey; Type: CONSTRAINT; Schema: public; Owner: roomreserve_user
--

ALTER TABLE ONLY public.reservations
    ADD CONSTRAINT reservations_pkey PRIMARY KEY (reservation_id);


--
-- Name: roles roles_pkey; Type: CONSTRAINT; Schema: public; Owner: roomreserve_user
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_pkey PRIMARY KEY (role_id);


--
-- Name: roles roles_role_name_key; Type: CONSTRAINT; Schema: public; Owner: roomreserve_user
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_role_name_key UNIQUE (role_name);


--
-- Name: rooms rooms_pkey; Type: CONSTRAINT; Schema: public; Owner: roomreserve_user
--

ALTER TABLE ONLY public.rooms
    ADD CONSTRAINT rooms_pkey PRIMARY KEY (room_id);


--
-- Name: users users_email_key; Type: CONSTRAINT; Schema: public; Owner: roomreserve_user
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_key UNIQUE (email);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: roomreserve_user
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (user_id);


--
-- Name: notifications_user_created_idx; Type: INDEX; Schema: public; Owner: roomreserve_user
--

CREATE INDEX notifications_user_created_idx ON public.notifications USING btree (user_id, created_at DESC);


--
-- Name: users_school_id_unique_idx; Type: INDEX; Schema: public; Owner: roomreserve_user
--

CREATE UNIQUE INDEX users_school_id_unique_idx ON public.users USING btree (school_id) WHERE (school_id IS NOT NULL);


--
-- Name: email_verifications email_verifications_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: roomreserve_user
--

ALTER TABLE ONLY public.email_verifications
    ADD CONSTRAINT email_verifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(user_id) ON DELETE CASCADE;


--
-- Name: faculty_requests faculty_requests_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: roomreserve_user
--

ALTER TABLE ONLY public.faculty_requests
    ADD CONSTRAINT faculty_requests_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(user_id) ON DELETE CASCADE;


--
-- Name: reservations fk_reservation_approved_by; Type: FK CONSTRAINT; Schema: public; Owner: roomreserve_user
--

ALTER TABLE ONLY public.reservations
    ADD CONSTRAINT fk_reservation_approved_by FOREIGN KEY (approved_by) REFERENCES public.users(user_id);


--
-- Name: reservations fk_reservation_cancelled_by; Type: FK CONSTRAINT; Schema: public; Owner: roomreserve_user
--

ALTER TABLE ONLY public.reservations
    ADD CONSTRAINT fk_reservation_cancelled_by FOREIGN KEY (cancelled_by) REFERENCES public.users(user_id);


--
-- Name: reservations fk_reservation_room; Type: FK CONSTRAINT; Schema: public; Owner: roomreserve_user
--

ALTER TABLE ONLY public.reservations
    ADD CONSTRAINT fk_reservation_room FOREIGN KEY (room_id) REFERENCES public.rooms(room_id);


--
-- Name: reservations fk_reservation_user; Type: FK CONSTRAINT; Schema: public; Owner: roomreserve_user
--

ALTER TABLE ONLY public.reservations
    ADD CONSTRAINT fk_reservation_user FOREIGN KEY (user_id) REFERENCES public.users(user_id);


--
-- Name: users fk_users_role; Type: FK CONSTRAINT; Schema: public; Owner: roomreserve_user
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES public.roles(role_id);


--
-- Name: notifications notifications_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: roomreserve_user
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(user_id) ON DELETE CASCADE;


--
-- Name: SCHEMA public; Type: ACL; Schema: -; Owner: roomreserve_user
--

REVOKE USAGE ON SCHEMA public FROM PUBLIC;


--
-- PostgreSQL database dump complete
--

\unrestrict hCotBqf0IZiPZUfJAiafmgxxU2ORr7DwdifkCPPenUFhf03Gj78EZRUIeI9g5ee

