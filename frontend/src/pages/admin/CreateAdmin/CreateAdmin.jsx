import { useState } from "react";
import PageHeading from "@/components/PageHeading.jsx";
import "../AdminTools.css";
import "./CreateAdmin.css";

export default function CreateAdmin() {
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  
  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    schoolId: "",
    password: "",
    confirmPassword: "",
    collegeId: "",
    role: "ADMIN", // Default to ADMIN, can be changed by Super Admin
  });

  const colleges = [
    { id: "1", name: "College of Computer Studies" },
    { id: "2", name: "College of Engineering" },
    { id: "3", name: "College of Arts and Sciences" },
    { id: "4", name: "College of Business Administration" },
  ];

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    // Reset messages
    setSuccess("");
    setError("");
    
    // Validation
    if (!formData.firstName || !formData.lastName || !formData.email || 
        !formData.schoolId || !formData.password || !formData.collegeId) {
      setError("Please fill in all required fields.");
      return;
    }
    
    if (formData.password !== formData.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    
    if (formData.password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }
    
    setLoading(true);
    
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          firstName: formData.firstName,
          lastName: formData.lastName,
          email: formData.email,
          schoolId: formData.schoolId,
          password: formData.password,
          role: formData.role,
          collegeId: formData.collegeId,
        }),
      });
      
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.message || "Failed to create admin account.");
      }
      
      setSuccess("Admin account created successfully!");
      setFormData({
        firstName: "",
        lastName: "",
        email: "",
        schoolId: "",
        password: "",
        confirmPassword: "",
        collegeId: "",
        role: "ADMIN",
      });
    } catch (err) {
      setError(err.message || "An error occurred while creating the admin account.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="admin-tools">
      <header>
        <p className="eyebrow">Super Admin</p>
        <PageHeading icon="user">Create Admin Account</PageHeading>
        <p>Create a new admin account and assign them to a college.</p>
      </header>

      {success && <p className="admin-tools-toast" role="status">{success}</p>}
      {error && <p className="admin-tools-alert" role="alert">{error}</p>}

      <div className="admin-tools-card">
        <form onSubmit={handleSubmit} className="admin-tools-form">
          <div>
            <label htmlFor="firstName">First Name *</label>
            <input
              type="text"
              id="firstName"
              name="firstName"
              value={formData.firstName}
              onChange={handleInputChange}
              required
              maxLength={50}
              placeholder="Enter first name"
            />
          </div>

          <div>
            <label htmlFor="lastName">Last Name *</label>
            <input
              type="text"
              id="lastName"
              name="lastName"
              value={formData.lastName}
              onChange={handleInputChange}
              required
              maxLength={50}
              placeholder="Enter last name"
            />
          </div>

          <div>
            <label htmlFor="email">Email Address *</label>
            <input
              type="email"
              id="email"
              name="email"
              value={formData.email}
              onChange={handleInputChange}
              required
              maxLength={100}
              placeholder="admin@college.edu"
            />
          </div>

          <div>
            <label htmlFor="schoolId">School ID *</label>
            <input
              type="text"
              id="schoolId"
              name="schoolId"
              value={formData.schoolId}
              onChange={handleInputChange}
              required
              maxLength={20}
              placeholder="e.g. ADM-00001"
            />
          </div>

          <div>
            <label htmlFor="collegeId">Assign to College *</label>
            <select
              id="collegeId"
              name="collegeId"
              value={formData.collegeId}
              onChange={handleInputChange}
              required
            >
              <option value="">Select a college</option>
              {colleges.map(college => (
                <option key={college.id} value={college.id}>
                  {college.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="role">Admin Type *</label>
            <select
              id="role"
              name="role"
              value={formData.role}
              onChange={handleInputChange}
              required
            >
              <option value="ADMIN">College Admin</option>
              <option value="SUPER_ADMIN">Super Admin</option>
            </select>
          </div>

          <div>
            <label htmlFor="password">Password *</label>
            <input
              type="password"
              id="password"
              name="password"
              value={formData.password}
              onChange={handleInputChange}
              required
              minLength={6}
              maxLength={100}
              placeholder="Enter password (min. 6 characters)"
            />
          </div>

          <div>
            <label htmlFor="confirmPassword">Confirm Password *</label>
            <input
              type="password"
              id="confirmPassword"
              name="confirmPassword"
              value={formData.confirmPassword}
              onChange={handleInputChange}
              required
              minLength={6}
              maxLength={100}
              placeholder="Confirm password"
            />
          </div>

          <div className="admin-tools-actions">
            <button
              type="submit"
              className="admin-tools-btn primary"
              disabled={loading}
            >
              {loading ? "Creating..." : "Create Admin Account"}
            </button>
          </div>
        </form>
      </div>

      <div className="admin-tools-card">
        <h3>Admin Account Information</h3>
        <div className="admin-tools-form">
          <div>
            <label>Role Assignment</label>
            <p className="info-text">
              <strong>{formData.role === "SUPER_ADMIN" ? "Super Admin" : "College Admin"}</strong> - 
              {formData.role === "SUPER_ADMIN" 
                ? " Has full system access and can manage all colleges and admins." 
                : " Can manage rooms, reservations, verifications, and faculty approvals for their assigned college."}
            </p>
          </div>
          <div>
            <label>College Assignment</label>
            <p className="info-text">
              {formData.role === "SUPER_ADMIN" 
                ? "Super Admins are not assigned to a specific college."
                : `This admin will be assigned to: ${colleges.find(c => c.id === formData.collegeId)?.name || "Selected College"}`}
            </p>
          </div>
          <div>
            <label>Permissions</label>
            <ul className="info-list">
              {formData.role === "SUPER_ADMIN" ? (
                <>
                  <li>Manage all colleges and programs</li>
                  <li>Create and manage all admin accounts</li>
                  <li>Access all system data and settings</li>
                  <li>View master audit logs</li>
                  <li>Manage shared venues</li>
                </>
              ) : (
                <>
                  <li>Create, edit, and delete rooms for their college</li>
                  <li>Approve or reject room reservations for their college</li>
                  <li>Review and approve faculty applications for their college</li>
                  <li>Verify student COR documents for their college</li>
                  <li>Set room blackouts for maintenance in their college</li>
                </>
              )}
            </ul>
          </div>
        </div>
      </div>
    </main>
  );
}