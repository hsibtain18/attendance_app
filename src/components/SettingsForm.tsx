import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getReportingSettings } from "@/lib/attendance";
import { SettingsForm } from "@/components/SettingsForm";
import { ThemeToggle } from "@/components/ThemeToggle";
import { InstallAppButton } from "@/components/InstallAppButton";

export default async function SettingsPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const settings = await getReportingSettings(session.user.id);

  return (
    <main className="min-h-screen">
      <div className="mx-auto max-w-3xl px-4 py-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold text-slate-900 dark:text-white">Settings</h1>
            <p className="mt-1 text-slate-500 dark:text-slate-400">
              Reporting period is currently{" "}
              <span className="text-slate-700 dark:text-slate-200">{settings.periodLabel}</span>.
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

        <SettingsForm initial={settings} />
      </div>
    </main>
  );
}
