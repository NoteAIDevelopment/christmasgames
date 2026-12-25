import { NextResponse } from "next/server";
import { ObjectId, WithId } from "mongodb";
import { getDatabase } from "@/lib/mongodb";
import { getCurrentPlayer, getPlayersCollection, publicPlayer } from "@/lib/auth";
import { emojiChristmasQuestions, isCorrectMovieAnswer } from "@/lib/emojiChristmasData";

type GamePlayer = {
  id: string;
  username: string;
  avatar: string;
  points: number;
};

type GameResponse = {
  playerId: string;
  answer: string;
};

type GameSession = {
  game: "emoji-christmas";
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
  const sessions = db.collection<GameSession>("emojiChristmasSessions");
  await sessions.createIndex({ activeKey: 1 }, { unique: true, sparse: true });
  return sessions;
}

async function activeSession() {
  const sessions = await collection();
  return sessions.findOne(
    { game: "emoji-christmas", deckVersion: 1, activeKey: "emoji-christmas", status: { $in: ["lobby", "question", "overview"] } },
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
        { game: "emoji-christmas", deckVersion: 1, status: "finished", "players.id": playerId },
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

    const question = emojiChristmasQuestions[session.questionIndex];
    const revealed = session.status === "overview" || session.status === "finished";
    return NextResponse.json({
      player: publicPlayer(player),
      host: isHost(player, session, playerId),
      isParticipant,
      session: {
        status: session.status,
        players: [...session.players].sort((a, b) => b.points - a.points || a.username.localeCompare(b.username)),
        questionIndex: session.questionIndex,
        questionCount: emojiChristmasQuestions.length,
        responses: session.responses.length,
        responsesNeeded: session.players.length,
        ownAnswer: session.responses.find((response) => response.playerId === playerId)?.answer || null,
        clue: session.status === "question" || revealed ? question.clue : null,
        answer: revealed ? question.answer : null,
        guesses: revealed
          ? session.players.map((item) => {
              const answer = session.responses.find((response) => response.playerId === item.id)?.answer;
              return {
                playerId: item.id,
                answer: answer || null,
                correct: answer ? isCorrectMovieAnswer(session.questionIndex, answer) : false,
              };
            })
          : undefined,
      },
    });
  } catch {
    return NextResponse.json({ error: "Could not load Emoji Christmas." }, { status: 503 });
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
        try {
          const now = new Date();
          const created = await sessions.insertOne({
            game: "emoji-christmas",
            deckVersion: 1,
            activeKey: "emoji-christmas",
            status: "lobby",
            hostId: playerId,
            players: [{ id: playerId, username: player.username, avatar: player.avatar, points: 0 }],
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
          { $push: { players: { id: playerId, username: player.username, avatar: player.avatar, points: 0 } }, $set: { updatedAt: new Date() } }
        );
        session = await sessions.findOne({ _id: session._id });
      }
    }

    if (!session) return NextResponse.json({ error: "Emoji Christmas lobby not found." }, { status: 404 });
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
      if (typeof body.answer !== "string" || body.answer.trim().length < 1 || body.answer.trim().length > 80) {
        return NextResponse.json({ error: "Enter a film title (up to 80 characters)." }, { status: 400 });
      }
      const answer = body.answer.trim();
      const result = await sessions.updateOne(
        { _id: session._id, status: "question", "responses.playerId": { $ne: playerId } },
        { $push: { responses: { playerId, answer } }, $set: { updatedAt: new Date() } }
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
      const updatedPlayers = session.players.map((gamePlayer) => {
        const answer = session.responses.find((response) => response.playerId === gamePlayer.id)?.answer;
        const correct = answer ? isCorrectMovieAnswer(session.questionIndex, answer) : false;
        return { ...gamePlayer, points: gamePlayer.points + (correct ? 100 : 0) };
      });

      if (session.questionIndex >= emojiChristmasQuestions.length - 1) {
        const update = await sessions.updateOne(
          { _id: session._id, status: "overview", finalized: false },
          {
            $set: { status: "finished", players: updatedPlayers, finalized: true, updatedAt: new Date() },
            $unset: { activeKey: "" },
          }
        );
        if (update.modifiedCount === 1) {
          const players = await getPlayersCollection();
          await Promise.all(updatedPlayers.map((gamePlayer) =>
            players.updateOne(
              { _id: new ObjectId(gamePlayer.id) },
              { $inc: { totalPoints: gamePlayer.points, gamesPlayed: 1 }, $set: { lastActiveAt: new Date() } }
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
    return NextResponse.json({ error: "Could not update Emoji Christmas." }, { status: 500 });
  }
}
