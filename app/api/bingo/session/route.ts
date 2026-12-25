import { NextResponse } from "next/server";
import { ObjectId, WithId } from "mongodb";
import { getDatabase } from "@/lib/mongodb";
import { getCurrentPlayer, getPlayersCollection, publicPlayer } from "@/lib/auth";
import {
  BingoCard,
  BingoStage,
  bingoAwardPoints,
  createBingoCard,
  createBingoNumberOrder,
  getBingoDrawState,
  isValidBingo,
  nextBingoStage,
} from "@/lib/bingoData";

type GamePlayer = {
  id: string;
  username: string;
  avatar: string;
  card: BingoCard;
  markedNumbers: number[];
  points: number;
};

type BingoWin = {
  playerId: string;
  username: string;
  stage: BingoStage;
  points: number;
};

type BingoWinner = BingoWin | {
  playerId: string;
  username: string;
  mode: "line" | "full-house";
};

type BingoSession = {
  game: "bingo";
  activeKey?: string;
  status: "lobby" | "playing" | "finished";
  hostId: string;
  stage?: BingoStage;
  mode?: "line" | "full-house";
  players: GamePlayer[];
  numberOrder: number[];
  startedAt: Date | null;
  wins?: BingoWin[];
  winner?: BingoWinner;
  createdAt: Date;
  updatedAt: Date;
};

async function collection() {
  const db = await getDatabase();
  const sessions = db.collection<BingoSession>("bingoSessions");
  await sessions.createIndex({ activeKey: 1 }, { unique: true, sparse: true });
  return sessions;
}

async function activeSession() {
  const sessions = await collection();
  return sessions.findOne(
    { game: "bingo", activeKey: "bingo", status: { $in: ["lobby", "playing"] } },
    { sort: { createdAt: -1 } }
  );
}

function uniquePlayers(players: GamePlayer[]) {
  const seen = new Set<string>();
  return players.filter((player) => {
    if (seen.has(player.id)) return false;
    seen.add(player.id);
    return true;
  });
}

async function removeDuplicatePlayers(session: WithId<BingoSession>) {
  const players = uniquePlayers(session.players);
  if (players.length !== session.players.length) {
    const sessions = await collection();
    await sessions.updateOne(
      { _id: session._id },
      [
        {
          $set: {
            players: {
              $reduce: {
                input: "$players",
                initialValue: [],
                in: {
                  $cond: [
                    {
                      $in: [
                        "$$this.id",
                        { $map: { input: "$$value", as: "player", in: "$$player.id" } },
                      ],
                    },
                    "$$value",
                    { $concatArrays: ["$$value", ["$$this"]] },
                  ],
                },
              },
            },
          },
        },
      ]
    );
    session.players = players;
  }
  return session;
}

function isHost(player: { username: string }, session: BingoSession, playerId: string) {
  return player.username === "Jack" && session.hostId === playerId;
}

function currentStage(session: BingoSession): BingoStage {
  if (session.stage) return session.stage;
  return session.mode === "full-house" ? "full-house" : "line";
}

