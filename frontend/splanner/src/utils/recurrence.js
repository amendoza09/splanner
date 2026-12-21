import { format, getDaysInMonth } from 'date-fns';

// Date rules for repeating events. backend/recurrence.py applies the same rules
// to validate edits, so a change here needs the same change there.
//
// Dates are "yyyy-MM-dd" strings, which compare correctly as text. Day counts go
// through UTC so a daylight-saving change can't make a day 23 or 25 hours long.

export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const UNITS = { daily: "day", weekly: "week", monthly: "month", yearly: "year" };
const MAX_INTERVAL = 99;
const MAX_COUNT = 365;
const LAST_DATE = "9999-12-31";

const parts = (key) => key.split("-").map(Number);
const dayNumber = (key) => { const [y, m, d] = parts(key); return Date.UTC(y, m - 1, d) / 86400000; };
const keyOf = (number) => new Date(number * 86400000).toISOString().slice(0, 10);
export const weekdayOf = (key) => new Date(dayNumber(key) * 86400000).getUTCDay();

export const occursOn = (repeat, startKey, key, skips = []) => {
  if (key < startKey || (repeat.until && key > repeat.until) || skips.includes(key)) return false;
  const daysApart = dayNumber(key) - dayNumber(startKey);
  const [y, m, d] = parts(key);
  const [startY, startM, startD] = parts(startKey);
  switch (repeat.freq) {
    case "daily":
      return daysApart % repeat.interval === 0;
    case "weekly": {
      if (!(repeat.days ?? [weekdayOf(startKey)]).includes(weekdayOf(key))) return false;
      // Counted between Sundays, so every chosen day of a week is in or out together.
      return ((daysApart + weekdayOf(startKey) - weekdayOf(key)) / 7) % repeat.interval === 0;
    }
    case "monthly":
      return d === startD && ((y - startY) * 12 + m - startM) % repeat.interval === 0;
    case "yearly":
      return d === startD && m === startM && (y - startY) % repeat.interval === 0;
    default:
      return false;
  }
};

// Replaces each repeating event with one copy per date it falls on within `days`
// (Date objects). `occurrence` records which date a copy stands for.
export const expandEvents = (events, days) => {
  const keys = days.map(day => format(day, 'yyyy-MM-dd'));
  return events.flatMap(event => {
    if (!event.repeat) return [event];
    const startKey = event.start_time.slice(0, 10);
    return keys.filter(key => occursOn(event.repeat, startKey, key, event.skips)).map(key => ({
      ...event,
      start_time: key + event.start_time.slice(10),
      end_time: key + event.end_time.slice(10),
      occurrence: key,
    }));
  });
};

// ── Form state ──────────────────────────────────────────────────────────────

export const NO_REPEAT = {
  preset: "none", freq: "weekly", interval: "1", days: [], end: "never", until: "", count: "10",
};

const isMonToFri = (days) => days?.join() === "1,2,3,4,5";

export const repeatToForm = (repeat, startKey) => {
  if (!repeat) return NO_REPEAT;
  let preset = "custom";
  if (repeat.interval === 1) {
    if (repeat.freq !== "weekly") preset = repeat.freq;
    else if (isMonToFri(repeat.days)) preset = "weekdays";
    else if (repeat.days?.join() === String(weekdayOf(startKey))) preset = "weekly";
  }
  return {
    ...NO_REPEAT,
    preset,
    freq: repeat.freq,
    interval: String(repeat.interval),
    // The event's own weekday is always included, so it isn't stored here. That
    // way, moving the event to another day also moves that part of the rule.
    days: (repeat.days ?? []).filter(day => day !== weekdayOf(startKey)),
    end: repeat.until ? "on" : "never",
    until: repeat.until ?? "",
  };
};

