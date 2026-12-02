import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { listHistory } from "@/lib/attendance";
import { ManualEntryForm } from "@/components/ManualEntryForm";
import { ThemeToggle } from "@/components/ThemeToggle";
import { InstallAppButton } from "@/components/InstallAppButton";

export default async function HistoryPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const rows = await listHistory(session.user.id);

  return (
    <main className="min-h-screen">
      <div className="mx-auto max-w-4xl px-4 py-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold text-slate-900 dark:text-white">History</h1>
            <p className="mt-1 text-slate-500 dark:text-slate-400">
              Sorted by attendance time (not created time).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ThemeToggle />
            <InstallAppButton />
            <Link href="/dashboard" className="text-sky-600 hover:text-sky-500 dark:text-sky-400">
              ← Dashboard
            </Link>
          </div>
        </div>

        <ManualEntryForm />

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
                  <tr key={r.id} className="border-t border-slate-200 dark:border-slate-800">
                    <td className="px-4 py-3 text-slate-800 dark:text-slate-100">
                      {new Date(r.checkIn).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-slate-800 dark:text-slate-100">
                      {r.checkOut ? new Date(r.checkOut).toLocaleString() : "—"}
                    </td>
                    <td className="px-4 py-3">{r.durationFormatted}</td>
                    <td className="px-4 py-3">{r.entryType}</td>
                    <td className="px-4 py-3 text-slate-500 dark:text-slate-400">
                      {new Date(r.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
