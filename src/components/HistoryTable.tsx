"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type HistoryRow = {
  id: string;
  checkIn: string;
  checkOut: string | null;
  entryType: string;
  createdAt: string;
  durationMinutes: number | null;
  durationFormatted: string;
  durationTone: "short" | "under" | "normal" | "long" | "open" | "absent" | "deleted";
  deletedAt: string | null;
  status: string;
};

function toLocalInputValue(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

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
      return "border-t border-amber-300/80 bg-amber-100 text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/55 dark:text-amber-100";
    case "under":
      return "border-t border-orange-200/80 bg-orange-50 text-orange-950 dark:border-orange-900/50 dark:bg-orange-950/40 dark:text-orange-100";
    case "long":
      return "border-t border-emerald-200/80 bg-emerald-50 text-emerald-950 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-100";
    case "open":
      return "border-t border-sky-200/80 bg-sky-50 text-sky-950 dark:border-sky-900/50 dark:bg-sky-950/40 dark:text-sky-100";
    case "absent":
      return "border-t border-rose-200/80 bg-rose-50 text-rose-950 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-100";
    case "deleted":
      return "border-t border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-500";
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
  const router = useRouter();
  const [editing, setEditing] = useState<HistoryRow | null>(null);
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [busy, setBusy] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showDeleted, setShowDeleted] = useState(false);

  const deletedCount = rows.filter((r) => r.deletedAt).length;
  const visibleRows = showDeleted ? rows : rows.filter((r) => !r.deletedAt);

  function openEdit(row: HistoryRow) {
    setEditing(row);
    setCheckIn(toLocalInputValue(row.checkIn));
    setCheckOut(row.checkOut ? toLocalInputValue(row.checkOut) : "");
    setError(null);
  }

  async function saveEdit() {
    if (!editing) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/attendance/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          checkIn: new Date(checkIn).toISOString(),
          checkOut: checkOut ? new Date(checkOut).toISOString() : null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Update failed");
      setEditing(null);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  async function markDeleted(row: HistoryRow) {
    const ok = window.confirm(
      "Mark this entry as deleted? It is hidden from the list (Show deleted to view) and left out of totals.",
    );
    if (!ok) return;
    setDeletingId(row.id);
    setError(null);
    try {
      const res = await fetch(`/api/attendance/${row.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Delete failed");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <>
      <div className="mt-8 flex flex-wrap items-center justify-end gap-2">
        {deletedCount > 0 ? (
          <button
            type="button"
            onClick={() => setShowDeleted((v) => !v)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {showDeleted
              ? "Hide deleted"
              : `Show deleted (${deletedCount})`}
          </button>
        ) : null}
      </div>
      <div className="mt-3 overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-100 text-slate-500 dark:bg-slate-900 dark:text-slate-400">
            <tr>
              <th className="px-4 py-3">Check-in</th>
              <th className="px-4 py-3">Check-out</th>
              <th className="px-4 py-3">Duration</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Created</th>
              <th className="px-4 py-3"> </th>
            </tr>
          </thead>
          <tbody className="bg-white dark:bg-transparent">
            {visibleRows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  {rows.length === 0
                    ? "No attendance yet."
                    : "No active entries. Use Show deleted to view greyed-out rows."}
                </td>
              </tr>
            ) : (
              visibleRows.map((r) => (
                <tr key={r.id} className={rowClass(r.durationTone)}>
                  <td className={`px-4 py-3 ${r.deletedAt ? "line-through" : ""}`}>
                    <LocalDate iso={r.checkIn} />
                  </td>
                  <td className={`px-4 py-3 ${r.deletedAt ? "line-through" : ""}`}>
                    {r.durationTone === "absent" ? "—" : <LocalDate iso={r.checkOut} />}
                  </td>
                  <td className="px-4 py-3 font-medium">
                    <span className={r.deletedAt ? "line-through" : ""}>{r.durationFormatted}</span>
                    {r.durationTone === "deleted" ? (
                      <span className="ml-2 text-xs font-normal">deleted</span>
                    ) : null}
                    {r.durationTone === "absent" ? (
                      <span className="ml-2 text-xs font-normal opacity-80">−9h target</span>
                    ) : null}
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
                  <td className={`px-4 py-3 ${r.deletedAt ? "line-through" : ""}`}>{r.entryType}</td>
                  <td className={`px-4 py-3 opacity-80 ${r.deletedAt ? "line-through" : ""}`}>
                    <LocalDate iso={r.createdAt} />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      {r.deletedAt ? null : (
                        <>
                          {r.durationTone === "absent" ? null : (
                            <button
                              type="button"
                              onClick={() => openEdit(r)}
                              className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                              Edit
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => markDeleted(r)}
                            disabled={deletingId === r.id}
                            className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs text-slate-500 hover:bg-slate-200 disabled:opacity-60 dark:border-slate-600 dark:text-slate-400 dark:hover:bg-slate-800"
                          >
                            {deletingId === r.id ? "Deleting…" : "Delete"}
                          </button>
                        </>
                      )}
                    </div>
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
          <span className="inline-flex items-center gap-2">
            <span className="h-3 w-3 rounded bg-rose-200 dark:bg-rose-800" /> Absent (−9h)
          </span>
          {showDeleted ? (
            <span className="inline-flex items-center gap-2">
              <span className="h-3 w-3 rounded bg-slate-300 dark:bg-slate-600" /> Deleted (not in
              totals)
            </span>
          ) : null}
        </div>
        {error && !editing ? (
          <p className="border-t border-slate-200 px-4 py-3 text-sm text-red-600 dark:border-slate-800 dark:text-red-300">
            {error}
          </p>
        ) : null}
      </div>

      {editing ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 dark:bg-black/60">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-900">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
              Edit attendance
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Clear check-out to leave the session open.
            </p>
            <div className="mt-4 grid gap-4">
              <label className="block text-sm text-slate-700 dark:text-slate-300">
                Check-in
                <input
                  type="datetime-local"
                  required
                  value={checkIn}
                  onChange={(e) => setCheckIn(e.target.value)}
                  className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </label>
              <label className="block text-sm text-slate-700 dark:text-slate-300">
                Check-out (optional)
                <input
                  type="datetime-local"
                  value={checkOut}
                  onChange={(e) => setCheckOut(e.target.value)}
                  className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </label>
            </div>
            {error ? (
              <p className="mt-3 text-sm text-red-600 dark:text-red-300">{error}</p>
            ) : null}
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                className="rounded-lg px-3 py-2 text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                onClick={() => setEditing(null)}
                disabled={busy}
              >
                Cancel
              </button>
              <button
                type="button"
                className="rounded-lg bg-sky-500 px-4 py-2 font-medium text-slate-950 disabled:opacity-60"
                onClick={saveEdit}
                disabled={busy || !checkIn}
              >
                {busy ? "Saving…" : "Save changes"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
