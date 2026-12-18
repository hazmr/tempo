import { describe } from "./openapi.js";
import {
  entriesPage,
  reportRows,
  rules,
  shiftResult,
  shiftsPage,
} from "./responses.js";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { randomUUID } from "node:crypto";
import { profile, profileFields, unwrap } from "./supabase.js";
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
  app.get(
    "/shifts/my",
    describe("Shifts", "List my scheduled shifts", {
      query: shiftQuery,
      result: shiftsPage,
    }),
    async (req) => shifts(req, true),
  );
  app.get(
    "/time-entries/my",
    describe("Attendance", "List my time entries", {
      query: entryQuery,
      result: entriesPage,
    }),
    async (req) =>
      listEntries(req.db, {
        ...entryQuery.parse(req.query),
        user_id: req.profile.id,
      }),
  );
  app.get(
    "/break-rules",
    describe("Attendance", "List break requirements", { result: rules }),
    async (req) => rulesFor(req.db),
  );
  app.post(
    "/time-entries/clock-in",
    describe("Attendance", "Clock in", {
      errors: [400, 409],
      description: "Uses server time and links the nearest eligible shift.",
    }),
    attendance("clock-in"),
  );
  app.post(
    "/time-entries/clock-out",
    describe("Attendance", "Clock out", {
      errors: [400, 409],
      description: "End any running break first.",
    }),
    attendance("clock-out"),
  );
  app.post(
    "/time-entries/:id/breaks",
    describe("Attendance", "Start a break", {
      errors: [409],
      description: "Use the active time entry ID.",
    }),
    attendance("start-break"),
  );
  app.patch(
    "/breaks/:id/end",
    describe("Attendance", "End a break", {
      errors: [409],
      description: "Use the running break ID.",
    }),
    attendance("end-break"),
  );
}

export function adminRoutes(app: FastifyInstance) {
  app.get(
    "/employees",
    describe("Team", "List employee profiles", {
      access: "manager",
      result: profile.array(),
    }),
    async (req) =>
      unwrap(
        await req.db
          .from("profiles")
          .select(profileFields)
          .eq("role", "employee")
          .order("name"),
      ),
  );
  app.get(
    "/shifts",
    describe("Shifts", "List team shifts", {
      access: "manager",
      query: shiftQuery,
      result: shiftsPage,
    }),
    async (req) => shifts(req),
  );
  app.post(
    "/shifts",
    describe("Shifts", "Schedule a shift", {
      access: "manager",
      body: newShift,
      result: shiftResult,
      created: true,
      errors: [409],
    }),
    async (req, reply) => {
      const row = unwrap(
        await req.db
          .from("shifts")
          .insert(newShift.parse(req.body))
          .select()
          .single(),
      );
      reply.code(201);
      return row;
    },
  );
  app.patch(
    "/shifts/:id",
    describe("Shifts", "Edit or cancel a shift", {
      access: "manager",
      body: editShift,
      result: shiftResult,
      errors: [404, 409],
    }),
    async (req) =>
      unwrap(
        await req.db
          .from("shifts")
          .update(editShift.parse(req.body))
          .eq("id", params.parse(req.params).id)
          .select()
          .single(),
      ),
  );
  app.get(
    "/time-entries",
    describe("Team", "Review team attendance", {
      access: "manager",
      query: entryQuery,
      result: entriesPage,
    }),
    async (req) => listEntries(req.db, entryQuery.parse(req.query)),
  );
  app.patch(
    "/time-entries/:id",
    describe("Team", "Correct a completed entry", {
      access: "manager",
      body: correction,
      errors: [409],
      description: "Both timestamps and a correction note are required.",
    }),
    attendance("correct"),
  );
  app.patch(
    "/time-entries/:id/approve",
    describe("Team", "Approve a completed entry", {
      access: "manager",
      errors: [409],
    }),
    attendance("approve"),
  );
  app.get(
    "/reports/summary",
    describe("Reports", "Summarize hours and late arrivals", {
      access: "manager",
      query: reportQuery,
      result: reportRows,
      description: "Select up to 366 inclusive days.",
    }),
    async (req) => report(req.db, reportQuery.parse(req.query)),
  );
  app.get(
    "/reports/export",
    describe("Reports", "Download a CSV report", {
      access: "manager",
      query: reportQuery,
      result: "csv",
      description: "Select up to 366 inclusive days.",
    }),
    async (req, reply) => {
      const q = reportQuery.parse(req.query);
      const csv = csvReport(await report(req.db, q));
      const name = "tempo-" + q.period + "-" + q.from + "-" + q.to + ".csv";
      const path = req.profile.id + "/" + randomUUID() + "-" + name;
      unwrap(
        await req.db.storage
          .from("reports")
          .upload(path, Buffer.from(csv), { contentType: "text/csv" }),
      );
      reply.header(
        "Content-Disposition",
        'attachment; filename="' + name + '"',
      );
      return reply.type("text/csv; charset=utf-8").send(csv);
    },
  );
}
