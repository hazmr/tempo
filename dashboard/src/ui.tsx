import {
  createContext,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import { X } from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import { cache, type Profile } from "./api";

export const People = createContext<Profile[]>([]);
export const Feedback = createContext<
  (message: string, failed?: boolean) => void
>(() => {});
export function useAction<T>(
  action: (variables: T) => Promise<unknown>,
  success: string,
  close?: () => void,
) {
  const notify = useContext(Feedback);
  return useMutation({
    mutationFn: action,
    retry: false,
    onSuccess: () => {
      void cache.invalidateQueries();
      close?.();
      notify(success);
    },
    onError: (e) => notify(e.message, true),
  });
}
export const day = (value: Date | string = new Date()) =>
  new Date(value).toISOString().slice(0, 10);
export const addDays = (date: string, n: number) =>
  day(new Date(+new Date(date) + n * 86400000));
export const monday = (date: string) =>
  addDays(date, -((new Date(date).getUTCDay() + 6) % 7));
export const dateLabel = (
  date: string,
  options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" },
) =>
  new Date(date).toLocaleDateString("en-US", { ...options, timeZone: "UTC" });
export const time = (value: string) =>
  new Date(value).toISOString().slice(11, 16);
export const duration = (minutes: number) =>
  Math.floor(Math.round(minutes) / 60) +
  "h " +
  String(Math.round(minutes) % 60).padStart(2, "0") +
  "m";

export function Brand() {
  return (
    <div className="flex items-center gap-2 font-bold tracking-[-.05em] text-[24px]">
      <img src="/mark.svg" alt="" width={33} />
      Tempo
    </div>
  );
}

export function Person({ id, caption }: { id: string; caption?: string }) {
  const person = useContext(People).find((p) => p.id === id);
  const name = person?.name || "Unknown employee";
  return (
    <div className="flex items-center gap-3 font-medium">
      {person?.avatar_url ? (
        <img alt="" className="avatar" src={person.avatar_url} />
      ) : (
        <span className="avatar">
          {name
            .split(/\s+/)
            .slice(0, 2)
            .map((n) => n[0])
            .join("")}
        </span>
      )}
      <div>
        {name}
        {caption && (
          <small className="block font-normal mt-0.5">{caption}</small>
        )}
      </div>
    </div>
  );
}
export function EmployeeSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <select
      value={value}
      aria-label="Employee"
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">All employees</option>
      {useContext(People).map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
    </select>
  );
}

export function Loading() {
  return (
    <div
      className="panel space-y-4 animate-pulse"
      role="status"
      aria-label="Loading"
    >
      {[30, 90, 70, 85].map((width) => (
        <div
          key={width}
          className="h-6 bg-[var(--line)] rounded"
          style={{ width: width + "%" }}
        />
      ))}
    </div>
  );
}
export function Failure({
  error,
  retry,
}: {
  error: Error;
  retry: () => unknown;
}) {
  return (
    <div className="panel flex flex-wrap gap-4 items-center" role="alert">
      {error.message}
      <button onClick={() => retry()}>Try again</button>
    </div>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-10 text-center">{children}</p>;
}
export function Modal({
  title,
  children,
  close,
  busy,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  busy: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="row mb-6">
        <h2>{title}</h2>
        <button
          className="icon"
          disabled={busy}
          onClick={close}
          aria-label="Close"
        >
          <X />
        </button>
      </div>
      <fieldset disabled={busy}>{children}</fieldset>
    </dialog>
  );
}
