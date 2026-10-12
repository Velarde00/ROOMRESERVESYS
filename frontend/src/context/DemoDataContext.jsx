import { useEffect, useState } from "react";
import { DemoDataContext, demoUserId, storageKey } from "./demoDataStore";

function dateOffset(days) {
    const date = new Date();
    date.setDate(date.getDate() + days);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function createInitialData() {
    return {
        rooms: [
            { id: 101, name: "North Lecture Hall", location: "North Wing · 2F", capacity: 80, status: "ACTIVE" },
            { id: 102, name: "Seminar Room 204", location: "Learning Center · 2F", capacity: 24, status: "ACTIVE" },
            { id: 103, name: "Innovation Lab", location: "Technology Building · 1F", capacity: 32, status: "ACTIVE" },
            { id: 104, name: "Conference Room A", location: "Administration · 3F", capacity: 14, status: "ACTIVE" },
            { id: 105, name: "Studio 1", location: "Arts Building · Ground Floor", capacity: 18, status: "MAINTENANCE" },
        ],
        users: [
            { id: 1, name: "Morgan Lee", email: "morgan.lee@campus.edu", role: "ADMIN" },
            { id: 2, name: "Alex Rivera", email: "alex.rivera@campus.edu", role: "STUDENT" },
            { id: 3, name: "Jordan Patel", email: "jordan.patel@campus.edu", role: "FACULTY" },
            { id: 4, name: "Taylor Kim", email: "taylor.kim@campus.edu", role: "STUDENT" },
        ],
        reservations: [
            { id: 501, userId: 2, roomId: 102, date: dateOffset(2), startTime: "10:00", endTime: "11:30", purpose: "Project meeting", status: "APPROVED" },
            { id: 502, userId: 3, roomId: 101, date: dateOffset(1), startTime: "13:00", endTime: "14:00", purpose: "Research presentation", status: "PENDING" },
            { id: 503, userId: 4, roomId: 104, date: dateOffset(3), startTime: "09:00", endTime: "10:00", purpose: "Faculty consultation", status: "PENDING" },
            { id: 504, userId: 2, roomId: 103, date: dateOffset(-8), startTime: "14:00", endTime: "15:00", purpose: "Design workshop", status: "COMPLETED" },
            { id: 505, userId: 2, roomId: 104, date: dateOffset(-14), startTime: "11:00", endTime: "12:00", purpose: "Club planning", status: "CANCELLED" },
        ],
    };
}

function loadData() {
    try {
        const savedData = localStorage.getItem(storageKey);
        return savedData ? JSON.parse(savedData) : createInitialData();
    } catch {
        return createInitialData();
    }
}

function DemoDataProvider({ children }) {
    const [data, setData] = useState(loadData);

    useEffect(() => {
        localStorage.setItem(storageKey, JSON.stringify(data));
    }, [data]);

    function addReservation(reservation) {
        setData((current) => ({
            ...current,
            reservations: [
                { ...reservation, id: Date.now(), userId: demoUserId, status: "PENDING" },
                ...current.reservations,
            ],
        }));
    }

    function updateReservationStatus(id, status) {
        setData((current) => ({
            ...current,
            reservations: current.reservations.map((reservation) =>
                reservation.id === id ? { ...reservation, status } : reservation,
            ),
        }));
    }

    function addRoom(room) {
        setData((current) => ({
            ...current,
            rooms: [...current.rooms, { ...room, id: Date.now() }],
        }));
    }

    function updateRoomStatus(id, status) {
        setData((current) => ({
            ...current,
            rooms: current.rooms.map((room) => room.id === id ? { ...room, status } : room),
        }));
    }

    function resetData() {
        setData(createInitialData());
    }

    return (
        <DemoDataContext.Provider value={{
            ...data,
            addReservation,
            updateReservationStatus,
            addRoom,
            updateRoomStatus,
            resetData,
        }}>
            {children}
        </DemoDataContext.Provider>
    );
}

export { DemoDataProvider };
