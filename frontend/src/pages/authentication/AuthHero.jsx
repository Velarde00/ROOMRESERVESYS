import { useState } from "react";
import { Link } from "react-router-dom";

const P = {
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
  id: <><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="11" r="2" /><path d="M6 16c.5-1.5 5.5-1.5 6 0M15 10h3M15 14h3" /></>,
  lock: <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 11h18" /></>,
  check: <><rect x="3" y="3" width="18" height="18" rx="5" /><path d="m8 12 3 3 5-6" /></>,
  send: <path d="M22 2 11 13M22 2l-7 20-4-9-9-4z" />,
  bank: <path d="M3 21h18M5 21V10M9 21V10M15 21V10M19 21V10M2 10l10-7 10 7z" />,
  eye: <><path d="M2 12s4-7.5 10-7.5S22 12 22 12s-4 7.5-10 7.5S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>,
  eyeoff: <><path d="M17.9 17.9A10.4 10.4 0 0 1 12 19.5C6 19.5 2 12 2 12a18 18 0 0 1 4.1-5M9.9 4.6A9.7 9.7 0 0 1 12 4.5c6 0 10 7.5 10 7.5a18 18 0 0 1-2.2 3M3 3l18 18" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></>,
};
const Icon = ({ n }) => <svg className="auth-ico" viewBox="0 0 24 24" aria-hidden="true">{P[n]}</svg>;

const STEPS = [
  ["search", "Find a room"],
  ["calendar", "Pick date & time"],
  ["check", "Check availability"],
  ["send", "Submit for approval"],
];

// Shared pieces for Login & Register
export const Field = ({ label, id, aside, end, ...rest }) => (
  <div className="auth-field">
    <div className="auth-label"><label htmlFor={id}>{label}</label>{aside}</div>
    <div className="auth-input-wrap">
      <input className="auth-input" id={id} name={id} {...rest} />
      {end}
    </div>
  </div>
);

// Password input with a show / hide button
export const PasswordField = (props) => {
  const [show, setShow] = useState(false);
  return (
    <Field {...props} type={show ? "text" : "password"} end={
      <button type="button" className="auth-eye" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}>
        <Icon n={show ? "eyeoff" : "eye"} />
      </button>
    } />
  );
};

export const Alert = ({ type, children }) =>
  children && <p className={`auth-alert auth-alert-${type}`} role={type === "error" ? "alert" : "status"}>{children}</p>;

export const Submit = ({ loading, children }) => (
  <button className="auth-submit" type="submit" disabled={loading} aria-busy={loading}>
    <span>{children}</span><span className="auth-arrow">→</span>
  </button>
);

export default function AuthHero({ title, subtitle, switchText, switchTo, switchLabel, children, hideSwitch = false, customFooter = null }) {
  return (
    <main className="auth-page">
      <div className="auth-shell">
        <section className="auth-hero">
          <div className="auth-brand"><span className="auth-badge">R</span>RoomReserve</div>
          <h1>Every room, every hour, <span>no double bookings.</span></h1>
          <p className="auth-lead">Book, manage, and reserve campus rooms — all in one place.</p>
          <ol className="auth-steps">
            {STEPS.map(([icon, t], i) => (
              <li key={t} style={{ "--i": i }}>
                <span className="auth-step-ico"><Icon n={icon} /></span>
                <span>{t}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="auth-main">
          <header>
            <h2>{title}</h2>
            <p>{subtitle}</p>
          </header>
          {children}
          {customFooter ?? (!hideSwitch && <p className="auth-switch">{switchText} <Link to={switchTo}>{switchLabel}</Link></p>)}
        </section>
      </div>
    </main>
  );
}
