"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { signOut } from "next-auth/react";
import { formatDuration, livePeriodBalance } from "@/lib/time";
import { ThemeToggle } from "@/components/ThemeToggle";
import { InstallAppButton } from "@/components/InstallAppButton";

type Dashboard = {
  periodLabel: string;
  totalPeriodMinutes: number;
  totalPeriodFormatted: string;
  todayElapsedMinutes: number;
  todayElapsedFormatted: string;
  todayRemainingMinutes: number;
  todayRemainingFormatted: string;
  overtimeMinutes: number;
  overtimeFormatted: string;
  periodPendingMinutes: number;
  periodPendingFormatted: string;
  periodOvertimeMinutes: number;
  periodOvertimeFormatted: string;
  periodWorkDays: number;
  priorPendingMinutes: number;
  dailyTargetMinutes: number;
  dailyTargetFormatted: string;
  checkedIn: boolean;
  openSession: { id: string; checkIn: string } | null;
};

function toLocalInputValue(d: Date) {
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function DashboardClient({ initial }: { initial: Dashboard }) {
  const [data, setData] = useState(initial);
  const [fetchedAt, setFetchedAt] = useState(() => Date.now());
  const [tick, setTick] = useState(0);
  const [mounted, setMounted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [modal, setModal] = useState<"in" | "out" | null>(null);
  const [when, setWhen] = useState("");

  useEffect(() => {
    setMounted(true);
  }, []);

  const refresh = useCallback(async () => {
    const res = await fetch("/api/attendance/dashboard");
    if (res.ok) {
      setData(await res.json());
      setFetchedAt(Date.now());
    }
  }, []);

  // Keep dashboard numbers fresh when returning from history / focus
  useEffect(() => {
    const onFocus = () => {
      void refresh();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") void refresh();
    });
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);

  useEffect(() => {
    if (!data.checkedIn || !data.openSession) return;
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [data.checkedIn, data.openSession]);

  const liveElapsed = useMemo(() => {
    void tick;
    if (!data.openSession) return data.todayElapsedMinutes;
    // Server total already includes open session up to fetch time; add minutes since fetch
    const extra = Math.max(0, Math.floor((Date.now() - fetchedAt) / 60000));
    return data.todayElapsedMinutes + extra;
  }, [data, tick, fetchedAt]);

  async function submit() {
    if (!modal) return;
    setBusy(true);
    setError(null);
    try {
      const endpoint = modal === "in" ? "/api/attendance/check-in" : "/api/attendance/check-out";
      const body =
        modal === "in"
          ? { checkIn: new Date(when).toISOString() }
          : { checkOut: new Date(when).toISOString() };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Request failed");
      setModal(null);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  const balance = livePeriodBalance({
    priorPendingMinutes: data.priorPendingMinutes ?? 0,
    todayElapsedMinutes: liveElapsed,
    dailyTargetMinutes: data.dailyTargetMinutes,
  });
  const todayRemaining = balance.todayRemainingMinutes;
  const todayOvertime = balance.todayOvertimeMinutes;
  // Completed-days catch-up only (open check-in does not add 9h debt)
  const remaining = balance.periodPendingMinutes;
  const periodOvertime = balance.periodOvertimeMinutes;
  // Estimate when today's 9h is done; if already over target, when catch-up OT clears debt
  const etaMinutes = todayRemaining > 0 ? todayRemaining : remaining;
  const estimatedCheckout =
    mounted && data.checkedIn && etaMinutes > 0
      ? new Date(Date.now() + etaMinutes * 60_000).toLocaleTimeString([], {
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        })
      : null;

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm uppercase tracking-[0.2em] text-sky-600 dark:text-sky-400">
            Attendance
          </p>
          <h1 className="mt-2 text-3xl font-semibold text-slate-900 dark:text-white">Dashboard</h1>
          <p className="mt-1 text-slate-500 dark:text-slate-400">
            Reporting period: {data.periodLabel}
          </p>
        </div>
        <nav className="flex flex-wrap items-center justify-end gap-2 text-sm">
          <ThemeToggle />
          <InstallAppButton />
          <Link
            href="/history"
            className="text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
          >
            History
          </Link>
          <button
            type="button"
            className="text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
            onClick={() => signOut({ callbackUrl: "/login" })}
          >
            Logout
          </button>
        </nav>
      </header>

      <section className="mt-10 rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900/80 dark:shadow-none">
        <p className="text-sm text-slate-500 dark:text-slate-400">TOTAL PERIOD HOURS</p>
        <p className="mt-3 text-6xl font-semibold tracking-tight text-slate-900 dark:text-white">
          {data.totalPeriodFormatted}
        </p>
        <p className="mt-2 text-slate-500">
          Period debt uses completed entries only; today&apos;s overtime pays it down.
        </p>
        {/* Remaining only shown when > 0; at 0 or surplus it stays 0 / Caught up */}
        <div className="mt-6">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-950/60">
            <p className="text-xs uppercase tracking-wide text-slate-500">Period remaining</p>
            {remaining > 0 ? (
              <>
                <p className="mt-1 text-2xl font-semibold text-amber-600 dark:text-amber-300">
                  {formatDuration(remaining)}
                </p>
                {(data.priorPendingMinutes ?? 0) > 0 ? (
                  <p className="mt-1 text-xs text-slate-500">
                    From completed days
                    {todayOvertime > 0
                      ? ` · ${formatDuration(todayOvertime)} OT applied`
                      : ""}
                  </p>
                ) : null}
              </>
            ) : (
              <>
                <p className="mt-1 text-2xl font-semibold text-emerald-600 dark:text-emerald-300">
                  Caught up
                </p>
                <p className="mt-1 text-xs text-slate-500">Remaining stays at 0 after target is met</p>
                {periodOvertime > 0 ? (
                  <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-300">
                    Period surplus: {formatDuration(periodOvertime)}
                  </p>
                ) : null}
              </>
            )}
          </div>
        </div>
      </section>

      <section className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm text-slate-500 dark:text-slate-400">TODAY&apos;S ELAPSED</p>
          <p className="mt-2 text-4xl font-semibold text-slate-900 dark:text-white">
            {formatDuration(liveElapsed)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm text-slate-500 dark:text-slate-400">TODAY&apos;S REMAINING</p>
          {todayRemaining > 0 ? (
            <p className="mt-2 text-4xl font-semibold text-amber-600 dark:text-amber-300">
              {formatDuration(todayRemaining)}
            </p>
          ) : (
            <>
              <p className="mt-2 text-4xl font-semibold text-emerald-600 dark:text-emerald-300">
                Target met
              </p>
              {todayOvertime > 0 ? (
                <p className="mt-2 text-sm text-emerald-600 dark:text-emerald-300">
                  Today overtime: {formatDuration(todayOvertime)} (reduces period debt)
                </p>
              ) : null}
            </>
          )}
        </div>
      </section>

      <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <p className="text-sm text-slate-500 dark:text-slate-400">Daily target</p>
        <p className="mt-2 text-xl text-slate-900 dark:text-white">
          {formatDuration(liveElapsed)} / {data.dailyTargetFormatted}
        </p>
        {todayOvertime > 0 ? (
          <p className="mt-2 text-amber-600 dark:text-amber-300">
            Today overtime: {formatDuration(todayOvertime)}
          </p>
        ) : null}
        <p className="mt-4 text-slate-600 dark:text-slate-300">
          Status: {data.checkedIn ? "Checked in" : "Checked out"}
          {data.openSession ? " · Current session running" : ""}
        </p>
        <p className="mt-2 text-slate-600 dark:text-slate-300">
          {remaining > 0
            ? `Period remaining: ${formatDuration(remaining)}`
            : "Period remaining: caught up (0)"}
          {estimatedCheckout ? ` · Estimated checkout: ${estimatedCheckout}` : ""}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          {!data.checkedIn ? (
            <button
              type="button"
              className="rounded-xl bg-sky-500 px-4 py-2 font-medium text-slate-950 hover:bg-sky-400"
              onClick={() => {
                setWhen(toLocalInputValue(new Date()));
                setModal("in");
              }}
            >
              Sign In
            </button>
          ) : (
            <button
              type="button"
              className="rounded-xl bg-rose-500 px-4 py-2 font-medium text-white hover:bg-rose-400"
              onClick={() => {
                setWhen(toLocalInputValue(new Date()));
                setModal("out");
              }}
            >
              Sign Out
            </button>
          )}
          <Link
            href="/history"
            className="rounded-xl border border-slate-300 px-4 py-2 text-slate-700 hover:border-slate-400 dark:border-slate-700 dark:text-slate-200 dark:hover:border-slate-500"
          >
            Manual / history
          </Link>
        </div>
        {error ? <p className="mt-4 text-sm text-red-600 dark:text-red-300">{error}</p> : null}
      </section>

      {modal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 dark:bg-black/60">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-900">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
              {modal === "in" ? "Sign In" : "Sign Out"}
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Date and time are editable.
            </p>
            <label className="mt-4 block text-sm text-slate-700 dark:text-slate-300">
              Date & time
              <input
                type="datetime-local"
                value={when}
                onChange={(e) => setWhen(e.target.value)}
                className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </label>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                className="rounded-lg px-3 py-2 text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                onClick={() => setModal(null)}
                disabled={busy}
              >
                Cancel
              </button>
              <button
                type="button"
                className="rounded-lg bg-sky-500 px-4 py-2 font-medium text-slate-950 disabled:opacity-60"
                onClick={submit}
                disabled={busy}
              >
                {busy ? "Saving…" : modal === "in" ? "Save check-in" : "Save check-out"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
