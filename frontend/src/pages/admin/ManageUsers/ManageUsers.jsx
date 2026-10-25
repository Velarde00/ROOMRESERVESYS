import { useEffect, useState } from "react";
import Modal from "@/components/Modal.jsx";
import ConfirmDialog from "@/components/ConfirmDialog.jsx";
import "./ManageUsers.css";

const pageSize = 5;
const roleFilters = ["All", "Student", "Faculty", "Admin"];

// Demo directory records
const initialUsers = [
	{ id: "U-1024", name: "Maria Clara Santos", email: "maria.santos@example.com", role: "Student", status: "Active" },
	{ id: "U-1025", name: "Jose Miguel Reyes", email: "jose.reyes@example.com", role: "Student", status: "Pending verification" },
	{ id: "U-1026", name: "Andrea Nicole Dela Cruz", email: "andrea.delacruz@example.com", role: "Faculty", status: "Active" },
	{ id: "U-1027", name: "Gabriel Luis Mendoza", email: "gabriel.mendoza@example.com", role: "Student", status: "Active" },
	{ id: "U-1028", name: "Sofia Mae Bautista", email: "sofia.bautista@example.com", role: "Student", status: "Active" },
	{ id: "U-1029", name: "Paolo Andres Garcia", email: "paolo.garcia@example.com", role: "Faculty", status: "Pending" },
	{ id: "U-1030", name: "Camille Joy Flores", email: "camille.flores@example.com", role: "Student", status: "Active" },
	{ id: "U-1031", name: "Rafael Miguel Villanueva", email: "rafael.villanueva@example.com", role: "Admin", status: "Active" },
	{ id: "U-1032", name: "Liana Mae Aquino", email: "liana.aquino@example.com", role: "Faculty", status: "Active" },
	{ id: "U-1033", name: "Daniel Paolo Ramos", email: "daniel.ramos@example.com", role: "Student", status: "Active" },
	{ id: "U-1034", name: "Beatriz Anne Lim", email: "beatriz.lim@example.com", role: "Admin", status: "Active" },
	{ id: "U-1035", name: "Isabella Marie Torres", email: "isabella.torres@example.com", role: "Faculty", status: "Pending" },
	{ id: "U-1036", name: "Nathaniel Cruz", email: "nathaniel.cruz@example.com", role: "Faculty", status: "Pending" },
	{ id: "U-1037", name: "Patricia Anne Flores", email: "patricia.flores@example.com", role: "Faculty", status: "Pending" },
	{ id: "U-1038", name: "Miguel Antonio Ramos", email: "miguel.ramos@example.com", role: "Faculty", status: "Pending" },
	{ id: "U-1039", name: "Catherine Joy Navarro", email: "catherine.navarro@example.com", role: "Faculty", status: "Pending" },
];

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
	const [users, setUsers] = useState(initialUsers);
	const [search, setSearch] = useState("");
	const [filter, setFilter] = useState("All");
	const [page, setPage] = useState(1);
	const [facultyPage, setFacultyPage] = useState(1);
	const [selectedUserId, setSelectedUserId] = useState(null);
	const [confirmFacultyId, setConfirmFacultyId] = useState(null);
	const [toast, setToast] = useState("");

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

	function toggleDemoAccess(user) {
		const status = user.status === "Suspended" ? "Active" : "Suspended";
		setUsers((list) => list.map((item) => (item.id === user.id ? { ...item, status } : item)));
		setToast(`${user.name}'s demo access is now ${status.toLowerCase()}.`);
	}

	function approveFaculty(user) {
		setUsers((list) => list.map((item) => (item.id === user.id ? { ...item, status: "Approved" } : item)));
		setFacultyPage(Math.min(currentFacultyPage, Math.max(1, Math.ceil((pendingFaculty.length - 1) / pageSize))));
		setToast(`${user.name}'s demo faculty application was approved.`);
	}

	return (
		<main className="manage-users">
			<section className="user-panel">
				<div className="user-heading">
					<p>ACCOUNTS</p>
					<h2>User directory</h2>
				</div>

				<div className="user-demo-notice" role="note">
					Demo directory — changes are local to this page and reset when you reload. The backend does not yet provide user-management endpoints.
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
							{visibleUsers.length ? visibleUsers.map((user) => (
								<tr key={user.id}>
									<td><span className="user-id-code">{user.id}</span></td>
									<td title={user.name}>{user.name}</td>
									<td title={user.email}>{user.email}</td>
									<td>{user.role}</td>
									<td className="user-action-cell">
										<button className="user-details-btn" type="button" onClick={() => setSelectedUserId(user.id)} aria-label={`Manage ${user.name}`}>
											<span className="details-dots" aria-hidden="true">•••</span> View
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
							{visibleFaculty.length ? visibleFaculty.map((user) => (
								<tr key={user.id}>
									<td><span className="user-id-code">{user.id}</span></td>
									<td title={user.name}>{user.name}</td>
									<td title={user.email}>{user.email}</td>
									<td><span className="user-status pending">Pending</span></td>
									<td className="user-action-cell">
										<button className="user-details-btn" type="button" onClick={() => setSelectedUserId(user.id)} aria-label={`Review ${user.name}`}>
											<span className="details-dots" aria-hidden="true">•••</span> View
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
							<span className="detail-banner-label">Demo account status</span>
							<span className={`user-status ${selectedUser.status.toLowerCase().replaceAll(" ", "-")}`}>{selectedUser.status}</span>
						</div>
						<dl className="detail-grid">
							<div className="detail-item"><dt>Full name</dt><dd>{selectedUser.name}</dd></div>
							<div className="detail-item"><dt>Role</dt><dd>{selectedUser.role}</dd></div>
							<div className="detail-item detail-item-full"><dt>Email</dt><dd>{selectedUser.email}</dd></div>
							<div className="detail-item detail-item-full"><dt>Record ID</dt><dd>{selectedUser.id}</dd></div>
						</dl>
						<div className="user-detail-actions">
							<button className="user-modal-close" type="button" onClick={() => setSelectedUserId(null)}>Close</button>
							{selectedUser.role === "Faculty" && selectedUser.status === "Pending" && (
								<button
									className="faculty-approve"
									type="button"
									onClick={() => setConfirmFacultyId(selectedUser.id)}
								>
									Approve
								</button>
							)}
							{["Active", "Suspended"].includes(selectedUser.status) && (
								<button
									className={selectedUser.status === "Active" ? "user-suspend" : "user-activate"}
									type="button"
									onClick={() => {
										toggleDemoAccess(selectedUser);
										setSelectedUserId(null);
									}}
								>
									{selectedUser.status === "Active" ? "Suspend demo access" : "Restore demo access"}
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
				message={facultyToApprove ? `This will approve ${facultyToApprove.name}'s demo faculty application. This demo change will not update a backend account.` : ""}
				confirmLabel="Okay"
				cancelLabel="Cancel"
				onConfirm={() => {
					if (facultyToApprove) approveFaculty(facultyToApprove);
					setConfirmFacultyId(null);
					setSelectedUserId(null);
				}}
				onCancel={() => setConfirmFacultyId(null)}
			/>

		</main>
	);
}

export default UserControl;
