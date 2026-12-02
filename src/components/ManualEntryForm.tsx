"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

function toLocalInputValue(d: Date) {
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function ManualEntryForm() {
  const router = useRouter();
  const [checkIn, setCheckIn] = useState(toLocalInputValue(new Date()));
  const [checkOut, setCheckOut] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      const inRes = await fetch("/api/attendance/check-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          checkIn: new Date(checkIn).toISOString(),
          manual: true,
        }),
      });
      const inJson = await inRes.json();
      if (!inRes.ok) throw new Error(inJson.error || "Check-in failed");

      if (checkOut) {
        const outRes = await fetch("/api/attendance/check-out", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ checkOut: new Date(checkOut).toISOString() }),
        });
        const outJson = await outRes.json();
        if (!outRes.ok) throw new Error(outJson.error || "Check-out failed");
      }

      setOk("Manual attendance saved.");
      setCheckOut("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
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
        className="mt-4 rounded-xl bg-sky-500 px-4 py-2 font-medium text-slate-950 disabled:opacity-60"
      >
        {busy ? "Saving…" : "Save manual entry"}
      </button>
      {error ? <p className="mt-3 text-sm text-red-600 dark:text-red-300">{error}</p> : null}
      {ok ? <p className="mt-3 text-sm text-emerald-600 dark:text-emerald-300">{ok}</p> : null}
    </form>
  );
}
