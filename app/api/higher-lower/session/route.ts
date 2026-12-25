import { NextResponse } from "next/server";
import { ObjectId, WithId } from "mongodb";
import { getDatabase } from "@/lib/mongodb";
import { getCurrentPlayer, getPlayersCollection, publicPlayer } from "@/lib/auth";
import { higherLowerFacts } from "@/lib/higherLowerData";

type GamePlayer = {
  id: string;
  username: string;
  avatar: string;
  points: number;
  streak: number;
  bestStreak: number;
};

type GameResponse = {
  playerId: string;
  guess: "higher" | "lower";
};

type GameSession = {
  game: "higher-lower";
  deckVersion: number;
  activeKey?: string;
  status: "lobby" | "question" | "overview" | "finished";
  hostId: string;
  players: GamePlayer[];
  questionIndex: number;
  responses: GameResponse[];
  finalized: boolean;
  createdAt: Date;
  updatedAt: Date;
};

async function collection() {
  const db = await getDatabase();
  const sessions = db.collection<GameSession>("higherLowerSessions");
  await sessions.createIndex({ activeKey: 1 }, { unique: true, sparse: true });
  await sessions.updateMany(
    {
      game: "higher-lower",
      activeKey: "higher-lower",
      deckVersion: { $ne: 2 },
      status: { $in: ["lobby", "question", "overview"] },
    },
    {
      $set: { status: "finished", deckVersion: 1, finalized: true, updatedAt: new Date() },
      $unset: { activeKey: "" },
    }
  );
  return sessions;
}

