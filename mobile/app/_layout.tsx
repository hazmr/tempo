import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Provider, useTempo } from "../src/session";

function Routes() {
  const { session, isDark, colors } = useTempo();
  return (
    <>
      <StatusBar style={isDark ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Protected guard={!!session}>
          <Stack.Screen name="(tabs)" />
        </Stack.Protected>
        <Stack.Protected guard={!session}>
          <Stack.Screen name="login" />
        </Stack.Protected>
      </Stack>
    </>
  );
}
export default function Layout() {
  return (
    <Provider>
      <Routes />
    </Provider>
  );
}
