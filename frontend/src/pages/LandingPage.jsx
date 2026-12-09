import { Link, Navigate } from "react-router-dom";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Info,
  KeyRound,
  PlayCircle,
  QrCode,
  Search,
  ShieldCheck,
  Users,
  Zap,
} from "lucide-react";
import { useAuth } from "@/context/useAuth.js";
import "./LandingPage.css";

const homeFor = (role) => {
  if (role === "admin") return "/AdminDash";
  if (role === "faculty") return "/faculty-dashboard";
  if (role === "super_admin") return "/super-admin";
  return "/userRoom";
};

const whyItems = [
  {
    title: "Easy Booking",
    body: "Reserve rooms in a few clicks with live schedule visibility and clear status.",
    icon: Zap,
  },
  {
    title: "Trusted System",
    body: "Semester-verified access and conflict-free approvals keep every request accountable.",
    icon: ShieldCheck,
  },
  {
    title: "For Everyone",
    body: "Dedicated workflows for students, faculty, and campus staff across colleges.",
    icon: Users,
  },
];

const steps = [
  {
    id: "01",
    title: "Verify Account & COR",
    body: "Register with your university email and upload your current semester COR or faculty credentials for college admin review.",
  },
  {
    id: "02",
    title: "Request an Eligible Room",
    body: "Filter rooms across your college and shared campus venues by date, time, capacity, and equipment.",
  },
  {
    id: "03",
    title: "Check In via QR",
    body: "Receive approval notifications and scan the room or key desk QR code at check-in and check-out.",
  },
];

const rulesItems = [
  {
    title: "Semester-verified access",
    body: "Students upload a current-semester COR and faculty submit credentials before booking. College admins review verification requests.",
  },
  {
    title: "Campus operating hours",
    body: "Room bookings are scheduled within official campus operating hours from 7:00 AM – 10:00 PM across eligible weekdays and weekends.",
  },
  {
    title: "Conflict-free approval rules",
    body: "Pending requests can be submitted, but only approved reservations and scheduled blackouts lock a time slot to prevent double-booking.",
  },
  {
    title: "Scoped by role and college",
    body: "Students, faculty, college admins, and super admins see actions and records appropriate to their role and college scope.",
  },
];

function BrandMark({ className = "" }) {
  return (
    <span className={`lp-brand-mark ${className}`.trim()} aria-hidden="true">
      <span className="lp-brand-logo">R</span>
      <span className="lp-brand-name">RoomReserve</span>
    </span>
  );
}

