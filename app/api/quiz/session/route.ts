import { NextResponse } from "next/server";
import { ObjectId, WithId } from "mongodb";
import { getDatabase } from "@/lib/mongodb";
import { getCurrentPlayer, getPlayersCollection, publicPlayer } from "@/lib/auth";
import { quizQuestions } from "@/lib/quiz";

type QuizPlayer = {
  id: string;
  username: string;
  avatar: string;
  score: number;
};

type QuizResponse = {
  playerId: string;
  answer: number;
  answeredAt: number;
};

type QuizSession = {
  game: "quiz";
  status: "lobby" | "question" | "overview" | "finished";
  hostId: string;
  players: QuizPlayer[];
  enabledModes: string[];
  questionIndex: number;
  responses: QuizResponse[];
  questionStartedAt: number | null;
  finalized: boolean;
  createdAt: Date;
  updatedAt: Date;
};

async function collection() {
  const db = await getDatabase();
  return db.collection<QuizSession>("quizSessions");
}

async function activeSession() {
  const sessions = await collection();
  return sessions.findOne(
    { game: "quiz", status: { $in: ["lobby", "question", "overview"] } },
    { sort: { createdAt: -1 } }
  );
}

function uniquePlayers(players: QuizPlayer[]) {
  const seen = new Set<string>();
  return players.filter((player) => {
    if (seen.has(player.id)) return false;
    seen.add(player.id);
    return true;
  });
}

