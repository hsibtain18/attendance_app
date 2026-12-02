import { NextResponse } from "next/server";
import { EntryType } from "@prisma/client";
import { auth } from "@/lib/auth";
import { checkIn } from "@/lib/attendance";

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const when = body.checkIn ? new Date(body.checkIn) : new Date();
  const entryType = body.manual ? EntryType.MANUAL : EntryType.RECORDED;

  if (Number.isNaN(when.getTime())) {
    return NextResponse.json({ error: "Invalid check-in time" }, { status: 400 });
  }

  try {
    const row = await checkIn(session.user.id, when, entryType);
    return NextResponse.json(row);
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Check-in failed" },
      { status: 400 },
    );
  }
}
