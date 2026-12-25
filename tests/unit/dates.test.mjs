import assert from "node:assert/strict";
import test from "node:test";
import {
  parseCalendarDate,
  getDayDifference,
  getYearAxis,
  getTimelineEntry,
  isOverdue,
  isDateRangeValid,
  isValidWallTime,
} from "../../src/dates.js";

test("calendar dates include early years and the Gregorian leap year exceptions", () => {
  assert.equal(parseCalendarDate("0001-01-01").year, 1);
  assert.equal(getYearAxis(99).span, 365);
  assert.equal(getYearAxis(2000).span, 366);
  assert.equal(getYearAxis(1900).span, 365);
  for (const date of [
    "0000-01-01",
    "2026-02-29",
    "1900-02-29",
    "2026-01-01T25:00",
    "2026-02-31T12:00",
  ]) {
    assert.equal(parseCalendarDate(date), null);
  }
});

test("calendar days count midnight boundaries independently of daylight saving time", () => {
  assert.equal(getDayDifference("2026-03-28T23:59", "2026-03-30T00:01"), 2);
  assert.equal(getDayDifference("2026-10-24T11:00", "2026-10-25T11:00"), 1);
  assert.equal(getDayDifference("2024-02-28T16:00", "2024-03-01T10:00"), 2);
});

test("a deadline is overdue only after the actual instant and only for active tasks", () => {
  const dueAt = "2026-06-01T10:00";
  const now = Date.parse(dueAt);
  assert.equal(isDateRangeValid(dueAt, dueAt), true);
  assert.equal(isDateRangeValid(dueAt, "2026-06-01T09:59"), false);
  assert.equal(isOverdue({ dueAt }, now), false);
  assert.equal(isOverdue({ dueAt }, now + 1), true);
  assert.equal(isOverdue({ dueAt, completed: true }, now + 1), false);
});

test("half-open timeline clips years and distinguishes points from same-day ranges", () => {
  const startAt = "2023-12-31T13:00";
  const dueAt = "2025-01-01T00:00";
  const range = getTimelineEntry({ startAt, dueAt }, 2024);
  assert.equal(range.left, 0);
  assert.equal(range.width, 100);
  assert.equal(range.continuesBefore, true);
  assert.equal(range.continuesAfter, false);
  assert.equal(getTimelineEntry({ startAt, dueAt }, 2025), null);
  assert.equal(getTimelineEntry({ dueAt }, 2025).type, "due");
  assert.equal(getTimelineEntry({ startAt }, 2023).type, "start");
  assert.equal(
    getTimelineEntry({ startAt, dueAt: startAt }, 2023).type,
    "single",
  );
});

test("Warsaw spring gaps block form submissions but not historical records", () => {
  const previous = process.env.TZ;
  try {
    process.env.TZ = "Europe/Warsaw";
    assert.equal(isValidWallTime(null), true);
    assert.equal(isValidWallTime(""), true);
    assert.equal(isValidWallTime("2026-03-29T01:59"), true);
    assert.equal(isValidWallTime("2026-03-29T02:30"), false);
    assert.equal(isValidWallTime("2026-03-29T03:00"), true);
    assert.equal(isValidWallTime("2026-10-25T02:30"), true);
    assert.equal(isValidWallTime("2026-02-29T01:00"), false);
    assert.equal(isDateRangeValid(null, "2026-03-29T02:30"), true);
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});

test("a range ending after midnight on January 1 shows a point in the new year", () => {
  const startAt = "2026-12-30T12:00";
  const midnight = { startAt, dueAt: "2027-01-01T00:00:00.000" };
  assert.equal(getTimelineEntry(midnight, 2027), null);
  for (const dueAt of ["2027-01-01T18:00", "2027-01-01T00:00:00.001"]) {
    const task = { startAt, dueAt };
    const point = getTimelineEntry(task, 2027);
    assert.equal(point?.type, "single");
    assert.equal(point.left, 0);
    assert.equal(point.width, 0);
    assert.equal(point.continuesBefore, true);
    assert.equal(getTimelineEntry(task, 2026).continuesAfter, true);
  }
});

test("saved wall time ordering includes optional seconds and milliseconds", () => {
  assert.equal(
    isDateRangeValid("2026-03-29T02:45:00.000", "2026-03-29T02:45"),
    true,
  );
  assert.equal(
    isDateRangeValid("2026-03-29T02:45:00.1", "2026-03-29T02:45:00.099"),
    false,
  );
  assert.equal(isDateRangeValid("2026-03-29T03:15", "2026-03-29T02:45"), false);
});
