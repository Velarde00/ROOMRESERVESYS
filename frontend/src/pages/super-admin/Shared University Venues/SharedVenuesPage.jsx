import { useEffect, useState, useCallback } from "react";
import PageHeading from "@/components/PageHeading.jsx";
import { getSharedVenues, createSharedVenue, updateSharedVenue, deleteSharedVenue } from "@/services/superAdminService.js";
import ConfirmDialog from "@/components/ConfirmDialog.jsx";
import "./SharedVenuesPage.css";

export default function SharedVenuesPage() {
  const [venues, setVenues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showAddVenue, setShowAddVenue] = useState(false);
  const [editingVenue, setEditingVenue] = useState(null);
  const [newVenue, setNewVenue] = useState({
    room_name: "",
    room_type: "GENERAL",
    capacity: 30,
    location: "",
    status: "ACTIVE",
    amenities: [],
  });

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const data = await getSharedVenues();
      setVenues(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.data?.message || err.message || "Failed to load shared venues.");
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

  const handleAddVenue = async () => {
    try {
      await createSharedVenue(newVenue);
      setNewVenue({
        room_name: "",
        room_type: "GENERAL",
        capacity: 30,
        location: "",
        status: "ACTIVE",
        amenities: [],
      });
      setShowAddVenue(false);
      loadData();
    } catch (err) {
      setError(err.data?.message || err.message || "Failed to create venue.");
    }
  };

  const handleUpdateVenue = async () => {
    try {
      await updateSharedVenue(editingVenue.room_id, newVenue);
      setEditingVenue(null);
      setNewVenue({
        room_name: "",
        room_type: "GENERAL",
        capacity: 30,
        location: "",
        status: "ACTIVE",
        amenities: [],
      });
      setShowAddVenue(false);
      loadData();
    } catch (err) {
      setError(err.data?.message || err.message || "Failed to update venue.");
    }
  };

  const handleDeleteVenue = async (roomId) => {
    try {
      await deleteSharedVenue(roomId);
      loadData();
    } catch (err) {
      setError(err.data?.message || err.message || "Failed to delete venue.");
    }
  };

  const startEditVenue = (venue) => {
    setEditingVenue(venue);
    setNewVenue({
      room_name: venue.room_name,
      room_type: venue.room_type,
      capacity: venue.capacity,
      location: venue.location,
      status: venue.status,
      amenities: venue.amenities || [],
    });
    setShowAddVenue(true);
  };

  const roomTypes = ["GENERAL", "LECTURE", "LABORATORY", "SEMINAR", "CONFERENCE", "AUDITORIUM"];
  const amenities = ["PROJECTOR", "AIRCON", "WHITEBOARD", "SOUND_SYSTEM", "INTERNET", "MICROPHONE"];

  const toggleAmenity = (amenity) => {
    setNewVenue(prev => ({
      ...prev,
      amenities: prev.amenities.includes(amenity)
        ? prev.amenities.filter(a => a !== amenity)
        : [...prev.amenities, amenity]
    }));
  };

  return (
    <main className="admin-tools">
      <header>
        <PageHeading icon="room">Shared University Venues</PageHeading>
        <p>Manage university-wide shared venues (e.g., Auditorium, Gymnasium, Central Library AVR).</p>
        <div className="admin-tools-bar">
          <button 
            type="button" 
            className="admin-tools-btn primary" 
            onClick={() => {
              setEditingVenue(null);
              setNewVenue({
                room_name: "",
                room_type: "GENERAL",
                capacity: 30,
                location: "",
                status: "ACTIVE",
                amenities: [],
              });
              setShowAddVenue(true);
            }}
          >
            Add Shared Venue
          </button>
        </div>
      </header>

      {error && <p className="admin-tools-alert" role="alert">{error}</p>}

      {loading ? (
        <p>Loading shared venues...</p>
      ) : (
        <div className="admin-tools-table-container">
          <table className="admin-tools-table">
            <thead>
              <tr>
                <th>Venue Name</th>
                <th>Type</th>
                <th>Capacity</th>
                <th>Location</th>
                <th>Status</th>
                <th>Amenities</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {venues.map((venue) => (
                <tr key={venue.room_id}>
                  <td><strong>{venue.room_name}</strong></td>
                  <td>{venue.room_type}</td>
                  <td>{venue.capacity}</td>
                  <td>{venue.location}</td>
                  <td>
                    <span className={`badge ${venue.status === "ACTIVE" ? "success" : "muted"}`}>
                      {venue.status}
                    </span>
                  </td>
                  <td>
                    <div className="amenities-list">
                      {(venue.amenities || []).map(amenity => (
                        <span key={amenity} className="amenity-tag">{amenity}</span>
                      ))}
                    </div>
                  </td>
                  <td>
                    <div className="admin-tools-actions">
                      <button 
                        type="button" 
                        className="admin-tools-btn" 
                        onClick={() => startEditVenue(venue)}
                      >
                        Edit
                      </button>
                      <button 
                        type="button" 
                        className="admin-tools-btn danger" 
                        onClick={() => handleDeleteVenue(venue.room_id)}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add/Edit Venue Modal */}
      <ConfirmDialog
        open={showAddVenue}
        title={editingVenue ? "Edit Shared Venue" : "Add New Shared Venue"}
        message={
          <div className="admin-tools-form">
            <div>
              <label>Venue Name *</label>
              <input
                type="text"
                value={newVenue.room_name}
                onChange={(e) => setNewVenue({...newVenue, room_name: e.target.value})}
                required
              />
            </div>
            <div>
              <label>Type *</label>
              <select
                value={newVenue.room_type}
                onChange={(e) => setNewVenue({...newVenue, room_type: e.target.value})}
                required
              >
                {roomTypes.map(type => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </select>
            </div>
            <div>
              <label>Capacity *</label>
              <input
                type="number"
                value={newVenue.capacity}
                onChange={(e) => setNewVenue({...newVenue, capacity: parseInt(e.target.value) || 0})}
                min="1"
                required
              />
            </div>
            <div>
              <label>Location *</label>
              <input
                type="text"
                value={newVenue.location}
                onChange={(e) => setNewVenue({...newVenue, location: e.target.value})}
                required
              />
            </div>
            <div>
              <label>Status *</label>
              <select
                value={newVenue.status}
                onChange={(e) => setNewVenue({...newVenue, status: e.target.value})}
                required
              >
                <option value="ACTIVE">Active</option>
                <option value="MAINTENANCE">Under Maintenance</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </div>
            <div>
              <label>Amenities</label>
              <div className="amenities-grid">
                {amenities.map(amenity => (
                  <label key={amenity} className="amenity-checkbox">
                    <input
                      type="checkbox"
                      checked={newVenue.amenities.includes(amenity)}
                      onChange={() => toggleAmenity(amenity)}
                    />
                    {amenity}
                  </label>
                ))}
              </div>
            </div>
          </div>
        }
        onConfirm={editingVenue ? handleUpdateVenue : handleAddVenue}
        onCancel={() => {
          setShowAddVenue(false);
          setEditingVenue(null);
          setNewVenue({
            room_name: "",
            room_type: "GENERAL",
            capacity: 30,
            location: "",
            status: "ACTIVE",
            amenities: [],
          });
        }}
      />
    </main>
  );
}