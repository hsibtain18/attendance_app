import {
  addMonths,
  differenceInMinutes,
  endOfDay,
  endOfMonth,
  format,
  setDate,
  startOfDay,
  startOfMonth,
  subMonths,
} from "date-fns";
import { toZonedTime, fromZonedTime } from "date-fns-tz";

export type Period = { start: Date; end: Date; label: string };

/**
 * Reporting period that contains `instant`.
 * periodStartDay = 1 → calendar month (1st → last day).
 * periodStartDay = 26 → 26th → 25th of next month (default).
 */
export function getReportingPeriod(
  instant: Date,
  periodStartDay = 26,
  timeZone = "Asia/Karachi",
): Period {
  const startDay = Math.min(28, Math.max(1, Math.floor(periodStartDay) || 26));
  const local = toZonedTime(instant, timeZone);

  let periodStartLocal: Date;
  let periodEndLocal: Date;

  if (startDay === 1) {
    periodStartLocal = startOfMonth(local);
    periodEndLocal = endOfMonth(local);
  } else {
    const day = local.getDate();
    if (day >= startDay) {
      periodStartLocal = setDate(startOfDay(local), startDay);
    } else {
      const prev = subMonths(local, 1);
      periodStartLocal = setDate(startOfDay(prev), startDay);
    }
    const nextMonth = addMonths(periodStartLocal, 1);
    // day 0 of next month = last day of current period month when startDay is 1;
    // for startDay > 1, end is the day before the next start day.
    periodEndLocal = endOfDay(setDate(nextMonth, startDay - 1));
  }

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
 * Period balance from completed check-in/out day totals vs daily target.
 * Example: Fri 7h + Mon 10.5h @ 9h → signed −0.5h pending.
 */
export function periodBalance(
  dayMinutes: Iterable<number>,
  dailyTargetMinutes: number,
): {
  workDays: number;
  expectedMinutes: number;
  totalMinutes: number;
  pendingMinutes: number;
  overtimeMinutes: number;
  /** + surplus / − owed */
  signedMinutes: number;
} {
  let workDays = 0;
  let total = 0;
  for (const mins of dayMinutes) {
    workDays += 1;
    total += Math.max(0, mins);
  }
  const expectedMinutes = workDays * dailyTargetMinutes;
  const signedMinutes = total - expectedMinutes;
  return {
    workDays,
    expectedMinutes,
    totalMinutes: total,
    pendingMinutes: Math.max(0, -signedMinutes),
    overtimeMinutes: Math.max(0, signedMinutes),
    signedMinutes,
  };
}

type ClosedEntry = {
  checkIn: Date;
  checkOut: Date;
  /** ABSENT days count toward the 9h target with 0 worked minutes. */
  entryType?: string;
};

/**
 * Surplus/owed from entries that have both check-in and check-out only.
 * Open sessions are ignored. Minutes = checkOut − checkIn per entry,
 * summed by local day, then compared to 9h × those days.
 * ABSENT entries add a day at 0h (reduces surplus / increases owed by daily target).
 */
export function balanceFromClosedEntries(
  entries: ClosedEntry[],
  dailyTargetMinutes: number,
  timeZone = "Asia/Karachi",
  options?: { excludeDayKey?: string },
) {
  const minutesByDay = new Map<string, number>();
  for (const e of entries) {
    const key = localDayKey(e.checkIn, timeZone);
    if (options?.excludeDayKey && key === options.excludeDayKey) continue;
    const isAbsent = e.entryType === "ABSENT";
    const mins = isAbsent ? 0 : sessionMinutes(e.checkIn, e.checkOut);
    if (!isAbsent && mins <= 0) continue;
    minutesByDay.set(key, (minutesByDay.get(key) ?? 0) + mins);
  }
  return periodBalance(minutesByDay.values(), dailyTargetMinutes);
}

/**
 * Live today figures. Period signed balance is passed through from
 * completed check-in/out entries only (not inflated by an open session).
 */
export function livePeriodBalance(opts: {
  periodSignedMinutes: number;
  todayElapsedMinutes: number;
  dailyTargetMinutes: number;
}) {
  const todayElapsed = Math.max(0, opts.todayElapsedMinutes);
  const todayRemaining = Math.max(0, opts.dailyTargetMinutes - todayElapsed);
  const todayOvertime = Math.max(0, todayElapsed - opts.dailyTargetMinutes);
  const periodSignedMinutes = opts.periodSignedMinutes;
  const todaySignedMinutes = todayElapsed - opts.dailyTargetMinutes;

  return {
    todayRemainingMinutes: todayRemaining,
    todayOvertimeMinutes: todayOvertime,
    periodPendingMinutes: Math.max(0, -periodSignedMinutes),
    periodOvertimeMinutes: Math.max(0, periodSignedMinutes),
    periodSignedMinutes,
    todaySignedMinutes,
  };
}
