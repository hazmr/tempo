import { createClient } from "@supabase/supabase-js";
import { QueryClient, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

export interface Profile {
  id: string;
  name: string;
  role: "employee" | "manager" | "admin";
  avatar_url: string | null;
}
export interface Shift {
  id: string;
  user_id: string;
  planned_start: string;
  planned_end: string;
  location: string;
  cancelled: boolean;
}
export interface Entry {
  id: string;
  user_id: string;
  clock_in: string;
  clock_out: string | null;
  breaks: { start_at: string; end_at: string | null }[];
  worked_minutes: number;
  overtime_minutes: number;
  break_minutes: number;
  status: "pending" | "corrected" | "approved";
  correction_note: string | null;
}
export interface Report {
  date: string;
  user_id: string;
  name: string;
  worked_minutes: number;
  overtime_minutes: number;
  break_minutes: number;
  late_arrivals: number;
}
export interface Page<T> {
  items: T[];
  total: number;
}

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
);
export const cache = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchInterval: 60_000 } },
});

export function params(filters: Record<string, string>) {
  return (
    "?" + new URLSearchParams(Object.entries(filters).filter(([, v]) => v))
  );
}
export async function request<T = void>(
  path: string,
  method = "GET",
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const response = await fetch(import.meta.env.VITE_API_URL + path, {
    signal,
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(data.session
        ? { Authorization: "Bearer " + data.session.access_token }
        : {}),
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const failure = await response.json().catch(() => null);
    throw new Error(
      failure?.message || "Unable to reach Tempo. Please try again.",
    );
  }
  if (path.startsWith("/reports/export")) return (await response.blob()) as T;
  return response.status === 204 ? (undefined as T) : response.json();
}

export function useResource<T>(path: string) {
  return useQuery({
    queryKey: [path],
    queryFn: ({ signal }) => request<T>(path, "GET", undefined, signal),
  });
}

export function usePages<T>(path: string) {
  return useQuery({
    queryKey: [path],
    queryFn: async ({ signal }) => {
      const items: T[] = [];
      for (let page = 1; ; page++) {
        const result = await request<Page<T>>(
          path + "&limit=500&page=" + page,
          "GET",
          undefined,
          signal,
        );
        items.push(...result.items);
        if (!result.items.length || items.length >= result.total) return items;
      }
    },
  });
}

export function useRealtime() {
  const [live, setLive] = useState(false);
  useEffect(() => {
    let stopped = false;
    let catchUp: ReturnType<typeof setTimeout> | undefined;
    const channel = supabase.channel("tempo-attendance");
    const refresh = () => cache.invalidateQueries();
    for (const table of ["time_entries", "breaks", "shifts", "profiles"]) {
      channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table },
        refresh,
      );
    }
    channel.subscribe((status) => {
      if (stopped) return;
      setLive(status === "SUBSCRIBED");
      clearTimeout(catchUp);
      if (status === "SUBSCRIBED") {
        void refresh();
        // Catch changes made while the replication stream was starting.
        catchUp = setTimeout(refresh, 3000);
      }
    });
    return () => {
      stopped = true;
      clearTimeout(catchUp);
      void supabase.removeChannel(channel);
    };
  }, []);
  return live;
}
