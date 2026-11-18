import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, Lock, ShieldCheck, UserCheck } from "lucide-react";
import { useAuth } from "@/context/useAuth.js";
import { apiErrorMessage } from "@/services/api.js";
import { changePassword, getProfile } from "@/services/profileService.js";
import { getNotificationPreferences, saveNotificationPreferences } from "@/services/settingsService.js";
import PageHeading from "@/components/PageHeading.jsx";
import "./account.css";

const LEAD_TIMES = [
  ["15", "15 minutes before"],
  ["30", "30 minutes before"],
  ["60", "1 hour before"],
];

function PreferenceSwitch({ checked, onChange, label }) {
  return (
    <button
      type="button"
      className={`settings-switch${checked ? " is-on" : ""}`}
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
    >
      <span />
    </button>
  );
}

function PasswordInput({ label, name, value, onChange, visible, onToggle, autoComplete }) {
  return (
    <label className="settings-field">
      <span>{label}</span>
      <span className="settings-password-control">
        <input
          required
          name={name}
          type={visible ? "text" : "password"}
          value={value}
          onChange={onChange}
          autoComplete={autoComplete}
          minLength={name === "currentPassword" ? undefined : 8}
        />
        <button type="button" onClick={onToggle} aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}>
          {visible ? "Hide" : "Show"}
        </button>
      </span>
    </label>
  );
}

