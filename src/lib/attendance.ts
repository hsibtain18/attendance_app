import { EntryType } from "@prisma/client";
import { fromZonedTime } from "date-fns-tz";
import { prisma } from "@/lib/prisma";
import {
  formatDuration,
  getReportingPeriod,
  localDayKey,
  overtimeMinutes,
  periodBalance,
  remainingMinutes,
  sessionMinutes,
  todayBounds,
} from "@/lib/time";

export async function getDashboardData(userId: string) {
  const settings = await prisma.reportingSettings.upsert({
    where: { userId },
    create: { userId },
    update: {},
  });

  const tz = settings.timezone;
  const period = getReportingPeriod(new Date(), settings.periodStartDay, tz);
  const { start: dayStart, end: dayEnd } = todayBounds(tz);
  const todayKey = localDayKey(new Date(), tz);

  const periodSessions = await prisma.attendanceSession.findMany({
    where: {
      userId,
      deletedAt: null,
      checkIn: { gte: period.start, lte: period.end },
    },
    orderBy: { checkIn: "asc" },
  });

  const todaySessions = periodSessions.filter(
    (s) => s.checkIn >= dayStart && s.checkIn <= dayEnd,
  );

  const now = new Date();
  const periodMinutes = periodSessions.reduce(
    (sum, s) => sum + sessionMinutes(s.checkIn, s.checkOut, now),
    0,
  );
  const todayElapsed = todaySessions.reduce(
    (sum, s) => sum + sessionMinutes(s.checkIn, s.checkOut, now),
    0,
  );

  // Carry-over uses COMPLETED days only (every session that day has check-out).
  // Open / half check-ins are excluded so checking in does not add a full 9h debt.
  type DayAgg = { minutes: number; complete: boolean };
  const dayAgg = new Map<string, DayAgg>();
  for (const s of periodSessions) {
    const key = localDayKey(s.checkIn, tz);
    const prev = dayAgg.get(key) ?? { minutes: 0, complete: true };
    const closed = Boolean(s.checkOut);
    dayAgg.set(key, {
      // Open sessions: count live minutes for today's elapsed only; not for completed-day debt
      minutes: prev.minutes + (closed ? sessionMinutes(s.checkIn, s.checkOut, now) : 0),
      complete: prev.complete && closed,
    });
  }

  const completedDayMinutes = [...dayAgg.entries()]
    .filter(([key, day]) => key !== todayKey && day.complete && day.minutes > 0)
    .map(([, day]) => day.minutes);

  // If today is fully checked out, include it in completed balance (Fri/Mon example)
  const todayAgg = dayAgg.get(todayKey);
  const todayFullyComplete = Boolean(todayAgg?.complete && todaySessions.length > 0);
  const completedIncludingToday = todayFullyComplete
    ? [...completedDayMinutes, todayAgg!.minutes]
    : completedDayMinutes;

  const completedBalance = periodBalance(completedIncludingToday, settings.dailyTargetMinutes);
  const priorBalance = periodBalance(completedDayMinutes, settings.dailyTargetMinutes);

  const open =
    periodSessions.find((s) => !s.checkOut) ??
    todaySessions.find((s) => !s.checkOut) ??
    null;
  const target = settings.dailyTargetMinutes;
  const todayRemaining = remainingMinutes(todayElapsed, target);
  const todayOvertime = overtimeMinutes(todayElapsed, target);
  // While today is open: period debt = completed-days pending minus today's OT only
  const periodPending = todayFullyComplete
    ? completedBalance.pendingMinutes
    : Math.max(0, priorBalance.pendingMinutes - todayOvertime);
  const periodOvertime = todayFullyComplete
    ? completedBalance.overtimeMinutes
    : Math.max(0, todayOvertime - priorBalance.pendingMinutes);

  return {
    periodLabel: period.label,
    periodStart: period.start.toISOString(),
    periodEnd: period.end.toISOString(),
    totalPeriodMinutes: periodMinutes,
    totalPeriodFormatted: formatDuration(periodMinutes),
    todayElapsedMinutes: todayElapsed,
    todayElapsedFormatted: formatDuration(todayElapsed),
    todayRemainingMinutes: todayRemaining,
    todayRemainingFormatted: formatDuration(todayRemaining),
    overtimeMinutes: todayOvertime,
    overtimeFormatted: formatDuration(todayOvertime),
    // Completed-entry carry-over (open check-in does not inflate this)
    periodPendingMinutes: periodPending,
    periodPendingFormatted: formatDuration(periodPending),
    periodOvertimeMinutes: periodOvertime,
    periodOvertimeFormatted: formatDuration(periodOvertime),
    periodWorkDays: completedBalance.workDays,
    periodExpectedMinutes: completedBalance.expectedMinutes,
    priorPendingMinutes: priorBalance.pendingMinutes,
    dailyTargetMinutes: target,
    dailyTargetFormatted: formatDuration(target),
    checkedIn: Boolean(open),
    openSession: open
      ? {
          id: open.id,
          checkIn: open.checkIn.toISOString(),
          entryType: open.entryType,
        }
      : null,
    timezone: tz,
  };
}

export async function checkIn(
  userId: string,
  checkIn: Date,
  entryType: EntryType = EntryType.RECORDED,
) {
  const open = await prisma.attendanceSession.findFirst({
    where: { userId, checkOut: null, deletedAt: null },
  });
  if (open) {
    throw new Error("Already checked in. Sign out first.");
  }

  return prisma.attendanceSession.create({
    data: {
      userId,
      checkIn,
      entryType,
      attendanceTimezone: "Asia/Karachi",
    },
  });
}

