import { useState } from "react";
import AuthHero, { Field, PasswordField, Alert, Submit } from "./AuthHero.jsx";
import "./auth.css";

const API_URL = "http://192.168.1.29:5000/api/auth/register";

// Role is detected from the email domain first, then the ID pattern.
// Adjust these rules to match your school's real formats.
const detectRole = (email, id) => {
  const domain = email.split("@")[1]?.toLowerCase() || "";
  if (/^(faculty|staff|teacher)\./.test(domain)) return "FACULTY";
  if (/^students?\./.test(domain)) return "STUDENT";
  if (/^\d{4}-\d{4,6}$/.test(id)) return "STUDENT"; // e.g. 2023-00123
  if (/^(F|FAC|EMP)-?\d{3,}$/i.test(id)) return "FACULTY"; // e.g. FAC-0456
  return null;
};

export default function Register() {
  const [f, setF] = useState({ email: "", schoolId: "" });
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  const on = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const role = detectRole(f.email.trim(), f.schoolId.trim());

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSuccess("");
    const form = e.currentTarget;
    const v = Object.fromEntries(new FormData(form));
    const t = (k) => String(v[k] ?? "").trim();

    if (!role) return setError("We couldn't tell if you're a student or faculty. Check your school email and ID.");
    if (v.password.length < 8) return setError("Password must be at least 8 characters long.");
    if (v.password !== v.confirmPassword) return setError("Passwords do not match.");

    setLoading(true);
    try {
      const res = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ firstName: t("firstName"), middleName: t("middleName"), lastName: t("lastName"), email: t("email"), schoolId: t("schoolId"), password: v.password, role }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || `Registration failed (HTTP ${res.status}).`);

      setSuccess(data.message || "Registration successful! Please check your email for verification.");
      form.reset();
      setF({ email: "", schoolId: "" });
    } catch (err) {
      setError(err.name === "TypeError" ? "Cannot connect to the server. Check that the backend is running and CORS is allowed." : err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthHero title="Create account" subtitle="Register to access campus room reservations." switchText="Already have an account?" switchTo="/login" switchLabel="Sign in">
      <form className="auth-form" onSubmit={handleSubmit}>
        <div className="auth-row">
          <Field label="First name" id="firstName" placeholder="First name" autoComplete="given-name" required />
          <Field label="Last name" id="lastName" placeholder="Last name" autoComplete="family-name" required />
        </div>
        <Field label="Middle name (optional)" id="middleName" placeholder="Middle name" autoComplete="additional-name" />
        <Field label="School email" id="email" type="email" placeholder="name@school.edu" autoComplete="email" value={f.email} onChange={on("email")} required />
        <Field
          label="School / User ID" id="schoolId" placeholder="e.g. 2023-00123" autoComplete="off" value={f.schoolId} onChange={on("schoolId")} required
          aside={role ? <span key={role} className={`auth-tag ${role.toLowerCase()}`}>{role === "STUDENT" ? "Student" : "Faculty"}</span> : <span className="auth-hint"></span>}
        />
        <div className="auth-row">
          <PasswordField label="Password" id="password" placeholder="Min. 8 characters" autoComplete="new-password" minLength={8} required />
          <PasswordField label="Confirm password" id="confirmPassword" placeholder="Repeat password" autoComplete="new-password" minLength={8} required />
        </div>

        <Alert type="error">{error}</Alert>
        <Alert type="success">{success}</Alert>
        <Submit loading={loading}>{loading ? "Creating account…" : "Create account"}</Submit>
      </form>
    </AuthHero>
  );
}
