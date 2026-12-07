"use client";

import { useEffect, useState } from "react";

type HistoryRow = {
  id: string;
  checkIn: string;
  checkOut: string | null;
  entryType: string;
  createdAt: string;
  durationMinutes: number | null;
  durationFormatted: string;
  durationTone: "short" | "under" | "normal" | "long" | "open";
  status: string;
};

function formatLocal(iso: string) {
  return new Date(iso).toLocaleString([], {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

function rowClass(tone: HistoryRow["durationTone"]) {
  switch (tone) {
    case "short":
      // under 1 hour
      return "border-t border-amber-300/80 bg-amber-100 text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/55 dark:text-amber-100";
    case "under":
      // completed but under daily target (e.g. 6h 22m of 9h)
      return "border-t border-orange-200/80 bg-orange-50 text-orange-950 dark:border-orange-900/50 dark:bg-orange-950/40 dark:text-orange-100";
    case "long":
      // over daily target
      return "border-t border-emerald-200/80 bg-emerald-50 text-emerald-950 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-100";
    case "open":
      return "border-t border-sky-200/80 bg-sky-50 text-sky-950 dark:border-sky-900/50 dark:bg-sky-950/40 dark:text-sky-100";
    default:
      return "border-t border-slate-200 dark:border-slate-800";
  }
}

function LocalDate({ iso }: { iso: string | null }) {
  const [text, setText] = useState(iso ? "…" : "—");

  useEffect(() => {
    setText(iso ? formatLocal(iso) : "—");
  }, [iso]);

  return <>{text}</>;
}

export function HistoryTable({ rows }: { rows: HistoryRow[] }) {
  return (
    <div className="mt-8 overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
      <table className="min-w-full text-left text-sm">
        <thead className="bg-slate-100 text-slate-500 dark:bg-slate-900 dark:text-slate-400">
          <tr>
            <th className="px-4 py-3">Check-in</th>
            <th className="px-4 py-3">Check-out</th>
            <th className="px-4 py-3">Duration</th>
            <th className="px-4 py-3">Type</th>
            <th className="px-4 py-3">Created</th>
          </tr>
        </thead>
        <tbody className="bg-white dark:bg-transparent">
          {rows.length === 0 ? (
            <tr>
              <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                No attendance yet.
              </td>
            </tr>
          ) : (
            rows.map((r) => (
              <tr key={r.id} className={rowClass(r.durationTone)}>
                <td className="px-4 py-3">
                  <LocalDate iso={r.checkIn} />
                </td>
                <td className="px-4 py-3">
                  <LocalDate iso={r.checkOut} />
                </td>
                <td className="px-4 py-3 font-medium">
                  {r.durationFormatted}
                  {r.durationTone === "short" ? (
                    <span className="ml-2 text-xs font-normal opacity-80">&lt; 1h</span>
                  ) : null}
                  {r.durationTone === "under" ? (
                    <span className="ml-2 text-xs font-normal opacity-80">under target</span>
                  ) : null}
                  {r.durationTone === "long" ? (
                    <span className="ml-2 text-xs font-normal opacity-80">over target</span>
                  ) : null}
                </td>
                <td className="px-4 py-3">{r.entryType}</td>
                <td className="px-4 py-3 opacity-80">
                  <LocalDate iso={r.createdAt} />
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
      <div className="flex flex-wrap gap-4 border-t border-slate-200 px-4 py-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
        <span className="inline-flex items-center gap-2">
          <span className="h-3 w-3 rounded bg-amber-300 dark:bg-amber-700" /> Under 1 hour
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-3 w-3 rounded bg-orange-200 dark:bg-orange-800" /> Under daily target
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-3 w-3 rounded bg-emerald-200 dark:bg-emerald-800" /> Over daily target
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-3 w-3 rounded bg-sky-200 dark:bg-sky-800" /> In progress
        </span>
      </div>
    </div>
  );
}
