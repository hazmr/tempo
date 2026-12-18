import { useContext, useState } from "react";
import {
  Coffee,
  Users,
  Clock3,
  Timer,
  AlarmClock,
  Download,
  ArrowUpRight,
  ArrowDownRight,
} from "lucide-react";
import {
  usePages,
  useResource,
  request,
  params,
  type Entry,
  type Page,
  type Report,
} from "./api";
import {
  addDays,
  dateLabel,
  duration,
  EmployeeSelect,
  Empty,
  Failure,
  Loading,
  monday,
  People,
  Person,
  time,
  useAction,
} from "./ui";

function HoursChart({
  rows,
  dates,
  weekly = false,
}: {
  rows: Report[];
  dates: string[];
  weekly?: boolean;
}) {
  const series = dates.map((date) => {
    const data = rows.filter((row) => row.date === date);
    return {
      date,
      worked: data.reduce((sum, r) => sum + r.worked_minutes, 0),
      ot: data.reduce((sum, r) => sum + r.overtime_minutes, 0),
    };
  });
  const max =
    4 * Math.max(1, Math.ceil(Math.max(...series.map((d) => d.worked)) / 240));
  return (
    <section className="panel min-w-0">
      <div className="row mb-6">
        <h2>{weekly ? "Weekly attendance" : "Hours by period"}</h2>
        <small className="flex gap-2 items-center">
          <i className="dot bg-[var(--green)]" />
          Regular
          <i className="dot overtime ml-2" />
          Overtime
        </small>
      </div>
      {!rows.length ? (
        <Empty>No hours recorded yet</Empty>
      ) : (
        <div className="overflow-x-auto">
          <div
            className="relative mt-7 mb-10 h-48 mx-1"
            style={{ minWidth: dates.length * 56 + 48 }}
          >
            {[0, 1, 2, 3, 4].map((i) => (
              <div className="axis" key={i} style={{ bottom: i * 25 + "%" }}>
                <small>{(i * max) / 4}h</small>
              </div>
            ))}
            <div className="flex justify-around h-full ml-12 relative">
              {series.map(({ date, worked, ot }) => (
                <div
                  key={date}
                  className="bar-column"
                  tabIndex={0}
                  aria-label={
                    dateLabel(date) +
                    ", " +
                    duration(worked) +
                    " worked, " +
                    duration(ot) +
                    " overtime"
                  }
                >
                  <div
                    className="bar"
                    style={{ height: (worked * 100) / (60 * max) + "%" }}
                  >
                    <div
                      className="overtime"
                      style={{ height: worked ? (ot * 100) / worked + "%" : 0 }}
                    />
                  </div>
                  <small className="absolute top-full mt-2 whitespace-nowrap">
                    {weekly
                      ? dateLabel(date, { weekday: "short" })
                      : dateLabel(date)}
                  </small>
                  <div className="tip">
                    {duration(worked)}
                    <br />
                    {duration(ot)} OT
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function Activity({ entries }: { entries: Entry[] }) {
  const events = entries
    .flatMap((entry) => [
      {
        label: "Clocked in",
        at: entry.clock_in,
        Icon: ArrowDownRight,
        person: entry.user_id,
      },
      {
        label: "Clocked out",
        at: entry.clock_out,
        Icon: ArrowUpRight,
        person: entry.user_id,
      },
      ...entry.breaks.flatMap((b) => [
        {
          label: "Started break",
          at: b.start_at,
          Icon: Coffee,
          person: entry.user_id,
        },
        {
          label: "Ended break",
          at: b.end_at,
          Icon: Coffee,
          person: entry.user_id,
        },
      ]),
    ])
    .filter((e) => e.at)
    .sort((a, b) => Date.parse(b.at!) - Date.parse(a.at!));
  return (
    <section className="panel">
      <h2 className="mb-3">Recent activity</h2>
      {!events.length && <Empty>No attendance activity yet</Empty>}
      {events.slice(0, 6).map(({ label, at, Icon, person }, index) => (
        <div key={index} className="activity">
          <Person id={person} />
          <span className="flex items-center gap-2">
            <Icon />
            {label}
          </span>
          <small>
            {dateLabel(at!)} · {time(at!)}
          </small>
        </div>
      ))}
    </section>
  );
}

export function Overview({ today, live }: { today: string; live: boolean }) {
  const people = useContext(People);
  const start = monday(today);
  const active = usePages<Entry>("/time-entries?active=true");
  const latest = useResource<Page<Entry>>("/time-entries?limit=20");
  const week = useResource<Report[]>(
    "/reports/summary" +
      params({ from: start, to: addDays(start, 6), period: "daily" }),
  );
  const failed = [active, latest, week].find((q) => q.isError);
  if (failed?.error)
    return <Failure error={failed.error} retry={failed.refetch} />;
  if (!active.data || !week.data || !latest.data) return <Loading />;
  const map = new Map(active.data.map((e) => [e.user_id, e]));
  const stats = [
    { label: "Clocked in now", value: map.size, Icon: Users },
    {
      label: "Hours this week",
      value: duration(week.data.reduce((s, r) => s + r.worked_minutes, 0)),
      Icon: Clock3,
    },
    {
      label: "Overtime this week",
      value: duration(week.data.reduce((s, r) => s + r.overtime_minutes, 0)),
      Icon: Timer,
    },
    {
      label: "Late arrivals today",
      value: week.data.reduce(
        (s, r) => s + (r.date === today ? r.late_arrivals : 0),
        0,
      ),
      Icon: AlarmClock,
    },
  ];
  return (
    <>
      <section className="panel stats grid grid-cols-2 lg:grid-cols-4">
        {stats.map(({ label, value, Icon }) => (
          <div key={label}>
            <small className="flex gap-2 items-center">
              <Icon />
              {label}
            </small>
            <strong>{value}</strong>
          </div>
        ))}
      </section>
      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <HoursChart
          rows={week.data}
          dates={Array.from({ length: 7 }, (_, i) => addDays(start, i))}
          weekly
        />
        <section className="panel">
          <div className="row mb-3">
            <h2>Team status</h2>
            <span className={"badge " + (live ? "working" : "")}>
              {live ? "Live" : "Polling"}
            </span>
          </div>
          <div className="max-h-[288px] overflow-y-auto">
            {!people.length && <Empty>No employees found</Empty>}
            {[...people]
              .sort((a, b) => Number(map.has(b.id)) - Number(map.has(a.id)))
              .map((p) => {
                const entry = map.get(p.id);
                const status = !entry
                  ? "off"
                  : entry.breaks.some((b) => !b.end_at)
                    ? "break"
                    : "working";
                return (
                  <div className="row py-3" key={p.id}>
                    <Person id={p.id} />
                    <span className={"badge " + status}>
                      {
                        {
                          off: "Clocked out",
                          break: "On break",
                          working: "Working",
                        }[status]
                      }
                    </span>
                  </div>
                );
              })}
          </div>
        </section>
      </div>
      <Activity entries={latest.data.items} />
    </>
  );
}

export function Reports({ today }: { today: string }) {
  const [from, setFrom] = useState(monday(today));
  const [to, setTo] = useState(today);
  const [user, setUser] = useState("");
  const [period, setPeriod] = useState("weekly");
  const query = params({ from, to, user_id: user, period });
  const report = useResource<Report[]>("/reports/summary" + query);
  const download = useAction(async () => {
    const csv = await request<Blob>("/reports/export" + query);
    const url = URL.createObjectURL(csv);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tempo-${from}-${to}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }, "CSV downloaded");
  return (
    <>
      <div className="flex flex-wrap gap-3 items-center">
        <select
          aria-label="Group by"
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
        >
          <option value="daily">Daily</option>
          <option value="weekly">Weekly</option>
          <option value="monthly">Monthly</option>
        </select>
        <input
          type="date"
          aria-label="From"
          required
          value={from}
          onChange={(e) => setFrom(e.target.value)}
        />
        –
        <input
          type="date"
          aria-label="To"
          required
          value={to}
          onChange={(e) => setTo(e.target.value)}
        />
        <EmployeeSelect value={user} onChange={setUser} />
        <button
          className="primary ml-auto"
          onClick={() => download.mutate(undefined)}
          disabled={
            !report.data?.length ||
            download.isPending ||
            !from ||
            !to ||
            from > to
          }
        >
          <Download />
          {download.isPending ? "Exporting…" : "Export CSV"}
        </button>
      </div>
      {!from || !to || from > to ? (
        <p className="error">Choose a valid date range.</p>
      ) : report.isError ? (
        <Failure error={report.error} retry={report.refetch} />
      ) : !report.data ? (
        <Loading />
      ) : !report.data.length ? (
        <Empty>No entries in this period</Empty>
      ) : (
        <>
          <HoursChart
            rows={report.data}
            dates={Array.from(new Set(report.data.map((r) => r.date))).sort()}
          />
          <div className="panel table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Period starting</th>
                  <th>Employee</th>
                  <th>Worked</th>
                  <th>Overtime</th>
                  <th>Break</th>
                  <th>Late arrivals</th>
                </tr>
              </thead>
              <tbody>
                {report.data.map((r) => (
                  <tr key={r.date + r.user_id}>
                    <td>{r.date}</td>
                    <td>
                      <Person id={r.user_id} />
                    </td>
                    <td>{duration(r.worked_minutes)}</td>
                    <td>{duration(r.overtime_minutes)}</td>
                    <td>{duration(r.break_minutes)}</td>
                    <td>{r.late_arrivals}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
