import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import PageHeading from "@/components/PageHeading.jsx";
import "./reservation.css";
import API_URL from "@/config/api.js";
import { useAuth } from "@/context/useAuth.js";

// ---------- Dates ----------
const key = (d) => d.toLocaleDateString("en-CA"); // local YYYY-MM-DD
const day = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d;
};
const NOW = new Date();
const TODAY = key(NOW);
const NOW_H = Math.ceil((NOW.getHours() + NOW.getMinutes() / 60) * 2) / 2;
const diff = (d) =>
  Math.round((new Date(`${d}T00:00`) - new Date(`${TODAY}T00:00`)) / 864e5);
const mon = (d, m) => d.toLocaleDateString([], { month: m });
const dateLabel = (d) =>
  new Date(`${d}T00:00`).toLocaleDateString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
  });

// ---------- Booking rules ----------
const START = 7,
  END = 19,
  STEP = 0.5,
  MAX_HRS = 3,
  MAX_AHEAD = 60,
  MAX_CARDS = 5,
  MIN_PURPOSE = 5;
const LAST = key(day(MAX_AHEAD));
const SLOTS = Array.from(
  { length: (END - START) / STEP },
  (_, i) => START + i * STEP,
);
const fmt = (h) =>
  `${Math.floor(h) % 12 || 12}:${h % 1 ? "30" : "00"} ${h < 12 ? "AM" : "PM"}`;
const hrs = (h) => (h < 1 ? `${h * 60} min` : `${h} hr${h > 1 ? "s" : ""}`);
const within = (list, h) => list.some((r) => h >= r.from && h < r.to);
const overlap = (a, b) => a.from < b.to && a.to > b.from;
const LABEL = {
  incomplete: "Incomplete",
  available: "Ready",
  conflict: "Conflict",
};
const RULES = [
  `Open ${fmt(START)} – ${fmt(END)}`,
  `Max ${MAX_HRS} hours per reservation`,
  `Book up to ${MAX_AHEAD} days ahead`,
  `Up to ${MAX_CARDS} requests per submission`,
  "On the time bar, click a start slot, then an end slot. Click the start again to remove it",
  "Only reservations added to the summary are submitted",
  "Each request is approved or rejected separately",
];

const taken = (booked, room, d) => booked[`${room}|${d}`] || [];
const isFull = (room, d, booked) => {
  if (d === TODAY && NOW_H >= END) return true;

  const reservations = taken(booked, room, d)
    .map((b) => ({
      from: Math.max(b.from, START),
      to: Math.min(b.to, END),
    }))
    .filter((b) => b.from < b.to)
    .sort((a, b) => a.from - b.from);

  let covered = 0;
  let start = null;
  let end = null;

  for (const reservation of reservations) {
    if (start === null) {
      start = reservation.from;
      end = reservation.to;
    } else if (reservation.from <= end) {
      end = Math.max(end, reservation.to);
    } else {
      covered += end - start;
      start = reservation.from;
      end = reservation.to;
    }
  }

  if (start !== null) covered += end - start;

  return covered >= END - START;
};

// ---------- Card logic (every card is stored and validated on its own) ----------
// open = expanded, added = included in the summary
let uid = 0;
const blank = (room, date, people = "") => ({
  id: ++uid,
  room,
  date,
  start: null,
  len: 1,
  purpose: "",
  people,
  week: Math.floor(diff(date) / 7) * 7,
  open: true,
  added: false,
});
// First open day after `from` for that room, so a new card doesn't start on a duplicate date
const nextFree = (room, from, booked) => {
  for (let n = diff(from) + 1; n <= MAX_AHEAD; n++) {
    if (!isFull(room, key(day(n)), booked)) {
      return key(day(n));
    }
  }

  return from;
};

// Ranges held by the user's OTHER cards for the same room and date
const blocks = (cards, c) =>
  cards
    .filter(
      (o) =>
        o.id !== c.id &&
        o.room === c.room &&
        o.date === c.date &&
        o.start != null,
    )
    .map((o) => ({ from: o.start, to: o.start + o.len }));
