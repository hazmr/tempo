import type { ReportQuery } from "./schemas.js";
export type Rule = { min_work_minutes: number; required_break_minutes: number };
type TimeSpan = {
  clock_in: string;
  clock_out: string | null;
  breaks: { id: string; start_at: string; end_at: string | null }[];
};
export type Entry = TimeSpan & {
  id: string;
  user_id: string;
  shift_id: string | null;
  status: string;
  corrected_by: string | null;
  correction_note: string | null;
  shifts: { planned_start: string } | null;
  profiles: { name: string; weekly_target_hours: number };
};

export function durations(entry: TimeSpan, now: number) {
  const end = entry.clock_out ? Date.parse(entry.clock_out) : now;
  const gross = end - Date.parse(entry.clock_in);
  const breaks = entry.breaks.reduce(
    (total, b) =>
      total + (b.end_at ? Date.parse(b.end_at) : end) - Date.parse(b.start_at),
    0,
  );
  return {
    gross_minutes: Math.floor(gross / 60000),
    worked_minutes: Math.max(0, Math.floor((gross - breaks) / 60000)),
    break_minutes: Math.floor(breaks / 60000),
  };
}
export function measure(
  entry: Entry,
  rules: Rule[],
  now: number,
  earlierMinutes = 0,
) {
  const { shifts, profiles, ...base } = entry;
  const { gross_minutes, worked_minutes, break_minutes } = durations(
    entry,
    now,
  );
  const required_break_minutes = rules.reduce(
    (threshold, rule) =>
      gross_minutes >= rule.min_work_minutes
        ? Math.max(threshold, rule.required_break_minutes)
        : threshold,
    0,
  );
  // Split shifts share a single daily allowance. Only the unused portion applies here.
  const dailyTarget = Math.round((profiles.weekly_target_hours * 60) / 5);
  const overtime_minutes = Math.max(
    0,
    worked_minutes - Math.max(0, dailyTarget - earlierMinutes),
  );
  const late_minutes = shifts
    ? Math.max(
        0,
        Math.ceil(
          (Date.parse(entry.clock_in) - Date.parse(shifts.planned_start)) /
            60000,
        ),
      )
    : 0;
  return {
    ...base,
    worked_minutes,
    break_minutes,
    required_break_minutes,
    overtime_minutes,
    late_minutes,
    compliant: break_minutes >= required_break_minutes,
  };
}
export function day(timestamp: string) {
  return new Date(timestamp).toISOString().slice(0, 10);
}
function groupDate(timestamp: string, period: ReportQuery["period"]) {
  const date = new Date(timestamp);
  if (period === "weekly")
    date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  if (period === "monthly") date.setUTCDate(1);
  return date.toISOString().slice(0, 10);
}
type ReportRow = {
  date: string;
  user_id: string;
  name: string;
  worked_minutes: number;
  break_minutes: number;
  overtime_minutes: number;
  late_arrivals: number;
};
export function summary(
  entries: Entry[],
  rules: Rule[],
  period: ReportQuery["period"],
  now: number,
) {
  const totals = new Map<string, ReportRow>();
  const daily = new Map<string, number>();
  for (const entry of entries) {
    const {
      user_id,
      clock_in,
      profiles: { name },
    } = entry;
    const date = groupDate(clock_in, period);
    const key = user_id + date;
    const dailyKey = user_id + day(clock_in);
    const row = totals.get(key) ?? {
      date,
      user_id,
      name,
      worked_minutes: 0,
      break_minutes: 0,
      overtime_minutes: 0,
      late_arrivals: 0,
    };
    const previous = daily.get(dailyKey) ?? 0;
    const m = measure(entry, rules, now, previous);
    daily.set(dailyKey, previous + m.worked_minutes);
    row.worked_minutes += m.worked_minutes;
    row.break_minutes += m.break_minutes;
    row.overtime_minutes += m.overtime_minutes;
    row.late_arrivals += Number(m.late_minutes > 0);
    totals.set(key, row);
  }
  return Array.from(totals.values()).sort(
    (a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name),
  );
}

export function csvReport(rows: ReportRow[]) {
  const headers: (keyof ReportRow)[] = [
    "date",
    "user_id",
    "name",
    "worked_minutes",
    "break_minutes",
    "overtime_minutes",
    "late_arrivals",
  ];
  function escape(value: string | number) {
    const text = String(value);
    const prefix = /^\s*[=+@-]|^[\t\r\n]/.test(text) ? "'" : "";
    return '"' + prefix + text.replaceAll('"', '""') + '"';
  }
  return (
    [
      headers.join(","),
      ...rows.map((row) => headers.map((key) => escape(row[key])).join(",")),
    ].join("\r\n") + "\r\n"
  );
}
