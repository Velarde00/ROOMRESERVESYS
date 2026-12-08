import { useRef, useState } from "react";
import Modal from "@/components/Modal.jsx";
import "./CollegeFormModal.css";

const COLLEGE_CODE_PATTERN = /^[A-Z0-9-]+$/;

function validateField(name, value) {
  if (name === "college_name") {
    if (!value.trim()) return "College name is required.";
    if (value.length > 150) return "College name must be 150 characters or fewer.";
    return "";
  }
  if (name === "college_code") {
    const trimmed = value.trim();
    if (!trimmed) return "College code is required.";
    if (trimmed.length > 20) return "College code must be 20 characters or fewer.";
    if (!COLLEGE_CODE_PATTERN.test(trimmed)) return "Use only letters, numbers, and hyphens.";
    return "";
  }
  if (name === "description") {
    if (value.length > 500) return "Description must be 500 characters or fewer.";
    return "";
  }
  return "";
}

export default function CollegeFormModal({ open, initialValues, saving, serverError, onSubmit, onCancel }) {
  const [values, setValues] = useState(() => ({
    college_name: initialValues?.college_name ?? "",
    college_code: initialValues?.college_code ?? "",
    description: initialValues?.description ?? "",
  }));
  const [errors, setErrors] = useState({});
  const formRef = useRef(null);

  const isEditing = Boolean(initialValues);

  const setField = (name, value) => {
    setValues((prev) => {
      const next = { ...prev, [name]: value };
      if (name === "college_code" && value !== value.toUpperCase()) {
        next.college_code = value.toUpperCase();
      }
      return next;
    });
  };

  const handleBlur = (name) => {
    setErrors((prev) => ({ ...prev, [name]: validateField(name, values[name]) }));
  };

  const focusFirstInvalid = (errs) => {
    const order = ["college_name", "college_code", "description"];
    const firstInvalid = order.find((name) => errs[name]);
    if (firstInvalid) {
      formRef.current?.querySelector(`[name="${firstInvalid}"]`)?.focus();
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const nextErrors = {
      college_name: validateField("college_name", values.college_name),
      college_code: validateField("college_code", values.college_code),
      description: validateField("description", values.description),
    };
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) {
      focusFirstInvalid(nextErrors);
      return;
    }
    onSubmit({
      college_name: values.college_name.trim(),
      college_code: values.college_code.trim(),
      description: values.description.trim(),
    });
  };

  return (
    <Modal
      open={open}
      title={isEditing ? "Edit College" : "Add College"}
      className="college-form-modal"
      onClose={() => !saving && onCancel()}
    >
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        noValidate
        className="cfm-form"
        aria-busy={saving}
      >
        <p className="cfm-intro">
          {isEditing
            ? "Update this college's details. Changes apply across its programs."
            : "Add a college to group its programs under one academic unit."}
        </p>

        {serverError && (
          <div className="cfm-alert" role="alert">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
              <path d="M12 9v4M12 17h.01" />
            </svg>
            <span>{serverError}</span>
          </div>
        )}

        <div className="cfm-fields">
          <div className="cfm-field">
            <label className="cfm-label" htmlFor="college-name">
              College name <span className="cfm-req" aria-hidden="true">*</span>
            </label>
            <input
              id="college-name"
              className="cfm-input"
              name="college_name"
              type="text"
              maxLength={150}
              placeholder="e.g. College of Computer Studies"
              value={values.college_name}
              onChange={(e) => setField("college_name", e.target.value)}
              onBlur={() => handleBlur("college_name")}
              disabled={saving}
              required
              aria-required="true"
              aria-invalid={Boolean(errors.college_name)}
              aria-describedby={errors.college_name ? "college-name-error" : undefined}
            />
            {errors.college_name && (
              <span id="college-name-error" className="cfm-error" role="alert">{errors.college_name}</span>
            )}
          </div>

          <div className="cfm-field">
            <label className="cfm-label" htmlFor="college-code">
              College code <span className="cfm-req" aria-hidden="true">*</span>
            </label>
            <input
              id="college-code"
              className="cfm-input cfm-input--code"
              name="college_code"
              type="text"
              maxLength={20}
              placeholder="e.g. CCS"
              value={values.college_code}
              onChange={(e) => setField("college_code", e.target.value)}
              onBlur={() => handleBlur("college_code")}
              disabled={saving}
              required
              aria-required="true"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={Boolean(errors.college_code)}
              aria-describedby={errors.college_code ? "college-code-error" : "college-code-hint"}
            />
            {errors.college_code ? (
              <span id="college-code-error" className="cfm-error" role="alert">{errors.college_code}</span>
            ) : (
              <span id="college-code-hint" className="cfm-hint">Letters, numbers, and hyphens only.</span>
            )}
          </div>

          <div className="cfm-field">
            <div className="cfm-label-row">
              <label className="cfm-label" htmlFor="college-description">Description</label>
              <span className="cfm-count" aria-hidden="true">{values.description.length}/500</span>
            </div>
            <textarea
              id="college-description"
              className="cfm-textarea"
              name="description"
              rows={3}
              maxLength={500}
              placeholder="What this college covers, in a sentence or two."
              value={values.description}
              onChange={(e) => setField("description", e.target.value)}
              onBlur={() => handleBlur("description")}
              disabled={saving}
              aria-invalid={Boolean(errors.description)}
              aria-describedby={errors.description ? "college-description-error" : undefined}
            />
            {errors.description && (
              <span id="college-description-error" className="cfm-error" role="alert">{errors.description}</span>
            )}
          </div>
        </div>

        <div className="cfm-actions">
          <button type="button" className="cfm-btn cfm-btn--ghost" onClick={onCancel} disabled={saving}>
            Cancel
          </button>
          <button type="submit" className="cfm-btn cfm-btn--primary" disabled={saving}>
            {saving && <span className="cfm-spinner" aria-hidden="true" />}
            {saving ? "Saving…" : isEditing ? "Save Changes" : "Add College"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
