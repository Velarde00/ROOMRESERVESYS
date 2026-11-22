import { useRef, useState } from "react";
import Modal from "@/components/Modal.jsx";

const PROGRAM_CODE_PATTERN = /^[A-Z0-9-]+$/;

function validateField(name, value) {
  if (name === "department_name") {
    if (!value.trim()) return "Program name is required.";
    if (value.length > 150) return "Program name must be 150 characters or fewer.";
    return "";
  }
  if (name === "program_code") {
    const trimmed = value.trim();
    if (!trimmed) return "Program code is required.";
    if (trimmed.length > 20) return "Program code must be 20 characters or fewer.";
    if (!PROGRAM_CODE_PATTERN.test(trimmed)) return "Use only letters, numbers, and hyphens.";
    return "";
  }
  return "";
}

export default function ProgramFormModal({ open, initialValues, saving, serverError, onSubmit, onCancel }) {
  const [values, setValues] = useState(() => ({
    department_name: initialValues?.department_name ?? "",
    program_code: initialValues?.program_code ?? "",
  }));
  const [errors, setErrors] = useState({});
  const formRef = useRef(null);

  const setField = (name, value) => {
    setValues((prev) => {
      const next = { ...prev, [name]: value };
      if (name === "program_code" && value !== value.toUpperCase()) {
        next.program_code = value.toUpperCase();
      }
      return next;
    });
  };

  const handleBlur = (name) => {
    setErrors((prev) => ({ ...prev, [name]: validateField(name, values[name]) }));
  };

  const focusFirstInvalid = (errs) => {
    const order = ["department_name", "program_code"];
    const firstInvalid = order.find((name) => errs[name]);
    if (firstInvalid) {
      formRef.current?.querySelector(`[name="${firstInvalid}"]`)?.focus();
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const nextErrors = {
      department_name: validateField("department_name", values.department_name),
      program_code: validateField("program_code", values.program_code),
    };
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) {
      focusFirstInvalid(nextErrors);
      return;
    }
    onSubmit({
      department_name: values.department_name.trim(),
      program_code: values.program_code.trim(),
    });
  };

  return (
    <Modal open={open} title="" onClose={() => !saving && onCancel()}>
      <div className="sa-dash-form">
        <h3 className="sa-dash-panel-title">{initialValues ? "Edit Program" : "Add Program"}</h3>
        {serverError && (
          <div className="sa-dash-form-alert" role="alert">{serverError}</div>
        )}
        <form ref={formRef} onSubmit={handleSubmit} noValidate className="sa-dash-form">
          <div className="sa-dash-field">
            <label htmlFor="program-name">Program name <span aria-hidden="true">*</span></label>
            <input
              id="program-name"
              name="department_name"
              type="text"
              maxLength={150}
              value={values.department_name}
              onChange={(e) => setField("department_name", e.target.value)}
              onBlur={() => handleBlur("department_name")}
              disabled={saving}
              aria-invalid={Boolean(errors.department_name)}
              aria-describedby={errors.department_name ? "program-name-error" : undefined}
            />
            {errors.department_name && <span id="program-name-error" className="sa-dash-field-error">{errors.department_name}</span>}
          </div>
          <div className="sa-dash-field">
            <label htmlFor="program-code">Program code <span aria-hidden="true">*</span></label>
            <input
              id="program-code"
              name="program_code"
              type="text"
              maxLength={20}
              value={values.program_code}
              onChange={(e) => setField("program_code", e.target.value)}
              onBlur={() => handleBlur("program_code")}
              disabled={saving}
              aria-invalid={Boolean(errors.program_code)}
              aria-describedby={errors.program_code ? "program-code-error" : undefined}
            />
            {errors.program_code && <span id="program-code-error" className="sa-dash-field-error">{errors.program_code}</span>}
          </div>
          <div className="sa-dash-form-actions">
            <button type="button" className="sa-dash-btn" onClick={onCancel} disabled={saving}>Cancel</button>
            <button type="submit" className="sa-dash-btn" disabled={saving}>
              {saving ? "Saving…" : initialValues ? "Save Changes" : "Add Program"}
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
}