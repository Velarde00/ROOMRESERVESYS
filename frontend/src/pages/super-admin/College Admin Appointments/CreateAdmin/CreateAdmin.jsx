import PageHeading from "@/components/PageHeading.jsx";
import "@/components/admin/AdminTools.css";
import "./CreateAdmin.css";

export default function CreateAdmin() {
  return (
    <main className="admin-tools">
      <header>
        <p className="eyebrow">Super Admin</p>
        <PageHeading icon="users">Create Admin Account</PageHeading>
        <p>Admin account creation is not available in this release.</p>
      </header>

      <p className="admin-tools-alert" role="status">
        Admin account creation is currently unavailable. The registration endpoint
        only accepts student and faculty accounts, so this page cannot create
        College or Super Admin accounts.
      </p>

      <div className="admin-tools-card">
        <h3>How to assign a College Admin</h3>
        <p className="info-text">
          Use <strong>College Admin Appointments</strong> to appoint an existing
          user as a College Admin for a college. Super Admin accounts are managed
          directly in the system database.
        </p>
      </div>
    </main>
  );
}