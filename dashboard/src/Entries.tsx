import { useState } from "react";
import { Check, ChevronLeft, ChevronRight, Pencil } from "lucide-react";
import { params, request, useResource, type Entry, type Page } from "./api";
import {
  day,
  duration,
  EmployeeSelect,
  Empty,
  Failure,
  Loading,
  Modal,
  Person,
  time,
  useAction,
} from "./ui";

function Correct({ entry, close }: { entry: Entry; close: () => void }) {
  const inputValue = (iso: string) => new Date(iso).toISOString().slice(0, -1);
  function timestamp(form: FormData, name: string, initial: string) {
    const iso = new Date(String(form.get(name)) + "Z").toISOString();
    return Date.parse(iso) === Date.parse(initial) ? initial : iso;
  }
  const correction = useAction(
    (form: FormData) =>
      request("/time-entries/" + entry.id, "PATCH", {
        clock_in: timestamp(form, "in", entry.clock_in),
        clock_out: timestamp(form, "out", entry.clock_out!),
        correction_note: form.get("note"),
      }),
    "Entry corrected",
    close,
  );
  return (
    <Modal title="Correct entry" close={close} busy={correction.isPending}>
      <Person id={entry.user_id} />
      <form
        className="mt-6"
        onSubmit={(e) => {
          e.preventDefault();
          correction.mutate(new FormData(e.currentTarget));
        }}
      >
        <label>
          Clock in · UTC
          <input
            required
            name="in"
            type="datetime-local"
            step="any"
            defaultValue={inputValue(entry.clock_in)}
          />
        </label>
        <label>
          Clock out · UTC
          <input
            required
            name="out"
            type="datetime-local"
            step="any"
            defaultValue={inputValue(entry.clock_out!)}
          />
        </label>
        {entry.correction_note && (
          <p className="mb-4">Previous note · {entry.correction_note}</p>
        )}
        <label>
          Correction note
          <textarea
            name="note"
            required
            maxLength={1000}
            placeholder="Why are these times changing?"
          />
        </label>
        {correction.isError && (
          <p className="error" role="alert">
            {correction.error.message}
          </p>
        )}
        <button className="primary mt-4 w-full">
          {correction.isPending ? "Saving…" : "Save correction"}
        </button>
      </form>
    </Modal>
  );
}

export function Entries() {
  const [edit, setEdit] = useState<Entry>();
  const [filters, setFilters] = useState({ user_id: "", date: "", status: "" });
  const [page, setPage] = useState(1);
  const limit = 12;
  function change(values: Partial<typeof filters>) {
    setPage(1);
    setFilters({ ...filters, ...values });
  }
  const { user_id, date, status } = filters;
  const entries = useResource<Page<Entry>>(
    "/time-entries" +
      params({
        user_id,
        status,
        from: date,
        to: date,
        page: String(page),
        limit: String(limit),
      }),
  );
  const approve = useAction(
    (id: string) => request("/time-entries/" + id + "/approve", "PATCH"),
    "Entry approved",
  );
  return (
    <>
      <div className="flex flex-wrap gap-3 items-center">
        <EmployeeSelect
          value={user_id}
          onChange={(user_id) => change({ user_id })}
        />
        <input
          aria-label="Clock-in date"
          type="date"
          value={date}
          onChange={(e) => change({ date: e.target.value })}
        />
        <select
          aria-label="Status"
          value={status}
          onChange={(e) => change({ status: e.target.value })}
        >
          <option value="">All statuses</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="corrected">Corrected</option>
        </select>
        {(date || status || user_id) && (
          <button
            className="link"
            onClick={() => change({ user_id: "", date: "", status: "" })}
          >
            Clear filters
          </button>
        )}
      </div>
      {entries.isError ? (
        <Failure error={entries.error} retry={entries.refetch} />
      ) : !entries.data ? (
        <Loading />
      ) : (
        <section className="panel table-wrap">
          <div className="overflow-auto">
            <table>
              <thead>
                <tr>
                  {[
                    "Employee",
                    "Date",
                    "In",
                    "Out",
                    "Break",
                    "Worked",
                    "Overtime",
                    "Status",
                    "Actions",
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {entries.data.items.map((e) => (
                  <tr key={e.id}>
                    <td>
                      <Person id={e.user_id} />
                    </td>
                    <td>{day(e.clock_in)}</td>
                    <td>{time(e.clock_in)}</td>
                    <td>
                      {e.clock_out
                        ? time(e.clock_out) +
                          (day(e.clock_in) !== day(e.clock_out) ? " +1" : "")
                        : "—"}
                    </td>
                    <td>{e.break_minutes}m</td>
                    <td>{duration(e.worked_minutes)}</td>
                    <td>{duration(e.overtime_minutes)}</td>
                    <td>
                      <span
                        title={e.correction_note ?? undefined}
                        className={"badge " + e.status}
                      >
                        {e.status}
                      </span>
                    </td>
                    <td>
                      {e.clock_out ? (
                        <div className="flex gap-2">
                          <button
                            className="icon"
                            aria-label="Correct entry"
                            title="Correct entry"
                            onClick={() => setEdit(e)}
                          >
                            <Pencil />
                          </button>
                          {e.status !== "approved" && (
                            <button
                              className="icon"
                              title="Approve"
                              aria-label="Approve"
                              disabled={approve.isPending}
                              onClick={() => approve.mutate(e.id)}
                            >
                              <Check />
                            </button>
                          )}
                        </div>
                      ) : (
                        <small>In progress</small>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!entries.data.total && <Empty>No entries match these filters</Empty>}
          <div className="row p-4">
            <small>
              {entries.data.total} entries · Page {page} of{" "}
              {Math.max(1, Math.ceil(entries.data.total / limit))}
            </small>
            <div className="flex gap-2">
              <button
                aria-label="Previous page"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                <ChevronLeft />
              </button>
              <button
                aria-label="Next page"
                disabled={page * limit >= entries.data.total}
                onClick={() => setPage(page + 1)}
              >
                <ChevronRight />
              </button>
            </div>
          </div>
        </section>
      )}
      {edit && <Correct entry={edit} close={() => setEdit(undefined)} />}
    </>
  );
}
