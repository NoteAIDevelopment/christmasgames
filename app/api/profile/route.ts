import { NextResponse } from "next/server";
import { getCurrentPlayer, getPlayersCollection, publicPlayer } from "@/lib/auth";

const avatars = ["🎅", "🎄", "⛄", "🦌", "🎁", "❄️", "🧑‍🎄", "🔔", "🍪", "🐧", "🧝", "⭐"];

export async function PATCH(request: Request) {
  try {
    const player = await getCurrentPlayer();
    if (!player) return NextResponse.json({ error: "Please join again." }, { status: 401 });
    const body = await request.json();
    if (!avatars.includes(body.avatar)) {
      return NextResponse.json({ error: "Please select a valid Christmas avatar." }, { status: 400 });
    }
    const players = await getPlayersCollection();
    await players.updateOne(
      { _id: player._id },
      { $set: { avatar: body.avatar, lastActiveAt: new Date() } }
    );
    return NextResponse.json({ player: publicPlayer({ ...player, avatar: body.avatar }) });
  } catch (error) {
    return NextResponse.json({ error: "Could not update your profile." }, { status: 500 });
  }
}
