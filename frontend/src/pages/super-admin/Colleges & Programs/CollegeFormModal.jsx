import { useRef, useState } from "react";
import Modal from "@/components/Modal.jsx";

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
    <Modal open={open} title="" onClose={() => !saving && onCancel()}>
      <div className="sa-dash-form">
        <h3 className="sa-dash-panel-title">{initialValues ? "Edit College" : "Add College"}</h3>
        {serverError && (
          <div className="sa-dash-form-alert" role="alert">{serverError}</div>
        )}
        <form ref={formRef} onSubmit={handleSubmit} noValidate className="sa-dash-form">
          <div className="sa-dash-field">
            <label htmlFor="college-name">College name <span aria-hidden="true">*</span></label>
            <input
              id="college-name"
              name="college_name"
              type="text"
              maxLength={150}
              value={values.college_name}
              onChange={(e) => setField("college_name", e.target.value)}
              onBlur={() => handleBlur("college_name")}
              disabled={saving}
              aria-invalid={Boolean(errors.college_name)}
              aria-describedby={errors.college_name ? "college-name-error" : undefined}
            />
            {errors.college_name && <span id="college-name-error" className="sa-dash-field-error">{errors.college_name}</span>}
          </div>
          <div className="sa-dash-field">
            <label htmlFor="college-code">College code <span aria-hidden="true">*</span></label>
            <input
              id="college-code"
              name="college_code"
              type="text"
              maxLength={20}
              value={values.college_code}
              onChange={(e) => setField("college_code", e.target.value)}
              onBlur={() => handleBlur("college_code")}
              disabled={saving}
              aria-invalid={Boolean(errors.college_code)}
              aria-describedby={errors.college_code ? "college-code-error" : undefined}
            />
            {errors.college_code && <span id="college-code-error" className="sa-dash-field-error">{errors.college_code}</span>}
          </div>
          <div className="sa-dash-field">
            <label htmlFor="college-description">Description</label>
            <textarea
              id="college-description"
              name="description"
              rows={3}
              maxLength={500}
              value={values.description}
              onChange={(e) => setField("description", e.target.value)}
              onBlur={() => handleBlur("description")}
              disabled={saving}
              aria-invalid={Boolean(errors.description)}
              aria-describedby={errors.description ? "college-description-error" : undefined}
            />
            {errors.description && <span id="college-description-error" className="sa-dash-field-error">{errors.description}</span>}
          </div>
          <div className="sa-dash-form-actions">
            <button type="button" className="sa-dash-btn" onClick={onCancel} disabled={saving}>Cancel</button>
            <button type="submit" className="sa-dash-btn" disabled={saving}>
              {saving ? "Saving…" : initialValues ? "Save Changes" : "Add College"}
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
}