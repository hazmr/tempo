import {
  createContext,
  useContext,
  useEffect,
  useCallback,
  useState,
  type ReactNode,
} from "react";
import { Alert, AppState, useColorScheme } from "react-native";
import * as Store from "expo-secure-store";
import {
  QueryClient,
  QueryClientProvider,
  focusManager,
} from "@tanstack/react-query";
import type { Session, Request } from "./data";

const light = {
  bg: "#f5f7f6",
  panel: "#ffffff",
  fg: "#19221f",
  muted: "#586560",
  line: "#dfe6e2",
  accent: "#047451",
  tint: "#daf6e9",
  error: "#ad3316",
  dim: "#edf1ef",
};
const dark = {
  bg: "#101514",
  panel: "#1a211f",
  fg: "#f4f8f6",
  muted: "#abbab4",
  line: "#303b37",
  accent: "#5ce0b2",
  tint: "#13382b",
  error: "#ffaf94",
  dim: "#252e2b",
};
export type Mode = "System" | "Light" | "Dark";
type Context = {
  colors: typeof light;
  mode: Mode;
  isDark: boolean;
  setMode: (value: Mode) => void;
  session: Session | null;
  login: (s: Session) => Promise<void>;
  logout: () => void;
  request: Request;
};
const State = createContext<Context | null>(null);
export function useTempo() {
  const value = useContext(State);
  if (!value) throw new Error("Missing provider");
  return value;
}
const client = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 10000 } },
});
const url = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, "");
export function Provider({ children }: { children: ReactNode }) {
  const [mode, setTheme] = useState<Mode>("System");
  const scheme = useColorScheme();
  const isDark = mode === "Dark" || (mode === "System" && scheme === "dark");
  const [session, set] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const logout = useCallback(() => {
    set(null);
    client.clear();
    Store.deleteItemAsync("session").catch(() =>
      Alert.alert("Could not clear saved session"),
    );
  }, []);
  const login = async ({ access_token, expires_at, user }: Session) => {
    const minimal = { access_token, expires_at, user: { email: user.email } };
    await Store.setItemAsync("session", JSON.stringify(minimal));
    set(minimal);
  };
  useEffect(() => {
    async function restore() {
      const pref = await Store.getItemAsync("theme");
      if (pref === "Light" || pref === "Dark") setTheme(pref);
      const raw = await Store.getItemAsync("session");
      if (raw) {
        const saved = JSON.parse(raw) as Session;
        if (saved.expires_at * 1000 > Date.now()) set(saved);
        else logout();
      }
    }
    restore()
      .catch(logout)
      .finally(() => setReady(true));
  }, [logout]);
  useEffect(() => {
    const timer = session
      ? setTimeout(logout, Math.max(0, session.expires_at * 1000 - Date.now()))
      : undefined;
    const sub = AppState.addEventListener("change", (state) => {
      if (session && Date.now() >= session.expires_at * 1000) logout();
      focusManager.setFocused(state === "active");
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [session, logout]);
  const request: Request = useCallback(
    async (path: string, method = "GET", body?: unknown) => {
      if (!url)
        throw new Error("Set EXPO_PUBLIC_API_URL before starting Tempo.");
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20000);
      try {
        const res = await fetch(url + path, {
          method,
          signal: controller.signal,
          headers: {
            ...(body ? { "Content-Type": "application/json" } : {}),
            ...(session
              ? { Authorization: "Bearer " + session.access_token }
              : {}),
          },
          body: JSON.stringify(body),
        });
        if (
          res.status === 401 &&
          session &&
          Store.getItem("session") === JSON.stringify(session)
        )
          logout();
        const data = await res.json().catch(() => null);
        if (!res.ok)
          throw new Error(data?.message || "Request failed. Please try again.");
        if (data === null)
          throw new Error("Unexpected response. Check your Tempo API address.");
        return data;
      } finally {
        clearTimeout(timeout);
      }
    },
    [session, logout],
  );
  const setMode = (m: Mode) => {
    setTheme(m);
    Store.setItemAsync("theme", m).catch(() =>
      Alert.alert("Could not save theme"),
    );
  };
  return (
    <QueryClientProvider client={client}>
      <State.Provider
        value={{
          colors: isDark ? dark : light,
          mode,
          isDark,
          setMode,
          session,
          login,
          logout,
          request,
        }}
      >
        {ready && children}
      </State.Provider>
    </QueryClientProvider>
  );
}