const busy = (cards, c, h, booked) =>
  within(taken(booked, c.room, c.date), h) ||
  within(blocks(cards, c), h) ||
  (c.date === TODAY && h < NOW_H);

const maxLen = (cards, c, h, booked) => {
  let m = 0;

  while (m < MAX_HRS && h + m < END && !busy(cards, c, h + m, booked)) {
    m += STEP;
  }

  return m;
};
// After a room/date change, keep the time only if it still fits
const refit = (list, id, booked) =>
  list.map((c) => {
    if (c.id !== id || c.start == null) return c;

    const m = maxLen(list, c, c.start, booked);

    return m ? { ...c, len: Math.min(c.len, m) } : { ...c, start: null };
  });

function check(cards, c, rooms, booked) {
  const room = rooms[c.room] || {};
  const t = c.start != null;
  const me = { from: c.start, to: c.start + c.len };
  const hit = taken(booked, c.room, c.date).find((b) => overlap(me, b));
  const clash = blocks(cards, c).find((b) => overlap(me, b));

  const err =
    c.date < TODAY || (t && c.date === TODAY && c.start < NOW_H)
      ? "That time has already passed."
      : diff(c.date) > MAX_AHEAD
        ? `Bookings open up to ${MAX_AHEAD} days ahead.`
        : t && (me.from < START || me.to > END)
          ? "Outside booking hours (7 AM – 7 PM)."
          : t && c.len > MAX_HRS
            ? "Maximum is 3 hours per reservation."
            : t && hit
              ? `Already reserved ${fmt(hit.from)}–${fmt(hit.to)}.`
              : t && clash
                ? "Overlaps another request in this submission."
                : +c.people > room.cap
                  ? `Over capacity (max ${room.cap}).`
                  : "";

  if (err) return ["conflict", err];

  const missing = [
    !t && "a time",
    c.purpose.trim().length < MIN_PURPOSE && "a purpose",
    !c.people && "attendees",
  ].filter(Boolean);

  return missing.length
    ? ["incomplete", `Add ${missing.join(", ")}.`]
    : ["available", "Ready to add to your summary."];
}

