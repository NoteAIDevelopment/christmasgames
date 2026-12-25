"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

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
  personIndex: number;
  personCount: number;
  clueIndex: number;
  clues: string[];
  nextClueInSeconds: number | null;
  guessesCount: number;
  playersCount: number;
  ownGuess: string | null;
  answer: string | null;
  guesses?: GameGuess[];
};

export default function GuessPersonPage() {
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
      const response = await fetch("/api/guess-person/session", { cache: "no-store" });
      if (response.status === 401) {
        router.replace("/");
        return;
      }
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Could not load Guess The Family Member.");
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
      const response = await fetch("/api/guess-person/session", {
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

  function submitGuess(event: FormEvent<HTMLFormElement>) {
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
    <main className="quiz-page guess-person-page">
      <header className="quiz-header">
        <Link className="back-link" href="/games">Back to games</Link>
        <strong>Guess The Family Member</strong>
        <span>{player?.username || "Christmas game"}</span>
      </header>

      {!session && (
        <section className="lobby-card">
          <p className="quiz-kicker">Family clues</p>
          <h1>Guess The Family Member</h1>
          <p className="higher-intro">Six people, three clues each. A new clue appears every 10 seconds. Guess early to earn more points.</p>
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
          ) : (
            <p className="waiting-copy">Waiting for Jack to open the waiting room...</p>
          )}
        </section>
      )}

      {session?.status === "lobby" && (
        <section className="lobby-card">
          <p className="quiz-kicker">Waiting room</p>
          <h1>Meet the players</h1>
          <p className="higher-intro">Jack will start the six-person guessing game when everyone is ready.</p>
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
          <p>This game has started. Join the next one to play.</p>
        </section>
      )}

      {session?.status === "question" && isParticipant && (
        <section className="person-round-card">
          <div className="higher-progress">
            <span>Person {session.personIndex + 1} of {session.personCount}</span>
            <span>{session.guessesCount} / {session.playersCount} guessed</span>
          </div>
          <h1>Who is it?</h1>
          <div className="person-clues" aria-live="polite">
            {session.clues.map((clue, index) => (
              <div className="person-clue" key={`${session.personIndex}-${index}`}>
                <span>Clue {index + 1}</span>
                <strong>{clue}</strong>
              </div>
            ))}
          </div>
          <p className="person-timer">
            {session.clueIndex < 2
              ? `Next clue in ${session.nextClueInSeconds ?? 0}s`
              : `${session.nextClueInSeconds ?? 0}s left to answer`}
          </p>
          {!session.ownGuess ? (
            <form className="person-guess-form" onSubmit={submitGuess}>
              <label htmlFor="person-answer">Your guess</label>
              <input
                id="person-answer"
                value={answer}
                onChange={(event) => setAnswer(event.target.value)}
                maxLength={40}
                autoComplete="off"
                placeholder="Type their name"
                disabled={busy}
              />
              <button className="primary-button" type="submit" disabled={busy || !answer.trim()}>
                Lock in guess
              </button>
              <small>You get one guess for each person. A wrong guess does not earn points.</small>
            </form>
          ) : (
            <div className="waiting-panel person-guess-locked">
              <span className="waiting-mark" aria-hidden="true" />
              <h2>Guess locked in</h2>
              <p>Waiting for more clues and the answer reveal...</p>
            </div>
          )}
          {host && (
            <button className="secondary-button" type="button" disabled={busy} onClick={() => action({ action: "skip" })}>
              Reveal answer now
            </button>
          )}
        </section>
      )}

      {session?.status === "overview" && session.answer && (
        <section className="person-round-card">
          <p className="quiz-kicker">Person {session.personIndex + 1} revealed</p>
          <h1 className="person-answer">{session.answer}</h1>
          <div className="person-clues person-revealed-clues">
            {session.clues.map((clue, index) => (
              <div className="person-clue" key={`${session.personIndex}-${index}`}>
                <span>Clue {index + 1}</span>
                <strong>{clue}</strong>
              </div>
            ))}
          </div>
          <p className="person-results-heading">Correct guesses</p>
          <div className="round-results person-results">
            {overviewPlayers.map((item) => {
              const guess = guesses.find((entry) => entry.playerId === item.id);
              return (
                <div key={item.id}>
                  <span>{item.avatar}</span>
                  <strong>{item.username}</strong>
                  <em className={guess?.correct ? "guess-correct" : "guess-wrong"}>
                    {guess ? `${guess.answer}${guess.correct ? ` · ${guess.order}${guess.order === 1 ? "st" : guess.order === 2 ? "nd" : guess.order === 3 ? "rd" : "th"} correct` : " · incorrect"}` : "No guess"}
                  </em>
                  <small>{guess?.points ? `+${guess.points}` : "0"} pts · Total {item.points}</small>
                </div>
              );
            })}
          </div>
          {host ? (
            <button className="primary-button" type="button" disabled={busy} onClick={() => action({ action: "advance" })}>
              {session.personIndex + 1 === session.personCount ? "Show final scores" : "Next person"}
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
