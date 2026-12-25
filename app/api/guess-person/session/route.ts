import { NextResponse } from "next/server";
import { ObjectId, WithId } from "mongodb";
import { getDatabase } from "@/lib/mongodb";
import { getCurrentPlayer, getPlayersCollection, publicPlayer } from "@/lib/auth";
import {
  createGuessPersonOrder,
  getGuessPersonDataIndex,
  guessPeople,
  isCorrectPerson,
} from "@/lib/guessPersonData";
import {
  getGuessPersonTiming,
  guessPersonRoundDurationMs,
} from "@/lib/guessPersonTiming";

type GamePlayer = {
  id: string;
  username: string;
  avatar: string;
  points: number;
};

type GameGuess = {
  playerId: string;
  username: string;
  answer: string;
  correct: boolean;
  order: number;
  points: number;
};

type GameSession = {
  game: "guess-person";
  activeKey?: string;
  status: "lobby" | "question" | "overview" | "finished";
  hostId: string;
  players: GamePlayer[];
  personOrder?: number[];
  personIndex: number;
  guesses: GameGuess[];
  roundStartedAt: Date | null;
  finalized: boolean;
  createdAt: Date;
  updatedAt: Date;
};

async function collection() {
  const db = await getDatabase();
  const sessions = db.collection<GameSession>("guessPersonSessions");
  await sessions.createIndex({ activeKey: 1 }, { unique: true, sparse: true });
  return sessions;
}

