import { View } from "react-native";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { LogIn, LogOut, Coffee, Play } from "lucide-react-native";
import { useTempo } from "../../src/session";
import { Badge, Button, Card, Label, Row, Screen, useNow } from "../../src/ui";
import {
  dateKey,
  duration,
  elapsed,
  formatDate,
  hours,
  time,
  type Profile,
  type Entry,
  type Shift,
  type Rule,
  type Page,
} from "../../src/data";

export default function Clock() {
  const { request, colors: c } = useTempo();
  const now = useNow();
  const today = dateKey(now);
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ["clock", today],
    refetchInterval: 60000,
    queryFn: async () => {
      const range = "?from=" + today + "&to=" + today + "&limit=500";
      const [user, entries, open, shifts, rules] = await Promise.all([
        client.fetchQuery({
          queryKey: ["profile"],
          queryFn: () => request<Profile>("/auth/me"),
        }),
        request<Page<Entry>>("/time-entries/my" + range),
        request<Page<Entry>>("/time-entries/my?active=true"),
        request<Page<Shift>>("/shifts/my" + range),
        request<Rule[]>("/break-rules"),
      ]);
      return {
        user,
        entries: entries.items,
        active: open.items.find((e) => !e.clock_out),
        shifts: shifts.items.filter((s) => !s.cancelled),
        rules,
      };
    },
  });
  const action = useMutation({
    mutationFn: ({
      path,
      method = "POST",
    }: {
      path: string;
      method?: string;
    }) => request<{ message: string }>(path, method),
    onSettled: () =>
      Promise.all(
        ["clock", "history"].map((key) =>
          client.invalidateQueries({ queryKey: [key] }),
        ),
      ),
  });
  const data = query.data;
  const active = data?.active;
  const current = active ?? data?.entries[0];
  const shift =
    data?.shifts.find((s) => s.id === current?.shift_id) ??
    data?.shifts.find((s) => Date.parse(s.planned_end) > now) ??
    data?.shifts[0];
  const pause = active?.breaks.find((b) => !b.end_at);
  const { worked, paused } = current
    ? elapsed(current, now)
    : { worked: 0, paused: 0 };
  const required = active
    ? Math.max(
        0,
        ...(data?.rules ?? [])
          .filter((rule) => worked + paused >= rule.min_work_minutes * 60000)
          .map((rule) => rule.required_break_minutes),
      )
    : (current?.required_break_minutes ?? 0);
  const missing = Math.max(0, Math.ceil(required - paused / 60000));
  const totals = (data?.entries ?? [])
    .filter((e) => e.clock_out)
    .map((e) => elapsed(e, now));
  if (active) totals.push({ worked, paused });
  const overnight = !!active && dateKey(active.clock_in) !== today;
  const dailyTarget = ((data?.user.weekly_target_hours ?? 0) * 3600000) / 5;
  const totalWorked = totals.reduce((n, t) => n + t.worked, 0);
  const progress = Math.min(1, dailyTarget ? totalWorked / dailyTarget : 0);
  const stopping =
    action.variables?.path.endsWith("clock-out") ||
    action.variables?.path.endsWith("clock-in");
  return (
    <Screen
      title={data ? "Hello, " + data.user.name.split(" ")[0] : "Time clock"}
      subtitle={formatDate(now) + "  ·  UTC"}
      query={query}
    >
      <Card>
        <Badge
          text={pause ? "On break" : active ? "Working" : "Clocked out"}
          warn={!active}
        />
        <View style={{ alignItems: "center", paddingVertical: 10, gap: 6 }}>
          <Label size={49} strong style={{ letterSpacing: -2 }}>
            {duration(active ? worked : 0)}
          </Label>
          {pause ? (
            <Label strong tone="accent">
              Break {duration(now - Date.parse(pause.start_at))}
            </Label>
          ) : (
            <Label tone="muted">
              {active ? "Since " + time(active.clock_in) : "Ready to clock in"}
            </Label>
          )}
        </View>
        {active && missing > 0 && (
          <Label tone="error" strong>
            Break due · {missing} min left
          </Label>
        )}
        <Button
          icon={active ? LogOut : LogIn}
          title={active ? "Clock out" : "Clock in"}
          disabled={!!pause || action.isPending}
          busy={action.isPending && stopping}
          onPress={() =>
            action.mutate({
              path: "/time-entries/" + (active ? "clock-out" : "clock-in"),
            })
          }
        />
        {active && (
          <Button
            secondary
            icon={pause ? Play : Coffee}
            title={pause ? "End break" : "Start break"}
            disabled={action.isPending}
            busy={action.isPending && !stopping}
            onPress={() =>
              action.mutate(
                pause
                  ? { path: "/breaks/" + pause.id + "/end", method: "PATCH" }
                  : { path: "/time-entries/" + active.id + "/breaks" },
              )
            }
          />
        )}
        {action.error ? (
          <Label tone="error">{action.error.message}</Label>
        ) : (
          action.data && <Label tone="accent">{action.data.message}</Label>
        )}
      </Card>
      <Card>
        <Label size={18} strong>
          {overnight ? "Overnight shift" : "Today"}
        </Label>
        <Row>
          <View style={{ gap: 6, flex: 1 }}>
            <Label tone="muted">Planned</Label>
            <Label strong>
              {shift && !overnight
                ? time(shift.planned_start) + " – " + time(shift.planned_end)
                : overnight
                  ? "Previous day"
                  : "No shift"}
            </Label>
          </View>
          <View style={{ gap: 6, flex: 1 }}>
            <Label tone="muted">Actual</Label>
            <Label strong>
              {current
                ? time(current.clock_in) +
                  " – " +
                  (current.clock_out ? time(current.clock_out) : "Now")
                : "No entry"}
            </Label>
          </View>
        </Row>
        {shift && !overnight && <Label tone="muted">{shift.location}</Label>}
        <View style={{ height: 1, backgroundColor: c.line }} />
        <Row>
          <Label tone="muted">Total worked</Label>
          <Label strong>{duration(totalWorked)}</Label>
        </Row>
        {dailyTarget > 0 && (
          <View style={{ gap: 8 }}>
            <View
              accessibilityRole="progressbar"
              accessibilityValue={{
                now: Math.round(progress * 100),
                min: 0,
                max: 100,
              }}
              style={{ flexDirection: "row", gap: 3 }}
            >
              {Array.from({ length: 32 }, (_, i) => (
                <View
                  key={i}
                  style={{
                    height: 9,
                    borderRadius: 2,
                    flex: 1,
                    backgroundColor:
                      i < Math.round(progress * 32) ? c.accent : c.dim,
                  }}
                />
              ))}
            </View>
            <Label tone="muted" size={13}>
              {Math.floor((totalWorked / dailyTarget) * 100)}% of{" "}
              {hours(dailyTarget / 60000)} daily target
            </Label>
          </View>
        )}
        <Row>
          <Label tone="muted">Breaks</Label>
          <Label strong>
            {duration(totals.reduce((n, t) => n + t.paused, 0))}
          </Label>
        </Row>
        {data?.rules.map((r) => (
          <Label tone="muted" size={14} key={r.min_work_minutes}>
            {r.required_break_minutes} min break after{" "}
            {hours(r.min_work_minutes)}
          </Label>
        ))}
        {current && !(active && missing > 0) && (
          <Label tone={missing ? "error" : "accent"} strong>
            {missing
              ? "Break short by " + missing + " min"
              : required
                ? "Break requirement met"
                : "No break due"}
          </Label>
        )}
      </Card>
    </Screen>
  );
}
