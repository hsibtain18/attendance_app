import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import {
  addHoursOnDate,
  checkIn,
  createManualSession,
  markAbsent,
} from "@/lib/attendance";
import { EntryType } from "@prisma/client";

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));

  try {
    // Mark absent: { absent: true, date: "YYYY-MM-DD" } → −9h vs target / surplus
    if (body.absent === true && typeof body.date === "string") {
      const row = await markAbsent(session.user.id, body.date);
      return NextResponse.json(row);
    }

    // Simple hours block for totals: { date: "YYYY-MM-DD", hours, minutes? }
    if (typeof body.date === "string" && (body.hours != null || body.minutes != null)) {
      const hours = Number(body.hours ?? 0);
      const minutes = Number(body.minutes ?? 0);
      if (!Number.isFinite(hours) || !Number.isFinite(minutes)) {
        return NextResponse.json({ error: "Invalid duration" }, { status: 400 });
      }
      const durationMinutes = Math.round(hours * 60 + minutes);
      const row = await addHoursOnDate(session.user.id, body.date, durationMinutes);
      return NextResponse.json(row);
    }

    const checkInAt = body.checkIn ? new Date(body.checkIn) : null;
    const checkOutAt = body.checkOut ? new Date(body.checkOut) : null;

    if (!checkInAt || Number.isNaN(checkInAt.getTime())) {
      return NextResponse.json({ error: "Invalid check-in time" }, { status: 400 });
    }

    // Finished manual entry — one row, OK even if currently checked in
    if (checkOutAt && !Number.isNaN(checkOutAt.getTime())) {
      const row = await createManualSession(session.user.id, checkInAt, checkOutAt);
      return NextResponse.json(row);
    }

    // Open manual check-in only (still requires no other open session)
    const row = await checkIn(session.user.id, checkInAt, EntryType.MANUAL);
    return NextResponse.json(row);
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Manual entry failed" },
      { status: 400 },
    );
  }
}
