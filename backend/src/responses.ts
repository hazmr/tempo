import { z } from "zod";
import { newShift } from "./schemas.js";

const timestamp = z.iso.datetime({ offset: true });
const minutes = z.int().nonnegative();
const page = (schema: z.ZodType) =>
  z.object({ items: z.array(schema), total: z.int().nonnegative() });
export const shiftResult = z
  .object({ ...newShift.shape, id: z.uuid(), cancelled: z.boolean() })
  .meta({ id: "Shift" });
export const shiftsPage = page(shiftResult);
export const rules = z.array(
  z.object({ min_work_minutes: minutes, required_break_minutes: minutes }),
);
const totals = {
  user_id: z.uuid(),
  worked_minutes: minutes,
  break_minutes: minutes,
  overtime_minutes: minutes,
};
export const entriesPage = page(
  z
    .object({
      ...totals,
      id: z.uuid(),
      shift_id: z.uuid().nullable(),
      clock_in: timestamp,
      clock_out: timestamp.nullable(),
      status: z.enum(["pending", "approved", "corrected"]),
      corrected_by: z.uuid().nullable(),
      correction_note: z.string().nullable(),
      breaks: z.array(
        z.object({
          id: z.uuid(),
          start_at: timestamp,
          end_at: timestamp.nullable(),
        }),
      ),
      late_minutes: minutes,
      required_break_minutes: minutes,
      compliant: z.boolean(),
    })
    .meta({ id: "TimeEntry" }),
);
export const reportRows = z.array(
  z
    .object({
      ...totals,
      date: z.iso.date(),
      name: z.string(),
      late_arrivals: z.int().nonnegative(),
    })
    .meta({ id: "ReportRow" }),
);
