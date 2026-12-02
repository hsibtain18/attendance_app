import { EntryType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  formatDuration,
  getReportingPeriod,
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

  const periodSessions = await prisma.attendanceSession.findMany({
    where: {
      userId,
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

  const open = todaySessions.find((s) => !s.checkOut) ?? null;
  const target = settings.dailyTargetMinutes;

  return {
    periodLabel: period.label,
    periodStart: period.start.toISOString(),
    periodEnd: period.end.toISOString(),
    totalPeriodMinutes: periodMinutes,
    totalPeriodFormatted: formatDuration(periodMinutes),
    todayElapsedMinutes: todayElapsed,
    todayElapsedFormatted: formatDuration(todayElapsed),
    todayRemainingMinutes: remainingMinutes(todayElapsed, target),
    todayRemainingFormatted: formatDuration(remainingMinutes(todayElapsed, target)),
    overtimeMinutes: overtimeMinutes(todayElapsed, target),
    overtimeFormatted: formatDuration(overtimeMinutes(todayElapsed, target)),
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
    where: { userId, checkOut: null },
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

export async function checkOut(userId: string, checkOut: Date) {
  const open = await prisma.attendanceSession.findFirst({
    where: { userId, checkOut: null },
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

export async function listHistory(userId: string) {
  const sessions = await prisma.attendanceSession.findMany({
    where: { userId },
    orderBy: { checkIn: "asc" },
  });

  const now = new Date();
  return sessions.map((s) => ({
    id: s.id,
    checkIn: s.checkIn.toISOString(),
    checkOut: s.checkOut?.toISOString() ?? null,
    entryType: s.entryType,
    createdAt: s.createdAt.toISOString(),
    durationMinutes: s.checkOut ? sessionMinutes(s.checkIn, s.checkOut, now) : null,
    durationFormatted: s.checkOut
      ? formatDuration(sessionMinutes(s.checkIn, s.checkOut, now))
      : "In progress",
    status: s.checkOut ? "complete" : "incomplete",
  }));
}
