import { useEffect, useState } from "react";
import { getCurrentUser } from "../services/authservices.jsx";
import { Icon } from "../components/sidebar.jsx";
import "./adminCss/manageusers.css";
import "./adminCss/adminbuttons.css";

const pageSize = 5;
const PlusIcon = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>;
const demoUsers = [
	{ name: "Maria Clara Santos", email: "maria.santos@example.com", role: "Student" },
	{ name: "Jose Miguel Reyes", email: "jose.reyes@example.com", role: "Student" },
	{ name: "Andrea Nicole Dela Cruz", email: "andrea.delacruz@example.com", role: "Faculty" },
	{ name: "Gabriel Luis Mendoza", email: "gabriel.mendoza@example.com", role: "Student" },
	{ name: "Sofia Mae Bautista", email: "sofia.bautista@example.com", role: "Student" },
	{ name: "Paolo Andres Garcia", email: "paolo.garcia@example.com", role: "Faculty" },
	{ name: "Camille Joy Flores", email: "camille.flores@example.com", role: "Student" },
	{ name: "Rafael Miguel Villanueva", email: "rafael.villanueva@example.com", role: "Admin" },
	{ name: "Liana Mae Aquino", email: "liana.aquino@example.com", role: "Faculty" },
	{ name: "Daniel Paolo Ramos", email: "daniel.ramos@example.com", role: "Student" },
	{ name: "Beatriz Anne Lim", email: "beatriz.lim@example.com", role: "Admin" },
];

// Same tabs as Room control; counts are computed from the current user list.
const roleFilters = ["All", "Student", "Faculty", "Admin"];

function UserControl() {
	const [users, setUsers] = useState(demoUsers);
	const [status, setStatus] = useState("Loading signed-in user...");
	const [search, setSearch] = useState("");
	const [filter, setFilter] = useState("All");
	const [page, setPage] = useState(1);

	// Search matches the name or email; role filter skips everyone outside the chosen tab.
	const filteredUsers = users.filter((user) => {
		const matchesRole = filter === "All" || user.role === filter;
		const text = `${user.name} ${user.email}`.toLowerCase();
		return matchesRole && text.includes(search.toLowerCase());
	});

	// If the filtered list shrinks below the current page, clamp back to a valid page.
	const pageCount = Math.max(1, Math.ceil(filteredUsers.length / pageSize));
	const currentPage = Math.min(page, pageCount);
	const firstPage = Math.max(1, Math.min(currentPage, pageCount - 2));
	const visiblePages = Array.from({ length: Math.min(3, pageCount) }, (_, index) => firstPage + index);
	// Select the current page's users and fill empty slots to keep the table height steady.
	const visibleUsers = filteredUsers.slice((currentPage - 1) * pageSize, currentPage * pageSize);
	const fillerRows = visibleUsers.length ? pageSize - visibleUsers.length : pageSize - 1;

	useEffect(() => {
		getCurrentUser()
			.then(({ user }) => {
				const name = [user.firstName, user.middleName, user.lastName]
					.filter(Boolean)
					.join(" ");
				// Capitalize the backend role so it lines up with the filter tabs.
				const signedRole = user.role ? user.role[0].toUpperCase() + user.role.slice(1) : "Student";
				setUsers([{ name: name || user.email, email: user.email, role: signedRole }, ...demoUsers]);
				setStatus("Connected: showing the signed-in backend user and demo users.");
			})
			.catch(() => setStatus("Backend user unavailable; showing demo users."));
	}, []);

	return (
		<>
			<main className="user-control">
				<header className="user-control-heading">
					<div>
						<p>ACCOUNTS</p>
						<h2>User control</h2>
					</div>
					<div className="admin-heading-tools">
						<label className="user-control-search">
							<span>Search</span>
							<input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name or email" />
						</label>
						<button className="admin-add-button" type="button"><PlusIcon />Add user</button>
					</div>
				</header>
				<p className="user-table-status" role="status">{status}</p>
				<div className="user-control-tools">
					<nav className="user-control-filters" aria-label="Filter users by role">
						{roleFilters.map((item) => (
							<button key={item} type="button" aria-pressed={filter === item} onClick={() => setFilter(item)}>
								{item}<span>{item === "All" ? users.length : users.filter((user) => user.role === item).length}</span>
							</button>
						))}
					</nav>
				</div>
				<div className="user-table-wrap">
					<table className="user-table">
						<colgroup>
							<col className="user-profile-column" />
							<col className="user-name-column" />
							<col />
							<col style={{ width: "90px" }} />
							<col style={{ width: "90px" }} />
						</colgroup>
						<thead>
							<tr><th>Profile</th><th>Full Name</th><th>Email</th><th className="action-col">Logs</th><th className="action-col">Access</th></tr>
						</thead>
						<tbody>
							{/* Local sample users keep this design page usable before backend integration. */}
							{visibleUsers.length ? visibleUsers.map(({ name, email }) => (
								<tr key={email}>
									<td><span className="user-avatar" aria-label={`${name} profile`}>{name.split(" ").slice(0, 2).map((part) => part[0]).join("")}</span></td>
									<td>{name}</td>
									<td>{email}</td>
									<td>
										<div className="table-actions">
											<button className="table-action" type="button" title={`Logs for ${name}`} aria-label={`Logs for ${name}`}><Icon name="logs" /></button>
										</div>
									</td>
									<td>
										<div className="table-actions">
											<button className="table-action" type="button" title={`Access for ${name}`} aria-label={`Access for ${name}`}><Icon name="settings" /></button>
										</div>
									</td>
								</tr>
							)) : <tr><td className="user-table-empty" colSpan="5">No users match your search.</td></tr>}
							{Array.from({ length: fillerRows }, (_, index) => (
								<tr className="user-empty-row" aria-hidden="true" key={`empty-${index}`}>
									<td /><td /><td /><td /><td />
								</tr>
							))}
						</tbody>
					</table>
				</div>
				{/* Page numbers jump directly; arrows move one page and disable at either end. */}
				{pageCount > 1 && (
					<nav className="table-pagination" aria-label="User table pages">
						<button onClick={() => setPage(currentPage - 1)} disabled={currentPage === 1} aria-label="Previous page">{"<"}</button>
						{visiblePages.map((pageNumber) => (
							<button key={pageNumber} onClick={() => setPage(pageNumber)} aria-current={currentPage === pageNumber ? "page" : undefined}>
								{pageNumber}
							</button>
						))}
						<button onClick={() => setPage(currentPage + 1)} disabled={currentPage === pageCount} aria-label="Next page">{">"}</button>
					</nav>
				)}
			</main>
		</>
	);
}

export default UserControl;