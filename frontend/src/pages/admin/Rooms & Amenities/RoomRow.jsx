import { Fragment } from "react";
import Icon from "@/components/Icon.jsx";
import { STATUS_TEXT, STATUS_TONE } from "./roomUtils.js";

export default function RoomRow({
  room,
  occupancy,
  expanded,
  onToggle,
  detail,
}) {
  return (
    <Fragment>
      <tr
        className={`rooms-row${expanded ? " is-expanded" : ""}${room.is_deleted ? " is-deleted" : ""}`}
      >
        <td className="rooms-cell-chevron">
          <button
            type="button"
            className="rooms-chevron"
            aria-expanded={expanded}
            aria-label={expanded ? "Collapse details" : "Expand details"}
            onClick={onToggle}
          >
            <Icon name="chevron" />
          </button>
        </td>

        <td className="rooms-cell-room">
          <div className="rooms-room-name">{room.room_name}</div>
          <div className="rooms-room-meta">
            <span>{room.room_type || "Uncategorized"}</span>
            <span className="rooms-dot" aria-hidden="true">·</span>
            <span>{room.location || "No location"}</span>
          </div>
        </td>

        <td className="rooms-cell-status" data-label="Status">
          <span
            className={`sa-dash-badge sa-dash-badge--${
              room.is_deleted ? "muted" : STATUS_TONE[room.status] || "muted"
            }`}
          >
            {room.is_deleted ? "Deleted" : STATUS_TEXT[room.status] || room.status}
          </span>
        </td>

        <td className="rooms-cell-live" data-label="Availability">
          {room.is_deleted ? (
            <span className="room-live room-live--off"><i aria-hidden="true" />Hidden from booking</span>
          ) : (
            <span className={`room-live room-live--${occupancy.tone}`}>
              <i aria-hidden="true" />
              {occupancy.label}
            </span>
          )}
        </td>

        <td className="rooms-cell-seats" data-label="Seats">{room.capacity}</td>
      </tr>

      {expanded && (
        <tr className="rooms-detail-row">
          <td colSpan={5} className="rooms-detail-cell">{detail}</td>
        </tr>
      )}
    </Fragment>
  );
}