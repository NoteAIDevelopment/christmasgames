import { NextResponse } from "next/server";
import { getCurrentPlayer, publicPlayer } from "@/lib/auth";

export async function GET() {
  try {
    const player = await getCurrentPlayer();
    if (!player) return NextResponse.json({ player: null }, { status: 401 });
    return NextResponse.json({ player: publicPlayer(player) });
  } catch (error) {
    return NextResponse.json({ error: "Could not check your session." }, { status: 503 });
  }
}
