import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { register } from "../../src/push";
import type { Profile } from "../../src/data";
import { Tabs } from "expo-router";
import { Timer, CalendarDays, History, UserRound } from "lucide-react-native";
import { useTempo } from "../../src/session";
export default function Layout() {
  const { colors: c, request } = useTempo();
  const { data } = useQuery({
    queryKey: ["profile"],
    queryFn: () => request<Profile>("/auth/me"),
  });
  useEffect(() => {
    // Reconnect on a fresh sign-in when the device already has permission.
    // Profile exposes an explicit retry for offline or unconfigured devices.
    if (data?.notifications) register(request, false).catch(() => undefined);
  }, [data?.notifications, request]);
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.accent,
        tabBarInactiveTintColor: c.muted,
        tabBarStyle: { backgroundColor: c.panel, borderTopColor: c.line },
        tabBarLabelStyle: { fontSize: 12, fontWeight: "600" },
      }}
    >
      {(
        [
          ["index", "Clock", Timer],
          ["shifts", "Shifts", CalendarDays],
          ["history", "History", History],
          ["profile", "Profile", UserRound],
        ] as const
      ).map(([name, title, Icon]) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title,
            tabBarIcon: ({ color }) => <Icon color={color} size={23} />,
          }}
        />
      ))}
    </Tabs>
  );
}
