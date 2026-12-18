import test from "node:test";
import assert from "node:assert/strict";
import { csvReport, measure, summary, type Entry } from "../src/metrics.js";

const rules = [{ min_work_minutes: 360, required_break_minutes: 30 }];
const entry: Entry = {
  id: "entry",
  user_id: "employee",
  clock_in: "2026-12-14T08:05Z",
  clock_out: "2026-12-14T17:35Z",
  shift_id: "shift",
  status: "pending",
  corrected_by: null,
  correction_note: null,
  breaks: [
    { id: "a", start_at: "2026-12-14T10:05Z", end_at: "2026-12-14T10:15Z" },
    { id: "b", start_at: "2026-12-14T12:00Z", end_at: "2026-12-14T12:20Z" },
  ],
  profiles: { weekly_target_hours: 40, name: "Mona" },
  shifts: { planned_start: "2026-12-14T08:00Z" },
};
test("net time subtracts breaks, overtime uses a fifth of weekly target, late compares planned start", () => {
  const result = measure(entry, rules, 0);
  assert.equal(result.worked_minutes, 540);
  assert.equal(result.break_minutes, 30);
  assert.equal(result.late_minutes, 5);
  assert.equal(result.overtime_minutes, 60);
  assert.equal(result.compliant, true);
});
test("required break starts at six elapsed hours and counts the running break", () => {
  const ongoing = {
    ...entry,
    clock_out: null,
    breaks: [
      { ...entry.breaks[0], start_at: "2026-12-14T13:45Z", end_at: null },
    ],
  };
  assert.equal(
    measure(ongoing, rules, Date.parse("2026-12-14T14:04:59Z"))
      .required_break_minutes,
    0,
  );
  const due = measure(ongoing, rules, Date.parse("2026-12-14T14:05Z"));
  assert.equal(due.required_break_minutes, 30);
  assert.equal(due.compliant, false);
  assert.equal(due.worked_minutes, 340);
  assert.equal(
    measure(ongoing, rules, Date.parse("2026-12-14T14:15Z")).compliant,
    true,
  );
});
test("split days count overtime only once and summaries split on Mondays and calendar months", () => {
  const split = {
    ...entry,
    clock_in: "2026-12-14T18:00Z",
    clock_out: "2026-12-14T19:00Z",
    shifts: null,
    breaks: [],
  };
  const sunday = {
    ...split,
    clock_in: "2026-12-13T23:00Z",
    clock_out: "2026-12-14T00:00Z",
  };
  const next = {
    ...split,
    clock_in: "2027-01-01T00:00Z",
    clock_out: "2027-01-01T01:00Z",
  };
  const entries = [split, sunday, entry, next];
  const daily = summary(entries, rules, "daily", 0);
  assert.deepEqual(daily[1], {
    date: "2026-12-14",
    user_id: "employee",
    name: "Mona",
    worked_minutes: 600,
    break_minutes: 30,
    overtime_minutes: 120,
    late_arrivals: 1,
  });
  assert.deepEqual(
    summary(entries, rules, "weekly", 0).map((r) => r.date),
    ["2026-12-07", "2026-12-14", "2026-12-28"],
  );
  assert.deepEqual(
    summary(entries, rules, "monthly", 0).map((r) => r.worked_minutes),
    [660, 60],
  );
});
test("CSV neutralizes spreadsheet formulas and escapes quotes", () => {
  const row = summary([entry], rules, "daily", 0)[0];
  const csv = csvReport([{ ...row, name: '=SUM("7", 1)' }]);
  assert.ok(csv.includes(`"'=SUM(""7"", 1)"`));
});
