import { useContext, useState } from "react";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import type { Session } from "@supabase/supabase-js";
import { request, supabase } from "./api";
import { Brand, Feedback } from "./ui";

export function Auth({
  recovery,
  done,
  invalidLink,
}: {
  recovery: boolean;
  invalidLink: boolean;
  done: () => Promise<void>;
}) {
  const [forgot, setForgot] = useState(invalidLink);
  const [visible, setVisible] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(
    invalidLink
      ? "This reset link is missing or expired. Request a new one."
      : "",
  );
  const notify = useContext(Feedback);
  async function submit(form: FormData) {
    setPending(true);
    setError("");
    const email = String(form.get("email")).trim(),
      password = String(form.get("password"));
    try {
      if (recovery) {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        await done();
        notify("Password updated. Sign in again on your device.");
      } else if (forgot) {
        await request("/auth/forgot-password", "POST", { email });
        if (invalidLink) await done();
        notify("Check your email for a reset link.");
        setForgot(false);
      } else {
        const session = await request<Session>("/auth/login", "POST", {
          email,
          password,
        });
        const { error } = await supabase.auth.setSession(session);
        if (error) throw error;
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPending(false);
    }
  }
  return (
    <main className="auth">
      <div className="flex flex-col py-9 px-[6vw]">
        <Brand />
        <form
          className="m-auto py-12 max-w-[374px] w-full"
          onSubmit={(e) => {
            e.preventDefault();
            void submit(new FormData(e.currentTarget));
          }}
        >
          <h1>
            {recovery
              ? "Set a new password"
              : forgot
                ? "Reset your password"
                : "Welcome back"}
          </h1>
          <p className="mt-2 mb-8">
            {recovery
              ? "Choose a password for your Tempo account."
              : forgot
                ? "We’ll email you a link to reset your password."
                : "Sign in to manage your team’s time."}
          </p>
          {!recovery && (
            <label>
              Email address
              <input
                name="email"
                placeholder="you@company.com"
                type="email"
                autoComplete="email"
                required
              />
            </label>
          )}
          {!forgot && (
            <div className="relative">
              <label>
                Password
                <input
                  className="pr-11"
                  placeholder={
                    recovery ? "At least 8 characters" : "Enter your password"
                  }
                  name="password"
                  minLength={recovery ? 8 : undefined}
                  type={visible ? "text" : "password"}
                  autoComplete={recovery ? "new-password" : "current-password"}
                  required
                />
              </label>
              <button
                className="absolute right-1 bottom-1 icon"
                type="button"
                aria-label={visible ? "Hide password" : "Show password"}
                onClick={() => setVisible((v) => !v)}
              >
                {visible ? <EyeOff /> : <Eye />}
              </button>
              {!recovery && (
                <button
                  type="button"
                  className="link absolute top-0 right-0"
                  onClick={() => {
                    setForgot(true);
                    setError("");
                  }}
                >
                  Forgot password?
                </button>
              )}
            </div>
          )}
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          <button className="primary w-full mt-6" disabled={pending}>
            {pending
              ? "Please wait…"
              : recovery
                ? "Save password"
                : forgot
                  ? "Send reset link"
                  : "Sign in"}
            <ArrowRight />
          </button>
          {(forgot || recovery) && (
            <button
              className="link mt-4 mx-auto"
              type="button"
              onClick={() => {
                setForgot(false);
                setError("");
                if (recovery || invalidLink) void done();
              }}
            >
              Back to sign in
            </button>
          )}
        </form>
        <small>Tempo &nbsp; / &nbsp; Workforce management</small>
      </div>
      <div className="art relative overflow-hidden hidden md:block" aria-hidden>
        <svg
          viewBox="0 0 720 920"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full absolute"
        >
          {Array.from({ length: 145 }, (_, i) => (
            <path
              key={i}
              d={`M -10 ${680 + i * 2.9} C 260 ${680 - i * 4.7} 470 ${950 - i * 6.4} 760 ${332 + i * 2.9}`}
              stroke={`hsl(${158 + i / 10} 75% ${70 - i * 0.24}%)`}
              strokeOpacity={0.95 - i / 300}
              strokeWidth="1.35"
              fill="none"
            />
          ))}
        </svg>
        <div className="absolute left-[11%] top-[10%] leading-[1.07] text-[clamp(34px,4.25vw,80px)] font-medium tracking-[-.055em]">
          Your team,
          <br />
          <span className="text-emerald-200">in sync.</span>
        </div>
      </div>
    </main>
  );
}
