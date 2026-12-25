const DAY_MS = 86_400_000;

// Date.UTC treats years 0–99 as 1900–1999. Setting the year explicitly also
// lets us use month 13 to compute December's exclusive end.
export function ordinal(year, month, day = 1) {
  const utc = new Date(0);
  return utc.setUTCFullYear(year, month - 1, day) / DAY_MS;
}

export function parseCalendarDate(value) {
  if (typeof value !== "string") return null;
  const match =
    /^(\d{4})-(\d{2})-(\d{2})(?:T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?)?$/.exec(
      value,
    );
  if (!match) return null;
  const [, year, month, day] = match.map(Number);
  if (year < 1 || month < 1 || month > 12 || day < 1) return null;
  const date = ordinal(year, month, day);
  if (date >= ordinal(year, month + 1)) return null;
  return { year, month, day, ordinal: date };
}

export function getToday(now = new Date()) {
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const day = now.getDate();
  return { year, month, day, ordinal: ordinal(year, month, day) };
}

export function getDayDifference(startAt, dueAt) {
  const start = parseCalendarDate(startAt);
  const due = parseCalendarDate(dueAt);
  return start && due ? due.ordinal - start.ordinal : null;
}

function isLocalTime(value) {
  return (
    typeof value === "string" &&
    value.includes("T") &&
    !!parseCalendarDate(value)
  );
}

// Compare validated local timestamps by their stored components. Parsing them
// in the current zone could shift nonexistent hours after the user travels.
export function wallTimeKey(value) {
  if (!value) return "";
  const [whole, fraction = ""] = value.split(".");
  const seconds = whole.length === 16 ? whole + ":00" : whole;
  return seconds + "." + fraction.padEnd(3, "0");
}

export function isDateRangeValid(startAt, dueAt) {
  if (startAt && !isLocalTime(startAt)) return false;
  if (dueAt && !isLocalTime(dueAt)) return false;
  return !startAt || !dueAt || wallTimeKey(startAt) <= wallTimeKey(dueAt);
}

export function isOverdue(task, now = Date.now()) {
  return !task.completed && !!task.dueAt && Date.parse(task.dueAt) < now;
}

export function getYearAxis(year) {
  const start = ordinal(year, 1);
  const endExclusive = ordinal(year + 1, 1);
  return { start, endExclusive, span: endExclusive - start };
}

export function getTimelineEntry(task, year) {
  const start = parseCalendarDate(task.startAt);
  const due = parseCalendarDate(task.dueAt);
  if (!start && !due) return null;
  const axis = getYearAxis(year);
  const from = (start ?? due).ordinal;
  const to = (due ?? start).ordinal;
  if (from >= axis.endExclusive || to < axis.start || to < from) return null;
  const endsOnFirst = from < axis.start && to === axis.start;
  const afterMidnight = wallTimeKey(task.dueAt).slice(11) > "00:00:00.000";
  if (endsOnFirst && !afterMidnight) return null;
  const left = ((Math.max(from, axis.start) - axis.start) / axis.span) * 100;
  const right =
    ((Math.min(to, axis.endExclusive) - axis.start) / axis.span) * 100;
  if (start && due && !isDateRangeValid(task.startAt, task.dueAt)) return null;
  const type =
    start && due
      ? from === to || endsOnFirst
        ? "single"
        : "range"
      : start
        ? "start"
        : "due";
  return {
    type,
    left,
    width: right - left,
    continuesBefore: from < axis.start,
    continuesAfter:
      to > axis.endExclusive || (to === axis.endExclusive && afterMidnight),
  };
}

// A datetime-local field accepts nonexistent times during a daylight-saving
// jump. Reject normalization on input only: saved values may come from a
// different time zone. A repeated autumn hour uses the browser's first offset.
export function isValidWallTime(value) {
  if (value == null || value === "") return true;
  if (!isLocalTime(value)) return false;
  const local = new Date(value);
  return (
    local.getDate() === Number(value.slice(8, 10)) &&
    local.getHours() === Number(value.slice(11, 13)) &&
    local.getMinutes() === Number(value.slice(14, 16))
  );
}