/** Create a finished manual session (works even if currently checked in). */
export async function createManualSession(
  userId: string,
  checkIn: Date,
  checkOut: Date,
) {
  if (checkOut < checkIn) {
    throw new Error("Check-out cannot be before check-in.");
  }

  return prisma.attendanceSession.create({
    data: {
      userId,
      checkIn,
      checkOut,
      entryType: EntryType.MANUAL,
      attendanceTimezone: "Asia/Karachi",
    },
  });
}

/**
 * Add a block of hours on a given local date (counts toward totals only).
 * Stored as a normal MANUAL session starting at 12:00 local.
 */
export async function addHoursOnDate(
  userId: string,
  dateYmd: string,
  durationMinutes: number,
  timeZone = "Asia/Karachi",
) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateYmd)) {
    throw new Error("Invalid date. Use YYYY-MM-DD.");
  }
  const mins = Math.floor(durationMinutes);
  if (!Number.isFinite(mins) || mins <= 0) {
    throw new Error("Duration must be greater than 0.");
  }
  if (mins > 24 * 60) {
    throw new Error("Duration cannot exceed 24 hours.");
  }

  const checkIn = fromZonedTime(`${dateYmd}T12:00:00`, timeZone);
  const checkOut = new Date(checkIn.getTime() + mins * 60_000);
  return createManualSession(userId, checkIn, checkOut);
}

export async function checkOut(userId: string, checkOut: Date) {
  const open = await prisma.attendanceSession.findFirst({
    where: { userId, checkOut: null, deletedAt: null },
    orderBy: { checkIn: "desc" },
  });
  if (!open) {
    throw new Error("No open session to sign out of.");
  }
  if (checkOut < open.checkIn) {
    throw new Error("Check-out cannot be before check-in.");
  }

  return prisma.attendanceSession.update({
    where: { id: open.id },
    data: { checkOut },
  });
}

/** Update check-in / check-out for a session owned by the user. */
export async function updateSession(
  userId: string,
  sessionId: string,
  data: { checkIn?: Date; checkOut?: Date | null },
) {
  const existing = await prisma.attendanceSession.findFirst({
    where: { id: sessionId, userId },
  });
  if (!existing) {
    throw new Error("Attendance entry not found.");
  }
  if (existing.deletedAt) {
    throw new Error("Deleted entries cannot be edited.");
  }

  const nextCheckIn = data.checkIn ?? existing.checkIn;
  const nextCheckOut =
    data.checkOut === undefined ? existing.checkOut : data.checkOut;

  if (Number.isNaN(nextCheckIn.getTime())) {
    throw new Error("Invalid check-in time.");
  }
  if (nextCheckOut && Number.isNaN(nextCheckOut.getTime())) {
    throw new Error("Invalid check-out time.");
  }
  if (nextCheckOut && nextCheckOut < nextCheckIn) {
    throw new Error("Check-out cannot be before check-in.");
  }

  // Only one open session per user
  if (nextCheckOut === null) {
    const otherOpen = await prisma.attendanceSession.findFirst({
      where: { userId, checkOut: null, deletedAt: null, NOT: { id: sessionId } },
    });
    if (otherOpen) {
      throw new Error("Another session is already open. Close it first.");
    }
  }

  return prisma.attendanceSession.update({
    where: { id: sessionId },
    data: {
      checkIn: nextCheckIn,
      checkOut: nextCheckOut,
    },
  });
}

/** Keep the row, but exclude it from totals and open-session checks. */
export async function softDeleteSession(userId: string, sessionId: string) {
  const existing = await prisma.attendanceSession.findFirst({
    where: { id: sessionId, userId },
  });
  if (!existing) {
    throw new Error("Attendance entry not found.");
  }
  if (existing.deletedAt) {
    return existing;
  }

  return prisma.attendanceSession.update({
    where: { id: sessionId },
    data: { deletedAt: new Date() },
  });
}

export async function listHistory(userId: string) {
  const settings = await prisma.reportingSettings.upsert({
    where: { userId },
    create: { userId },
    update: {},
  });

  const sessions = await prisma.attendanceSession.findMany({
    where: { userId },
    orderBy: { checkIn: "asc" },
  });

  const now = new Date();
  const target = settings.dailyTargetMinutes;

  return sessions.map((s) => {
    const deleted = Boolean(s.deletedAt);
    const mins = s.checkOut ? sessionMinutes(s.checkIn, s.checkOut, now) : null;
    // short <1h · under = below daily target · long = over target · open = no checkout
    let durationTone: "short" | "under" | "normal" | "long" | "open" | "deleted" = "normal";
    if (deleted) durationTone = "deleted";
    else if (mins === null) durationTone = "open";
    else if (mins < 60) durationTone = "short";
    else if (mins < target) durationTone = "under";
    else if (mins > target) durationTone = "long";

    return {
      id: s.id,
      checkIn: s.checkIn.toISOString(),
      checkOut: s.checkOut?.toISOString() ?? null,
      entryType: s.entryType,
      createdAt: s.createdAt.toISOString(),
      deletedAt: s.deletedAt?.toISOString() ?? null,
      durationMinutes: mins,
      durationFormatted: mins !== null ? formatDuration(mins) : "In progress",
      durationTone,
      dailyTargetMinutes: target,
      status: deleted ? "deleted" : s.checkOut ? "complete" : "incomplete",
    };
  });
}
