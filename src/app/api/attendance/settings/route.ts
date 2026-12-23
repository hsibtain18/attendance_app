import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getReportingSettings, updateReportingSettings } from "@/lib/attendance";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const data = await getReportingSettings(session.user.id);
  return NextResponse.json(data);
}

export async function PATCH(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const patch: { periodStartDay?: number; dailyTargetMinutes?: number } = {};

  if ("periodStartDay" in body) {
    const day = Number(body.periodStartDay);
    if (!Number.isFinite(day)) {
      return NextResponse.json({ error: "Invalid period start day" }, { status: 400 });
    }
    patch.periodStartDay = day;
  }

  if ("dailyTargetMinutes" in body) {
    const mins = Number(body.dailyTargetMinutes);
    if (!Number.isFinite(mins)) {
      return NextResponse.json({ error: "Invalid daily target" }, { status: 400 });
    }
    patch.dailyTargetMinutes = mins;
  } else if ("dailyTargetHours" in body) {
    const hours = Number(body.dailyTargetHours);
    if (!Number.isFinite(hours)) {
      return NextResponse.json({ error: "Invalid daily target hours" }, { status: 400 });
    }
    patch.dailyTargetMinutes = Math.round(hours * 60);
  }

  try {
    const data = await updateReportingSettings(session.user.id, patch);
    return NextResponse.json(data);
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Update failed" },
      { status: 400 },
    );
  }
}
