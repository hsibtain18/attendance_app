import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { checkIn, createManualSession } from "@/lib/attendance";
import { EntryType } from "@prisma/client";

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const checkInAt = body.checkIn ? new Date(body.checkIn) : null;
  const checkOutAt = body.checkOut ? new Date(body.checkOut) : null;

  if (!checkInAt || Number.isNaN(checkInAt.getTime())) {
    return NextResponse.json({ error: "Invalid check-in time" }, { status: 400 });
  }

  try {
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
