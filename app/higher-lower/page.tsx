"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

type GamePlayer = {
  id: string;
  username: string;
  avatar: string;
  points: number;
  streak: number;
  bestStreak: number;
};

type Fact = {
  benchmarkDisplay: string;
  question: string;
  actualDisplay?: string;
  answer?: "higher" | "lower";
  sourceName?: string;
  sourceNote?: string;
  sourceUrl?: string;
};
type Guess = { playerId: string; guess: "higher" | "lower" | null };
type GameSession = {
  status: "lobby" | "question" | "overview" | "finished";
  players: GamePlayer[];
  questionIndex: number;
  questionCount: number;
  responses: number;
  responsesNeeded: number;
  currentFact: Fact | null;
  guesses?: Guess[];
  ownGuess: "higher" | "lower" | null;
};

export default function HigherLowerPage() {
  const router = useRouter();
  const [session, setSession] = useState<GameSession | null>(null);
  const [player, setPlayer] = useState<{ id: string; username: string; avatar: string } | null>(null);
  const [host, setHost] = useState(false);
  const [isParticipant, setIsParticipant] = useState(false);
  const [selected, setSelected] = useState<"higher" | "lower" | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/higher-lower/session", { cache: "no-store" });
      if (response.status === 401) {
        router.replace("/");
        return;
      }
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Could not load the game.");
        return;
      }
      setPlayer(data.player);
      setHost(Boolean(data.host));
      setIsParticipant(Boolean(data.isParticipant));
      setSession(data.session);
      setSelected(data.session?.status === "question" ? data.session.ownGuess : null);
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
      const response = await fetch("/api/higher-lower/session", {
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

  const guessList = session?.guesses || [];
  const correctGuess = session?.currentFact?.answer || null;
  const sortedPlayers = session
    ? [...session.players].sort((a, b) => b.bestStreak - a.bestStreak || b.points - a.points || a.username.localeCompare(b.username))
    : [];

  return (
    <main className="quiz-page higher-lower-page">
      <header className="quiz-header">
        <Link className="back-link" href="/games">Back to games</Link>
        <strong>Higher or Lower</strong>
        <span>{player ? <>{player.avatar} {player.username}</> : "Christmas game"}</span>
      </header>

      {!session && (
        <section className="lobby-card">
          <p className="quiz-kicker">Christmas numbers</p>
          <h1>Higher or Lower</h1>
          <p className="higher-intro">Each round shows a made-up benchmark and a real Christmas statistic. Guess whether the actual value is higher or lower, then build your streak.</p>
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
          <h1>Gather round</h1>
          <p className="higher-intro">Jack will start when everyone is ready.</p>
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

      {session?.status === "question" && isParticipant && session.currentFact && (
        <section className="higher-card">
          <div className="higher-progress">
            <span>Question {session.questionIndex + 1} of {session.questionCount}</span>
            <span>{session.responses} / {session.responsesNeeded} answered</span>
          </div>
          <div className="higher-number">{session.currentFact.benchmarkDisplay}</div>
          <p className="higher-fact">{session.currentFact.question}</p>
          <p className="higher-source">Made-up benchmark · Compare it with the real statistic</p>
          {selected ? (
            <div className="waiting-panel">
              <span className="waiting-mark" aria-hidden="true" />
              <h2>Guess locked in</h2>
              <p>Waiting for all players...</p>
              <strong>{session.responses} / {session.responsesNeeded}</strong>
            </div>
          ) : (
            <>
              <h1 className="higher-question">Was the real value higher or lower than the number shown?</h1>
              <div className="higher-actions">
                <button type="button" onClick={() => action({ action: "answer", guess: "higher" })} disabled={busy}>Higher</button>
                <button type="button" onClick={() => action({ action: "answer", guess: "lower" })} disabled={busy}>Lower</button>
              </div>
            </>
          )}
          {host && <button className="secondary-button" type="button" disabled={busy} onClick={() => action({ action: "skip" })}>Skip to overview</button>}
        </section>
      )}

      {session?.status === "overview" && session.currentFact && session.currentFact.actualDisplay && (
        <section className="higher-card">
          <p className="quiz-kicker">Question {session.questionIndex + 1} overview</p>
          <p className="overview-question">{session.currentFact.question}</p>
          <div className="comparison-result">
            <div>
              <span>Benchmark</span>
              <strong>{session.currentFact.benchmarkDisplay}</strong>
            </div>
            <span className="comparison-arrow" aria-hidden="true">→</span>
            <div>
              <span>Reported worldwide gross</span>
              <strong>{session.currentFact.actualDisplay}</strong>
            </div>
          </div>
          <p className="higher-source">
            Source:{" "}
            <a href={session.currentFact.sourceUrl} target="_blank" rel="noreferrer">{session.currentFact.sourceName}</a>
            {session.currentFact.sourceNote ? ` · ${session.currentFact.sourceNote}` : ""}
          </p>
          <p className="round-answer">The actual value was <strong>{correctGuess}</strong> than the benchmark.</p>
          <div className="round-results">
            {sortedPlayers.map((item) => {
              const guess = guessList.find((entry) => entry.playerId === item.id)?.guess;
              return (
                <div key={item.id}>
                  <span>{item.avatar}</span>
                  <strong>{item.username}</strong>
                  <em className={guess === correctGuess ? "guess-correct" : "guess-wrong"}>
                    {guess ? `${guess}${guess === correctGuess ? " · correct" : " · missed"}` : "No guess"}
                  </em>
                  <small>Streak {item.streak} · Best {item.bestStreak}</small>
                </div>
              );
            })}
          </div>
          {host ? (
            <button className="primary-button" type="button" disabled={busy} onClick={() => action({ action: "advance" })}>
              {session.questionIndex + 1 === session.questionCount ? "Show winner" : "Next question"}
            </button>
          ) : <p className="waiting-copy">Waiting for Jack to continue...</p>}
        </section>
      )}

      {session?.status === "finished" && (
        <section className="lobby-card final-score-card">
          <p className="quiz-kicker">Game complete</p>
          <h1>Longest streak wins</h1>
          {sortedPlayers[0] && (
            <p className="winner-line">
              {sortedPlayers[0].avatar} <strong>{sortedPlayers[0].username}</strong> takes it with a streak of {sortedPlayers[0].bestStreak}.
            </p>
          )}
          <div className="final-ranks">
            {sortedPlayers.map((item, index) => (
              <div key={item.id}>
                <strong>{index + 1}</strong><span>{item.avatar}</span><b>{item.username}</b>
                <em>{item.bestStreak} best · {item.points} pts</em>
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
