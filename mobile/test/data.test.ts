import { test } from "node:test";
import assert from "node:assert/strict";
import {
  avatarSource,
  monday,
  dateKey,
  time,
  duration,
  elapsed,
  type Entry,
} from "../src/data";

const start = "2026-01-01T08:00:00Z";
const entry: Entry = {
  id: "entry",
  shift_id: null,
  clock_in: start,
  clock_out: null,
  status: "pending",
  correction_note: null,
  breaks: [
    {
      id: "a",
      start_at: "2026-01-01T09:00:00Z",
      end_at: "2026-01-01T09:15:00Z",
    },
    { id: "b", start_at: "2026-01-01T11:00:00Z", end_at: null },
  ],
  worked_minutes: 0,
  break_minutes: 0,
  overtime_minutes: 0,
  late_minutes: 0,
  required_break_minutes: 0,
  compliant: true,
};

test("live timer excludes finished breaks and freezes during open break after app resume", () => {
  const during = elapsed(entry, Date.parse("2026-01-01T11:05:00Z"));
  const later = elapsed(entry, Date.parse("2026-01-01T11:20:00Z"));
  assert.equal(duration(during.worked), "02:45:00");
  assert.equal(during.worked, later.worked);
  assert.equal(duration(later.paused), "00:35:00");
});
test("completed shift stays fixed across midnight", () => {
  const ended = {
    ...entry,
    clock_out: "2026-01-01T16:00:00Z",
    breaks: [entry.breaks[0]],
  };
  const after = elapsed(ended, Date.parse("2026-01-03T06:30:00Z"));
  assert.equal(duration(after.worked), "07:45:00");
  assert.equal(duration(after.paused), "00:15:00");
});
test("UTC dates and Monday groups across offsets and year boundary", () => {
  const local = "2026-01-05T00:30:00+02:00";
  assert.equal(time(local), "22:30");
  assert.equal(dateKey(local), "2026-01-04");
  assert.equal(dateKey(monday(Date.parse(local))), "2025-12-29");
  assert.equal(
    dateKey(monday(Date.parse("2026-01-05T00:00:00Z"))),
    "2026-01-05",
  );
});

test("local photo URLs resolve through the host used by the emulator", () => {
  const path = "/storage/v1/object/public/avatars/employee/photo.jpg";
  const api = "http://10.0.2.2:3001";
  assert.equal(
    avatarSource("http://127.0.0.1:54321" + path, api),
    "http://10.0.2.2:54321" + path,
  );
  const remote = "https://tempo.supabase.co" + path;
  assert.equal(avatarSource(remote, api), remote);
});
