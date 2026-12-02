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
  return Math.max(0, differenceInMinutes(end, checkIn));
}

export function formatDuration(totalMinutes: number): string {
  const m = Math.max(0, Math.floor(totalMinutes));
  const h = Math.floor(m / 60);
  const mins = m % 60;
  return `${h}h ${mins.toString().padStart(2, "0")}m`;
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
