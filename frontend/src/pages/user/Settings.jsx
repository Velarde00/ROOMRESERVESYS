import { useState } from "react";
import { getNotificationPreferences, saveNotificationPreferences } from "@/services/settingsService.js";
import "./account.css";

export default function Settings() {
  const [preferences, setPreferences] = useState(getNotificationPreferences);
  const [error, setError] = useState("");
  const toggle = (key) => { const next = { ...preferences, [key]: !preferences[key] }; try { saveNotificationPreferences(next); setPreferences(next); setError(""); } catch { setError("Unable to save notification preferences in this browser."); } };
  return <main className="account-page"><header><h1>Settings</h1><p>Choose how RoomReserve notifies you.</p></header><section className="account-card" style={{ marginTop: 24 }}><p className="account-muted">Notification preferences are currently stored only in this browser.</p>{error && <p className="account-alert" role="alert">{error}</p>}<label className="account-toggle">Reservation updates <input type="checkbox" checked={preferences.reservationUpdates} onChange={() => toggle("reservationUpdates")} /></label><label className="account-toggle">Email reminders <input type="checkbox" checked={preferences.emailReminders} onChange={() => toggle("emailReminders")} /></label></section></main>;
}