// ---------- One reservation card ----------
function Card({
  c,
  i,
  cards,
  rooms,
  booked,
  status,
  msg,
  canRemove,
  onToggle,
  onRemove,
  onPatch,
  onDate,
}) {
  const room = rooms[c.room] || {};
  const has = c.start != null;
  const end = c.start + c.len;
  const days = Array.from({ length: 7 }, (_, n) => day(c.week + n));
  const [a, b] = [days[0], days[6]];
  const month =
    a.getMonth() === b.getMonth()
      ? `${mon(a, "long")} ${a.getFullYear()}`
      : `${mon(a, "short")} – ${mon(b, "short")} ${b.getFullYear()}`;

  const mine = has ? [{ from: c.start, to: end }] : [];
  const others = blocks(cards, c);
  const edges = [...mine, ...others];
  const cls = (h) =>
    within(taken(booked, c.room, c.date), h)
      ? "taken"
      : within(others, h)
        ? "added"
        : within(mine, h)
          ? "picking"
          : c.date === TODAY && h < NOW_H
            ? "off"
            : "";
  const starts = SLOTS.filter((h) => !busy(cards, c, h, booked));
  const mx = has ? maxLen(cards, c, c.start, booked) : 0;
  const ends = Array.from(
    { length: mx / STEP },
    (_, n) => c.start + (n + 1) * STEP,
  );

  // Click a start slot, then an end slot (the end slot is included in the range)
  const pick = (h) => {
    if (!has) return onPatch({ start: h, len: STEP });
    if (h >= c.start && h < end) {
      if (c.len === STEP) return onPatch({ start: null }); // single slot: toggle it off
      if (h === c.start) return onPatch({ start: end - STEP, len: STEP }); // start removed: the end becomes the new start
      if (h === end - STEP) return onPatch({ len: STEP }); // end removed: the start stays
      return onPatch({ len: h + STEP - c.start }); // inside the range: move the end here
    }
    const [from, to] = h < c.start ? [h, end] : [c.start, h + STEP];
    const fits =
      to - from <= MAX_HRS &&
      SLOTS.filter((x) => x >= from && x < to).every(
        (x) => !busy(cards, c, x, booked),
      );
    onPatch(fits ? { start: from, len: to - from } : { start: h, len: STEP }); // can't join them: restart here
  };

  return (
    <article className={`res-card res-rcard${c.open ? " open" : ""}`}>
      <div className="res-rhead">
        <button
          type="button"
          className="res-rtoggle"
          aria-expanded={c.open}
          onClick={onToggle}
        >
          <span className="res-num">{i + 1}</span>
          <span className="res-rsum">
            <b>
              {dateLabel(c.date)} ·{" "}
              {has ? `${fmt(c.start)}–${fmt(end)}` : "No time yet"}
            </b>
            <small>
              {[room.name, c.purpose.trim(), c.people && `${c.people} people`]
                .filter(Boolean)
                .join(" · ")}
            </small>
          </span>
          <span className={`res-badge ${status}`}>
            {c.added && status === "available" ? "Added ✓" : LABEL[status]}
          </span>
          <span className="res-chev" aria-hidden="true">
            ▾
          </span>
        </button>
        {canRemove && (
          <button
            type="button"
            className="res-link res-x"
            onClick={onRemove}
            aria-label={`Remove reservation ${i + 1}`}
          >
            ✕
          </button>
        )}
      </div>

      <div className="res-collapse">
        <div className="res-clip">
          <div className="res-rbody">
            <label>
              Room
              <select
                value={c.room}
                onChange={(e) => onPatch({ room: e.target.value })}
              >
                {Object.entries(rooms).map(([k, r]) => (
                  <option key={k} value={k}>
                    {r.name} · up to {r.cap}
                  </option>
                ))}
              </select>
            </label>

            <div>
              <div className="res-monthrow">
                <span>{month}</span>
                <input
                  type="date"
                  min={TODAY}
                  max={LAST}
                  value={c.date}
                  aria-label="Jump to date"
                  onChange={(e) =>
                    e.target.value >= TODAY &&
                    e.target.value <= LAST &&
                    onDate(e.target.value)
                  }
                />
              </div>
              <div className="res-strip-wrap">
                <button
                  type="button"
                  className="res-strip-nav"
                  disabled={c.week === 0}
                  onClick={() => onPatch({ week: c.week - 7 })}
                  aria-label="Previous week"
                >
                  ‹
                </button>
                <div className="res-strip">
                  {days.map((d) => {
                    const k = key(d);
                    const off =
                      diff(k) > MAX_AHEAD || isFull(c.room, k, booked);
                    return (
                      <button
                        key={k}
                        type="button"
                        className={`res-day${k === c.date ? " active" : ""}`}
                        disabled={off}
                        title={off ? "Unavailable" : undefined}
                        onClick={() => onDate(k)}
                      >
                        <small>
                          {d.toLocaleDateString([], { weekday: "short" })}
                        </small>
                        <b>
                          {d.getDate() === 1
                            ? `${mon(d, "short")} 1`
                            : d.getDate()}
                        </b>
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  className="res-strip-nav"
                  disabled={c.week + 7 > MAX_AHEAD}
                  onClick={() => onPatch({ week: c.week + 7 })}
                  aria-label="Next week"
                >
                  ›
                </button>
              </div>
            </div>

            <div>
              <ul className="res-legend">
                <li>
                  <i className="res-sw" />
                  Available
                </li>
                <li>
                  <i className="res-sw res-sw-pick" />
                  This request
                </li>
                <li>
                  <i className="res-sw res-sw-add" />
                  Your other requests
                </li>
                <li>
                  <i className="res-sw res-sw-taken" />
                  Reserved
                </li>
              </ul>
              <div className="res-bar-scroll">
                <div className="res-bar-inner">
                  <div
                    className="res-bar"
                    role="group"
                    aria-label={`Time slots for reservation ${i + 1}`}
                  >
                    {SLOTS.map((h) => {
                      const k = cls(h);
                      const edge = k === "picking" || k === "added";
                      return (
                        <button
                          key={h}
                          type="button"
                          disabled={busy(cards, c, h, booked)}
                          title={fmt(h)}
                          aria-label={fmt(h)}
                          aria-pressed={has && h >= c.start && h < end}
                          className={`res-slot ${k}${edge && edges.some((r) => r.from === h) ? " first" : ""}${edge && edges.some((r) => r.to === h + STEP) ? " last" : ""}`}
                          onClick={() => pick(h)}
                        />
                      );
                    })}
                  </div>
                  <div className="res-axis">
                    {SLOTS.filter((h) => h % 1 === 0).map((h) => (
                      <span key={h}>
                        {h === START ? "7 AM" : h === 12 ? "12 PM" : h % 12}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="res-dur">
              <label>
                Start
                <select
                  value={has ? c.start : ""}
                  onChange={(e) =>
                    onPatch(
                      e.target.value === ""
                        ? { start: null }
                        : {
                          start: +e.target.value,
                          len: Math.min(
                            c.len,
                            maxLen(cards, c, +e.target.value, booked),
                          ),
                        },
                    )
                  }
                >
                  <option value="">Start</option>
                  {starts.map((h) => (
                    <option key={h} value={h}>
                      {fmt(h)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                End
                <select
                  value={has ? end : ""}
                  disabled={!has}
                  onChange={(e) => onPatch({ len: +e.target.value - c.start })}
                >
                  {!has && <option value="">End</option>}
                  {ends.map((h) => (
                    <option key={h} value={h}>
                      {fmt(h)}
                    </option>
                  ))}
                </select>
              </label>
              <p className="res-readout">
                {has
                  ? `${hrs(c.len)} · ${fmt(c.start)} – ${fmt(end)}`
                  : "Click a slot for the start, then another for the end."}
              </p>
            </div>

            <label>
              Purpose
              <textarea
                rows="2"
                value={c.purpose}
                onChange={(e) => onPatch({ purpose: e.target.value })}
                placeholder="e.g. Research meeting, lecture session, group study"
              />
            </label>
            <label>
              Number of attendees (max {room.cap})
              <input
                type="number"
                min="1"
                max={room.cap}
                value={c.people}
                onChange={(e) =>
                  onPatch({
                    people:
                      e.target.value &&
                      String(Math.min(room.cap, Math.max(1, +e.target.value))),
                  })
                }
              />
            </label>

            <div className="res-foot">
              <p className={status === "conflict" ? "res-warn" : "res-note"}>
                {c.added ? "Added to your summary." : msg}
              </p>
              <button
                type="button"
                className={`res-add-btn${c.added ? " ghost" : ""}`}
                disabled={!c.added && status !== "available"}
                onClick={() =>
                  onPatch(
                    c.added ? { added: false } : { added: true, open: false },
                  )
                }
              >
                {c.added ? "Remove" : "Add"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

// ---------- Page ----------
export default function Reservation() {
  const [params] = useSearchParams();
  const { role, user } = useAuth();
  const userCollegeId = user?.college_id ?? user?.collegeId ?? null;
  const isFaculty = String(role ?? "").trim().toLowerCase() === "faculty";
  const browseRoomsPath = isFaculty ? "/faculty-dashboard" : "/userRoom";
  const myReservationsPath = isFaculty ? "/faculty-my-reservations" : "/my-reservations";

  // Pre-load from sessionStorage cache if available so UI appears immediately
  const getInitialRooms = () => {
    try {
      const cached = sessionStorage.getItem("roomreserve_rooms_cache");
      return cached ? JSON.parse(cached) : {};
    } catch {
      return {};
    }
  };

  const initialRooms = getInitialRooms();
  const [rooms, setRooms] = useState(initialRooms);
  const [loadingRooms, setLoadingRooms] = useState(Object.keys(initialRooms).length === 0);
  const [roomsError, setRoomsError] = useState("");

  const [booked, setBooked] = useState({});
  const [loadingAvailability, setLoadingAvailability] = useState(true);
  const [availabilityError, setAvailabilityError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadRooms() {
      try {
        const response = await fetch(`${API_URL}/rooms`, {
          credentials: "include",
        });

        if (!response.ok) {
          throw new Error(`Failed to load rooms (${response.status})`);
        }

        const data = await response.json();
        const allowedRooms = userCollegeId != null
          ? data.filter(
              (room) =>
                room.college_id == null ||
                Boolean(room.is_shared) ||
                Number(room.college_id) === Number(userCollegeId),
            )
          : data;

        const mappedRooms = Object.fromEntries(
          allowedRooms.map((room) => [
            String(room.room_id),
            {
              id: room.room_id,
              name: room.room_name,
              cap: room.capacity,
              place: room.location,
              type: "Room",
              desc: "Reserve this room for your academic activities.",
              tags: [],
            },
          ]),
        );

        try {
          sessionStorage.setItem(
            "roomreserve_rooms_cache",
            JSON.stringify(mappedRooms)
          );
        } catch {
          // A cache write failure does not affect reservations.
        }

        if (!cancelled) {
          setRooms(mappedRooms);
          setRoomsError("");
        }
      } catch (error) {
        if (!cancelled) {
          setRoomsError(error.message || "Unable to load rooms.");
        }
      } finally {
        if (!cancelled) setLoadingRooms(false);
      }
    }

    loadRooms();

    return () => {
      cancelled = true;
    };
  }, [userCollegeId]);

  useEffect(() => {
    let cancelled = false;

    async function loadAvailability() {
      try {
        const response = await fetch(`${API_URL}/reservations/availability`, {
          credentials: "include",
        });

        if (!response.ok) {
          throw new Error(`Failed to load availability (${response.status})`);
        }

        const data = await response.json();

        const mappedAvailability = {};

        data.forEach((reservation) => {
          const key = `${reservation.room_id}|${reservation.reservation_date}`;

          const toHours = (time) => {
            const [hours, minutes] = time.split(":").map(Number);
            return hours + minutes / 60;
          };

          if (!mappedAvailability[key]) {
            mappedAvailability[key] = [];
          }

          mappedAvailability[key].push({
            from: toHours(reservation.start_time),
            to: toHours(reservation.end_time),
          });
        });

        if (!cancelled) {
          setBooked(mappedAvailability);
          setAvailabilityError("");
        }
      } catch (error) {
        if (!cancelled) {
          setAvailabilityError(
            error.message || "Unable to load reservation availability.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingAvailability(false);
        }
      }
    }

    loadAvailability();

    return () => {
      cancelled = true;
    };
  }, []);

  const code = params.get("room") || "";
  const wanted = params.get("date"); // may arrive from the Find a room filter
  const first = wanted >= TODAY ? wanted : key(day(NOW_H >= END ? 1 : 0));

  const [cards, setCards] = useState(() => {
    const c = blank(code, first);
    const [from, to] = [params.get("from"), params.get("to")];
    return [
      wanted === first && from
        ? {
          ...c,
          start: +from,
          len: Math.min(MAX_HRS, Math.max(STEP, to ? +to - +from : 1)),
        }
        : c,
    ];
  });

  useEffect(() => {
    const roomIds = Object.keys(rooms);

    if (roomIds.length === 0) return;

    const timer = setTimeout(() => {
      setCards((current) =>
        current.map((card, index) => {
          if (index !== 0 && rooms[card.room]) return card;

          if (rooms[card.room]) return card;

          const requestedRoom = params.get("room");
          const initialRoom =
            requestedRoom && rooms[requestedRoom] ? requestedRoom : roomIds[0];

          return { ...card, room: initialRoom };
        }),
      );
    }, 0);
    return () => clearTimeout(timer);
  }, [rooms, params]);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(null);
  const active = cards.find((c) => c.open) || cards[0];
  if (loadingRooms) {
    return <div className="res">Loading rooms...</div>;
  }

  if (roomsError) {
    return <div className="res">Unable to load rooms: {roomsError}</div>;
  }

  if (Object.keys(rooms).length === 0) {
    return <div className="res">No rooms are currently available.</div>;
  }

  const room = rooms[active?.room] || { tags: [] };
  const results = cards.map((c) => check(cards, c, rooms, booked));
  const added = cards
    .map((c, i) => ({ c, i, r: results[i] }))
    .filter((x) => x.c.added); // the summary
  const bad = added.find((x) => x.r[0] !== "available");
  const ok = added.length > 0 && !bad;
  const total = added.reduce(
    (s, x) => s + (x.c.start != null ? x.c.len : 0),
    0,
  );
  const waiting = cards.length - added.length;

  const update = (id, p) =>
    setCards((list) => {
      let next = list.map((c) => (c.id === id ? { ...c, ...p } : c));
      if ("room" in p || "date" in p)
        next = next.reduce((l, c) => refit(l, c.id, booked), next);
      return next;
    });
  const add = () => {
    const last = cards[cards.length - 1];
    const selectedRoom = active?.room || Object.keys(rooms)[0];

    setCards([
      ...cards,
      blank(selectedRoom, nextFree(selectedRoom, last.date, booked)),
    ]);
  };


  const submit = async (ev) => {
    ev.preventDefault();

    if (sending || !ok || loadingAvailability || availabilityError) {
      return;
    }

    setSending(true);

    const submitted = [];

    try {

      for (const { c } of added) {
        const toTime = (hours) => {
          const h = Math.floor(hours);
          const minutes = Math.round((hours - h) * 60);

          return `${String(h).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
        };

        const response = await fetch(`${API_URL}/reservations`, {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            room_id: Number(c.room),
            reservation_date: c.date,
            start_time: toTime(c.start),
            end_time: toTime(c.start + c.len),
            purpose: c.purpose.trim(),
            attendee_count: Number(c.people),
          }),
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(
            data.error || `Reservation failed (${response.status}).`,
          );
        }

        submitted.push(c);
      }

      setDone(submitted);
    } catch (error) {
      if (submitted.length > 0) {
        setDone(submitted);

        window.alert(
          `${submitted.length} reservation(s) were saved successfully before the error: ${error.message}`,
        );
      } else {
        window.alert(error.message || "Failed to submit reservations.");
      }
    } finally {
      setSending(false);
    }
  };

  const closeSubmitted = () => {
    const submittedIds = new Set(done.map(({ id }) => id));
    setCards((current) => {
      const remaining = current.filter((card) => !submittedIds.has(card.id));
      return remaining.length
        ? remaining
        : [blank(active?.room || Object.keys(rooms)[0], first)];
    });
    setDone(null);
  };

  return (
    <div className="res">
      {loadingAvailability && (
        <p role="status">Loading room availability...</p>
      )}

      {!loadingAvailability && availabilityError && (
        <p role="alert">{availabilityError}</p>
      )}
      <div className="res-main">
        <Link to={browseRoomsPath} className="res-back">
          ← All rooms
        </Link>
        <header>
          <p className="res-eyebrow">
            {active.room} · {room.type}
          </p>
          <PageHeading className="res-title" icon="room">{room.name}</PageHeading>
          <p className="res-meta">
            {room.place} · Up to {room.cap} people
          </p>
          <p className="res-desc">{room.desc}</p>
          <ul className="res-tags">
            {room.tags.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </header>

        <div className="res-listhead">
          <h2>
            Reservations{" "}
            <span>
              {cards.length}/{MAX_CARDS}
            </span>
          </h2>
          <button
            type="button"
            className="res-link"
            onClick={() =>
              setCards([blank(active?.room || Object.keys(rooms)[0], first)])
            }
          >
            Clear all
          </button>
        </div>

        <div className="res-cardlist">
          {cards.map((c, i) => (
            <Card
              key={c.id}
              c={c}
              i={i}
              cards={cards}
              rooms={rooms}
              booked={booked}
              status={results[i][0]}
              msg={results[i][1]}
              canRemove={cards.length > 1}
              onToggle={() => update(c.id, { open: !c.open })}
              onRemove={() => setCards(cards.filter((o) => o.id !== c.id))}
              onPatch={(p) => update(c.id, p)}
              onDate={(d) =>
                update(c.id, { date: d, week: Math.floor(diff(d) / 7) * 7 })
              }
            />
          ))}
        </div>

        {cards.length < MAX_CARDS && (
          <button type="button" className="res-dashed" onClick={add}>
            + Add Another Reservation
          </button>
        )}
      </div>

      <aside className="res-side">
        <form className="res-card res-form" onSubmit={submit}>
          <h2>Summary</h2>
          {added.length === 0 ? (
            <p className="res-empty">Nothing added yet.</p>
          ) : (
            <ul className="res-times">
              {added.map(({ c, i, r }) => (
                <li key={c.id}>
                  <button
                    type="button"
                    className="res-sumrow"
                    onClick={() => update(c.id, { open: true })}
                  >
                    <span>
                      {i + 1}. {dateLabel(c.date)}
                      {c.start != null &&
                        `, ${fmt(c.start)}–${fmt(c.start + c.len)}`}
                    </span>
                    <span className={`res-badge ${r[0]}`}>{LABEL[r[0]]}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="res-total">
            <span>
              {added.length} reservation{added.length === 1 ? "" : "s"}
            </span>
            <span>{hrs(total)} total</span>
          </p>
          <button
            type="submit"
            className="res-submit"
            disabled={!ok || sending || loadingAvailability || !!availabilityError}
          >
            {sending
              ? "Submitting…"
              : `Submit ${added.length} reservation${added.length === 1 ? "" : "s"}`}
          </button>
          <p className="res-note">
            {!added.length
              ? "Add at least one reservation to submit."
              : bad
                ? `Reservation ${bad.i + 1}: ${bad.r[1]}`
                : waiting
                  ? `${waiting} not added yet, so ${waiting === 1 ? "it" : "they"} won't be submitted.`
                  : "Each request is reviewed separately."}
          </p>
        </form>

        <section className="res-card">
          <h2>Rules</h2>
          <ul className="res-rules">
            {RULES.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </section>
      </aside>

      {/* Request Submitted Modal */}
      {done && (
        <div className="res-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="submitted-title">
          <div className="res-modal-box">
            <div className="res-modal-icon-wrap" aria-hidden="true">
              <svg className="res-check-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 52 52">
                <circle className="res-check-circle" cx="26" cy="26" r="25" />
                <path className="res-check-path" d="M14.1 27.2l7.1 7.2 16.7-16.8" />
              </svg>
            </div>

            <h2 id="submitted-title" className="res-modal-title">Request submitted</h2>
            <p className="res-modal-subtitle">
              {done.length > 1
                ? `${done.length} reservations have been submitted and are pending approval.`
                : "Your reservation request has been submitted and is pending approval."}
            </p>

            <div className="res-modal-summary">
              {done.map((c) => (
                <div key={c.id} className="res-modal-item">
                  <strong>{(rooms[c.room] || {}).name || `Room ${c.room}`}</strong>
                  <span>{dateLabel(c.date)} · {fmt(c.start)} – {fmt(c.start + c.len)}</span>
                </div>
              ))}
            </div>

            <div className="res-modal-actions">
              <Link to={myReservationsPath} className="res-btn-view">
                View reservations
              </Link>
              <button
                type="button"
                className="res-btn-close"
                onClick={closeSubmitted}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}