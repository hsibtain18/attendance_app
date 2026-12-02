import Link from "next/link";

export default function OfflinePage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 dark:bg-slate-950">
      <div className="max-w-md text-center">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">You are offline</h1>
        <p className="mt-2 text-slate-600 dark:text-slate-400">
          Reconnect to sync attendance. Cached pages may still work.
        </p>
        <Link href="/dashboard" className="mt-6 inline-block text-sky-600 hover:underline dark:text-sky-400">
          Try dashboard again
        </Link>
      </div>
    </main>
  );
}