export async function GET() {
  try {
    const player = await getCurrentPlayer();
    if (!player?._id) return NextResponse.json({ error: "Please join again." }, { status: 401 });
    const playerId = player._id.toString();
    let session = await activeSession();
    if (!session) {
      const sessions = await collection();
      session = await sessions.findOne(
        { game: "bingo", status: "finished", "players.id": playerId },
        { sort: { createdAt: -1 } }
      );
    }
    if (!session) {
      return NextResponse.json({ session: null, player: publicPlayer(player), host: player.username === "Jack" });
    }

    session = await removeDuplicatePlayers(session);
    let isParticipant = session.players.some((item) => item.id === playerId);
    if (!isParticipant && session.status === "lobby") {
      const sessions = await collection();
      await sessions.updateOne(
        { _id: session._id, status: "lobby", "players.id": { $ne: playerId } },
        {
          $push: {
            players: {
              id: playerId,
              username: player.username,
              avatar: player.avatar,
              card: createBingoCard(),
              markedNumbers: [],
              points: 0,
            },
          },
          $set: { updatedAt: new Date() },
        }
      );
      session = await sessions.findOne({ _id: session._id });
      if (!session) return NextResponse.json({ session: null });
      session = await removeDuplicatePlayers(session);
      isParticipant = session.players.some((item) => item.id === playerId);
    }

    const gamePlayer = session.players.find((item) => item.id === playerId);
    const draw = getBingoDrawState(session.numberOrder, session.startedAt);
    const stage = currentStage(session);
    return NextResponse.json({
      player: publicPlayer(player),
      host: isHost(player, session, playerId),
      isParticipant,
      session: {
        status: session.status,
        stage,
        wins: session.wins || [],
        players: session.players.map(({ id, username, avatar, points }) => ({ id, username, avatar, points: points ?? 0 })),
        card: gamePlayer?.card || null,
        markedNumbers: gamePlayer?.markedNumbers || [],
        calledNumbers: draw.calledNumbers,
        recentNumbers: draw.calledNumbers.slice(-5).reverse(),
        currentNumber: draw.currentNumber,
        secondsUntilNext: session.status === "playing" ? draw.secondsUntilNext : null,
        winner: session.winner || null,
      },
    });
  } catch {
    return NextResponse.json({ error: "Could not load Bingo." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  try {
    const player = await getCurrentPlayer();
    if (!player?._id) return NextResponse.json({ error: "Please join again." }, { status: 401 });
    const playerId = player._id.toString();
    const body = await request.json();
    if (!["join", "start", "mark", "call-bingo"].includes(body.action)) {
      return NextResponse.json({ error: "Choose a valid Bingo action." }, { status: 400 });
    }
    const sessions = await collection();
    let session = await activeSession();

    if (body.action === "join") {
      if (!session) {
        if (player.username !== "Jack") {
          return NextResponse.json({ error: "Waiting for Jack to open the lobby." }, { status: 403 });
        }
        try {
          const now = new Date();
          const created = await sessions.insertOne({
            game: "bingo",
            activeKey: "bingo",
            status: "lobby",
            hostId: playerId,
            stage: "line",
            players: [{
              id: playerId,
              username: player.username,
              avatar: player.avatar,
              card: createBingoCard(),
              markedNumbers: [],
              points: 0,
            }],
            numberOrder: [],
            startedAt: null,
            wins: [],
            createdAt: now,
            updatedAt: now,
          });
          session = await sessions.findOne({ _id: created.insertedId });
        } catch (error) {
          if (!(error && typeof error === "object" && "code" in error && error.code === 11000)) throw error;
          session = await activeSession();
        }
      } else if (session.status !== "lobby") {
        return NextResponse.json({ error: "This Bingo game has already started." }, { status: 409 });
      } else if (!session.players.some((item) => item.id === playerId)) {
        await sessions.updateOne(
          { _id: session._id, status: "lobby", "players.id": { $ne: playerId } },
          {
            $push: {
              players: {
                id: playerId,
                username: player.username,
                avatar: player.avatar,
                card: createBingoCard(),
                markedNumbers: [],
                points: 0,
              },
            },
            $set: { updatedAt: new Date() },
          }
        );
        session = await sessions.findOne({ _id: session._id });
      }
    }

    if (!session) return NextResponse.json({ error: "Bingo lobby not found." }, { status: 404 });
    session = await removeDuplicatePlayers(session);
    const host = isHost(player, session, playerId);

    if (body.action === "start") {
      if (!host) return NextResponse.json({ error: "Only Jack can start Bingo." }, { status: 403 });
      if (session.status !== "lobby") return NextResponse.json({ error: "Bingo has already started." }, { status: 409 });
      await sessions.updateOne(
        { _id: session._id, status: "lobby" },
        {
          $set: {
            status: "playing",
            stage: "line",
            wins: [],
            numberOrder: createBingoNumberOrder(),
            startedAt: new Date(),
            updatedAt: new Date(),
          },
        }
      );
    }

    if (body.action === "mark") {
      if (session.status !== "playing") return NextResponse.json({ error: "The Bingo game is not in progress." }, { status: 400 });
      const gamePlayer = session.players.find((item) => item.id === playerId);
      if (!gamePlayer) return NextResponse.json({ error: "You are not in this Bingo game." }, { status: 403 });
      if (!Number.isInteger(body.number) || !gamePlayer.card.flat().includes(body.number)) {
        return NextResponse.json({ error: "That number is not on your card." }, { status: 400 });
      }
      if (typeof body.marked !== "boolean") {
        return NextResponse.json({ error: "Choose whether to mark or unmark the number." }, { status: 400 });
      }
      const calledNumbers = getBingoDrawState(session.numberOrder, session.startedAt).calledNumbers;
      if (body.marked && !calledNumbers.includes(body.number)) {
        return NextResponse.json({ error: "That number has not been called yet." }, { status: 400 });
      }
      if (body.marked) {
        await sessions.updateOne(
          { _id: session._id, status: "playing", "players.id": playerId },
          { $addToSet: { "players.$.markedNumbers": body.number }, $set: { updatedAt: new Date() } }
        );
      } else {
        await sessions.updateOne(
          { _id: session._id, status: "playing", "players.id": playerId },
          { $pull: { "players.$.markedNumbers": body.number }, $set: { updatedAt: new Date() } }
        );
      }
    }

    if (body.action === "call-bingo") {
      if (session.status !== "playing") return NextResponse.json({ error: "Bingo is not accepting calls right now." }, { status: 400 });
      const gamePlayer = session.players.find((item) => item.id === playerId);
      if (!gamePlayer) return NextResponse.json({ error: "You are not in this Bingo game." }, { status: 403 });
      const calledNumbers = getBingoDrawState(session.numberOrder, session.startedAt).calledNumbers;
      const stage = currentStage(session);
      if (!isValidBingo(gamePlayer.card, gamePlayer.markedNumbers, calledNumbers, stage)) {
        return NextResponse.json({ error: "Your card does not meet the current Bingo target yet." }, { status: 400 });
      }
      const points = bingoAwardPoints(stage);
      const win: BingoWin = { playerId, username: player.username, stage, points };
      const finalStage = stage === "full-house";
      const result = await sessions.updateOne(
        {
          _id: session._id,
          status: "playing",
          ...(session.stage ? { stage: session.stage } : { stage: { $exists: false } }),
          "players.id": playerId,
        },
        {
          $inc: { "players.$.points": points },
          $push: { wins: win },
          $set: {
            status: finalStage ? "finished" : "playing",
            stage: nextBingoStage(stage),
            ...(finalStage ? { winner: win } : {}),
            updatedAt: new Date(),
          },
          ...(finalStage ? { $unset: { activeKey: "" } } : {}),
        }
      );
      if (result.modifiedCount === 0) {
        return NextResponse.json({ error: "Another player has already won this Bingo stage." }, { status: 409 });
      }
      if (finalStage) {
        const players = await getPlayersCollection();
        await Promise.all(session.players.map((gamePlayer) => {
          const totalPoints = (gamePlayer.points ?? 0) + (gamePlayer.id === playerId ? points : 0);
          return players.updateOne(
            { _id: new ObjectId(gamePlayer.id) },
            { $inc: { totalPoints, gamesPlayed: 1 }, $set: { lastActiveAt: new Date() } }
          );
        }));
      }
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Could not update Bingo." }, { status: 500 });
  }
}
