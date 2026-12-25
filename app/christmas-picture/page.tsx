"use client";

import Image from "next/image";
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type GamePlayer = { id: string; username: string; avatar: string; points: number };
type GameGuess = {
  playerId: string;
  username: string;
  answer: string;
  correct: boolean;
  order: number;
  points: number;
};
type GameSession = {
  status: "lobby" | "question" | "overview" | "finished";
  players: GamePlayer[];
  pictureIndex: number;
  pictureCount: number;
  imageUrl: string | null;
  answer: string | null;
  secondsRemaining: number | null;
  guessesCount: number;
  playersCount: number;
  ownGuess: string | null;
  guesses?: GameGuess[];
};

function ordinal(number: number) {
  if (number % 100 >= 11 && number % 100 <= 13) return `${number}th`;
  if (number % 10 === 1) return `${number}st`;
  if (number % 10 === 2) return `${number}nd`;
  if (number % 10 === 3) return `${number}rd`;
  return `${number}th`;
}

export default function ChristmasPicturePage() {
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
      const response = await fetch("/api/christmas-picture/session", { cache: "no-store" });
      if (response.status === 401) {
        router.replace("/");
        return;
      }
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Could not load the picture round.");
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
      interval = window.setInterval(load, 1000);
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
      const response = await fetch("/api/christmas-picture/session", {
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
    action({ action: "guess", answer });
  }

  const sortedPlayers = session
    ? [...session.players].sort((a, b) => b.points - a.points || a.username.localeCompare(b.username))
    : [];
  const guesses = session?.guesses || [];
  const overviewPlayers = session
    ? [...session.players].sort((a, b) => {
        const firstGuess = guesses.find((guess) => guess.playerId === a.id);
        const secondGuess = guesses.find((guess) => guess.playerId === b.id);
        if (firstGuess?.correct && secondGuess?.correct) return firstGuess.order - secondGuess.order;
        if (firstGuess?.correct) return -1;
        if (secondGuess?.correct) return 1;
        if (firstGuess && !secondGuess) return -1;
        if (secondGuess && !firstGuess) return 1;
        return b.points - a.points || a.username.localeCompare(b.username);
      })
    : [];

  return (
    <main className="quiz-page picture-round-page">
      <header className="quiz-header">
        <Link className="back-link" href="/games">Back to games</Link>
        <strong>Christmas Picture Round</strong>
        <span>{player?.username || "Christmas game"}</span>
      </header>

      {!session && (
        <section className="lobby-card">
          <p className="quiz-kicker">Five picture clues</p>
          <h1>Christmas Picture Round</h1>
          <p className="higher-intro">Name what you see. You have up to 45 seconds per picture, and the fastest correct answers earn the most points.</p>
          <div className="person-points-guide">
            <span>1st correct <strong>500 pts</strong></span>
            <span>2nd correct <strong>300 pts</strong></span>
            <span>3rd correct <strong>200 pts</strong></span>
            <span>4th+ correct <strong>50 pts</strong></span>
          </div>
          {host ? (
            <button className="primary-button" type="button" disabled={busy} onClick={() => action({ action: "join" })}>
              Open waiting room
            </button>
          ) : <p className="waiting-copy">Waiting for Jack to open the waiting room...</p>}
        </section>
      )}

      {session?.status === "lobby" && (
        <section className="lobby-card">
          <p className="quiz-kicker">Waiting room</p>
          <h1>Ready for the picture round?</h1>
          <p className="higher-intro">Jack will start when everyone has joined.</p>
          <div className="lobby-players">
            {session.players.map((item) => (
              <div key={item.id}><span>{item.avatar}</span><strong>{item.username}</strong></div>
            ))}
          </div>
          {host ? (
            <button className="primary-button" type="button" disabled={busy} onClick={() => action({ action: "start" })}>
              Start game
            </button>
          ) : <p className="waiting-copy">Waiting for Jack to start...</p>}
        </section>
      )}

      {session?.status === "question" && !isParticipant && (
        <section className="waiting-screen">
          <h1>Game in progress</h1>
          <p>This picture round has started. Join the next one to play.</p>
        </section>
      )}

      {session?.status === "question" && isParticipant && session.imageUrl && (
        <section className="picture-round-card">
          <div className="higher-progress">
            <span>Picture {session.pictureIndex + 1} of {session.pictureCount}</span>
            <span>{session.guessesCount} / {session.playersCount} answered</span>
          </div>
          <div className="picture-frame">
            <Image
              src={session.imageUrl}
              alt="Christmas picture clue"
              fill
              priority
              sizes="(max-width: 720px) 100vw, 680px"
              className="picture-image"
            />
          </div>
          <p className="picture-timer">{session.secondsRemaining ?? 0}s left to answer</p>
          {!session.ownGuess ? (
            <form className="picture-answer-form" onSubmit={submitAnswer}>
              <label htmlFor="picture-answer">What is in the picture?</label>
              <input
                id="picture-answer"
                value={answer}
                onChange={(event) => setAnswer(event.target.value)}
                maxLength={80}
                autoComplete="off"
                placeholder="Type your answer"
                disabled={busy}
              />
              <button className="primary-button" type="submit" disabled={busy || !answer.trim()}>
                Lock in answer
              </button>
              <small>One guess per picture. Incorrect guesses do not earn points.</small>
            </form>
          ) : (
            <div className="waiting-panel picture-guess-locked">
              <span className="waiting-mark" aria-hidden="true" />
              <h2>Answer locked in</h2>
              <p>Waiting for the other players or the timer...</p>
            </div>
          )}
          {host && (
            <button className="secondary-button" type="button" disabled={busy} onClick={() => action({ action: "skip" })}>
              Reveal answer now
            </button>
          )}
        </section>
      )}

      {session?.status === "overview" && session.imageUrl && session.answer && (
        <section className="picture-round-card">
          <p className="quiz-kicker">Picture {session.pictureIndex + 1} overview</p>
          <div className="picture-frame picture-overview-frame">
            <Image
              src={session.imageUrl}
              alt={session.answer}
              fill
              sizes="(max-width: 720px) 100vw, 680px"
              className="picture-image"
            />
          </div>
          <h1 className="picture-answer">{session.answer}</h1>
          <div className="round-results picture-results">
            {overviewPlayers.map((item) => {
              const guess = guesses.find((entry) => entry.playerId === item.id);
              return (
                <div key={item.id}>
                  <span>{item.avatar}</span>
                  <strong>{item.username}</strong>
                  <em className={guess?.correct ? "guess-correct" : "guess-wrong"}>
                    {guess
                      ? `${guess.answer}${guess.correct ? ` · ${ordinal(guess.order)} correct` : " · incorrect"}`
                      : "No answer"}
                  </em>
                  <small>{guess?.points ? `+${guess.points}` : "0"} pts · Total {item.points}</small>
                </div>
              );
            })}
          </div>
          {host ? (
            <button className="primary-button" type="button" disabled={busy} onClick={() => action({ action: "advance" })}>
              {session.pictureIndex + 1 === session.pictureCount ? "Show final scores" : "Next picture"}
            </button>
          ) : <p className="waiting-copy">Waiting for Jack to continue...</p>}
        </section>
      )}

      {session?.status === "finished" && (
        <section className="lobby-card final-score-card">
          <p className="quiz-kicker">Game complete</p>
          <h1>Final scores</h1>
          {sortedPlayers[0] && (
            <p className="winner-line"><strong>{sortedPlayers[0].username}</strong> wins with {sortedPlayers[0].points} points.</p>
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
