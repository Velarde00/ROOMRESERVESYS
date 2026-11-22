import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import AuthHero, {
  Field,
  PasswordField,
  Alert,
  Submit,
} from "./AuthHero.jsx";
import "./auth.css";
import api from "@/services/api.js";
import { getPublicColleges } from "@/services/collegeService.js";

const readSessionValue = (key) => {
  try {
    return sessionStorage.getItem(key) || "";
  } catch {
    return "";
  }
};
const readPendingRole = () => {
  const role = readSessionValue("roomreserve_pending_registration_role");
  return role === "FACULTY" ? role : "STUDENT";
};

export default function Register() {
  const [formValues, setFormValues] = useState({ email: "", schoolId: "" });
  const [accountType, setAccountType] = useState(readPendingRole);
  const [colleges, setColleges] = useState([]);
  const [selectedCollegeId, setSelectedCollegeId] = useState("");
  const [selectedDepartmentId, setSelectedDepartmentId] = useState("");
  const [collegesLoading, setCollegesLoading] = useState(true);
  const [collegesError, setCollegesError] = useState("");
  const [error, setError] = useState("");
  const [submittedCredentials, setSubmittedCredentials] = useState(null);
  const [pendingEmail, setPendingEmail] = useState(() => readSessionValue("roomreserve_pending_registration"));
  const [emailVerified, setEmailVerified] = useState(() => {
    const pending = readSessionValue("roomreserve_pending_registration");
    return Boolean(pending && readSessionValue("roomreserve_registration_verified") === pending);
  });
  const [registrationStartedAt, setRegistrationStartedAt] = useState(() =>
    Number(readSessionValue("roomreserve_registration_started")) || 0,
  );
  const [loading, setLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [resendMessage, setResendMessage] = useState("");
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    let active = true;
    const loadColleges = async () => {
      try {
        setCollegesError("");
        const list = await getPublicColleges();
        if (!active) return;
        setColleges(list);
        const firstCollege = list[0];
        setSelectedCollegeId(firstCollege ? String(firstCollege.college_id) : "");
        setSelectedDepartmentId(
          firstCollege?.departments?.[0]
            ? String(firstCollege.departments[0].department_id)
            : "",
        );
      } catch (requestError) {
        if (active) {
          setCollegesError(requestError.message || "Unable to load active colleges.");
        }
      } finally {
        if (active) setCollegesLoading(false);
      }
    };
    void loadColleges();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timeoutId = setTimeout(() => {
      setCooldown((seconds) => Math.max(0, seconds - 1));
    }, 1000);
    return () => clearTimeout(timeoutId);
  }, [cooldown]);

  useEffect(() => {
    if (!pendingEmail || !registrationStartedAt) return undefined;
    let handled = false;
    const handleVerified = (event) => {
      if (
        handled ||
        event?.type !== "EMAIL_VERIFIED" ||
        !Number.isFinite(Number(event.timestamp)) ||
        Number(event.timestamp) < registrationStartedAt ||
        (event.email && String(event.email).toLowerCase() !== pendingEmail.toLowerCase())
      ) return;

      handled = true;
      try {
        sessionStorage.setItem("roomreserve_registration_verified", pendingEmail);
      } catch (storageError) {
        console.warn("Unable to save email verification status:", storageError);
      }
      setEmailVerified(true);
    };
    const onMessage = (event) => handleVerified(event.data);
    const onStorage = (event) => {
      if (event.key !== "roomreserve_auth" || !event.newValue) return;
      try {
        handleVerified(JSON.parse(event.newValue));
      } catch (storageError) {
        console.warn("Unable to read email verification event:", storageError);
      }
    };

    let channel;
    if ("BroadcastChannel" in window) {
      channel = new BroadcastChannel("roomreserve_auth");
      channel.addEventListener("message", onMessage);
    }
    window.addEventListener("storage", onStorage);
    try {
      handleVerified(JSON.parse(localStorage.getItem("roomreserve_auth") || "null"));
    } catch (storageError) {
      console.warn("Unable to check for a recent email verification event:", storageError);
    }
    return () => {
      channel?.close();
      window.removeEventListener("storage", onStorage);
    };
  }, [pendingEmail, registrationStartedAt]);

  const currentCollege = colleges.find(
    (college) => String(college.college_id) === selectedCollegeId,
  );
  const departments = currentCollege?.departments || [];
  const on = (key) => (event) =>
    setFormValues((previous) => ({ ...previous, [key]: event.target.value }));

  const handleCollegeChange = (event) => {
    const nextCollegeId = event.target.value;
    const college = colleges.find((item) => String(item.college_id) === nextCollegeId);
    setSelectedCollegeId(nextCollegeId);
    setSelectedDepartmentId(
      college?.departments?.[0]
        ? String(college.departments[0].department_id)
        : "",
    );
  };

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    const text = (key) => String(values[key] ?? "").trim();
    if (values.password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (values.password !== values.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (!selectedCollegeId) {
      setError("Please select your college.");
      return;
    }
    if (accountType === "STUDENT" && !selectedDepartmentId) {
      setError("Please select your academic program.");
      return;
    }

    const startedAt = Date.now();
    setLoading(true);
    try {
      try {
        sessionStorage.setItem("roomreserve_registration_started", String(startedAt));
      } catch (storageError) {
        console.warn("Unable to store registration timestamp:", storageError);
      }
      const email = text("email");
      await api("/auth/register", {
        method: "POST",
        body: {
          firstName: text("firstName"),
          middleName: text("middleName"),
          lastName: text("lastName"),
          email,
          schoolId: text("schoolId"),
          password: values.password,
          role: accountType,
          college_id: Number(selectedCollegeId),
          department_id: selectedDepartmentId ? Number(selectedDepartmentId) : null,
        },
      });

      setSubmittedCredentials({ email, password: values.password });
      setPendingEmail(email);
      setEmailVerified(false);
      setRegistrationStartedAt(startedAt);
      setResendMessage("");
      setCooldown(60);
      try {
        sessionStorage.setItem("roomreserve_pending_registration", email);
        sessionStorage.setItem("roomreserve_pending_registration_role", accountType);
        sessionStorage.removeItem("roomreserve_registration_verified");
      } catch (storageError) {
        console.warn("Unable to save the pending registration email:", storageError);
      }
    } catch (requestError) {
      try {
        sessionStorage.removeItem("roomreserve_registration_started");
      } catch (storageError) {
        console.warn("Unable to clear registration timestamp:", storageError);
      }
      setError(
        requestError.data?.message ||
        requestError.data?.error ||
        (requestError.name === "TypeError"
          ? "Cannot connect to the server. Check that the backend is running and CORS is allowed."
          : requestError.message || "Registration failed. Please try again."),
      );
    } finally {
      setLoading(false);
    }
  }

  async function resendVerification() {
    if (!submittedCredentials || resendLoading || cooldown > 0) return;
    setResendLoading(true);
    setError("");
    setResendMessage("");
    try {
      const data = await api("/auth/resend-verification", {
        method: "POST",
        body: submittedCredentials,
      });
      setResendMessage(data.message || "A new verification email has been sent.");
      setCooldown(60);
    } catch (requestError) {
      setError(
        requestError.data?.message ||
        requestError.data?.error ||
        requestError.message ||
        "Unable to resend verification email.",
      );
    } finally {
      setResendLoading(false);
    }
  }

  if (pendingEmail) {
    return (
      <AuthHero
        title={emailVerified ? "Email verified" : "Check your inbox"}
        subtitle={emailVerified
          ? "Your email is verified. You can now log in."
          : "Verification email sent. Please check your inbox and click 'Verify My Email' to continue."}
        switchText="Already verified?"
        switchTo={`/login?email=${encodeURIComponent(pendingEmail)}`}
        switchLabel="Sign in"
        hideSwitch
        customFooter={emailVerified
          ? <Link to={`/login?email=${encodeURIComponent(pendingEmail)}`} className="auth-submit auth-login-button">Back to login</Link>
          : (
            <div className="auth-confirmation-footer">
              <Link to={`/login?email=${encodeURIComponent(pendingEmail)}`} className="auth-back-link">← Back to sign in</Link>
              <p className="auth-switch auth-switch-inline">Already verified? <Link to={`/login?email=${encodeURIComponent(pendingEmail)}`}>Sign in</Link></p>
            </div>
          )}
      >
        <div className="auth-confirmation-box">
          <div className="auth-confirmation-row">
            <div className="auth-success-badge" aria-hidden="true">✓</div>
            <p className="auth-confirmation-desc">
              {emailVerified
                ? "Email has been verified. You can now log in."
                : 'Verification email sent. Please check your inbox and click "Verify My Email" to continue.'}
            </p>
          </div>

          {!emailVerified && (
            <>
              <div className="auth-credentials-card">
                <span className="auth-credentials-label">Account email:</span>
                <strong>{pendingEmail}</strong>
              </div>

              <p className="auth-confirmation-note">
                {accountType === "STUDENT"
                  ? "After email verification, your account will be reviewed by your College Admin."
                  : "After email verification, your faculty account will be reviewed by your College Admin."}
              </p>

              <Alert type="error">{error}</Alert>
              <Alert type="success">{resendMessage}</Alert>

              <button
                type="button"
                className="auth-resend"
                onClick={resendVerification}
                disabled={!submittedCredentials || resendLoading || cooldown > 0}
              >
                <svg className="auth-resend-icon" viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="3" y="5" width="18" height="14" rx="2" />
                  <path d="m3 7 9 6 9-6" />
                </svg>
                {resendLoading
                  ? "Sending…"
                  : cooldown > 0
                    ? `Resend verification email (${cooldown}s)`
                    : "Resend verification email"}
              </button>
            </>
          )}
        </div>
      </AuthHero>
    );
  }

  return (
    <AuthHero
      title="Create account"
      subtitle="Register to access campus room reservations."
      switchText="Already have an account?"
      switchTo="/login"
      switchLabel="Sign in"
    >
      <form className="auth-form" onSubmit={handleSubmit}>
        <div className="account-selector" role="group" aria-labelledby="account-selector-label">
          <span className="account-selector-label" id="account-selector-label">Create account as</span>
          <div className="account-options">
            {["STUDENT", "FACULTY"].map((role) => (
              <button
                key={role}
                type="button"
                className={`account-option ${accountType === role ? "active" : ""}`}
                onClick={() => setAccountType(role)}
                aria-pressed={accountType === role}
                disabled={loading}
              >
                {role === "STUDENT" ? "Student" : "Faculty"}
              </button>
            ))}
          </div>
        </div>

        <div className="auth-row">
          <Field label="First name" id="firstName" placeholder="First name" autoComplete="given-name" required />
          <Field label="Last name" id="lastName" placeholder="Last name" autoComplete="family-name" required />
        </div>
        <Field label="Middle name (optional)" id="middleName" placeholder="Middle name" autoComplete="additional-name" />
        <Field
          label="School email"
          id="email"
          type="email"
          placeholder="name@school.edu"
          autoComplete="email"
          value={formValues.email}
          onChange={on("email")}
          required
        />
        <Field
          label="School ID"
          id="schoolId"
          placeholder="Enter your school ID"
          autoComplete="off"
          value={formValues.schoolId}
          onChange={on("schoolId")}
          required
        />

        <div className="auth-field">
          <div className="auth-label"><label htmlFor="college_id">College</label></div>
          <div className="auth-input-wrap auth-select-wrap">
            <select
              className="auth-input auth-select"
              id="college_id"
              name="college_id"
              value={selectedCollegeId}
              onChange={handleCollegeChange}
              disabled={collegesLoading || colleges.length === 0}
              required
            >
              <option value="">{collegesLoading ? "Loading colleges…" : "Select your college"}</option>
              {colleges.map((college) => (
                <option key={college.college_id} value={college.college_id}>
                  {college.college_code ? `${college.college_code} — ` : ""}{college.college_name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="auth-field">
          <div className="auth-label">
            <label htmlFor="department_id">
              Department / academic program{accountType === "FACULTY" ? " (optional)" : ""}
            </label>
          </div>
          <div className="auth-input-wrap auth-select-wrap">
            <select
              className="auth-input auth-select"
              id="department_id"
              name="department_id"
              value={selectedDepartmentId}
              onChange={(event) => setSelectedDepartmentId(event.target.value)}
              disabled={collegesLoading || (departments.length === 0 && accountType === "STUDENT")}
              required={accountType === "STUDENT"}
            >
              <option value="">
                {accountType === "FACULTY"
                  ? "No department / program "
                  : departments.length ? "Select your program" : "No programs available"}
              </option>
              {departments.map((department) => (
                <option key={department.department_id} value={department.department_id}>
                  {department.program_code ? `${department.program_code} — ` : ""}{department.department_name}
                </option>
              ))}
            </select>
          </div>
        </div>
        {!collegesLoading && colleges.length === 0 && (
          <Alert type="error">{collegesError || "No active colleges are available for registration."}</Alert>
        )}
        {collegesError && <Alert type="error">{collegesError}</Alert>}

        <div className="auth-row">
          <PasswordField label="Password" id="password" placeholder="Min. 8 characters" autoComplete="new-password" minLength={8} required />
          <PasswordField label="Confirm password" id="confirmPassword" placeholder="Repeat password" autoComplete="new-password" minLength={8} required />
        </div>

        <Alert type="error">{error}</Alert>
        <Submit loading={loading || collegesLoading}>
          {loading ? "Creating account…" : collegesLoading ? "Loading colleges…" : "Create account"}
        </Submit>
      </form>
    </AuthHero>
  );
}
