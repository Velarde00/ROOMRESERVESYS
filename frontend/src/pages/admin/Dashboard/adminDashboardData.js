// `hours` is how long the booking lasts; the analytics page sums these per room.
export const reservations = [
	{ id: "RR-1048", requester: "Maria Santos", purpose: "Department meeting", room: "Conference A", date: "2026-10-25", time: "9:00 AM", hours: 1.5, status: "Approved" },
	{ id: "RR-1049", requester: "Jose Reyes", purpose: "Project consultation", room: "Room 204", date: "2026-10-25", time: "10:30 AM", hours: 1, status: "Pending" },
	{ id: "RR-1050", requester: "Andrea Dela Cruz", purpose: "Computer class", room: "Computer Lab", date: "2026-10-26", time: "11:00 AM", hours: 2, status: "In use" },
	{ id: "RR-1051", requester: "Gabriel Mendoza", purpose: "Faculty meeting", room: "Conference B", date: "2026-10-26", time: "1:00 PM", hours: 1, status: "Approved" },
	{ id: "RR-1052", requester: "Sofia Bautista", purpose: "Study group", room: "Room 105", date: "2026-10-27", time: "2:30 PM", hours: 1.5, status: "Pending" },
	{ id: "RR-1053", requester: "Paolo Garcia", purpose: "Thesis defense", room: "Conference A", date: "2026-10-27", time: "3:30 PM", hours: 2, status: "Approved" },
];

export const roomList = [
	{ name: "Conference A", location: "Main building, 2F" },
	{ name: "Conference B", location: "Main building, 2F" },
	{ name: "Computer Lab", location: "East wing, 3F" },
	{ name: "Room 204", location: "Main building, 2F" },
	{ name: "Room 105", location: "West wing, 1F" },
];