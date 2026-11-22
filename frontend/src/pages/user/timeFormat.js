export const formatClock12 = (value) => {
  const match = String(value || "").trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return "—";

  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (!Number.isFinite(hour) || !Number.isFinite(minute) || hour > 23 || minute > 59) return "—";

  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
};

export const formatTimeRange12 = (start, end) => `${formatClock12(start)} – ${formatClock12(end)}`;

export const formatTimestamp12 = (value) => {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return "—";

  const datePart = date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const timePart = date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
  return `${datePart} · ${timePart}`;
};
