import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { listHistory } from "@/lib/attendance";
import { ManualEntryForm } from "@/components/ManualEntryForm";
import { HistoryTable } from "@/components/HistoryTable";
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
              Sorted by attendance time (not created time). Under-target, short (&lt;1h), and
              over-target rows are highlighted. Deleted rows are hidden by default and excluded from
              totals.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ThemeToggle />
            <InstallAppButtonp />
            <Link href="/settings" className="text-slate-600 hover:text-slate-900 dark:text-slate-300">
              Settings
            </Link>
            <Link href="/dashboard" className="text-sky-600 hover:text-sky-500 dark:text-sky-400">
              ← Dashboard
            </Link>
          </div>
        </div>

        <ManualEntryForm />
        <HistoryTable rows={rows} />
      </div>
    </main>
  );
}
