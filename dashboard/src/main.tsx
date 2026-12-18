import { createRoot } from "react-dom/client";
import { lazy, Suspense, useContext, useEffect, useState } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  CalendarDays,
  ChartColumn,
  Clock3,
  LayoutGrid,
  LogOut,
  Settings2,
  Sun,
  Moon,
  Monitor,
  Menu,
  X,
} from "lucide-react";
import { cache, supabase, useResource, useRealtime, type Profile } from "./api";
import { Auth } from "./Auth";
import {
  Brand,
  dateLabel,
  day,
  Failure,
  Feedback,
  Loading,
  People,
  Person,
} from "./ui";
import "@fontsource-variable/inter/index.css";
import "./style.css";

const Overview = lazy(() =>
  import("./Reports").then((m) => ({ default: m.Overview })),
);
const Reports = lazy(() =>
  import("./Reports").then((m) => ({ default: m.Reports })),
);
const Entries = lazy(() =>
  import("./Entries").then((m) => ({ default: m.Entries })),
);
const Shifts = lazy(() =>
  import("./Shifts").then((m) => ({ default: m.Shifts })),
);
const pages = ["Overview", "Time Entries", "Shifts", "Reports", "Settings"];
const icons = [LayoutGrid, Clock3, CalendarDays, ChartColumn, Settings2];

async function logout() {
  await supabase.auth.signOut({ scope: "local" });
  cache.clear();
}
function Settings() {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme);
  const notify = useContext(Feedback);
  return (
    <div className="panel">
      <h2>Appearance</h2>
      <p className="my-3">Choose how Tempo looks on this device.</p>
      <div className="flex gap-3 flex-wrap">
        {[Sun, Moon, Monitor].map((Icon, i) => {
          const value = ["light", "dark", "system"][i];
          return (
            <button
              key={value}
              className="capitalize"
              aria-pressed={theme === value}
              onClick={() => {
                document.documentElement.dataset.theme = value;
                localStorage.setItem("theme", value);
                setTheme(value);
                notify("Appearance saved");
              }}
            >
              <Icon />
              {value}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Workspace({ me }: { me: Profile }) {
  const [page, setPage] = useState(0);
  const [open, toggle] = useState(false);
  const [today, setToday] = useState(day());
  const live = useRealtime();
  const team = useResource<Profile[]>("/employees");
  useEffect(() => {
    const timer = setInterval(() => setToday(day()), 30000);
    return () => clearInterval(timer);
  }, []);
  return (
    <People.Provider value={team.data ?? []}>
      {open && (
        <button
          aria-label="Close sidebar"
          className="scrim lg:hidden"
          onClick={() => toggle(false)}
        />
      )}
      <aside className={open ? "open" : ""}>
        <div className="row px-3">
          <Brand />
          <button
            className="icon lg:hidden"
            onClick={() => toggle(false)}
            aria-label="Close"
          >
            <X />
          </button>
        </div>
        <nav className="mt-10 space-y-1">
          {pages.map((name, i) => {
            const Icon = icons[i];
            return (
              <button
                key={name}
                aria-current={page === i ? "page" : undefined}
                onClick={() => {
                  setPage(i);
                  toggle(false);
                }}
              >
                <Icon />
                {name}
              </button>
            );
          })}
        </nav>
        <div className="mt-auto row border-t pt-5 px-2 border-[var(--line)]">
          <People.Provider value={[me]}>
            <Person id={me.id} caption={me.role} />
          </People.Provider>
          <button
            className="icon"
            onClick={logout}
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut />
          </button>
        </div>
      </aside>
      <main className="lg:ml-[230px]">
        <header className="row">
          <div className="flex items-center gap-3">
            <button
              className="icon lg:hidden"
              aria-label="Open sidebar"
              onClick={() => toggle(true)}
            >
              <Menu />
            </button>
            <h1>{pages[page]}</h1>
          </div>
          <small className="flex items-center gap-2">
            <CalendarDays className="hidden sm:block" />
            {dateLabel(today, {
              weekday: "short",
              month: "short",
              day: "numeric",
              year: "numeric",
            })}{" "}
            · UTC
          </small>
        </header>
        <div className="content space-y-5" key={today}>
          <Suspense fallback={<Loading />}>
            {team.isError ? (
              <Failure error={team.error} retry={team.refetch} />
            ) : !team.data ? (
              <Loading />
            ) : (
              [
                <Overview today={today} live={live} />,
                <Entries />,
                <Shifts today={today} />,
                <Reports today={today} />,
                <Settings />,
              ][page]
            )}
          </Suspense>
        </div>
      </main>
    </People.Provider>
  );
}
function Guard() {
  const me = useResource<Profile>("/auth/me");
  if (me.data && ["admin", "manager"].includes(me.data.role))
    return <Workspace me={me.data} />;
  return (
    <div className="max-w-md mx-auto py-20 space-y-5">
      <Brand />
      {me.isError ? (
        <Failure error={me.error} retry={me.refetch} />
      ) : !me.data ? (
        <Loading />
      ) : (
        <p>
          Only managers and administrators can sign in here. Use Tempo mobile
          for employee access.
        </p>
      )}
      <button onClick={logout}>Sign out</button>
    </div>
  );
}
function App() {
  const [user, setUser] = useState<string | null>();
  const [reset, setReset] = useState(location.pathname === "/reset-password");
  const [toast, setToast] = useState<{ message: string; failed?: boolean }>();
  useEffect(() => {
    let previous: string | null = null;
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") setReset(true);
      const next = session?.user.id ?? null;
      if (previous && previous !== next) cache.clear();
      previous = next;
      setUser(next);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => setToast(undefined), 4500);
    return () => clearTimeout(timer);
  }, [toast]);
  return (
    <Feedback.Provider
      value={(message, failed) => setToast({ message, failed })}
    >
      {user === undefined ? (
        <Loading />
      ) : user && !reset ? (
        <Guard key={user} />
      ) : (
        <Auth
          key={reset ? "reset" : "login"}
          recovery={reset && !!user}
          invalidLink={reset && !user}
          done={async () => {
            if (user) await logout();
            history.replaceState(null, "", "/");
            setReset(false);
          }}
        />
      )}
      {toast && (
        <div role="status" className={"toast " + (toast.failed ? "error" : "")}>
          {toast.message}
        </div>
      )}
    </Feedback.Provider>
  );
}
document.documentElement.dataset.theme =
  localStorage.getItem("theme") || "system";
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={cache}>
    <App />
  </QueryClientProvider>,
);