async function removeDuplicatePlayers(session: WithId<QuizSession>): Promise<WithId<QuizSession>> {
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

export async function GET() {
  try {
    const player = await getCurrentPlayer();
    if (!player || !player._id) return NextResponse.json({ error: "Please join again." }, { status: 401 });
    const playerId = player._id.toString();
    let session = await activeSession();

    if (!session) {
      const sessions = await collection();
      session = await sessions.findOne(
        { game: "quiz", "players.id": playerId },
        { sort: { createdAt: -1 } }
      );
      if (!session) {
        return NextResponse.json({ session: null, player: publicPlayer(player), host: player.username === "Jack" });
      }
    }

    session = await removeDuplicatePlayers(session);
    const selfJoined = session.players.some((item) => item.id === playerId);
    if (!selfJoined && session.status !== "finished") {
      const sessions = await collection();
      await sessions.updateOne(
        { _id: session._id, "players.id": { $ne: playerId } },
        {
          $push: {
            players: {
              id: playerId,
              username: player.username,
              avatar: player.avatar,
              score: 0,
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

    if (!session) return NextResponse.json({ session: null });
    session = await removeDuplicatePlayers(session);

    const answerCounts = [0, 0, 0, 0];
    session.responses.forEach((response) => {
      if (answerCounts[response.answer] !== undefined) answerCounts[response.answer]++;
    });
    const question = quizQuestions[session.questionIndex];

    return NextResponse.json({
      player: publicPlayer(player),
      host: player.username === "Jack" && session.hostId === playerId,
      session: {
        status: session.status,
        players: session.players.sort((a, b) => b.score - a.score || a.username.localeCompare(b.username)),
        enabledModes: session.enabledModes,
        questionIndex: session.questionIndex,
        questionCount: quizQuestions.length,
        responses: session.responses.length,
        responsesNeeded: session.players.length,
        question: session.status === "question" || session.status === "overview"
          ? {
              question: question.question,
              answers: [...question.answers],
              correct: session.status === "overview" ? question.correct : undefined,
              answerCounts: session.status === "overview" ? answerCounts : undefined,
            }
          : null,
        questionStartedAt: session.questionStartedAt,
      },
    });
  } catch (error) {
    return NextResponse.json({ error: "Could not load the quiz lobby." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  try {
    const player = await getCurrentPlayer();
    if (!player || !player._id) return NextResponse.json({ error: "Please join again." }, { status: 401 });
    const playerId = player._id.toString();
    const body = await request.json();
    const action = body.action;
    const sessions = await collection();
    let session = await activeSession();

    if (action === "join") {
      if (!session) {
        if (player.username !== "Jack") {
          return NextResponse.json({ error: "Waiting for Jack to open the lobby." }, { status: 403 });
        }
        const now = new Date();
        const hostId = player.username === "Jack" ? playerId : "";
        const insert = await sessions.insertOne({
          game: "quiz",
          status: "lobby",
          hostId,
          players: [{ id: playerId, username: player.username, avatar: player.avatar, score: 0 }],
          enabledModes: ["Classic"],
          questionIndex: 0,
          responses: [],
          questionStartedAt: null,
          finalized: false,
          createdAt: now,
          updatedAt: now,
        });
        session = await sessions.findOne({ _id: insert.insertedId });
      } else if (!session.players.some((item) => item.id === playerId)) {
        await sessions.updateOne(
          { _id: session._id, "players.id": { $ne: playerId } },
          {
            $push: { players: { id: playerId, username: player.username, avatar: player.avatar, score: 0 } },
            $set: { updatedAt: new Date(), ...(player.username === "Jack" && !session.hostId ? { hostId: playerId } : {}) },
          }
        );
        session = await sessions.findOne({ _id: session._id });
      } else if (player.username === "Jack" && !session.hostId) {
        await sessions.updateOne({ _id: session._id }, { $set: { hostId: playerId, updatedAt: new Date() } });
        session = await sessions.findOne({ _id: session._id });
      }
    }

    if (!session) return NextResponse.json({ error: "Quiz lobby not found." }, { status: 404 });
    session = await removeDuplicatePlayers(session);
    const isHost = player.username === "Jack" && session.hostId === playerId;

    if (action === "toggle-mode") {
      if (!isHost) return NextResponse.json({ error: "Only Jack can change game modes." }, { status: 403 });
      if (!["Classic", "Quick Fire"].includes(body.mode)) {
        return NextResponse.json({ error: "Unknown game mode." }, { status: 400 });
      }
      if (session.status !== "lobby") return NextResponse.json({ error: "Modes can only change in the lobby." }, { status: 400 });
      const modes = session.enabledModes.includes(body.mode)
        ? session.enabledModes.filter((mode) => mode !== body.mode)
        : [...session.enabledModes, body.mode];
      await sessions.updateOne({ _id: session._id }, { $set: { enabledModes: modes, updatedAt: new Date() } });
    }

    if (action === "start") {
      if (!isHost) return NextResponse.json({ error: "Only Jack can start the quiz." }, { status: 403 });
      if (session.status !== "lobby") return NextResponse.json({ error: "The quiz has already started." }, { status: 400 });
      if (session.enabledModes.length === 0) return NextResponse.json({ error: "Enable at least one game mode." }, { status: 400 });
      await sessions.updateOne(
        { _id: session._id },
        { $set: { status: "question", questionIndex: 0, responses: [], questionStartedAt: Date.now(), updatedAt: new Date() } }
      );
    }

    if (action === "answer") {
      if (session.status !== "question") return NextResponse.json({ error: "Answers are closed." }, { status: 400 });
      if (!session.players.some((item) => item.id === playerId)) return NextResponse.json({ error: "You are not in this quiz." }, { status: 403 });
      if (!Number.isInteger(body.answer) || body.answer < 0 || body.answer > 3) {
        return NextResponse.json({ error: "Invalid answer." }, { status: 400 });
      }
      if (session.responses.some((item) => item.playerId === playerId)) {
        return NextResponse.json({ error: "Answer already submitted." }, { status: 409 });
      }
      const responses = [...session.responses, { playerId, answer: body.answer, answeredAt: Date.now() }];
      const status = responses.length >= session.players.length ? "overview" : "question";
      await sessions.updateOne(
        { _id: session._id },
        { $set: { responses, status, updatedAt: new Date() } }
      );
    }

    if (action === "skip" || action === "advance") {
      if (!isHost) return NextResponse.json({ error: "Only Jack can control the quiz." }, { status: 403 });
      if (action === "skip" && session.status !== "question") {
        return NextResponse.json({ error: "There is no question to skip." }, { status: 400 });
      }
      if (session.status === "question") {
        await sessions.updateOne({ _id: session._id }, { $set: { status: "overview", updatedAt: new Date() } });
      } else if (session.status === "overview") {
        const question = quizQuestions[session.questionIndex];
        const updatedPlayers = session.players.map((quizPlayer) => {
          const response = session.responses.find((item) => item.playerId === quizPlayer.id);
          if (!response || response.answer !== question.correct) return quizPlayer;
          const elapsed = Math.max(0, (response.answeredAt - (session.questionStartedAt || response.answeredAt)) / 1000);
          const quickBonus = session.enabledModes.includes("Quick Fire") ? Math.max(0, 500 - Math.floor(elapsed * 20)) : 0;
          return { ...quizPlayer, score: quizPlayer.score + 1000 + quickBonus };
        });
        if (session.questionIndex >= quizQuestions.length - 1) {
          await sessions.updateOne(
            { _id: session._id },
            { $set: { status: "finished", players: updatedPlayers, finalized: true, updatedAt: new Date() } }
          );
          if (!session.finalized) {
            const players = await getPlayersCollection();
            for (const quizPlayer of updatedPlayers) {
              await players.updateOne(
                { _id: new ObjectId(quizPlayer.id) },
                { $inc: { totalPoints: quizPlayer.score, gamesPlayed: 1 }, $set: { lastActiveAt: new Date() } }
              );
            }
          }
        } else {
          await sessions.updateOne(
            { _id: session._id },
            { $set: { status: "question", questionIndex: session.questionIndex + 1, responses: [], players: updatedPlayers, questionStartedAt: Date.now(), updatedAt: new Date() } }
          );
        }
      }
    }

    const latest = await sessions.findOne({ _id: session._id });
    if (!latest) return NextResponse.json({ ok: true });
    return NextResponse.json({ ok: true, status: latest.status, host: isHost });
  } catch (error) {
    return NextResponse.json({ error: "Could not update the quiz." }, { status: 500 });
  }
}
