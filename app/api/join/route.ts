import { NextResponse } from "next/server";
import { createSessionToken, hashToken, getPlayersCollection } from "@/lib/auth";

const avatars = ["🎅", "🎄", "⛄", "🦌", "🎁", "❄️", "🧑‍🎄", "🔔", "🍪", "🐧", "🧝", "⭐"];

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const username = typeof body.username === "string" ? body.username.trim().replace(/\s+/g, " ") : "";
    const avatar = typeof body.avatar === "string" ? body.avatar : "";

    if (username.length < 2 || username.length > 20) {
      return NextResponse.json({ error: "Username must be between 2 and 20 characters." }, { status: 400 });
    }
    if (!avatars.includes(avatar)) {
      return NextResponse.json({ error: "Please select a Christmas avatar." }, { status: 400 });
    }

    const players = await getPlayersCollection();
    const existing = await players.findOne({
      username: { $regex: `^${escapeRegex(username)}$`, $options: "i" },
    });
    if (existing) {
      return NextResponse.json({ error: "That username is already in use." }, { status: 409 });
    }

    const token = createSessionToken();
    const now = new Date();
    const result = await players.insertOne({
      username,
      avatar,
      createdAt: now,
      lastActiveAt: now,
      sessionTokenHash: hashToken(token),
      totalPoints: 0,
      gamesPlayed: 0,
    });

    const response = NextResponse.json({
      player: { id: result.insertedId.toString(), username, avatar, totalPoints: 0, gamesPlayed: 0 },
    });
    response.cookies.set("christmas_session", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
    return response;
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      return NextResponse.json({ error: "That username is already in use." }, { status: 409 });
    }
    if (error instanceof Error && error.message.includes("MONGODB_URI")) {
      return NextResponse.json({ error: "The database is not configured." }, { status: 503 });
    }
    return NextResponse.json({ error: "Could not join right now." }, { status: 500 });
  }
}
