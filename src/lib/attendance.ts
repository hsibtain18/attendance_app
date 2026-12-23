import { EntryType } from "@prisma/client";
import { fromZonedTime } from "date-fns-tz";
import { prisma } from "@/lib/prisma";
import {
  balanceFromClosedEntries,
  formatDuration,
  getReportingPeriod,
  localDayKey,
  overtimeMinutes,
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
  // Total + surplus: ONLY entries with both check-in and check-out
  const closedEntries = periodSessions
    .filter((s) => s.checkOut != null)
    .map((s) => ({
      checkIn: s.checkIn,
      checkOut: s.checkOut!,
      entryType: s.entryType,
    }));

  // Total worked hours: exclude ABSENT (0h) markers
  const periodMinutes = closedEntries
    .filter((s) => s.entryType !== EntryType.ABSENT)
    .reduce((sum, s) => sum + sessionMinutes(s.checkIn, s.checkOut), 0);
  const todayElapsed = todaySessions.reduce(
    (sum, s) => sum + sessionMinutes(s.checkIn, s.checkOut, now),
    0,
  );

  const todayHasOpen = todaySessions.some((s) => !s.checkOut);
  const todayHasClosed = todaySessions.some((s) => s.checkOut != null);
  // Include today in period balance only when every session that day is checked out
  const todayFullyComplete = todayHasClosed && !todayHasOpen;

  const periodBalanceResult = balanceFromClosedEntries(
    closedEntries,
    settings.dailyTargetMinutes,
    tz,
    todayFullyComplete ? undefined : { excludeDayKey: todayKey },
  );
  const priorBalance = balanceFromClosedEntries(closedEntries, settings.dailyTargetMinutes, tz, {
    excludeDayKey: todayKey,
  });

  const open =
    periodSessions.find((s) => !s.checkOut) ??
    todaySessions.find((s) => !s.checkOut) ??
    null;
  const target = settings.dailyTargetMinutes;
  const todayRemaining = remainingMinutes(todayElapsed, target);
  const todayOvertime = overtimeMinutes(todayElapsed, target);
  const periodSigned = periodBalanceResult.signedMinutes;
  const periodPending = periodBalanceResult.pendingMinutes;
  const periodOvertime = periodBalanceResult.overtimeMinutes;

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
    periodPendingMinutes: periodPending,
    periodPendingFormatted: formatDuration(periodPending),
    periodOvertimeMinutes: periodOvertime,
    periodOvertimeFormatted: formatDuration(periodOvertime),
    periodSignedMinutes: periodSigned,
    periodWorkDays: periodBalanceResult.workDays,
    periodExpectedMinutes: periodBalanceResult.expectedMinutes,
    priorPendingMinutes: priorBalance.pendingMinutes,
    priorOvertimeMinutes: priorBalance.overtimeMinutes,
    priorSignedMinutes: priorBalance.signedMinutes,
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

/**
 * Mark a calendar day absent: 0 worked hours, still counts as a target day
 * so surplus/owed adjusts by −dailyTarget (e.g. −9h).
 */
export async function markAbsent(
  userId: string,
  dateYmd: string,
  timeZone = "Asia/Karachi",
) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateYmd)) {
    throw new Error("Invalid date. Use YYYY-MM-DD.");
  }

  const dayStart = fromZonedTime(`${dateYmd}T00:00:00`, timeZone);
  const dayEnd = fromZonedTime(`${dateYmd}T23:59:59.999`, timeZone);

  const existing = await prisma.attendanceSession.findMany({
    where: {
      userId,
      deletedAt: null,
      checkIn: { gte: dayStart, lte: dayEnd },
    },
  });
  if (existing.some((s) => s.entryType === EntryType.ABSENT)) {
    throw new Error("This day is already marked absent.");
  }
  if (existing.some((s) => s.entryType !== EntryType.ABSENT)) {
    throw new Error("Cannot mark absent: this day already has attendance.");
  }

  // Same check-in/out so duration is 0; day still counts via ABSENT in balance
  const atNoon = fromZonedTime(`${dateYmd}T12:00:00`, timeZone);
  return prisma.attendanceSession.create({
    data: {
      userId,
      checkIn: atNoon,
      checkOut: atNoon,
      entryType: EntryType.ABSENT,
      attendanceTimezone: timeZone,
    },
  });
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

export async function getReportingSettings(userId: string) {
  const settings = await prisma.reportingSettings.upsert({
    where: { userId },
    create: { userId },
    update: {},
  });

  const period = getReportingPeriod(new Date(), settings.periodStartDay, settings.timezone);

  return {
    periodStartDay: settings.periodStartDay,
    dailyTargetMinutes: settings.dailyTargetMinutes,
    dailyTargetHours: settings.dailyTargetMinutes / 60,
    timezone: settings.timezone,
    periodLabel: period.label,
    periodStart: period.start.toISOString(),
    periodEnd: period.end.toISOString(),
  };
}

export async function updateReportingSettings(
  userId: string,
  data: { periodStartDay?: number; dailyTargetMinutes?: number },
) {
  const patch: { periodStartDay?: number; dailyTargetMinutes?: number } = {};

  if (data.periodStartDay !== undefined) {
    const day = Math.floor(data.periodStartDay);
    if (!Number.isFinite(day) || day < 1 || day > 28) {
      throw new Error("Period start day must be between 1 and 28.");
    }
    patch.periodStartDay = day;
  }

  if (data.dailyTargetMinutes !== undefined) {
    const mins = Math.floor(data.dailyTargetMinutes);
    if (!Number.isFinite(mins) || mins < 60 || mins > 24 * 60) {
      throw new Error("Daily target must be between 1 and 24 hours.");
    }
    patch.dailyTargetMinutes = mins;
  }

  if (Object.keys(patch).length === 0) {
    throw new Error("Nothing to update.");
  }

  await prisma.reportingSettings.upsert({
    where: { userId },
    create: { userId, ...patch },
    update: patch,
  });

  return getReportingSettings(userId);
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
    const isAbsent = s.entryType === EntryType.ABSENT;
    const mins = isAbsent
      ? 0
      : s.checkOut
        ? sessionMinutes(s.checkIn, s.checkOut, now)
        : null;
    // short <1h · under = below daily target · long = over target · open = no checkout
    let durationTone:
      | "short"
      | "under"
      | "normal"
      | "long"
      | "open"
      | "absent"
      | "deleted" = "normal";
    if (deleted) durationTone = "deleted";
    else if (isAbsent) durationTone = "absent";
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
      durationFormatted: isAbsent
        ? "Absent"
        : mins !== null
          ? formatDuration(mins)
          : "In progress",
      durationTone,
      dailyTargetMinutes: target,
      status: deleted
        ? "deleted"
        : isAbsent
          ? "absent"
          : s.checkOut
            ? "complete"
            : "incomplete",
    };
  });
}
