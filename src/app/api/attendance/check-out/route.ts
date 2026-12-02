import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { checkOut } from "@/lib/attendance";

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const when = body.checkOut ? new Date(body.checkOut) : new Date();

  if (Number.isNaN(when.getTime())) {
    return NextResponse.json({ error: "Invalid check-out time" }, { status: 400 });
  }

  try {
    const row = await checkOut(session.user.id, when);
    return NextResponse.json(row);
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Check-out failed" },
      { status: 400 },
    );
  }
}
