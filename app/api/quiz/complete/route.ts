import { NextResponse } from "next/server";
import { getCurrentPlayer, getPlayersCollection } from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const player = await getCurrentPlayer();
    if (!player) return NextResponse.json({ error: "Please join again." }, { status: 401 });
    const body = await request.json();
    const score = typeof body.score === "number" ? Math.max(0, Math.min(5, Math.floor(body.score))) : -1;
    if (score < 0) return NextResponse.json({ error: "Invalid score." }, { status: 400 });

    const points = score * 20;
    const players = await getPlayersCollection();
    const result = await players.findOneAndUpdate(
      { _id: player._id },
      { $inc: { totalPoints: points, gamesPlayed: 1 }, $set: { lastActiveAt: new Date() } },
      { returnDocument: "after" }
    );
    if (!result) return NextResponse.json({ error: "Player not found." }, { status: 404 });
    return NextResponse.json({ points, totalPoints: result.totalPoints, gamesPlayed: result.gamesPlayed });
  } catch (error) {
    return NextResponse.json({ error: "Could not save the quiz result." }, { status: 500 });
  }
}
