import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { softDeleteSession, updateSession } from "@/lib/attendance";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, ctx: Ctx) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await ctx.params;
  if (!id) {
    return NextResponse.json({ error: "Missing entry id" }, { status: 400 });
  }

  const body = await req.json().catch(() => ({}));
  const patch: { checkIn?: Date; checkOut?: Date | null } = {};

  if ("checkIn" in body) {
    const checkIn = body.checkIn ? new Date(body.checkIn) : null;
    if (!checkIn || Number.isNaN(checkIn.getTime())) {
      return NextResponse.json({ error: "Invalid check-in time" }, { status: 400 });
    }
    patch.checkIn = checkIn;
  }

  if ("checkOut" in body) {
    if (body.checkOut === null || body.checkOut === "") {
      patch.checkOut = null;
    } else {
      const checkOut = new Date(body.checkOut);
      if (Number.isNaN(checkOut.getTime())) {
        return NextResponse.json({ error: "Invalid check-out time" }, { status: 400 });
      }
      patch.checkOut = checkOut;
    }
  }

  if (patch.checkIn === undefined && patch.checkOut === undefined) {
    return NextResponse.json(
      { error: "Provide checkIn and/or checkOut to update" },
      { status: 400 },
    );
  }

  try {
    const row = await updateSession(session.user.id, id, patch);
    return NextResponse.json(row);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Update failed";
    const status = message === "Attendance entry not found." ? 404 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await ctx.params;
  if (!id) {
    return NextResponse.json({ error: "Missing entry id" }, { status: 400 });
  }

  try {
    const row = await softDeleteSession(session.user.id, id);
    return NextResponse.json(row);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Delete failed";
    const status = message === "Attendance entry not found." ? 404 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
