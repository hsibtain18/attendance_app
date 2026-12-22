"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

function toLocalInputValue(d: Date) {
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function toLocalDateValue(d: Date) {
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function ManualEntryForm() {
  const router = useRouter();
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [hoursDate, setHoursDate] = useState("");
  const [hours, setHours] = useState("2");
  const [minutes, setMinutes] = useState("0");
  const [absentDate, setAbsentDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  // Avoid SSR/client time mismatch (hydration)
  useEffect(() => {
    const now = new Date();
    setCheckIn(toLocalInputValue(now));
    setHoursDate(toLocalDateValue(now));
    setAbsentDate(toLocalDateValue(now));
  }, []);

  async function save(body: Record<string, unknown>, successMessage: string) {
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      const res = await fetch("/api/attendance/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Manual entry failed");
      setOk(successMessage);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  async function onSubmitTimes(e: React.FormEvent) {
    e.preventDefault();
    await save(
      {
        checkIn: new Date(checkIn).toISOString(),
        ...(checkOut ? { checkOut: new Date(checkOut).toISOString() } : {}),
      },
      "Manual attendance saved.",
    );
    setCheckOut("");
  }

  async function onSubmitHours(e: React.FormEvent) {
    e.preventDefault();
    await save(
      {
        date: hoursDate,
        hours: Number(hours) || 0,
        minutes: Number(minutes) || 0,
      },
      "Hours added to total.",
    );
  }

  async function onSubmitAbsent(e: React.FormEvent) {
    e.preventDefault();
    await save(
      { absent: true, date: absentDate },
      "Marked absent — period balance adjusted by −9h.",
    );
  }

  return (
    <div className="mt-8 space-y-4">
      <form
        onSubmit={onSubmitAbsent}
        className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
      >
        <h2 className="text-lg font-medium text-slate-900 dark:text-white">Mark absent</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Counts as a work day with 0 hours so surplus/owed moves by −9h.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 sm:items-end">
          <label className="text-sm text-slate-700 dark:text-slate-300">
            Date
            <input
              type="date"
              required
              value={absentDate}
              onChange={(e) => setAbsentDate(e.target.value)}
              className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-rose-500 px-4 py-2 font-medium text-white hover:bg-rose-400 disabled:opacity-60"
          >
            {busy ? "Saving…" : "Mark absent"}
          </button>
        </div>
      </form>

      <form
        onSubmit={onSubmitHours}
        className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
      >
        <h2 className="text-lg font-medium text-slate-900 dark:text-white">Add hours</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Adds to your total for that day (same as any other logged time).
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <label className="text-sm text-slate-700 dark:text-slate-300">
            Date
            <input
              type="date"
              required
              value={hoursDate}
              onChange={(e) => setHoursDate(e.target.value)}
              className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </label>
          <label className="text-sm text-slate-700 dark:text-slate-300">
            Hours
            <input
              type="number"
              min={0}
              max={24}
              step={1}
              required
              value={hours}
              onChange={(e) => setHours(e.target.value)}
              className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </label>
          <label className="text-sm text-slate-700 dark:text-slate-300">
            Minutes
            <input
              type="number"
              min={0}
              max={59}
              step={1}
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
              className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </label>
        </div>
        <button
          type="submit"
          disabled={busy}
          className="mt-4 rounded-xl bg-sky-500 px-4 py-2 font-medium text-slate-950 disabled:opacity-60"
        >
          {busy ? "Saving…" : "Add to total"}
        </button>
      </form>

      <form
        onSubmit={onSubmitTimes}
        className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
      >
        <h2 className="text-lg font-medium text-slate-900 dark:text-white">
          Add forgotten attendance
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Attendance date/time is separate from creation time.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="text-sm text-slate-700 dark:text-slate-300">
            Check-in
            <input
              type="datetime-local"
              required
              value={checkIn}
              onChange={(e) => setCheckIn(e.target.value)}
              className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </label>
          <label className="text-sm text-slate-700 dark:text-slate-300">
            Check-out (optional)
            <input
              type="datetime-local"
              value={checkOut}
              onChange={(e) => setCheckOut(e.target.value)}
              className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </label>
        </div>
        <button
          type="submit"
          disabled={busy}
          className="mt-4 rounded-xl border border-slate-300 px-4 py-2 font-medium text-slate-800 hover:border-slate-400 dark:border-slate-700 dark:text-slate-200 disabled:opacity-60"
        >
          {busy ? "Saving…" : "Save manual entry"}
        </button>
      </form>

      {error ? <p className="text-sm text-red-600 dark:text-red-300">{error}</p> : null}
      {ok ? <p className="text-sm text-emerald-600 dark:text-emerald-300">{ok}</p> : null}
    </div>
  );
}