async function activeSession() {
  const sessions = await collection();
  return sessions.findOne(
    { game: "higher-lower", deckVersion: 2, activeKey: "higher-lower", status: { $in: ["lobby", "question", "overview"] } },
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

async function removeDuplicatePlayers(session: WithId<GameSession>) {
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

function isHost(player: { username: string }, session: GameSession, playerId: string) {
  return player.username === "Jack" && session.hostId === playerId;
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
        { game: "higher-lower", deckVersion: 2, status: "finished", "players.id": playerId },
        { sort: { createdAt: -1 } }
      );
    }
    if (!session) {
      return NextResponse.json({
        session: null,
        player: publicPlayer(player),
        host: player.username === "Jack",
      });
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
              points: 0,
              streak: 0,
              bestStreak: 0,
            },
          },
          $set: {
            updatedAt: new Date(),
            ...(player.username === "Jack" && !session.hostId ? { hostId: playerId } : {}),
          },
        }
      );
      session = await sessions.findOne({ _id: session._id });
      if (!session) return NextResponse.json({ session: null });
      session = await removeDuplicatePlayers(session);
      isParticipant = session.players.some((item) => item.id === playerId);
    }

    const currentFact = higherLowerFacts[session.questionIndex];
    const answer = currentFact.value > currentFact.benchmark ? "higher" : "lower";
    const revealed = session.status === "overview" || session.status === "finished";
    return NextResponse.json({
      player: publicPlayer(player),
      host: isHost(player, session, playerId),
      isParticipant,
      session: {
        status: session.status,
        players: [...session.players].sort((a, b) => b.bestStreak - a.bestStreak || b.points - a.points || a.username.localeCompare(b.username)),
        questionIndex: session.questionIndex,
        questionCount: higherLowerFacts.length,
        responses: session.responses.length,
        responsesNeeded: session.players.length,
        ownGuess: session.responses.find((response) => response.playerId === playerId)?.guess || null,
        currentFact: session.status === "question" || revealed
          ? {
              benchmarkDisplay: currentFact.benchmarkDisplay,
              question: currentFact.question,
              ...(revealed
                ? {
                    actualDisplay: currentFact.actualDisplay,
                    answer,
                    sourceName: currentFact.sourceName,
                    sourceNote: currentFact.sourceNote,
                    sourceUrl: currentFact.sourceUrl,
                  }
                : {}),
            }
          : null,
        guesses: session.status === "overview" || session.status === "finished"
          ? session.players.map((item) => ({
              playerId: item.id,
              guess: session.responses.find((response) => response.playerId === item.id)?.guess || null,
            }))
          : undefined,
      },
    });
  } catch {
    return NextResponse.json({ error: "Could not load Higher or Lower." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  try {
    const player = await getCurrentPlayer();
    if (!player?._id) return NextResponse.json({ error: "Please join again." }, { status: 401 });
    const playerId = player._id.toString();
    const body = await request.json();
    const sessions = await collection();
    let session = await activeSession();

    if (body.action === "join") {
      if (!session) {
        if (player.username !== "Jack") {
          return NextResponse.json({ error: "Waiting for Jack to open the lobby." }, { status: 403 });
        }
        const now = new Date();
        try {
          const created = await sessions.insertOne({
            game: "higher-lower",
            deckVersion: 2,
            activeKey: "higher-lower",
            status: "lobby",
            hostId: playerId,
            players: [{
              id: playerId,
              username: player.username,
              avatar: player.avatar,
              points: 0,
              streak: 0,
              bestStreak: 0,
            }],
            questionIndex: 0,
            responses: [],
            finalized: false,
            createdAt: now,
            updatedAt: now,
          });
          session = await sessions.findOne({ _id: created.insertedId });
        } catch (error) {
          if (!(error && typeof error === "object" && "code" in error && error.code === 11000)) throw error;
          session = await activeSession();
        }
      } else if (session.status !== "lobby") {
        return NextResponse.json({ error: "This game has already started." }, { status: 409 });
      } else if (!session.players.some((item) => item.id === playerId)) {
        await sessions.updateOne(
          { _id: session._id, status: "lobby", "players.id": { $ne: playerId } },
          {
            $push: {
              players: {
                id: playerId,
                username: player.username,
                avatar: player.avatar,
                points: 0,
                streak: 0,
                bestStreak: 0,
              },
            },
            $set: {
              updatedAt: new Date(),
              ...(player.username === "Jack" && !session.hostId ? { hostId: playerId } : {}),
            },
          }
        );
        session = await sessions.findOne({ _id: session._id });
      }
    }

    if (!session) return NextResponse.json({ error: "Higher or Lower lobby not found." }, { status: 404 });
    session = await removeDuplicatePlayers(session);
    const host = isHost(player, session, playerId);

    if (body.action === "start") {
      if (!host) return NextResponse.json({ error: "Only Jack can start the game." }, { status: 403 });
      if (session.status !== "lobby") return NextResponse.json({ error: "The game has already started." }, { status: 409 });
      await sessions.updateOne(
        { _id: session._id, status: "lobby" },
        { $set: { status: "question", questionIndex: 0, responses: [], updatedAt: new Date() } }
      );
    }

    if (body.action === "answer") {
      if (session.status !== "question") return NextResponse.json({ error: "Answers are closed." }, { status: 400 });
      if (!session.players.some((item) => item.id === playerId)) {
        return NextResponse.json({ error: "You are not in this game." }, { status: 403 });
      }
      if (body.guess !== "higher" && body.guess !== "lower") {
        return NextResponse.json({ error: "Choose higher or lower." }, { status: 400 });
      }
      const result = await sessions.updateOne(
        { _id: session._id, status: "question", "responses.playerId": { $ne: playerId } },
        { $push: { responses: { playerId, guess: body.guess } }, $set: { updatedAt: new Date() } }
      );
      if (result.modifiedCount === 0) {
        return NextResponse.json({ error: "Your answer has already been submitted." }, { status: 409 });
      }
      const latest = await sessions.findOne({ _id: session._id });
      if (latest && latest.responses.length >= uniquePlayers(latest.players).length) {
        await sessions.updateOne(
          { _id: session._id, status: "question" },
          { $set: { status: "overview", updatedAt: new Date() } }
        );
      }
    }

    if (body.action === "skip") {
      if (!host) return NextResponse.json({ error: "Only Jack can skip to the overview." }, { status: 403 });
      if (session.status !== "question") return NextResponse.json({ error: "There is no question to skip." }, { status: 400 });
      await sessions.updateOne(
        { _id: session._id, status: "question" },
        { $set: { status: "overview", updatedAt: new Date() } }
      );
    }

    if (body.action === "advance") {
      if (!host) return NextResponse.json({ error: "Only Jack can continue the game." }, { status: 403 });
      if (session.status !== "overview") return NextResponse.json({ error: "The overview is not ready." }, { status: 400 });
      const current = higherLowerFacts[session.questionIndex];
      const isHigher = current.value > current.benchmark;
      const updatedPlayers = session.players.map((gamePlayer) => {
        const guess = session.responses.find((answer) => answer.playerId === gamePlayer.id)?.guess;
        if (!guess) return { ...gamePlayer, streak: 0 };
        const correct = (guess === "higher") === isHigher;
        const streak = correct ? gamePlayer.streak + 1 : 0;
        return {
          ...gamePlayer,
          points: gamePlayer.points + (correct ? 100 : 0),
          streak,
          bestStreak: Math.max(gamePlayer.bestStreak, streak),
        };
      });

      if (session.questionIndex >= higherLowerFacts.length - 1) {
        const update = await sessions.updateOne(
          { _id: session._id, status: "overview", finalized: false },
          {
            $set: {
              status: "finished",
              players: updatedPlayers,
              finalized: true,
              updatedAt: new Date(),
            },
            $unset: { activeKey: "" },
          }
        );
        if (update.modifiedCount === 1) {
          const players = await getPlayersCollection();
          await Promise.all(updatedPlayers.map((gamePlayer) =>
            players.updateOne(
              { _id: new ObjectId(gamePlayer.id) },
              {
                $inc: { totalPoints: gamePlayer.points, gamesPlayed: 1 },
                $set: { lastActiveAt: new Date() },
              }
            )
          ));
        }
      } else {
        await sessions.updateOne(
          { _id: session._id, status: "overview" },
          {
            $set: {
              status: "question",
              questionIndex: session.questionIndex + 1,
              responses: [],
              players: updatedPlayers,
              updatedAt: new Date(),
            },
          }
        );
      }
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Could not update Higher or Lower." }, { status: 500 });
  }
}
