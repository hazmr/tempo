import type { FastifyInstance, FastifyRequest } from "fastify";
import { randomUUID } from "node:crypto";
import { profileFields, unwrap } from "./supabase.js";
import { listEntries, report, rulesFor } from "./entries.js";
import { csvReport } from "./metrics.js";
import {
  params,
  empty,
  shiftQuery,
  entryQuery,
  reportQuery,
  newShift,
  editShift,
  correction,
} from "./schemas.js";

async function shifts(req: FastifyRequest, mine = false) {
  const q = shiftQuery.parse(req.query);
  let query = req.db
    .from("shifts")
    .select("*", { count: "exact" })
    .order("planned_start")
    .order("id");
  const id = mine ? req.profile.id : q.user_id;
  if (id) query = query.eq("user_id", id);
  if (q.from) query = query.gte("planned_start", q.from + "T00:00:00Z");
  if (q.to) query = query.lte("planned_start", q.to + "T23:59:59.999999Z");
  const response = await query.range(
    (q.page - 1) * q.limit,
    q.page * q.limit - 1,
  );
  return { items: unwrap(response), total: response.count };
}

type Action =
  | "clock-in"
  | "clock-out"
  | "start-break"
  | "end-break"
  | "correct"
  | "approve";
function attendance(action: Action) {
  return async (req: FastifyRequest) => {
    const target =
      action === "clock-in" || action === "clock-out"
        ? null
        : params.parse(req.params).id;
    const values =
      action === "correct" ? correction.parse(req.body) : undefined;
    if (!values) empty.parse(req.body);
    unwrap(
      await req.db.rpc("attendance", {
        action,
        target,
        started: values?.clock_in,
        ended: values?.clock_out,
        note: values?.correction_note,
      }),
    );
    return { message: "Attendance updated" };
  };
}

export function employeeRoutes(app: FastifyInstance) {
  app.get("/shifts/my", async (req) => shifts(req, true));
  app.get("/time-entries/my", async (req) =>
    listEntries(req.db, {
      ...entryQuery.parse(req.query),
      user_id: req.profile.id,
    }),
  );
  app.get("/break-rules", async (req) => rulesFor(req.db));
  app.post("/time-entries/clock-in", attendance("clock-in"));
  app.post("/time-entries/clock-out", attendance("clock-out"));
  app.post("/time-entries/:id/breaks", attendance("start-break"));
  app.patch("/breaks/:id/end", attendance("end-break"));
}

export function adminRoutes(app: FastifyInstance) {
  app.get("/employees", async (req) =>
    unwrap(
      await req.db
        .from("profiles")
        .select(profileFields)
        .eq("role", "employee")
        .order("name"),
    ),
  );
  app.get("/shifts", async (req) => shifts(req));
  app.post("/shifts", async (req, reply) => {
    const row = unwrap(
      await req.db
        .from("shifts")
        .insert(newShift.parse(req.body))
        .select()
        .single(),
    );
    reply.code(201);
    return row;
  });
  app.patch("/shifts/:id", async (req) =>
    unwrap(
      await req.db
        .from("shifts")
        .update(editShift.parse(req.body))
        .eq("id", params.parse(req.params).id)
        .select()
        .single(),
    ),
  );
  app.get("/time-entries", async (req) =>
    listEntries(req.db, entryQuery.parse(req.query)),
  );
  app.patch("/time-entries/:id", attendance("correct"));
  app.patch("/time-entries/:id/approve", attendance("approve"));
  app.get("/reports/summary", async (req) =>
    report(req.db, reportQuery.parse(req.query)),
  );
  app.get("/reports/export", async (req, reply) => {
    const q = reportQuery.parse(req.query);
    const csv = csvReport(await report(req.db, q));
    const name = "tempo-" + q.period + "-" + q.from + "-" + q.to + ".csv";
    const path = req.profile.id + "/" + randomUUID() + "-" + name;
    unwrap(
      await req.db.storage
        .from("reports")
        .upload(path, Buffer.from(csv), { contentType: "text/csv" }),
    );
    reply.header("Content-Disposition", 'attachment; filename="' + name + '"');
    return reply.type("text/csv; charset=utf-8").send(csv);
  });
}
