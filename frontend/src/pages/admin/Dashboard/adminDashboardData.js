// TODO: replace with API data. Same shapes the user pages use: rooms keyed by `code`,
// times as numbers (9.5 = 9:30 AM), lowercase statuses, and ISO dates (relative to today so the demo always works).
const iso = (n = 0) => new Date(Date.now() + n * 864e5).toLocaleDateString("en-CA");

export const rooms = [
	{ code: "CL-101", name: "Computer Lab 1", building: "Main Building", floor: 1, capacity: 40, type: "Laboratory", active: true },
	{ code: "CL-102", name: "Computer Lab 2", building: "Main Building", floor: 1, capacity: 30, type: "Laboratory", active: true },
	{ code: "LH-201", name: "Lecture Room 1", building: "Main Building", floor: 2, capacity: 80, type: "Lecture", active: true },
	{ code: "MR-305", name: "Lecture Room 2", building: "Main Building", floor: 2, capacity: 12, type: "Meeting", active: true },
	{ code: "AUD-01", name: "Lecture Room 3", building: "Old High School Building", floor: 2, capacity: 300, type: "Auditorium", active: true },
	{ code: "LH-204", name: "Lecture Room 4", building: "Old High School Building", floor: 2, capacity: 45, type: "Lecture", active: false },
];

// status: pending | approved | rejected | cancelled (completed and in use are worked out from the time)
export const reservations = [
	{ id: "RR-1048", group: "GRP-2026-4821", requester: "Maria Santos", purpose: "Department meeting", code: "MR-305", date: iso(), start: 9, end: 10.5, people: 8, status: "approved" },
	{ id: "RR-1049", group: "GRP-2026-4821", requester: "Maria Santos", purpose: "Department meeting follow-up", code: "MR-305", date: iso(), start: 10, end: 11, people: 8, status: "pending" },
	{ id: "RR-1050", group: "GRP-2026-5110", requester: "Andrea Dela Cruz", purpose: "Computer class", code: "CL-101", date: iso(), start: 11, end: 13, people: 35, status: "approved" },
	{ id: "RR-1051", group: "GRP-2026-5120", requester: "Gabriel Mendoza", purpose: "Faculty meeting", code: "MR-305", date: iso(1), start: 13, end: 14, people: 10, status: "approved" },
	{ id: "RR-1052", group: "GRP-2026-5133", requester: "Sofia Bautista", purpose: "Study group", code: "CL-102", date: iso(1), start: 14.5, end: 16, people: 8, status: "pending" },
	{ id: "RR-1053", group: "GRP-2026-5140", requester: "Paolo Garcia", purpose: "Thesis defense", code: "LH-201", date: iso(2), start: 15.5, end: 17.5, people: 40, status: "pending" },
	{ id: "RR-1054", group: "GRP-2026-5141", requester: "Jose Reyes", purpose: "Club concert rehearsal", code: "AUD-01", date: iso(2), start: 14, end: 17, people: 40, status: "rejected", note: "Auditorium reserved for university event." },
	{ id: "RR-1055", group: "GRP-2026-5150", requester: "Liza Ramos", purpose: "Study session", code: "CL-102", date: iso(3), start: 15, end: 17, people: 8, status: "cancelled" },
];