// The date of the `count`th occurrence.
export const nthDate = (repeat, startKey, count) => {
  const { freq, interval } = repeat;
  if (freq === "daily") return keyOf(dayNumber(startKey) + (count - 1) * interval);
  let found = 0;
  if (freq === "weekly") {
    for (let n = dayNumber(startKey); ; n++) {
      if (occursOn(repeat, startKey, keyOf(n)) && ++found === count) return keyOf(n);
    }
  }
  const [y, m, d] = parts(startKey);
  const step = freq === "monthly" ? interval : interval * 12;
  for (let months = m - 1; ; months += step) {
    const year = y + Math.floor(months / 12);
    if (year > 9999) return LAST_DATE;
    if (d <= getDaysInMonth(new Date(year, months % 12, 1)) && ++found === count) {
      return `${year}-${String(months % 12 + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    }
  }
};

const isWhole = (value, max) => /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= max;

// A message for the user when the form can't be saved, otherwise null.
export const repeatError = (form, startKey, endKey) => {
  if (form.preset === "none") return null;
  if (startKey !== endKey) return "Repeating events must start and end on the same day";
  if (form.preset === "custom" && !isWhole(form.interval, MAX_INTERVAL)) return `Repeat every 1 to ${MAX_INTERVAL}`;
  if (form.end === "on" && !form.until) return "Choose the date the repeat ends";
  if (form.end === "on" && form.until < startKey) return "The repeat can't end before the event";
  if (form.end === "after" && !isWhole(form.count, MAX_COUNT)) return `End after 1 to ${MAX_COUNT} times`;
  return null;
};

// What the API stores, or null when the event doesn't repeat. "After N times" is
// saved as the date of the last one.
export const formToRepeat = (form, startKey) => {
  if (form.preset === "none") return null;
  const custom = form.preset === "custom";
  const freq = custom ? form.freq : { weekdays: "weekly" }[form.preset] ?? form.preset;
  let days = null;
  if (form.preset === "weekdays") days = [1, 2, 3, 4, 5];
  else if (freq === "weekly") {
    days = [...new Set([...(custom ? form.days : []), weekdayOf(startKey)])].sort();
  }
  const repeat = { freq, interval: custom ? Number(form.interval) : 1, days, until: null };
  if (form.end === "on") repeat.until = form.until;
  if (form.end === "after") repeat.until = nthDate(repeat, startKey, Number(form.count));
  return repeat;
};

const dateLabel = (key, pattern) => format(new Date(`${key}T00:00:00`), pattern);

export const presetOptions = (startKey) => [
  ["none", "Doesn't repeat"],
  ["daily", "Every day"],
  ["weekdays", "Every weekday (Mon–Fri)"],
  ["weekly", startKey ? `Every week on ${WEEKDAY_NAMES[weekdayOf(startKey)]}` : "Every week"],
  ["monthly", startKey ? `Every month on the ${dateLabel(startKey, "do")}` : "Every month"],
  ["yearly", startKey ? `Every year on ${dateLabel(startKey, "MMM d")}` : "Every year"],
  ["custom", "Custom…"],
];

export const describeRepeat = (repeat, startKey) => {
  const { freq, interval, days, until } = repeat;
  let text = interval === 1 ? `Every ${UNITS[freq]}` : `Every ${interval} ${UNITS[freq]}s`;
  if (freq === "weekly") {
    if (interval === 1 && isMonToFri(days)) text = "Every weekday";
    else text += ` on ${(days ?? [weekdayOf(startKey)]).map(day => WEEKDAYS[day]).join(", ")}`;
  }
  if (freq === "monthly") text += ` on the ${dateLabel(startKey, "do")}`;
  if (freq === "yearly") text += ` on ${dateLabel(startKey, "MMM d")}`;
  return until ? `${text}, until ${dateLabel(until, "MMM d, yyyy")}` : text;
};

// Which dates an edit can apply to. A new date or rule only makes sense from the
// tapped date onward, except that a new end date can also cover the whole series.
export const editScopes = (oldRepeat, form, oldKey, newKey) => {
  const before = formToRepeat(repeatToForm(oldRepeat, oldKey), oldKey);
  const after = formToRepeat(form, oldKey);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const ruleChanged = !same(before, after);
  const onlyEndChanged = after !== null && same({ ...before, until: null }, { ...after, until: null });
  return [
    !ruleChanged && "one",
    "following",
    oldKey === newKey && (!ruleChanged || onlyEndChanged) && "all",
  ].filter(Boolean);
};
