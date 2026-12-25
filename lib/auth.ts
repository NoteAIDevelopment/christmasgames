import { createHash, randomBytes } from "crypto";
import { cookies } from "next/headers";
import { Collection, ObjectId } from "mongodb";
import { ensurePlayerIndexes, getDatabase } from "./mongodb";

export type Player = {
  _id?: ObjectId;
  username: string;
  avatar: string;
  createdAt: Date;
  lastActiveAt: Date;
  sessionTokenHash: string;
  totalPoints: number;
  gamesPlayed: number;
};

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function createSessionToken() {
  return randomBytes(32).toString("base64url");
}

export async function getPlayersCollection(): Promise<Collection<Player>> {
  const db = await getDatabase();
  await ensurePlayerIndexes(db);
  return db.collection<Player>("players");
}

export async function getCurrentPlayer(): Promise<Player | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get("christmas_session")?.value;
  if (!token) return null;
  const players = await getPlayersCollection();
  const player = await players.findOne({ sessionTokenHash: hashToken(token) });
  if (player) {
    await players.updateOne(
      { _id: player._id },
      { $set: { lastActiveAt: new Date() } }
    );
  }
  return player;
}

export function publicPlayer(player: Player) {
  return {
    id: player._id?.toString() || "",
    username: player.username,
    avatar: player.avatar,
    totalPoints: player.totalPoints,
    gamesPlayed: player.gamesPlayed,
  };
}
