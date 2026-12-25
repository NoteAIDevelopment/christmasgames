import { NextResponse } from "next/server";
import { getPlayersCollection } from "@/lib/auth";

export async function GET() {
  try {
    const players = await getPlayersCollection();
    const rows = await players
      .find({}, { projection: { username: 1, avatar: 1, totalPoints: 1, gamesPlayed: 1 } })
      .sort({ totalPoints: -1, gamesPlayed: -1, username: 1 })
      .limit(100)
      .toArray();
    return NextResponse.json({
      players: rows.map((player) => ({
        id: player._id.toString(),
        username: player.username,
        avatar: player.avatar,
        totalPoints: player.totalPoints,
        gamesPlayed: player.gamesPlayed,
      })),
    });
  } catch (error) {
    return NextResponse.json({ error: "Could not load the leaderboard." }, { status: 503 });
  }
}
