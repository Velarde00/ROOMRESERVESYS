const KEY = "roomreserve_notification_preferences";
const defaults = {
  reservationUpdates: true,
  emailReminders: true,
  reminderLeadTime: "30",
  semesterAlerts: true,
};

export function getNotificationPreferences() {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(KEY) || "{}") };
  } catch {
    return defaults;
  }
}

export function saveNotificationPreferences(preferences) {
  localStorage.setItem(KEY, JSON.stringify(preferences));
}