export default function Settings() {
  const { user: sessionUser, logout } = useAuth();
  const navigate = useNavigate();
  const [user, setUser] = useState(sessionUser || {});
  const [profileError, setProfileError] = useState("");
  const [preferences, setPreferences] = useState(getNotificationPreferences);
  const [preferenceError, setPreferenceError] = useState("");
  const [leadMenuOpen, setLeadMenuOpen] = useState(false);
  const [passwords, setPasswords] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [shown, setShown] = useState({});
  const [passwordError, setPasswordError] = useState("");
  const [passwordNotice, setPasswordNotice] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let active = true;
    getProfile()
      .then((data) => { if (active) setUser((current) => ({ ...current, ...(data.user || data) })); })
      .catch((error) => { if (active) setProfileError(apiErrorMessage(error)); });
    return () => { active = false; };
  }, []);

  const fullName = [user.firstName || user.first_name, user.middleName || user.middle_name, user.lastName || user.last_name]
    .filter(Boolean)
    .join(" ") || "RoomReserve User";
  const role = String(user.role || user.role_name || "Student");
  const roleLabel = role.toLowerCase() === "faculty" ? "Faculty" : role.toLowerCase() === "student" ? "Student" : role;
  const initials = fullName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  const emailVerified = user.isEmailVerified ?? user.is_email_verified ?? false;
  const email = user.email || sessionUser?.email || "—";
  const college = user.collegeName || user.college_name || user.college?.college_name || "Not provided";
  const department = user.departmentName || user.department_name || user.department?.department_name || "Not provided";

  const updatePreference = (patch) => {
    const next = { ...preferences, ...patch };
    try {
      saveNotificationPreferences(next);
      setPreferences(next);
      setPreferenceError("");
    } catch {
      setPreferenceError("Unable to save preferences in this browser.");
    }
  };

  const submitPassword = async (event) => {
    event.preventDefault();
    setPasswordError("");
    setPasswordNotice("");
    if (passwords.newPassword !== passwords.confirmPassword) {
      setPasswordError("New password and confirmation do not match.");
      return;
    }
    if (passwords.newPassword === passwords.currentPassword) {
      setPasswordError("Choose a new password different from your current password.");
      return;
    }
    setSavingPassword(true);
    try {
      const result = await changePassword({
        currentPassword: passwords.currentPassword,
        newPassword: passwords.newPassword,
      });
      setPasswordNotice(result.message || "Password updated successfully.");
      setPasswords({ currentPassword: "", newPassword: "", confirmPassword: "" });
    } catch (error) {
      setPasswordError(apiErrorMessage(error));
    } finally {
      setSavingPassword(false);
    }
  };

  const signOut = async () => {
    setSigningOut(true);
    try {
      await logout();
    } finally {
      navigate("/login", { replace: true });
    }
  };

  return (
    <main className="portal-page settings-page">
      <header className="portal-header">
        <div>
          <p className="portal-eyebrow">Account &amp; Preferences</p>
          <PageHeading className="portal-title" icon="settings">Settings</PageHeading>
          <p className="portal-muted settings-subtitle">Manage your account settings and preferences.</p>
        </div>
      </header>

      {profileError && <p className="portal-alert" role="alert">{profileError}</p>}

      <div className="settings-grid">
        <section className="portal-card settings-card settings-profile-card">
          <h2 className="settings-profile-title heading-with-icon"><UserCheck className="lucide-icon" />Profile &amp; institutional details</h2>
          <div className="settings-profile-summary">
            <span className="settings-avatar" aria-hidden="true">{initials}</span>
            <div>
              <strong>{fullName}</strong>
              <small>{email}</small>
              <div className="settings-profile-badges">
                <span className={`portal-status ${emailVerified ? "status-approved" : "status-pending"}`}>{emailVerified ? "Verified" : "Not verified"}</span>
                <span className="settings-role">{roleLabel}</span>
              </div>
            </div>
          </div>
          <dl className="settings-profile-details">
            <div><dt>Name</dt><dd>{fullName}</dd></div>
            <div><dt>Email</dt><dd>{email}</dd></div>
            <div><dt>Status</dt><dd><span className={`portal-status ${emailVerified ? "status-approved" : "status-pending"}`}>{emailVerified ? "Verified" : "Not verified"}</span></dd></div>
            <div><dt>Role</dt><dd><span className="settings-role">{roleLabel}</span></dd></div>
            <div><dt>School ID</dt><dd>{user.schoolId || user.school_id || "Not provided"}</dd></div>
            <div><dt>College</dt><dd>{college}</dd></div>
            <div><dt>Department</dt><dd>{department}</dd></div>
          </dl>
        </section>

        <section className="portal-card settings-card">
          <div className="portal-card-heading">
            <div><h2 className="heading-with-icon"><Lock className="lucide-icon" />Update password</h2><p className="portal-muted">Keep your account secure. Use a strong password.</p></div>
          </div>
          <form className="settings-password-form" onSubmit={(event) => void submitPassword(event)}>
            <PasswordInput
              label="Current Password"
              name="currentPassword"
              value={passwords.currentPassword}
              onChange={(event) => setPasswords((current) => ({ ...current, currentPassword: event.target.value }))}
              visible={Boolean(shown.currentPassword)}
              onToggle={() => setShown((current) => ({ ...current, currentPassword: !current.currentPassword }))}
              autoComplete="current-password"
            />
            <PasswordInput
              label="New Password"
              name="newPassword"
              value={passwords.newPassword}
              onChange={(event) => setPasswords((current) => ({ ...current, newPassword: event.target.value }))}
              visible={Boolean(shown.newPassword)}
              onToggle={() => setShown((current) => ({ ...current, newPassword: !current.newPassword }))}
              autoComplete="new-password"
            />
            <PasswordInput
              label="Confirm New Password"
              name="confirmPassword"
              value={passwords.confirmPassword}
              onChange={(event) => setPasswords((current) => ({ ...current, confirmPassword: event.target.value }))}
              visible={Boolean(shown.confirmPassword)}
              onToggle={() => setShown((current) => ({ ...current, confirmPassword: !current.confirmPassword }))}
              autoComplete="new-password"
            />
            {passwordError && <p className="portal-alert" role="alert">{passwordError}</p>}
            {passwordNotice && <p className="portal-success" role="status">{passwordNotice}</p>}
            <button type="submit" className="portal-button settings-update-button" disabled={savingPassword}>
              {savingPassword ? "Updating…" : "Update Password"}
            </button>
          </form>
        </section>

        <section className="portal-card settings-card">
          <div className="portal-card-heading">
            <div><h2 className="heading-with-icon"><Bell className="lucide-icon" />Notification preferences</h2><p className="portal-muted">Stay updated with your reservations and account activity.</p></div>
          </div>
          <div className="settings-preference">
            <span><strong>Reservation status updates</strong><small>Approval, rejection, or cancellation updates</small></span>
            <PreferenceSwitch label="Reservation status updates" checked={preferences.reservationUpdates} onChange={() => updatePreference({ reservationUpdates: !preferences.reservationUpdates })} />
          </div>
          <div className="settings-preference">
            <span><strong>Upcoming booking email reminders</strong><small>Receive a reminder before your booking</small></span>
            <PreferenceSwitch label="Upcoming booking email reminders" checked={preferences.emailReminders} onChange={() => updatePreference({ emailReminders: !preferences.emailReminders })} />
          </div>
          <div className="settings-lead-time">
            <span>Reminder lead time</span>
            <div className="settings-custom-select">
              <button type="button" className="settings-select-trigger" aria-expanded={leadMenuOpen} onClick={() => setLeadMenuOpen((open) => !open)}>
                {LEAD_TIMES.find(([value]) => value === String(preferences.reminderLeadTime))?.[1] || "30 minutes before"}
                <span aria-hidden="true">⌄</span>
              </button>
              {leadMenuOpen && (
                <div className="settings-select-menu" role="listbox" aria-label="Reminder lead time">
                  {LEAD_TIMES.map(([value, label]) => (
                    <button
                      type="button"
                      role="option"
                      aria-selected={String(preferences.reminderLeadTime) === value}
                      key={value}
                      onClick={() => { updatePreference({ reminderLeadTime: value }); setLeadMenuOpen(false); }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="settings-preference">
            <span><strong>Semester COR renewal alerts</strong><small>Get a reminder when a new semester begins</small></span>
            <PreferenceSwitch label="Semester COR renewal alerts" checked={preferences.semesterAlerts} onChange={() => updatePreference({ semesterAlerts: !preferences.semesterAlerts })} />
          </div>
          {preferenceError && <p className="portal-alert" role="alert">{preferenceError}</p>}
          <p className="settings-footnote">These preferences are saved locally in this browser.</p>
        </section>

        <section className="portal-card settings-card settings-session-card">
          <div className="portal-card-heading">
            <div><h2 className="heading-with-icon"><ShieldCheck className="lucide-icon" />Session &amp; account actions</h2></div>
            <span className="portal-status status-approved"><span className="status-dot" />Active</span>
          </div>
          <p className="settings-session-notice">You are signed in to RoomReserve in this browser as {roleLabel.toLowerCase()}.</p>
          <button type="button" className="portal-button portal-button-danger" disabled={signingOut} onClick={() => void signOut()}>
            {signingOut ? "Signing out…" : "Sign out"}
          </button>
        </section>
      </div>
    </main>
  );
}
