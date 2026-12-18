import { z } from "zod";

const timestamp = z.iso.datetime({ offset: true });
export const params = z.strictObject({ id: z.uuid() });
export const empty = z.strictObject({}).nullish();
const range = z.strictObject({
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  user_id: z.uuid().optional(),
});
function ordered({ from, to }: { from?: string; to?: string }) {
  return !from || !to || from <= to;
}
const paging = range.extend({
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  limit: z.coerce.number().int().min(1).max(500).default(20),
});
export const shiftQuery = paging.refine(ordered, "Choose a valid date range");
export const entryQuery = paging
  .extend({
    status: z.enum(["pending", "approved", "corrected"]).optional(),
    active: z.enum(["true", "false"]).optional(),
  })
  .refine(ordered, "Choose a valid date range");
export const reportQuery = range
  .required({ from: true, to: true })
  .extend({ period: z.enum(["daily", "weekly", "monthly"]).default("weekly") })
  .refine(ordered, "Choose a valid date range")
  .refine(
    (q) => Date.parse(q.to) - Date.parse(q.from) <= 365 * 86400000,
    "Select up to 366 days",
  );
export const correction = z
  .strictObject({
    clock_in: timestamp,
    clock_out: timestamp,
    correction_note: z
      .string()
      .trim()
      .min(1, "A correction note is required")
      .max(1000),
  })
  .refine(
    (d) => Date.parse(d.clock_in) < Date.parse(d.clock_out),
    "Clock-out must follow clock-in",
  );
const shift = z.strictObject({
  user_id: z.uuid(),
  planned_start: timestamp,
  planned_end: timestamp,
  location: z.string().trim().min(1).max(160),
});
export const newShift = shift.refine(
  (d) => Date.parse(d.planned_start) < Date.parse(d.planned_end),
  "End must follow start",
);
export const editShift = shift
  .partial()
  .extend({ cancelled: z.boolean().optional() })
  .refine((s) => Object.keys(s).length > 0, "At least one field is required");
export type EntryQuery = z.infer<typeof entryQuery>;
export type ReportQuery = z.infer<typeof reportQuery>;
