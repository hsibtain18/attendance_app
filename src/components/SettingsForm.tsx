"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export type SettingsData = {
  periodStartDay: number;
  dailyTargetMinutes: number;
  dailyTargetHours: number;
  timezone: string;
  periodLabel: string;
};

const PRESETS = [
  { label: "Calendar month (1st – end of month)", day: 1 },
  { label: "26th – 25th", day: 26 },
] as const;

export function SettingsForm({ initial }: { initial: SettingsData }) {
  const router = useRouter();
  const [periodStartDay, setPeriodStartDay] = useState(initial.periodStartDay);
  const [dailyTargetHours, setDailyTargetHours] = useState(String(initial.dailyTargetHours));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      const hours = Number(dailyTargetHours);
      if (!Number.isFinite(hours) || hours < 1 || hours > 24) {
        throw new Error("Daily target must be between 1 and 24 hours.");
      }
      const res = await fetch("/api/attendance/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          periodStartDay,
          dailyTargetHours: hours,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Save failed");
      setOk(`Saved. Current period: ${json.periodLabel}`);
      setPeriodStartDay(json.periodStartDay);
      setDailyTargetHours(String(json.dailyTargetHours));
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
      <h2 className="text-lg font-medium text-slate-900 dark:text-white">Reporting period</h2>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        Choose when each reporting window starts. Day 1 means the full calendar month.
      </p>

      <fieldset className="mt-4 space-y-3">
        <legend className="sr-only">Period preset</legend>
        {PRESETS.map((p) => (
          <label
            key={p.day}
            className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-950/60"
          >
            <input
              type="radio"
              name="periodPreset"
              className="mt-1"
              checked={periodStartDay === p.day}
              onChange={() => setPeriodStartDay(p.day)}
            />
            <span>{p.label}</span>
          </label>
        ))}
        <label className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-700 dark:border-slate-700 dark:text-slate-200">
          <input
            type="radio"
            name="periodPreset"
            className="mt-0.5"
            checked={!PRESETS.some((p) => p.day === periodStartDay)}
            onChange={() => {
              if (PRESETS.some((p) => p.day === periodStartDay)) setPeriodStartDay(15);
            }}
          />
          <span>Custom start day</span>
          <input
            type="number"
            min={1}
            max={28}
            value={periodStartDay}
            onChange={(e) => setPeriodStartDay(Number(e.target.value) || 1)}
            className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
          <span className="text-slate-500 dark:text-slate-400">of each month (1–28)</span>
        </label>
      </fieldset>

      <label className="mt-6 block text-sm text-slate-700 dark:text-slate-300">
        Daily target (hours)
        <input
          type="number"
          min={1}
          max={24}
          step={0.5}
          required
          value={dailyTargetHours}
          onChange={(e) => setDailyTargetHours(e.target.value)}
          className="mt-2 w-full max-w-xs rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
        />
      </label>

      <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
        Timezone: {initial.timezone}. Current period uses the saved start day after you save.
      </p>

      <button
        type="submit"
        disabled={busy}
        className="mt-6 rounded-xl bg-sky-500 px-4 py-2 font-medium text-slate-950 disabled:opacity-60"
      >
        {busy ? "Saving…" : "Save settings"}
      </button>
      {error ? <p className="mt-3 text-sm text-red-600 dark:text-red-300">{error}</p> : null}
      {ok ? <p className="mt-3 text-sm text-emerald-600 dark:text-emerald-300">{ok}</p> : null}
    </form>
  );
}