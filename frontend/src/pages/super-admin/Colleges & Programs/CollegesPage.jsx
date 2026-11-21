import { useEffect, useState, useCallback } from "react";
import PageHeading from "@/components/PageHeading.jsx";
import { getAllColleges, createCollege, updateCollege, createDepartment } from "@/services/superAdminService.js";
import ConfirmDialog from "@/components/ConfirmDialog.jsx";
import "./CollegesPage.css";

export default function CollegesPage() {
  const [colleges, setColleges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showAddCollege, setShowAddCollege] = useState(false);
  const [showAddDepartment, setShowAddDepartment] = useState(false);
  const [editingCollege, setEditingCollege] = useState(null);
  const [selectedCollege, setSelectedCollege] = useState(null);
  const [newCollege, setNewCollege] = useState({
    college_name: "",
    college_code: "",
    description: "",
  });
  const [newDepartment, setNewDepartment] = useState({
    department_name: "",
    program_code: "",
  });

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const data = await getAllColleges();
      setColleges(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.data?.message || err.message || "Failed to load colleges.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const loadDataAsync = async () => {
      await loadData();
    };
    loadDataAsync();
  }, [loadData]);

  const handleAddCollege = async () => {
    try {
      await createCollege(newCollege);
      setNewCollege({ college_name: "", college_code: "", description: "" });
      setShowAddCollege(false);
      loadData();
    } catch (err) {
      setError(err.data?.message || err.message || "Failed to create college.");
    }
  };

  const handleUpdateCollege = async () => {
    try {
      await updateCollege(editingCollege.college_id, newCollege);
      setEditingCollege(null);
      setNewCollege({ college_name: "", college_code: "", description: "" });
      setShowAddCollege(false);
      loadData();
    } catch (err) {
      setError(err.data?.message || err.message || "Failed to update college.");
    }
  };

  const handleAddDepartment = async () => {
    try {
      await createDepartment(selectedCollege.college_id, newDepartment);
      setNewDepartment({ department_name: "", program_code: "" });
      setShowAddDepartment(false);
      setSelectedCollege(null);
      loadData();
    } catch (err) {
      setError(err.data?.message || err.message || "Failed to create department.");
    }
  };

  const startEditCollege = (college) => {
    setEditingCollege(college);
    setNewCollege({
      college_name: college.college_name,
      college_code: college.college_code,
      description: college.description || "",
    });
    setShowAddCollege(true);
  };

  const startAddDepartment = (college) => {
    setSelectedCollege(college);
    setNewDepartment({ department_name: "", program_code: "" });
    setShowAddDepartment(true);
  };

  return (
    <main className="admin-tools">
      <header>
        <PageHeading icon="room">Colleges & Academic Programs</PageHeading>
        <p>Manage colleges and their academic departments/programs.</p>
        <div className="admin-tools-bar">
          <button 
            type="button" 
            className="admin-tools-btn primary" 
            onClick={() => {
              setEditingCollege(null);
              setNewCollege({ college_name: "", college_code: "", description: "" });
              setShowAddCollege(true);
            }}
          >
            Add College
          </button>
        </div>
      </header>

      {error && <p className="admin-tools-alert" role="alert">{error}</p>}

      {loading ? (
        <p>Loading colleges...</p>
      ) : (
        <div className="admin-tools-table-container">
          <table className="admin-tools-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>College Name</th>
                <th>Description</th>
                <th>Departments</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {colleges.map((college) => (
                <tr key={college.college_id}>
                  <td><strong>{college.college_code}</strong></td>
                  <td>{college.college_name}</td>
                  <td>{college.description || "No description"}</td>
                  <td>{college.department_count || 0}</td>
                  <td>
                    <span className={`badge ${college.is_active ? "success" : "muted"}`}>
                      {college.is_active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td>
                    <div className="admin-tools-actions">
                      <button 
                        type="button" 
                        className="admin-tools-btn" 
                        onClick={() => startAddDepartment(college)}
                      >
                        Add Program
                      </button>
                      <button 
                        type="button" 
                        className="admin-tools-btn" 
                        onClick={() => startEditCollege(college)}
                      >
                        Edit
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add/Edit College Modal */}
      <ConfirmDialog
        open={showAddCollege}
        title={editingCollege ? "Edit College" : "Add New College"}
        message={
          <div className="admin-tools-form">
            <div>
              <label>College Name *</label>
              <input
                type="text"
                value={newCollege.college_name}
                onChange={(e) => setNewCollege({...newCollege, college_name: e.target.value})}
                required
              />
            </div>
            <div>
              <label>College Code *</label>
              <input
                type="text"
                value={newCollege.college_code}
                onChange={(e) => setNewCollege({...newCollege, college_code: e.target.value.toUpperCase()})}
                required
              />
            </div>
            <div>
              <label>Description</label>
              <textarea
                value={newCollege.description}
                onChange={(e) => setNewCollege({...newCollege, description: e.target.value})}
              />
            </div>
          </div>
        }
        onConfirm={editingCollege ? handleUpdateCollege : handleAddCollege}
        onCancel={() => {
          setShowAddCollege(false);
          setEditingCollege(null);
          setNewCollege({ college_name: "", college_code: "", description: "" });
        }}
      />

      {/* Add Department Modal */}
      <ConfirmDialog
        open={showAddDepartment}
        title="Add Academic Program"
        message={
          <div className="admin-tools-form">
            <p>
              Adding program to <strong>{selectedCollege?.college_name}</strong>
            </p>
            <div>
              <label>Program/Department Name *</label>
              <input
                type="text"
                value={newDepartment.department_name}
                onChange={(e) => setNewDepartment({...newDepartment, department_name: e.target.value})}
                required
              />
            </div>
            <div>
              <label>Program Code *</label>
              <input
                type="text"
                value={newDepartment.program_code}
                onChange={(e) => setNewDepartment({...newDepartment, program_code: e.target.value.toUpperCase()})}
                required
              />
            </div>
          </div>
        }
        onConfirm={handleAddDepartment}
        onCancel={() => {
          setShowAddDepartment(false);
          setSelectedCollege(null);
          setNewDepartment({ department_name: "", program_code: "" });
        }}
      />
    </main>
  );
}