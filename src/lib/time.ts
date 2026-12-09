import {
  addMonths,
  differenceInMinutes,
  endOfDay,
  format,
  setDate,
  startOfDay,
  subMonths,
} from "date-fns";
import { toZonedTime, fromZonedTime } from "date-fns-tz";

export type Period = { start: Date; end: Date; label: string };

/** Reporting period that contains `instant`, based on start day (default 26). */
export function getReportingPeriod(
  instant: Date,
  periodStartDay = 26,
  timeZone = "Asia/Karachi",
): Period {
  const local = toZonedTime(instant, timeZone);
  const day = local.getDate();

  let periodStartLocal: Date;
  if (day >= periodStartDay) {
    periodStartLocal = setDate(startOfDay(local), periodStartDay);
  } else {
    const prev = subMonths(local, 1);
    periodStartLocal = setDate(startOfDay(prev), periodStartDay);
  }

  const nextMonth = addMonths(periodStartLocal, 1);
  const periodEndLocal = endOfDay(setDate(nextMonth, periodStartDay - 1));

  const start = fromZonedTime(periodStartLocal, timeZone);
  const end = fromZonedTime(periodEndLocal, timeZone);

  return {
    start,
    end,
    label: `${format(periodStartLocal, "d MMM")} – ${format(periodEndLocal, "d MMM yyyy")}`,
  };
}

export function sessionMinutes(checkIn: Date, checkOut: Date | null, now = new Date()): number {
  const end = checkOut ?? now;
  // differenceInMinutes truncates; keep sub-minute sessions as 0 but never negative
  const mins = differenceInMinutes(end, checkIn);
  return Number.isFinite(mins) ? Math.max(0, mins) : 0;
}

export function formatDuration(totalMinutes: number): string {
  const m = Math.max(0, Math.floor(totalMinutes));
  const h = Math.floor(m / 60);
  const mins = m % 60;
  return `${h}h ${mins.toString().padStart(2, "0")}m`;
}

/** Signed balance: owed → "-2h 04m", over → "+1h 30m", even → "0h 00m". */
export function formatSignedDuration(signedMinutes: number): string {
  const whole = Math.trunc(signedMinutes);
  if (whole === 0) return "0h 00m";
  const sign = whole > 0 ? "+" : "-";
  return `${sign}${formatDuration(Math.abs(whole))}`;
}

export function remainingMinutes(elapsed: number, target: number): number {
  return Math.max(0, target - elapsed);
}

export function overtimeMinutes(elapsed: number, target: number): number {
  return Math.max(0, elapsed - target);
}

export function todayBounds(timeZone = "Asia/Karachi", now = new Date()) {
  const local = toZonedTime(now, timeZone);
  const start = fromZonedTime(startOfDay(local), timeZone);
  const end = fromZonedTime(endOfDay(local), timeZone);
  return { start, end };
}

/** Local calendar day key YYYY-MM-DD in the given timezone. */
export function localDayKey(instant: Date, timeZone = "Asia/Karachi"): string {
  return format(toZonedTime(instant, timeZone), "yyyy-MM-dd");
}

/**
 * Period balance across completed worked days: shortfalls carry forward and
 * overtime reduces them. Example: Fri 7h + Mon 10.5h @ 9h → 0.5h pending.
 * Only fully completed days count (open / half check-ins are excluded).
 */
export function periodBalance(
  dayMinutes: Iterable<number>,
  dailyTargetMinutes: number,
): { workDays: number; expectedMinutes: number; pendingMinutes: number; overtimeMinutes: number } {
  let workDays = 0;
  let total = 0;
  for (const mins of dayMinutes) {
    workDays += 1;
    total += Math.max(0, mins);
  }
  const expectedMinutes = workDays * dailyTargetMinutes;
  return {
    workDays,
    expectedMinutes,
    pendingMinutes: Math.max(0, expectedMinutes - total),
    overtimeMinutes: Math.max(0, total - expectedMinutes),
  };
}

/**
 * Live period remaining while today is in progress:
 * - Debt comes only from completed earlier days
 * - Today's open/half check-in does NOT add another 9h of debt
 * - Today's overtime (over 9h) pays down that completed-day debt
 */
export function livePeriodBalance(opts: {
  priorPendingMinutes: number;
  todayElapsedMinutes: number;
  dailyTargetMinutes: number;
}) {
  const todayElapsed = Math.max(0, opts.todayElapsedMinutes);
  const todayRemaining = Math.max(0, opts.dailyTargetMinutes - todayElapsed);
  const todayOvertime = Math.max(0, todayElapsed - opts.dailyTargetMinutes);
  const priorPending = Math.max(0, opts.priorPendingMinutes);
  const periodPendingMinutes = Math.max(0, priorPending - todayOvertime);
  const periodOvertimeMinutes = Math.max(0, todayOvertime - priorPending);
  // + surplus / − owed
  const periodSignedMinutes = periodOvertimeMinutes - periodPendingMinutes;
  const todaySignedMinutes = todayElapsed - opts.dailyTargetMinutes;

  return {
    todayRemainingMinutes: todayRemaining,
    todayOvertimeMinutes: todayOvertime,
    periodPendingMinutes,
    periodOvertimeMinutes,
    periodSignedMinutes,
    todaySignedMinutes,
  };
}
