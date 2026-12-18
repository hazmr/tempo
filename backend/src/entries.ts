import type { SupabaseClient } from "@supabase/supabase-js";
import { unwrap } from "./supabase.js";
import type { EntryQuery, ReportQuery } from "./schemas.js";
import {
  day,
  durations,
  measure,
  summary,
  type Entry,
  type Rule,
} from "./metrics.js";

function query(db: SupabaseClient, q: Partial<EntryQuery>, count = false) {
  let request = db
    .from("time_entries")
    .select(
      "id,user_id,shift_id,clock_in,clock_out,status,corrected_by,correction_note,breaks(id,start_at,end_at),shifts(planned_start),profiles!user_id(name,weekly_target_hours)",
      count ? { count: "exact" } : {},
    )
    .order("clock_in", { ascending: false })
    .order("id");
  if (q.user_id) request = request.eq("user_id", q.user_id);
  if (q.from) request = request.gte("clock_in", q.from + "T00:00:00Z");
  if (q.to) request = request.lte("clock_in", q.to + "T23:59:59.999999Z");
  if (q.active === "true") request = request.is("clock_out", null);
  if (q.active === "false") request = request.not("clock_out", "is", null);
  if (q.status) request = request.eq("status", q.status);
  return request;
}

export async function rulesFor(db: SupabaseClient) {
  return unwrap(
    await db
      .from("break_rules")
      .select("min_work_minutes,required_break_minutes")
      .order("min_work_minutes")
      .overrideTypes<Rule[], { merge: false }>(),
  );
}

async function all(db: SupabaseClient, q: Partial<EntryQuery>) {
  const rows: Entry[] = [];
  for (;;) {
    const result = await query(db, q, true)
      .range(rows.length, rows.length + 499)
      .overrideTypes<Entry[], { merge: false }>();
    const page = unwrap(result);
    rows.push(...page);
    if (!page.length || rows.length >= (result.count ?? 0)) return rows;
  }
}

export async function listEntries(db: SupabaseClient, q: EntryQuery) {
  const offset = (q.page - 1) * q.limit;
  const [result, rules] = await Promise.all([
    query(db, q, true)
      .range(offset, offset + q.limit - 1)
      .overrideTypes<Entry[], { merge: false }>(),
    rulesFor(db),
  ]);
  const entries = unwrap(result);
  const now = Date.now();
  // Include earlier entries on the same day even across pagination and status filters.
  const earlier = new Map<string, number>();
  if (entries.length) {
    const lastDay = day(entries.at(-1)!.clock_in);
    const filtered = q.active !== undefined || Boolean(q.status);
    let related = [...entries];
    if (filtered || offset + entries.length < (result.count ?? 0)) {
      const additional = await all(db, {
        from: lastDay,
        to: filtered ? day(entries[0].clock_in) : lastDay,
        user_id: q.user_id,
      });
      // Unfiltered pages contain all older records except possibly on the last day.
      related = filtered
        ? additional
        : [
            ...entries.filter((entry) => day(entry.clock_in) !== lastDay),
            ...additional,
          ];
    }
    const totals = new Map<string, number>();
    for (const e of related.reverse()) {
      const key = e.user_id + day(e.clock_in);
      const prior = totals.get(key) ?? 0;
      earlier.set(e.id, prior);
      totals.set(key, prior + durations(e, now).worked_minutes);
    }
  }
  return {
    items: entries.map((e) => measure(e, rules, now, earlier.get(e.id))),
    total: result.count,
  };
}

export async function report(db: SupabaseClient, q: ReportQuery) {
  const [rows, rules] = await Promise.all([all(db, q), rulesFor(db)]);
  return summary(rows, rules, q.period, Date.now());
}
