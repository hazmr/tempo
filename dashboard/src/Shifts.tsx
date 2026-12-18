import { useContext, useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { params, request, usePages, type Shift } from "./api";
import {
  addDays,
  dateLabel,
  day,
  Empty,
  Failure,
  Loading,
  Modal,
  monday,
  People,
  Person,
  time,
  useAction,
} from "./ui";

type Draft = { date: string; person: string; shift?: Shift };
function Editor({ draft, close }: { draft: Draft; close: () => void }) {
  const people = useContext(People);
  const { shift, date, person } = draft;
  const [confirm, setConfirm] = useState(false);
  const save = useAction(
    (form: FormData) => {
      const body = {
        user_id: form.get("employee"),
        location: form.get("location"),
        planned_start: new Date(String(form.get("start")) + "Z").toISOString(),
        planned_end: new Date(String(form.get("end")) + "Z").toISOString(),
      };
      return shift
        ? request("/shifts/" + shift.id, "PATCH", body)
        : request("/shifts", "POST", body);
    },
    shift ? "Shift updated" : "Shift created",
    close,
  );
  const cancel = useAction(
    () => request("/shifts/" + shift!.id, "PATCH", { cancelled: true }),
    "Shift cancelled",
    close,
  );
  const busy = save.isPending || cancel.isPending;
  const failure = cancel.error ?? save.error;
  return (
    <Modal
      title={shift ? "Edit shift" : "Create shift"}
      close={close}
      busy={busy}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(new FormData(e.currentTarget));
        }}
      >
        <label>
          Employee
          <select required name="employee" defaultValue={person}>
            <option value="" disabled>
              Select employee
            </option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Starts · UTC
          <input
            required
            name="start"
            type="datetime-local"
            defaultValue={
              shift
                ? new Date(shift.planned_start).toISOString().slice(0, 16)
                : date + "T09:00"
            }
          />
        </label>
        <label>
          Ends · UTC
          <input
            required
            name="end"
            type="datetime-local"
            defaultValue={
              shift
                ? new Date(shift.planned_end).toISOString().slice(0, 16)
                : date + "T17:00"
            }
          />
        </label>
        <label>
          Location
          <input
            required
            name="location"
            maxLength={160}
            placeholder="Office or site"
            defaultValue={shift?.location}
          />
        </label>
        {failure && (
          <p className="error" role="alert">
            {failure.message}
          </p>
        )}
        <div className="row mt-6">
          {shift && (
            <button
              type="button"
              className="danger"
              onClick={() =>
                confirm ? cancel.mutate(undefined) : setConfirm(true)
              }
            >
              {cancel.isPending
                ? "Cancelling…"
                : confirm
                  ? "Confirm cancellation"
                  : "Cancel shift"}
            </button>
          )}
          <button className="primary ml-auto">
            {save.isPending
              ? "Saving…"
              : shift
                ? "Save changes"
                : "Create shift"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function Shifts({ today }: { today: string }) {
  const people = useContext(People);
  const [from, setFrom] = useState(monday(today));
  const [edit, setEdit] = useState<Draft>();
  const to = addDays(from, 6);
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const shifts = usePages<Shift>("/shifts" + params({ from, to }));
  return (
    <>
      <div className="row flex-wrap">
        <div className="flex gap-2 items-center flex-wrap">
          <button
            aria-label="Previous week"
            onClick={() => setFrom(addDays(from, -7))}
          >
            <ChevronLeft />
          </button>
          <button
            aria-label="Next week"
            onClick={() => setFrom(addDays(from, 7))}
          >
            <ChevronRight />
          </button>
          <h2 className="mx-2">
            {dateLabel(from)} –{" "}
            {dateLabel(to, { month: "short", day: "numeric", year: "numeric" })}
          </h2>
          <button className="link" onClick={() => setFrom(monday(today))}>
            Today
          </button>
        </div>
        <button
          className="primary"
          disabled={!people.length}
          onClick={() =>
            setEdit({ date: days.includes(today) ? today : from, person: "" })
          }
        >
          <Plus />
          Create shift
        </button>
      </div>
      {shifts.isError ? (
        <Failure error={shifts.error} retry={shifts.refetch} />
      ) : !shifts.data ? (
        <Loading />
      ) : !people.length ? (
        <Empty>No employees to schedule</Empty>
      ) : (
        <section className="panel table-wrap">
          {!shifts.data.length && (
            <Empty>No shifts scheduled for this week</Empty>
          )}
          <table className="planner">
            <thead>
              <tr>
                <th>Employee</th>
                {days.map((date) => (
                  <th className={date === today ? "today" : ""} key={date}>
                    {dateLabel(date, { weekday: "short" })} {date.slice(-2)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {people.map((p) => (
                <tr key={p.id}>
                  <td>
                    <Person id={p.id} />
                  </td>
                  {days.map((date) => {
                    const items = shifts.data.filter(
                      (s) =>
                        s.user_id === p.id && day(s.planned_start) === date,
                    );
                    return (
                      <td className={date === today ? "today" : ""} key={date}>
                        {items.map((shift) => (
                          <button
                            key={shift.id}
                            className="shift"
                            disabled={shift.cancelled}
                            onClick={() =>
                              setEdit({ date, person: p.id, shift })
                            }
                          >
                            <b>
                              {time(shift.planned_start)}–
                              {time(shift.planned_end)}
                              {day(shift.planned_end) !== date ? " +1" : ""}
                            </b>
                            <span>
                              {shift.cancelled ? "Cancelled" : shift.location}
                            </span>
                          </button>
                        ))}
                        {!items.some((i) => !i.cancelled) && (
                          <button
                            aria-label={"Add shift for " + p.name + " " + date}
                            className="slot"
                            onClick={() => setEdit({ date, person: p.id })}
                          >
                            <Plus />
                          </button>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {edit && <Editor draft={edit} close={() => setEdit(undefined)} />}
    </>
  );
}
