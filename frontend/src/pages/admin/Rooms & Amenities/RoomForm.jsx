import { useId, useState } from "react";
import {
  ROOM_STATUSES,
  STATUS_TEXT,
  amenityLabel,
  resolveRoomOption,
} from "./roomUtils.js";

export default function RoomForm({
  value,
  onChange,
  onSubmit,
  onCancel,
  submitLabel,
  saving,
  typeOptions,
  locationOptions,
  amenityOptions,
}) {
  const formId = useId();
  const [addingOption, setAddingOption] = useState({
    room_type: false,
    location: false,
    amenity: false,
  });
  const [optionDraft, setOptionDraft] = useState({
    room_type: "",
    location: "",
    amenity: "",
  });
  const [optionErrors, setOptionErrors] = useState({});
  const set = (key) => (event) => onChange({ ...value, [key]: event.target.value });

  const availableTypeOptions = [...new Set([...typeOptions, value.room_type].filter(Boolean))].sort();
  const availableLocationOptions = [...new Set([...locationOptions, value.location].filter(Boolean))].sort();
  const availableAmenityOptions = [...new Set([...amenityOptions, ...value.amenities])].sort();

  const toggleOptionInput = (field) => {
    setAddingOption((current) => ({ ...current, [field]: !current[field] }));
    setOptionDraft((current) => ({ ...current, [field]: "" }));
    setOptionErrors((current) => ({ ...current, [field]: "" }));
  };

  const updateOptionDraft = (field) => (event) => {
    setOptionDraft((current) => ({ ...current, [field]: event.target.value }));
    setOptionErrors((current) => ({ ...current, [field]: "" }));
  };

  const addOption = (field, options, applyOption, label) => {
    const option = resolveRoomOption(options, optionDraft[field]);
    if (!option) {
      setOptionErrors((current) => ({ ...current, [field]: `Enter a ${label}.` }));
      return;
    }

    applyOption(option);
    setOptionDraft((current) => ({ ...current, [field]: "" }));
    setOptionErrors((current) => ({ ...current, [field]: "" }));
    setAddingOption((current) => ({ ...current, [field]: false }));
  };

  const addOptionOnEnter = (event, field, options, applyOption, label) => {
    if (event.key === "Enter") {
      event.preventDefault();
      addOption(field, options, applyOption, label);
    }
  };

  const toggleAmenity = (amenity) => {
    onChange({
      ...value,
      amenities: value.amenities.includes(amenity)
        ? value.amenities.filter((item) => item !== amenity)
        : [...value.amenities, amenity],
    });
  };

  const addAmenity = (amenity) => {
    const alreadySelected = value.amenities.some(
      (item) => item.toLowerCase() === amenity.toLowerCase(),
    );
    if (!alreadySelected) {
      onChange({ ...value, amenities: [...value.amenities, amenity] });
    }
  };

  return (
    <form className="sa-dash-form" onSubmit={onSubmit}>
      <div className="sa-dash-field">
        <label htmlFor={`${formId}-room-name`}>Room name</label>
        <input
          id={`${formId}-room-name`}
          type="text"
          required
          maxLength={100}
          value={value.room_name}
          onChange={set("room_name")}
          placeholder="e.g. Conference C, Room 301"
        />
      </div>

      <div className="sa-dash-field-row">
        <div className="sa-dash-field">
          <label htmlFor={`${formId}-room-type`}>Room type</label>
          <select
            id={`${formId}-room-type`}
            required
            value={value.room_type}
            onChange={set("room_type")}
          >
            <option value="">Select a room type</option>
            {availableTypeOptions.map((type) => <option key={type} value={type}>{type}</option>)}
          </select>
          <button
            type="button"
            className="rooms-option-toggle"
            aria-expanded={addingOption.room_type}
            aria-controls={`${formId}-new-room-type`}
            onClick={() => toggleOptionInput("room_type")}
            disabled={saving}
          >
            {addingOption.room_type ? "Cancel" : "Add a room type"}
          </button>
          {addingOption.room_type && (
            <div className="rooms-option-adder" id={`${formId}-new-room-type`}>
              <input
                type="text"
                maxLength={50}
                value={optionDraft.room_type}
                onChange={updateOptionDraft("room_type")}
                onKeyDown={(event) =>
                  addOptionOnEnter(event, "room_type", availableTypeOptions, (roomType) => {
                    onChange({ ...value, room_type: roomType });
                  }, "room type")
                }
                placeholder="New room type"
                aria-label="New room type"
                aria-invalid={Boolean(optionErrors.room_type)}
              />
              <button
                type="button"
                className="sa-dash-btn sa-dash-btn--sm"
                onClick={() =>
                  addOption("room_type", availableTypeOptions, (roomType) => {
                    onChange({ ...value, room_type: roomType });
                  }, "room type")
                }
                disabled={saving}
              >
                Add
              </button>
              {optionErrors.room_type && (
                <span className="rooms-option-error" role="alert">{optionErrors.room_type}</span>
              )}
            </div>
          )}
        </div>
        <div className="sa-dash-field">
          <label htmlFor={`${formId}-room-location`}>Location</label>
          <select
            id={`${formId}-room-location`}
            required
            value={value.location}
            onChange={set("location")}
          >
            <option value="">Select a location</option>
            {availableLocationOptions.map((location) => (
              <option key={location} value={location}>{location}</option>
            ))}
          </select>
          <button
            type="button"
            className="rooms-option-toggle"
            aria-expanded={addingOption.location}
            aria-controls={`${formId}-new-room-location`}
            onClick={() => toggleOptionInput("location")}
            disabled={saving}
          >
            {addingOption.location ? "Cancel" : "Add a location"}
          </button>
          {addingOption.location && (
            <div className="rooms-option-adder" id={`${formId}-new-room-location`}>
              <input
                type="text"
                maxLength={100}
                value={optionDraft.location}
                onChange={updateOptionDraft("location")}
                onKeyDown={(event) =>
                  addOptionOnEnter(event, "location", availableLocationOptions, (location) => {
                    onChange({ ...value, location });
                  }, "location")
                }
                placeholder="New location"
                aria-label="New room location"
                aria-invalid={Boolean(optionErrors.location)}
              />
              <button
                type="button"
                className="sa-dash-btn sa-dash-btn--sm"
                onClick={() =>
                  addOption("location", availableLocationOptions, (location) => {
                    onChange({ ...value, location });
                  }, "location")
                }
                disabled={saving}
              >
                Add
              </button>
              {optionErrors.location && (
                <span className="rooms-option-error" role="alert">{optionErrors.location}</span>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="sa-dash-field-row">
        <div className="sa-dash-field">
          <label htmlFor={`${formId}-room-capacity`}>Capacity (seats)</label>
          <input
            id={`${formId}-room-capacity`}
            type="number"
            min="1"
            required
            value={value.capacity}
            onChange={set("capacity")}
          />
        </div>
        <div className="sa-dash-field">
          <label htmlFor={`${formId}-room-status`}>Room status</label>
          <select id={`${formId}-room-status`} value={value.status} onChange={set("status")}>
            {ROOM_STATUSES.map((status) => (
              <option key={status} value={status}>{STATUS_TEXT[status]}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="sa-dash-field">
        <div className="rooms-amenity-heading">
          <span className="rooms-field-label">Amenities</span>
          <button
            type="button"
            className="rooms-option-toggle"
            aria-expanded={addingOption.amenity}
            aria-controls={`${formId}-new-amenity`}
            onClick={() => toggleOptionInput("amenity")}
            disabled={saving}
          >
            {addingOption.amenity ? "Cancel" : "Add an amenity"}
          </button>
        </div>
        {addingOption.amenity && (
          <div className="rooms-option-adder" id={`${formId}-new-amenity`}>
            <input
              type="text"
              maxLength={50}
              value={optionDraft.amenity}
              onChange={updateOptionDraft("amenity")}
              onKeyDown={(event) =>
                addOptionOnEnter(event, "amenity", availableAmenityOptions, addAmenity, "amenity")
              }
              placeholder="New amenity"
              aria-label="New amenity"
              aria-invalid={Boolean(optionErrors.amenity)}
            />
            <button
              type="button"
              className="sa-dash-btn sa-dash-btn--sm"
              onClick={() =>
                addOption("amenity", availableAmenityOptions, addAmenity, "amenity")
              }
              disabled={saving}
            >
              Add
            </button>
            {optionErrors.amenity && (
              <span className="rooms-option-error" role="alert">{optionErrors.amenity}</span>
            )}
          </div>
        )}
        <div className="sa-dash-amenities-grid">
          {availableAmenityOptions.map((amenity) => (
            <label key={amenity} className="sa-dash-amenity-check">
              <input
                type="checkbox"
                checked={value.amenities.includes(amenity)}
                onChange={() => toggleAmenity(amenity)}
              />
              {amenityLabel(amenity)}
            </label>
          ))}
        </div>
      </div>

      <div className="sa-dash-form-actions">
        <button type="button" className="sa-dash-btn sa-dash-btn--sm sa-dash-btn--ghost" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
        <button type="submit" className="sa-dash-btn sa-dash-btn--sm" disabled={saving}>
          {saving ? "Saving…" : submitLabel}
        </button>
      </div>
    </form>
  );
}