export default function LandingPage() {
  const { isAuthenticated, role, loading } = useAuth();

  if (loading) {
    return <div className="lp lp-loading" aria-busy="true" aria-label="Loading" />;
  }

  if (isAuthenticated) {
    return <Navigate to={homeFor(role)} replace />;
  }

  return (
    <div className="lp">
      <a className="lp-skip" href="#main">Skip to content</a>

      <header className="lp-nav">
        <div className="lp-container lp-nav-inner">
          <Link className="lp-brand" to="/" aria-label="RoomReserve home">
            <BrandMark />
          </Link>

          <nav className="lp-nav-links" aria-label="Primary">
            <a href="#how-it-works">How It Works</a>
            <a href="#features">Features</a>
            <a href="#access-rules">Access &amp; Rules</a>
          </nav>

          <div className="lp-nav-actions">
            <Link className="lp-btn lp-btn-ghost" to="/login">
              <span>Log in</span>
            </Link>
            <Link className="lp-btn lp-btn-primary" to="/register">
              <span>Request Access</span>
            </Link>
          </div>
        </div>
      </header>

      <main id="main">
        <section className="lp-hero" id="home">
          <div className="lp-hero-bg" aria-hidden="true">
            <img src="/images/landing-campus-bg.png" alt="" className="lp-hero-bg-img" />
            <div className="lp-hero-bg-wash" />
          </div>

          <div className="lp-container lp-hero-grid">
            <div className="lp-hero-copy">
              <p className="lp-badge">
                <span className="lp-badge-dot" aria-hidden="true" />
                <span>Campus Room Scheduling System</span>
              </p>

              <h1 className="lp-hero-title">
                Reserve campus
                <br />
                rooms <span className="lp-hero-italic">with ease</span>
              </h1>

              <p className="lp-hero-lead">
                A smarter, faster, and more organized way to book rooms for classes, meetings,
                and campus activities.
              </p>

              <div className="lp-hero-actions">
                <Link className="lp-btn lp-btn-primary lp-btn-lg" to="/register">
                  <span>Find Rooms</span>
                  <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
                </Link>
                <a className="lp-btn lp-btn-outline lp-btn-lg" href="#how-it-works">
                  <span>See How It Works</span>
                  <PlayCircle size={17} strokeWidth={1.85} aria-hidden="true" />
                </a>
              </div>

              <p className="lp-hero-note">
                <ShieldCheck size={15} strokeWidth={1.9} aria-hidden="true" />
                <span>Verified access for students, faculty, and campus staff.</span>
              </p>
            </div>

            <div className="lp-showcase" aria-label="Room reservation flow preview">
              {/* Card 1 (Left — Campus Room Availability) */}
              <article className="lp-showcase-card lp-showcase-card--left" tabIndex={0}>
                <div className="lp-card-top">
                  <div className="lp-card-thumb lp-card-visual lp-card-visual--availability" aria-hidden="true">
                    <span className="lp-card-visual-icon">
                      <Search size={22} strokeWidth={1.9} />
                    </span>
                    <div>
                      <strong>Live availability</strong>
                      <span>Updated just now</span>
                    </div>
                    <span className="lp-card-visual-status">Open</span>
                  </div>
                  <p className="lp-card-tag">
                    <Search size={13} strokeWidth={2.2} aria-hidden="true" />
                    <span>Campus Room Availability</span>
                  </p>
                  <h2 className="lp-card-title">Science Building &middot; Room 304</h2>
                  <p className="lp-card-meta-line">Lecture Room &middot; Projector &amp; AC</p>
                  <div className="lp-card-chips">
                    <span className="lp-chip">
                      <Users size={12} strokeWidth={2} aria-hidden="true" />
                      <span>Capacity: 40</span>
                    </span>
                    <span className="lp-chip lp-chip-avail">
                      <Clock size={12} strokeWidth={2} aria-hidden="true" />
                      <span>Available Today &middot; 9:00 AM &ndash; 11:30 AM</span>
                    </span>
                  </div>
                </div>
                <Link className="lp-card-footer-link" to="/register">
                  <span>Explore Rooms</span>
                  <ArrowRight size={14} strokeWidth={2} aria-hidden="true" />
                </Link>
              </article>

              {/* Card 2 (Center / Front — Active Booking & Approval Flow) */}
              <article className="lp-showcase-card lp-showcase-card--featured" tabIndex={0}>
                <div className="lp-flow-header">
                  <p className="lp-flow-tag">
                    <Calendar size={14} strokeWidth={2} aria-hidden="true" />
                    <span>Booking &amp; Approval Flow</span>
                  </p>
                  <span className="lp-live-pill">
                    <span className="lp-live-dot" aria-hidden="true" />
                    Approved
                  </span>
                </div>

                <h2 className="lp-flow-title">Room Reservation Lifecycle</h2>

                <ol className="lp-lifecycle-list" aria-label="Reservation lifecycle steps">
                  <li className="lp-lifecycle-step is-done">
                    <span className="lp-step-num-badge">1</span>
                    <span>Semester COR Verified</span>
                    <CheckCircle2 size={14} strokeWidth={2.2} className="lp-step-check" aria-hidden="true" />
                  </li>
                  <li className="lp-lifecycle-step is-done">
                    <span className="lp-step-num-badge">2</span>
                    <span>College Admin Approved</span>
                    <CheckCircle2 size={14} strokeWidth={2.2} className="lp-step-check" aria-hidden="true" />
                  </li>
                  <li className="lp-lifecycle-step is-current">
                    <span className="lp-step-num-badge">3</span>
                    <span>QR Check-In Ready</span>
                  </li>
                </ol>

                <div className="lp-key-release">
                  <KeyRound size={14} strokeWidth={2} aria-hidden="true" />
                  <span>Key Desk &middot; Ready 30 mins prior</span>
                </div>

                <Link className="lp-btn lp-btn-primary lp-flow-cta" to="/register">
                  <Calendar size={14} strokeWidth={2} aria-hidden="true" />
                  <span>Request a Reservation</span>
                  <ArrowRight size={14} strokeWidth={2} aria-hidden="true" />
                </Link>
              </article>

              {/* Card 3 (Right — On-Site QR Check-In & Key Handoff) */}
              <article className="lp-showcase-card lp-showcase-card--right" tabIndex={0}>
                <div className="lp-card-top">
                  <div className="lp-card-thumb lp-card-visual lp-card-visual--checkin" aria-hidden="true">
                    <span className="lp-card-qr-mark">
                      <QrCode size={38} strokeWidth={1.6} />
                    </span>
                    <div>
                      <strong>Secure check-in</strong>
                      <span>Key access ready</span>
                    </div>
                    <span className="lp-card-visual-status">Ready</span>
                  </div>
                  <div className="lp-card-tag-row">
                    <p className="lp-card-tag">
                      <QrCode size={13} strokeWidth={2.2} aria-hidden="true" />
                      <span>On-Site QR Check-In</span>
                    </p>
                    <span className="lp-avail-pill">Key Released</span>
                  </div>
                  <h2 className="lp-card-title">Checked In &middot; Room 304</h2>
                  <div className="lp-session-log">
                    <div className="lp-session-row">
                      <span className="lp-session-label">Check-in</span>
                      <span className="lp-session-val">8:54 AM</span>
                    </div>
                    <div className="lp-session-row">
                      <span className="lp-session-label">Window</span>
                      <span className="lp-session-val">9:00 AM &ndash; 11:30 AM</span>
                    </div>
                  </div>
                </div>
                <Link className="lp-card-footer-link" to="/login">
                  <span>Scan Check-Out QR</span>
                  <QrCode size={14} strokeWidth={2} aria-hidden="true" />
                </Link>
              </article>
            </div>
          </div>

          <div className="lp-hero-curve" aria-hidden="true">
            <svg viewBox="0 0 1440 72" preserveAspectRatio="none">
              <path d="M0,10 Q720,82 1440,10 L1440,72 L0,72 Z" fill="var(--lp-sand)" />
            </svg>
          </div>
        </section>

        <section className="lp-section lp-section-sand" id="how-it-works" aria-labelledby="how-heading">
          <div className="lp-container">
            <div className="lp-section-head">
              <p className="lp-section-kicker">Simple process</p>
              <h2 id="how-heading" className="lp-section-title">How It Works</h2>
              <p className="lp-section-lead">
                From semester verification to on-site QR check-in, every reservation follows a clear,
                transparent three-step workflow.
              </p>
            </div>
            <div className="lp-steps">
              {steps.map((step) => (
                <article className="lp-step" key={step.id}>
                  <p className="lp-step-num" aria-hidden="true">{step.id}</p>
                  <h3 className="lp-step-title">{step.title}</h3>
                  <p className="lp-step-body">{step.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-section lp-section-cream" id="features" aria-labelledby="why-heading">
          <div className="lp-container">
            <div className="lp-why-header">
              <span className="lp-why-line" aria-hidden="true" />
              <div className="lp-why-heading-wrap">
                <p className="lp-section-kicker lp-section-kicker--center">Why RoomReserve</p>
                <h2 id="why-heading" className="lp-why-title">
                  Built for campus coordination
                </h2>
              </div>
              <span className="lp-why-line" aria-hidden="true" />
            </div>

            <div className="lp-why-grid">
              {whyItems.map((item) => {
                const Icon = item.icon;
                return (
                  <article className="lp-why-card" key={item.title}>
                    <div className="lp-why-icon" aria-hidden="true">
                      <Icon size={22} strokeWidth={1.9} />
                    </div>
                    <div className="lp-why-copy">
                      <h3 className="lp-why-card-title">{item.title}</h3>
                      <p className="lp-why-card-body">{item.body}</p>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <section className="lp-section lp-section-sand lp-section-rules" id="access-rules" aria-labelledby="rules-heading">
          <div className="lp-container">
            <div className="lp-rules-card">
              <div className="lp-rules-head">
                <p className="lp-section-kicker">Access &amp; governance</p>
                <h2 id="rules-heading" className="lp-section-title">Access &amp; Campus Rules</h2>
                <p className="lp-section-lead">
                  RoomReserve keeps booking simple for eligible users while enforcing the checks
                  that protect campus spaces.
                </p>
              </div>
              <div className="lp-rules-grid">
                {rulesItems.map((rule) => (
                  <div className="lp-rule" key={rule.title}>
                    <h3 className="lp-rule-title">{rule.title}</h3>
                    <p className="lp-rule-body">{rule.body}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-container lp-footer-grid">
          <div className="lp-footer-brand-col">
            <Link className="lp-footer-brand-link" to="/" aria-label="RoomReserve home">
              <BrandMark className="lp-brand-mark--footer" />
            </Link>
            <p className="lp-footer-tagline">
              A campus room reservation system for verified students, faculty, and administrators.
            </p>
            <p className="lp-footer-copy">&copy; {new Date().getFullYear()} RoomReserve. All rights reserved.</p>
          </div>

          <div className="lp-footer-col">
            <p className="lp-footer-heading">Navigate</p>
            <nav className="lp-footer-links" aria-label="Footer navigation">
              <a href="#how-it-works">How It Works</a>
              <a href="#features">Features</a>
              <a href="#access-rules">Access &amp; Rules</a>
            </nav>
          </div>

          <div className="lp-footer-col">
            <p className="lp-footer-heading">Account</p>
            <nav className="lp-footer-links" aria-label="Account links">
              <Link to="/login">Log in</Link>
              <Link to="/register">Request Access</Link>
            </nav>
          </div>

          <div className="lp-footer-col">
            <p className="lp-footer-heading">Campus Hours</p>
            <ul className="lp-footer-meta">
              <li><span className="lp-footer-meta-label">Monday – Sunday</span><span>7:00 AM – 10:00 PM</span></li>
              <li><span className="lp-footer-meta-label">Scheduling</span><span>Semester-verified bookings</span></li>
            </ul>
          </div>
        </div>
        <div className="lp-container lp-footer-bottom">
          <p className="lp-footer-bottom-note">Built for organized, conflict-free campus room reservations.</p>
          <p className="lp-footer-demo-note" role="note">
            <Info size={14} strokeWidth={2} aria-hidden="true" />
            <span>This is a demo system for academic use.</span>
          </p>
        </div>
      </footer>
    </div>
  );
}
