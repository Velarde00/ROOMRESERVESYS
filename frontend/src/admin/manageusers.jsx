import { useState } from "react";
import { useDemoData } from "../context/useDemoData";
import { EmptyState, StatusBadge, WorkflowPage } from "../components/WorkflowPage";

function AdminUsermanage() {
    const { users } = useDemoData();
    const [query, setQuery] = useState("");
    const [role, setRole] = useState("ALL");
    const visibleUsers = users.filter((user) => {
        const matchesQuery = `${user.name} ${user.email}`.toLowerCase().includes(query.trim().toLowerCase());
        return matchesQuery && (role === "ALL" || user.role === role);
    });

    return (
        <WorkflowPage
            eyebrow="ROOM RESERVE / DIRECTORY"
            title="User directory"
            description="Search campus accounts by name, email, or role."
        >
            <section className="workflow-panel" aria-label="User directory">
                <div className="workflow-panel-heading">
                    <div><h2>Campus directory</h2><p>{visibleUsers.length} of {users.length} users</p></div>
                </div>
                <div className="workflow-toolbar directory-toolbar">
                    <label className="workflow-field workflow-search">
                        <span className="visually-hidden">Search users</span>
                        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name or email" />
                    </label>
                    <label className="workflow-field role-filter">
                        <span className="visually-hidden">Filter by account role</span>
                        <select value={role} onChange={(event) => setRole(event.target.value)}>
                            <option value="ALL">All roles</option>
                            <option value="ADMIN">Admin</option>
                            <option value="FACULTY">Faculty</option>
                            <option value="STUDENT">Student</option>
                        </select>
                    </label>
                </div>
                {visibleUsers.length ? (
                    <div className="workflow-table-wrap">
                        <table className="workflow-table">
                            <thead><tr><th scope="col">Name</th><th scope="col">School email</th><th scope="col">Role</th></tr></thead>
                            <tbody>
                                {visibleUsers.map((user) => (
                                    <tr key={user.id}>
                                        <td><strong>{user.name}</strong><small>Account {String(user.id).padStart(4, "0")}</small></td>
                                        <td>{user.email}</td>
                                        <td><StatusBadge status={user.role} /></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <EmptyState title="No accounts match" action={(query || role !== "ALL") && (
                        <button className="workflow-button workflow-button-secondary" type="button" onClick={() => { setQuery(""); setRole("ALL"); }}>
                            Clear filters
                        </button>
                    )}>
                        Adjust the name, email, or role filter.
                    </EmptyState>
                )}
            </section>
        </WorkflowPage>
    );
}

export default AdminUsermanage;