async function activeSession() {
  const sessions = await collection();
  return sessions.findOne(
    { game: "guess-person", activeKey: "guess-person", status: { $in: ["lobby", "question", "overview"] } },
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

async function expireQuestion(session: WithId<GameSession>) {
  const timing = getGuessPersonTiming(session.roundStartedAt);
  const allPlayersAnswered = session.guesses.length >= uniquePlayers(session.players).length;
  if (
    session.status === "question" &&
    timing.answerWindowOpen &&
    (allPlayersAnswered || timing.expired)
  ) {
    const sessions = await collection();
    await sessions.updateOne(
      { _id: session._id, status: "question", roundStartedAt: session.roundStartedAt },
      { $set: { status: "overview", updatedAt: new Date() } }
    );
    return sessions.findOne({ _id: session._id });
  }
  return session;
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
        { game: "guess-person", status: "finished", "players.id": playerId },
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
            players: { id: playerId, username: player.username, avatar: player.avatar, points: 0 },
          },
          $set: { updatedAt: new Date() },
        }
      );
      session = await sessions.findOne({ _id: session._id });
      if (!session) return NextResponse.json({ session: null });
      session = await removeDuplicatePlayers(session);
      isParticipant = session.players.some((item) => item.id === playerId);
    }

    session = await expireQuestion(session);
    if (!session) return NextResponse.json({ session: null });
    const person = guessPeople[getGuessPersonDataIndex(session.personOrder, session.personIndex)];
    const revealed = session.status === "overview" || session.status === "finished";
    const timing = getGuessPersonTiming(session.roundStartedAt);
    const clueIndex = session.status === "question"
      ? timing.clueIndex
      : revealed ? 2 : -1;
    const ownGuess = session.guesses.find((guess) => guess.playerId === playerId);

    return NextResponse.json({
      player: publicPlayer(player),
      host: isHost(player, session, playerId),
      isParticipant,
      session: {
        status: session.status,
        players: [...session.players].sort((a, b) => b.points - a.points || a.username.localeCompare(b.username)),
        personIndex: session.personIndex,
        personCount: guessPeople.length,
        clueIndex,
        clues: clueIndex >= 0 ? person.clues.slice(0, clueIndex + 1) : [],
        nextClueInSeconds: session.status === "question" ? timing.secondsRemaining : null,
        guessesCount: session.guesses.length,
        playersCount: session.players.length,
        ownGuess: ownGuess?.answer || null,
        answer: revealed ? person.name : null,
        guesses: revealed ? session.guesses : undefined,
      },
    });
  } catch {
    return NextResponse.json({ error: "Could not load Guess The Family Member." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  try {
    const player = await getCurrentPlayer();
    if (!player?._id) return NextResponse.json({ error: "Please join again." }, { status: 401 });
    const playerId = player._id.toString();
    const body = await request.json();
    if (!["join", "start", "guess", "skip", "advance"].includes(body.action)) {
      return NextResponse.json({ error: "Choose a valid game action." }, { status: 400 });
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
            game: "guess-person",
            activeKey: "guess-person",
            status: "lobby",
            hostId: playerId,
            players: [{ id: playerId, username: player.username, avatar: player.avatar, points: 0 }],
            personOrder: createGuessPersonOrder(),
            personIndex: 0,
            guesses: [],
            roundStartedAt: null,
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

    if (!session) return NextResponse.json({ error: "Guess The Family Member lobby not found." }, { status: 404 });
    session = await removeDuplicatePlayers(session);
    session = await expireQuestion(session);
    if (!session) return NextResponse.json({ error: "Guess The Family Member session not found." }, { status: 404 });
    const host = isHost(player, session, playerId);

    if (body.action === "start") {
      if (!host) return NextResponse.json({ error: "Only Jack can start the game." }, { status: 403 });
      if (session.status !== "lobby") return NextResponse.json({ error: "The game has already started." }, { status: 409 });
      await sessions.updateOne(
        { _id: session._id, status: "lobby" },
        { $set: { status: "question", personIndex: 0, guesses: [], roundStartedAt: new Date(), updatedAt: new Date() } }
      );
    }

    if (body.action === "guess") {
      if (session.status !== "question") return NextResponse.json({ error: "This person is no longer accepting guesses." }, { status: 400 });
      if (!session.players.some((item) => item.id === playerId)) {
        return NextResponse.json({ error: "You are not in this game." }, { status: 403 });
      }
      if (typeof body.answer !== "string" || body.answer.trim().length < 1 || body.answer.trim().length > 40) {
        return NextResponse.json({ error: "Enter a name (up to 40 characters)." }, { status: 400 });
      }
      const answer = body.answer.trim();
      const correct = isCorrectPerson(getGuessPersonDataIndex(session.personOrder, session.personIndex), answer);
      const rankExpression = {
        $add: [
          {
            $size: {
              $filter: {
                input: { $ifNull: ["$guesses", []] },
                as: "guess",
                cond: { $eq: ["$$guess.correct", true] },
              },
            },
          },
          1,
        ],
      };
      const awardExpression = {
        $switch: {
          branches: [
            { case: { $eq: [rankExpression, 1] }, then: 500 },
            { case: { $eq: [rankExpression, 2] }, then: 300 },
            { case: { $eq: [rankExpression, 3] }, then: 200 },
          ],
          default: 50,
        },
      };
      const pointsExpression = correct ? awardExpression : { $literal: 0 };
      const result = await sessions.updateOne(
        {
          _id: session._id,
          status: "question",
          roundStartedAt: { $gt: new Date(Date.now() - guessPersonRoundDurationMs) },
          "guesses.playerId": { $ne: playerId },
        },
        [
          {
            $set: {
              guesses: {
                $concatArrays: [
                  { $ifNull: ["$guesses", []] },
                  [
                    {
                      $mergeObjects: [
                        { $literal: { playerId, username: player.username, answer, correct } },
                        { order: correct ? rankExpression : { $literal: 0 }, points: pointsExpression },
                      ],
                    },
                  ],
                ],
              },
              players: {
                $map: {
                  input: "$players",
                  as: "gamePlayer",
                  in: {
                    $cond: [
                      { $eq: ["$$gamePlayer.id", { $literal: playerId }] },
                      {
                        $mergeObjects: [
                          "$$gamePlayer",
                          { points: { $add: ["$$gamePlayer.points", pointsExpression] } },
                        ],
                      },
                      "$$gamePlayer",
                    ],
                  },
                },
              },
              updatedAt: { $literal: new Date() },
            },
          },
        ]
      );
      if (result.modifiedCount === 0) {
        return NextResponse.json({ error: "A guess is already recorded, or the round has ended." }, { status: 409 });
      }
      const latest = await sessions.findOne({ _id: session._id });
      if (
        latest?.status === "question" &&
        latest.roundStartedAt &&
        getGuessPersonTiming(latest.roundStartedAt).answerWindowOpen &&
        latest.guesses.length >= uniquePlayers(latest.players).length
      ) {
        await sessions.updateOne(
          { _id: session._id, status: "question", roundStartedAt: latest.roundStartedAt },
          { $set: { status: "overview", updatedAt: new Date() } }
        );
      }
    }

    if (body.action === "skip") {
      if (!host) return NextResponse.json({ error: "Only Jack can reveal the answer early." }, { status: 403 });
      if (session.status !== "question") return NextResponse.json({ error: "There is no active person to reveal." }, { status: 400 });
      await sessions.updateOne(
        { _id: session._id, status: "question" },
        { $set: { status: "overview", updatedAt: new Date() } }
      );
    }

    if (body.action === "advance") {
      if (!host) return NextResponse.json({ error: "Only Jack can continue the game." }, { status: 403 });
      if (session.status !== "overview") return NextResponse.json({ error: "The answer is not ready to reveal." }, { status: 400 });
      if (session.personIndex >= guessPeople.length - 1) {
        const update = await sessions.updateOne(
          { _id: session._id, status: "overview", finalized: false },
          { $set: { status: "finished", finalized: true, updatedAt: new Date() }, $unset: { activeKey: "" } }
        );
        if (update.modifiedCount === 1) {
          const players = await getPlayersCollection();
          await Promise.all(session.players.map((gamePlayer) =>
            players.updateOne(
              { _id: new ObjectId(gamePlayer.id) },
              { $inc: { totalPoints: gamePlayer.points, gamesPlayed: 1 }, $set: { lastActiveAt: new Date() } }
            )
          ));
        }
      } else {
        await sessions.updateOne(
          { _id: session._id, status: "overview", personIndex: session.personIndex },
          {
            $set: {
              status: "question",
              personIndex: session.personIndex + 1,
              guesses: [],
              roundStartedAt: new Date(),
              updatedAt: new Date(),
            },
          }
        );
      }
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Could not update Guess The Family Member." }, { status: 500 });
  }
}
