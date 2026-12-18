import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import { MapPin } from "lucide-react-native";
import { useTempo } from "../../src/session";
import {
  dateKey,
  day,
  formatDate,
  time,
  monday,
  type Page,
  type Shift,
} from "../../src/data";
import { Badge, Card, Label, Row, Screen, Button, useNow } from "../../src/ui";

export default function Shifts() {
  const { colors: c, request } = useTempo();
  const now = useNow(30000);
  const today = dateKey(now);
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: ["shifts", today, page],
    queryFn: () =>
      request<Page<Shift>>(
        "/shifts/my?from=" + today + "&limit=12&page=" + page,
      ),
  });
  const groups = new Map<number, Shift[]>();
  for (const shift of query.data?.items ?? []) {
    const key = monday(Date.parse(shift.planned_start));
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(shift);
  }
  return (
    <Screen
      title="Shifts"
      subtitle="Your upcoming schedule  ·  UTC"
      query={query}
    >
      {!groups.size && (
        <Card>
          <Label tone="muted">No shifts scheduled yet.</Label>
        </Card>
      )}
      {[...groups].map(([key, items]) => (
        <View key={key} style={{ gap: 12 }}>
          <Label strong>
            {key === monday(now)
              ? "This week"
              : key === monday(now) + 7 * day
                ? "Next week"
                : "Week of " + formatDate(key)}
          </Label>
          {items.map((s) => {
            const isToday = dateKey(s.planned_start) === today;
            return (
              <Card key={s.id} highlight={isToday && !s.cancelled}>
                <Row>
                  <Label tone="muted">{formatDate(s.planned_start)}</Label>
                  {s.cancelled ? (
                    <Badge warn text="Cancelled" />
                  ) : (
                    isToday && <Badge text="Today" />
                  )}
                </Row>
                <Label strong size={22}>
                  {time(s.planned_start)} – {time(s.planned_end)}
                  {dateKey(s.planned_start) !== dateKey(s.planned_end)
                    ? " (+1 day)"
                    : ""}
                </Label>
                <View
                  style={{ flexDirection: "row", gap: 8, alignItems: "center" }}
                >
                  <MapPin size={16} color={c.muted} />
                  <Label tone="muted" style={{ flex: 1 }}>
                    {s.location}
                  </Label>
                </View>
              </Card>
            );
          })}
        </View>
      ))}
      {page > 1 && (
        <Button
          secondary
          title="Previous shifts"
          onPress={() => setPage(page - 1)}
        />
      )}
      {page * 12 < (query.data?.total ?? 0) && (
        <Button
          secondary
          title="More shifts"
          onPress={() => setPage(page + 1)}
        />
      )}
    </Screen>
  );
}
