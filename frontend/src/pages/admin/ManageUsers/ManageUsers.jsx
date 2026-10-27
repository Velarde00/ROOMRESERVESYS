import { useEffect, useState } from "react";
import Modal from "@/components/Modal.jsx";
import ConfirmDialog from "@/components/ConfirmDialog.jsx";
import "./ManageUsers.css";
import API_URL from "@/config/api.js";

const pageSize = 5;
const roleFilters = ["All", "Student", "Faculty", "Admin"];

// Shared table pagination
function Pager({ current, pageCount, onChange, label }) {
	const first = Math.max(1, Math.min(current, pageCount - 2));
	const pages = Array.from({ length: Math.min(3, pageCount) }, (_, index) => first + index);

	return (
		<nav className="table-pagination" aria-label={label}>
			<button onClick={() => onChange(current - 1)} disabled={current === 1} aria-label="Previous page">{"<"}</button>
			{pages.map((number) => (
				<button key={number} onClick={() => onChange(number)} aria-current={current === number ? "page" : undefined}>{number}</button>
			))}
			<button onClick={() => onChange(current + 1)} disabled={current === pageCount} aria-label="Next page">{">"}</button>
		</nav>
	);
}

// Directory and faculty-review state
function UserControl() {
	const [users, setUsers] = useState([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");
	const [search, setSearch] = useState("");
	const [filter, setFilter] = useState("All");
	const [page, setPage] = useState(1);
	const [facultyPage, setFacultyPage] = useState(1);
	const [selectedUserId, setSelectedUserId] = useState(null);
	const [confirmFacultyId, setConfirmFacultyId] = useState(null);
	const [toast, setToast] = useState("");

	useEffect(() => {
		let active = true;
		fetch(`${API_URL}/users`, { credentials: "include" })
			.then(async (response) => {
				const data = await response.json().catch(() => ({}));
				if (!response.ok) throw new Error(data.message || "Failed to load users.");
				return data;
			})
			.then((data) => {
				if (active) setUsers(Array.isArray(data.users) ? data.users : []);
			})
			.catch((err) => active && setError(err.message))
			.finally(() => active && setLoading(false));
		return () => { active = false; };
	}, []);

	useEffect(() => {
		if (!toast) return undefined;
		const timer = setTimeout(() => setToast(""), 4000);
		return () => clearTimeout(timer);
	}, [toast]);

	const normalizedSearch = search.trim().toLowerCase();
	const filteredUsers = users.filter((user) => {
		const matchesRole = filter === "All" || user.role === filter;
		const text = `${user.id} ${user.name} ${user.email}`.toLowerCase();
		return matchesRole && text.includes(normalizedSearch);
	});
	const pageCount = Math.max(1, Math.ceil(filteredUsers.length / pageSize));
	const currentPage = Math.min(page, pageCount);
	const visibleUsers = filteredUsers.slice((currentPage - 1) * pageSize, currentPage * pageSize);
	const fillerRows = Math.max(0, pageSize - visibleUsers.length);
	const pendingFaculty = users.filter((user) => user.role === "Faculty" && user.status === "Pending");
	const facultyPageCount = Math.max(1, Math.ceil(pendingFaculty.length / pageSize));
	const currentFacultyPage = Math.min(facultyPage, facultyPageCount);
	const visibleFaculty = pendingFaculty.slice((currentFacultyPage - 1) * pageSize, currentFacultyPage * pageSize);
	const selectedUser = users.find((user) => user.id === selectedUserId);
	const facultyToApprove = users.find((user) => user.id === confirmFacultyId && user.role === "Faculty" && user.status === "Pending");

	async function toggleAccess(user) {
		const status = user.status === "Suspended" ? "Active" : "Suspended";
		try {
			const response = await fetch(`${API_URL}/users/${user.id}/status`, {
				method: "PATCH",
				credentials: "include",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ status: status.toUpperCase() }),
			});
			const data = await response.json().catch(() => ({}));
			if (!response.ok) throw new Error(data.message || "Failed to update account.");
			setUsers((list) => list.map((item) => item.id === user.id ? { ...item, status } : item));
			setToast(`${user.name}'s access is now ${status.toLowerCase()}.`);
		} catch (err) {
			setToast(err.message);
		}
	}

	async function decideFaculty(user, decision) {
		try {
			const response = await fetch(`${API_URL}/users/${user.id}/${decision}`, {
				method: "POST",
				credentials: "include",
			});
			const data = await response.json().catch(() => ({}));
			if (!response.ok) throw new Error(data.message || `Failed to ${decision} faculty application.`);
			setUsers((list) => list.map((item) => item.id === user.id ? { ...item, status: decision === "approve" ? "Active" : "Rejected" } : item));
			setToast(data.message);
		} catch (err) {
			setToast(err.message);
		}
	}

	return (
		<main className="manage-users">
			<section className="user-panel">
				<div className="user-heading">
					<p>ACCOUNTS</p>
					<h2>User directory</h2>
				</div>

				{/* Directory filters and search */}
				<div className="user-toolbar">
					<nav className="user-filters" aria-label="Filter users by role">
						{roleFilters.map((item) => (
							<button
								key={item}
								type="button"
								aria-pressed={filter === item}
								onClick={() => { setFilter(item); setPage(1); }}
							>
								{item}<span>{item === "All" ? users.length : users.filter((user) => user.role === item).length}</span>
							</button>
						))}
					</nav>
					<label>
						<span>Search</span>
						<input
							value={search}
							onChange={(event) => { setSearch(event.target.value); setPage(1); }}
							placeholder="Name, email, or user ID"
						/>
					</label>
				</div>

				{/* User directory */}
				{error && <p className="user-toast" role="alert">{error}</p>}
				<div className="user-table-wrap">
					<table className="user-table">
						<colgroup>
							<col style={{ width: "14%" }} />
							<col style={{ width: "27%" }} />
							<col style={{ width: "34%" }} />
							<col style={{ width: "13%" }} />
							<col style={{ width: "12%" }} />
						</colgroup>
						<thead>
							<tr>
								<th>User ID</th>
								<th>Full name</th>
								<th>Email</th>
								<th>Role</th>
								<th className="user-action-header">Details</th>
							</tr>
						</thead>
						<tbody>
							{loading ? <tr><td className="user-empty" colSpan="5">Loading users...</td></tr> : visibleUsers.length ? visibleUsers.map((user) => (
								<tr key={user.id}>
									<td><span className="user-id-code">{user.id}</span></td>
									<td title={user.name}><strong>{user.name}</strong><small className="user-school-id">{user.schoolId || "No school ID"}</small></td>
									<td title={user.email}>{user.email}</td>
									<td>{user.role}</td>
									<td className="user-action-cell">
										<button className="user-details-btn" type="button" onClick={() => setSelectedUserId(user.id)} aria-label={`Manage ${user.name}`}>
											<span className="details-dots" aria-hidden="true">•••</span>
										</button>
									</td>
								</tr>
							)) : (
								<tr className="user-empty-row">
									<td className="user-empty" colSpan="5">No users match your search.</td>
								</tr>
							)}
							{visibleUsers.length > 0 && Array.from({ length: fillerRows }, (_, index) => (
								<tr className="user-filler" aria-hidden="true" key={`filler-${index}`}>
									<td /><td /><td /><td /><td />
								</tr>
							))}
						</tbody>
					</table>
				</div>

				<Pager current={currentPage} pageCount={pageCount} onChange={setPage} label="User directory pages" />

				{/* Pending faculty applications */}
				<div className="user-heading user-section-heading">
					<p>FACULTY REVIEW</p>
					<h2>Pending faculty applications <span>{pendingFaculty.length}</span></h2>
				</div>

				<div className="user-table-wrap">
					<table className="user-table">
						<colgroup>
							<col style={{ width: "14%" }} />
							<col style={{ width: "23%" }} />
							<col style={{ width: "29%" }} />
							<col style={{ width: "14%" }} />
							<col style={{ width: "20%" }} />
						</colgroup>
						<thead>
							<tr>
								<th>Request ID</th>
								<th>Applicant</th>
								<th>Email</th>
								<th>Status</th>
								<th className="user-action-header">Action</th>
							</tr>
						</thead>
						<tbody>
							{loading ? (
								<tr className="user-empty-row"><td className="user-empty" colSpan="5">Loading faculty applications...</td></tr>
							) : visibleFaculty.length ? visibleFaculty.map((user) => (
								<tr key={user.id}>
									<td><span className="user-id-code">{user.id}</span></td>
									<td title={user.name}>{user.name}</td>
									<td title={user.email}>{user.email}</td>
									<td><span className="user-status pending">Pending</span></td>
									<td className="user-action-cell">
										<button className="user-details-btn" type="button" onClick={() => setSelectedUserId(user.id)} aria-label={`Review ${user.name}`}>
											<span className="details-dots" aria-hidden="true">•••</span>
										</button>
									</td>
								</tr>
							)) : (
								<tr className="user-empty-row">
									<td className="user-empty" colSpan="5">No faculty applications are pending.</td>
								</tr>
							)}
							{visibleFaculty.length > 0 && Array.from({ length: pageSize - visibleFaculty.length }, (_, index) => (
								<tr className="user-filler" aria-hidden="true" key={`faculty-filler-${index}`}>
									<td /><td /><td /><td /><td />
								</tr>
							))}
						</tbody>
					</table>
				</div>
				<Pager
					current={currentFacultyPage}
					pageCount={facultyPageCount}
					onChange={setFacultyPage}
					label="Pending faculty application pages"
				/>
			</section>

			{toast && <p className="user-toast" role="status">{toast}</p>}

			{/* Account details */}
			<Modal open={!!selectedUser && !confirmFacultyId} title={`User details · ${selectedUser?.id ?? ""}`} onClose={() => setSelectedUserId(null)}>
				{selectedUser && (
					<div className="user-detail-modal">
						<div className="detail-status-banner">
							<span className="detail-banner-label">Account status</span>
							<span className={`user-status ${selectedUser.status.toLowerCase().replaceAll(" ", "-")}`}>{selectedUser.status}</span>
						</div>
						<dl className="detail-grid">
							<div className="detail-item"><dt>Full name</dt><dd>{selectedUser.name}</dd></div>
							<div className="detail-item"><dt>School ID</dt><dd>{selectedUser.schoolId || "—"}</dd></div>
							<div className="detail-item"><dt>Role</dt><dd>{selectedUser.role}</dd></div>
							<div className="detail-item detail-item-full"><dt>Email</dt><dd>{selectedUser.email}</dd></div>
							<div className="detail-item detail-item-full"><dt>Record ID</dt><dd>{selectedUser.id}</dd></div>
						</dl>
						<div className="user-detail-actions">
							<button className="user-modal-close" type="button" onClick={() => setSelectedUserId(null)}>Close</button>
							{selectedUser.role === "Faculty" && selectedUser.status === "Pending" && (
								<>
									<button className="faculty-approve" type="button" onClick={() => setConfirmFacultyId(selectedUser.id)}>Approve</button>
									<button className="user-suspend" type="button" onClick={() => { decideFaculty(selectedUser, "reject"); setSelectedUserId(null); }}>Reject</button>
								</>
							)}
							{["Active", "Suspended"].includes(selectedUser.status) && (
								<button
									className={selectedUser.status === "Active" ? "user-suspend" : "user-activate"}
									type="button"
									onClick={() => {
										toggleAccess(selectedUser);
										setSelectedUserId(null);
									}}
								>
									{selectedUser.status === "Active" ? "Suspend account" : "Restore account"}
								</button>
							)}
						</div>
					</div>
				)}
			</Modal>

			{/* Faculty approval confirmation */}
			<ConfirmDialog
				open={!!facultyToApprove}
				title="Are you sure?"
				message={facultyToApprove ? `This will approve ${facultyToApprove.name}'s faculty application.` : ""}
				confirmLabel="Okay"
				cancelLabel="Cancel"
				onConfirm={() => {
					if (facultyToApprove) decideFaculty(facultyToApprove, "approve");
					setConfirmFacultyId(null);
					setSelectedUserId(null);
				}}
				onCancel={() => setConfirmFacultyId(null)}
			/>

		</main>
	);
}

export default UserControl;
