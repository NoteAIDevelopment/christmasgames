"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

type GamePlayer = { id: string; username: string; avatar: string; points: number };
type Guess = { playerId: string; answer: string | null; correct: boolean };
type GameSession = {
  status: "lobby" | "question" | "overview" | "finished";
  players: GamePlayer[];
  questionIndex: number;
  questionCount: number;
  responses: number;
  responsesNeeded: number;
  ownAnswer: string | null;
  clue: string | null;
  answer: string | null;
  guesses?: Guess[];
};

export default function EmojiChristmasPage() {
  const router = useRouter();
  const [session, setSession] = useState<GameSession | null>(null);
  const [player, setPlayer] = useState<{ id: string; username: string } | null>(null);
  const [host, setHost] = useState(false);
  const [isParticipant, setIsParticipant] = useState(false);
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/emoji-christmas/session", { cache: "no-store" });
      if (response.status === 401) {
        router.replace("/");
        return;
      }
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Could not load Emoji Christmas.");
        return;
      }
      setPlayer(data.player);
      setHost(Boolean(data.host));
      setIsParticipant(Boolean(data.isParticipant));
      setSession(data.session);
    } catch {
      setError("Could not connect to the game.");
    }
  }, [router]);

  useEffect(() => {
    let interval: number | undefined;
    const initial = window.setTimeout(() => {
      load();
      interval = window.setInterval(load, 1200);
    }, 0);
    return () => {
      window.clearTimeout(initial);
      if (interval !== undefined) window.clearInterval(interval);
    };
  }, [load]);

  async function action(payload: Record<string, unknown>) {
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/emoji-christmas/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) setError(data.error || "That action could not be completed.");
      await load();
    } catch {
      setError("Could not connect to the game.");
    } finally {
      setBusy(false);
    }
  }

  function submitAnswer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!answer.trim()) return;
    action({ action: "answer", answer });
  }

  const sortedPlayers = session
    ? [...session.players].sort((a, b) => b.points - a.points || a.username.localeCompare(b.username))
    : [];
  const guesses = session?.guesses || [];

  return (
    <main className="quiz-page emoji-christmas-page">
      <header className="quiz-header">
        <Link className="back-link" href="/games">Back to games</Link>
        <strong>Emoji Christmas</strong>
        <span>{player?.username || "Christmas game"}</span>
      </header>

      {!session && (
        <section className="lobby-card">
          <p className="quiz-kicker">Eight film clues</p>
          <h1>Emoji Christmas</h1>
          <p className="higher-intro">Decode eight Christmas films from three-emoji clues. Correct answers earn points.</p>
          {host ? (
            <button className="primary-button" type="button" disabled={busy} onClick={() => action({ action: "join" })}>
              Open waiting room
            </button>
          ) : (
            <p className="waiting-copy">Waiting for Jack to open the waiting room...</p>
          )}
        </section>
      )}

      {session?.status === "lobby" && (
        <section className="lobby-card">
          <p className="quiz-kicker">Waiting room</p>
          <h1>Ready to decode?</h1>
          <p className="higher-intro">Jack will start when everyone has joined.</p>
          <div className="lobby-players">
            {session.players.map((item) => (
              <div key={item.id}><span>{item.avatar}</span><strong>{item.username}</strong></div>
            ))}
          </div>
          {host && (
            <button className="primary-button" type="button" disabled={busy} onClick={() => action({ action: "start" })}>
              Start game
            </button>
          )}
          {!host && <p className="waiting-copy">Waiting for Jack to start...</p>}
        </section>
      )}

      {session?.status === "question" && !isParticipant && (
        <section className="waiting-screen">
          <h1>Game in progress</h1>
          <p>This round has started. You can join the next game.</p>
        </section>
      )}

      {session?.status === "question" && isParticipant && (
        <section className="emoji-question-card">
          <div className="higher-progress">
            <span>Question {session.questionIndex + 1} of {session.questionCount}</span>
            <span>{session.responses} / {session.responsesNeeded} answered</span>
          </div>
          <p className="quiz-kicker">Name the Christmas film</p>
          <div className="emoji-clue" aria-label="Three emoji clue">{session.clue}</div>
          {!session.ownAnswer ? (
            <form className="emoji-answer-form" onSubmit={submitAnswer}>
              <label htmlFor="movie-answer">Your answer</label>
              <input
                id="movie-answer"
                value={answer}
                onChange={(event) => setAnswer(event.target.value)}
                maxLength={80}
                autoComplete="off"
                placeholder="Type the film title"
                disabled={busy}
              />
              <button className="primary-button" type="submit" disabled={busy || !answer.trim()}>
                Submit answer
              </button>
            </form>
          ) : (
            <div className="waiting-panel">
              <span className="waiting-mark" aria-hidden="true" />
              <h2>Answer submitted</h2>
              <p>Waiting for all players...</p>
              <strong>{session.responses} / {session.responsesNeeded}</strong>
            </div>
          )}
          {host && <button className="secondary-button" type="button" disabled={busy} onClick={() => action({ action: "skip" })}>Skip to overview</button>}
        </section>
      )}

      {session?.status === "overview" && session.clue && (
        <section className="emoji-question-card">
          <p className="quiz-kicker">Question {session.questionIndex + 1} overview</p>
          <div className="emoji-clue small-clue" aria-label="Three emoji clue">{session.clue}</div>
          <p className="emoji-reveal">The film was <strong>{session.answer}</strong>.</p>
          <div className="round-results">
            {sortedPlayers.map((item) => {
              const guess = guesses.find((entry) => entry.playerId === item.id);
              return (
                <div key={item.id}>
                  <span>{item.avatar}</span>
                  <strong>{item.username}</strong>
                  <em className={guess?.correct ? "guess-correct" : "guess-wrong"}>
                    {guess ? `${guess.answer}${guess.correct ? " · correct" : " · missed"}` : "No answer"}
                  </em>
                  <small>{item.points} pts</small>
                </div>
              );
            })}
          </div>
          {host ? (
            <button className="primary-button" type="button" disabled={busy} onClick={() => action({ action: "advance" })}>
              {session.questionIndex + 1 === session.questionCount ? "Show final scores" : "Next question"}
            </button>
          ) : <p className="waiting-copy">Waiting for Jack to continue...</p>}
        </section>
      )}

      {session?.status === "finished" && (
        <section className="lobby-card final-score-card">
          <p className="quiz-kicker">Game complete</p>
          <h1>Final scores</h1>
          {sortedPlayers[0] && (
            <p className="winner-line">
              <strong>{sortedPlayers[0].username}</strong> wins with {sortedPlayers[0].points} points.
            </p>
          )}
          <div className="final-ranks">
            {sortedPlayers.map((item, index) => (
              <div key={item.id}>
                <strong>{index + 1}</strong><span>{item.avatar}</span><b>{item.username}</b><em>{item.points} pts</em>
              </div>
            ))}
          </div>
          {host && <button className="primary-button" type="button" disabled={busy} onClick={() => action({ action: "join" })}>Play again</button>}
        </section>
      )}

      {error && <p className="form-error higher-error" role="alert">{error}</p>}
    </main>
  );
}
