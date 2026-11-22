const KEY = "roomreserve_notification_preferences";
const ADMIN_KEY = "roomreserve_admin_notification_preferences";
const defaults = {
  reservationUpdates: true,
  emailReminders: true,
  reminderLeadTime: "30",
  semesterAlerts: true,
};
const adminDefaults = {
  reservationRequests: true,
  verificationQueue: true,
  auditAlerts: true,
  weeklyDigest: false,
};

function readPreferences(key, fallback) {
  try {
    return { ...fallback, ...JSON.parse(localStorage.getItem(key) || "{}") };
  } catch {
    return fallback;
  }
}

export function getNotificationPreferences() {
  return readPreferences(KEY, defaults);
}

export function saveNotificationPreferences(preferences) {
  localStorage.setItem(KEY, JSON.stringify(preferences));
}

export function getAdminNotificationPreferences() {
  return readPreferences(ADMIN_KEY, adminDefaults);
}

export function saveAdminNotificationPreferences(preferences) {
  localStorage.setItem(ADMIN_KEY, JSON.stringify(preferences));
}
