import { useState } from "react";
import { Pressable, View } from "react-native";
import { ChevronDown, ChevronUp } from "lucide-react-native";
import { useQuery } from "@tanstack/react-query";
import { useTempo } from "../../src/session";
import {
  dateKey,
  day,
  formatDate,
  hours,
  monday,
  time,
  type Entry,
  type Page,
} from "../../src/data";
import {
  Badge,
  Button,
  Card,
  Label,
  Row,
  Screen,
  Segments,
  useNow,
} from "../../src/ui";

function RecordDetails({ entry: e }: { entry: Entry }) {
  const { colors: c } = useTempo();
  const [open, toggle] = useState(false);
  const Arrow = open ? ChevronUp : ChevronDown;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      onPress={() => toggle(!open)}
    >
      <Card>
        <Row>
          <Label strong size={16}>
            {formatDate(e.clock_in)}
          </Label>
          <Badge text={e.status} warn={e.status === "pending"} />
        </Row>
        <Row>
          <Label tone="muted">
            {time(e.clock_in)} – {e.clock_out ? time(e.clock_out) : "Now"}
          </Label>
          <Label strong>{hours(e.worked_minutes)}</Label>
          <Arrow size={18} color={c.muted} />
        </Row>
        <Label tone="muted" size={14}>
          Break {hours(e.break_minutes)} · Overtime {hours(e.overtime_minutes)}
        </Label>
        {open && (
          <View
            style={{
              gap: 10,
              borderTopColor: c.line,
              borderTopWidth: 1,
              paddingTop: 14,
            }}
          >
            <Label>
              {e.late_minutes
                ? Math.ceil(e.late_minutes) + " min late"
                : "No late arrival"}
            </Label>
            {!e.breaks.length && <Label tone="muted">No breaks recorded</Label>}
            {e.breaks.map((b) => (
              <Label key={b.id}>
                Break {time(b.start_at)} – {b.end_at ? time(b.end_at) : "Now"}
              </Label>
            ))}
            <Label tone={e.compliant ? "accent" : "error"}>
              Required break {hours(e.required_break_minutes)} ·{" "}
              {e.compliant ? "Met" : "Short"}
            </Label>
            {!!e.correction_note && (
              <Label>Correction · {e.correction_note}</Label>
            )}
          </View>
        )}
      </Card>
    </Pressable>
  );
}

export default function History() {
  const { request } = useTempo();
  const [mode, setMode] = useState<"Daily" | "Weekly">("Weekly");
  const [offset, set] = useState(0);
  const now = useNow(30000);
  const weekly = mode === "Weekly";
  const start = weekly ? monday(now) - 7 * day * offset : now - day * offset;
  const from = dateKey(start);
  const to = dateKey(weekly ? start + 6 * day : start);
  const query = useQuery({
    queryKey: ["history", from, to],
    queryFn: async () => {
      let page = 1;
      const rows: Entry[] = [];
      while (true) {
        const result = await request<Page<Entry>>(
          "/time-entries/my?from=" +
            from +
            "&to=" +
            to +
            "&limit=100&page=" +
            page,
        );
        rows.push(...result.items);
        if (rows.length >= result.total || !result.items.length) return rows;
        page++;
      }
    },
  });
  const entries = query.data ?? [];
  const sum = (key: "worked_minutes" | "overtime_minutes") =>
    hours(entries.reduce((n, e) => n + e[key], 0));
  return (
    <Screen
      title="History"
      subtitle="Attendance & overtime  ·  UTC"
      query={query}
      footer={
        <Row>
          <Button
            title={weekly ? "Earlier week" : "Earlier day"}
            secondary
            onPress={() => set(offset + 1)}
          />
          <Button
            title={weekly ? "Next week" : "Next day"}
            secondary
            disabled={!offset}
            onPress={() => set(offset - 1)}
          />
        </Row>
      }
    >
      <Segments
        choices={["Daily", "Weekly"] as const}
        value={mode}
        change={(m) => {
          setMode(m);
          set(0);
        }}
      />
      <Label strong>{weekly ? from + "  –  " + to : formatDate(from)}</Label>
      {entries.length ? (
        <>
          <Row>
            <Label tone="accent" strong>
              {sum("worked_minutes")} worked
            </Label>
            <Label tone="muted">{sum("overtime_minutes")} overtime</Label>
          </Row>
          {entries.map((e) => (
            <RecordDetails entry={e} key={e.id} />
          ))}
        </>
      ) : (
        <Card>
          <Label tone="muted">
            No entries for this {weekly ? "week" : "day"}.
          </Label>
        </Card>
      )}
    </Screen>
  );
}
