export type Session = {
  access_token: string;
  expires_at: number;
  user: { email: string };
};
export type Profile = {
  id: string;
  name: string;
  role: string;
  avatar_url: string | null;
  weekly_target_hours: number;
  notifications: boolean;
};
export type Shift = {
  id: string;
  planned_start: string;
  planned_end: string;
  location: string;
  cancelled: boolean;
};
export type Entry = {
  id: string;
  shift_id: string | null;
  clock_in: string;
  clock_out: string | null;
  status: "approved" | "pending" | "corrected";
  correction_note: string | null;
  breaks: { id: string; start_at: string; end_at: string | null }[];
  worked_minutes: number;
  break_minutes: number;
  overtime_minutes: number;
  late_minutes: number;
  required_break_minutes: number;
  compliant: boolean;
};
export type Rule = { min_work_minutes: number; required_break_minutes: number };
export type Page<T> = { items: T[]; total: number };
export type Request = <T>(
  path: string,
  method?: string,
  body?: unknown,
) => Promise<T>;
export const dateKey = (date: string | number) =>
  new Date(date).toISOString().slice(0, 10);
export const day = 86400000;
export const monday = (now: number) =>
  Date.parse(dateKey(now)) - ((new Date(now).getUTCDay() + 6) % 7) * day;
export const formatDate = (date: string | number) =>
  new Date(date).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
export const time = (date: string) =>
  new Date(date).toISOString().slice(11, 16);
const two = (n: number) => String(n).padStart(2, "0");
export const hours = (minutes: number) => {
  const m = Math.floor(minutes);
  return Math.floor(m / 60) + "h " + two(m % 60) + "m";
};
export function duration(ms: number) {
  const s = Math.floor(Math.max(ms, 0) / 1000);
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
    .map(two)
    .join(":");
}
// Recompute from server timestamps so missed timer ticks during sleep never change the totals.
export function elapsed(entry: Entry, now: number) {
  const paused = entry.breaks.reduce(
    (acc, b) =>
      acc +
      Math.max(
        0,
        (b.end_at ? Date.parse(b.end_at) : now) - Date.parse(b.start_at),
      ),
    0,
  );
  const worked = Math.max(
    0,
    (entry.clock_out ? Date.parse(entry.clock_out) : now) -
      Date.parse(entry.clock_in) -
      paused,
  );
  return { worked, paused };
}

// Local Supabase produces loopback avatar URLs. On a phone those point to the
// phone itself. Use the developer's API host, preserving the local Storage port.
export function avatarSource(url: string, api: string | undefined) {
  const host = api?.match(/^https?:\/\/([\w.-]+)/)?.[1];
  return host
    ? url.replace(
        /^http:\/\/(localhost|127\.0\.0\.1)(?=:54321\/storage\/v1\/object\/public\/avatars\/)/,
        "http://" + host,
      )
    : url;
}
