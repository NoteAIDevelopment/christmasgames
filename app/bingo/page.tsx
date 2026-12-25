"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type BingoStage = "line" | "two-lines" | "full-house";
type GamePlayer = { id: string; username: string; avatar: string; points: number };
type BingoWin = { playerId: string; username: string; stage: BingoStage; points: number };
type GameSession = {
  status: "lobby" | "playing" | "finished";
  stage: BingoStage;
  players: GamePlayer[];
  wins: BingoWin[];
  card: (number | null)[][] | null;
  markedNumbers: number[];
  calledNumbers: number[];
  recentNumbers: number[];
  currentNumber: number | null;
  secondsUntilNext: number | null;
  winner: {
    playerId: string;
    username: string;
    stage?: BingoStage;
    points?: number;
    mode?: "line" | "full-house";
  } | null;
};

const columnLetters = ["B", "I", "N", "G", "O"];

function letterForNumber(number: number) {
  return columnLetters[Math.floor((number - 1) / 15)];
}

function stageTitle(stage: BingoStage) {
  if (stage === "line") return "1 line";
  if (stage === "two-lines") return "2 lines";
  return "Full house";
}

function stageDetails(stage: BingoStage) {
  if (stage === "line") return "Complete any horizontal, vertical, or diagonal line. The free centre counts.";
  if (stage === "two-lines") return "Complete two different lines on your card. The free centre counts.";
  return "Mark every number on your card. The free centre counts automatically.";
}

function stagePrize(stage: BingoStage) {
  if (stage === "line") return 500;
  if (stage === "two-lines") return 750;
  return 1000;
}

function winnerPattern(winner: NonNullable<GameSession["winner"]>) {
  if (winner.stage) return stageTitle(winner.stage);
  return winner.mode === "line" ? "1 line" : "full house";
}

export default function BingoPage() {
  const router = useRouter();
  const [session, setSession] = useState<GameSession | null>(null);
  const [player, setPlayer] = useState<{ id: string; username: string } | null>(null);
  const [host, setHost] = useState(false);
  const [isParticipant, setIsParticipant] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/bingo/session", { cache: "no-store" });
      if (response.status === 401) {
        router.replace("/");
        return;
      }
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Could not load Bingo.");
        return;
      }
      setPlayer(data.player);
      setHost(Boolean(data.host));
      setIsParticipant(Boolean(data.isParticipant));
      setSession(data.session);
    } catch {
      setError("Could not connect to Bingo.");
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
      const response = await fetch("/api/bingo/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) setError(data.error || "That action could not be completed.");
      await load();
    } catch {
      setError("Could not connect to Bingo.");
    } finally {
      setBusy(false);
    }
  }

  const marked = new Set(session?.markedNumbers || []);
  const called = new Set(session?.calledNumbers || []);
  const sortedPlayers = session
    ? [...session.players].sort((a, b) => b.points - a.points || a.username.localeCompare(b.username))
    : [];

  return (
    <main className="quiz-page bingo-page">
      <header className="quiz-header">
        <Link className="back-link" href="/games">Back to games</Link>
        <strong>Bingo</strong>
        <span>{player?.username || "Christmas game"}</span>
      </header>

      {!session && (
        <section className="lobby-card">
          <p className="quiz-kicker">75-number Bingo</p>
          <h1>Bingo</h1>
          <p className="higher-intro">Get your own card and mark the numbers as they are called. Win 500 points for one line, 750 for two lines, and 1,000 for a full house.</p>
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
          <h1>Three Bingo milestones</h1>
          <p className="higher-intro">Everyone keeps the same card as the game progresses from one line to two lines, then full house.</p>
          <div className="bingo-stage-guide">
            <div><strong>1 line</strong><span>500 points</span></div>
            <div><strong>2 lines</strong><span>750 points</span></div>
            <div><strong>Full house</strong><span>1,000 points</span></div>
          </div>
          <div className="lobby-players">
            {session.players.map((item) => (
              <div key={item.id}><span>{item.avatar}</span><strong>{item.username}</strong></div>
            ))}
          </div>
          {host ? (
            <button className="primary-button" type="button" disabled={busy} onClick={() => action({ action: "start" })}>
              Start Bingo
            </button>
          ) : <p className="waiting-copy">Waiting for Jack to start...</p>}
        </section>
      )}

      {session?.status === "playing" && !isParticipant && (
        <section className="waiting-screen">
          <h1>Bingo is in progress</h1>
          <p>Join the next game to get your own card.</p>
        </section>
      )}

      {session?.status === "playing" && isParticipant && session.card && (
        <section className="bingo-game-card">
          <div className="bingo-mode-detail">
            <span>Playing for: <strong>{stageTitle(session.stage).toUpperCase()} · {stagePrize(session.stage).toLocaleString()} POINTS</strong></span>
            <small>{stageDetails(session.stage)}</small>
          </div>
          {session.wins.length > 0 && (
            <div className="bingo-announcement" role="status" aria-live="polite">
              <strong>{session.wins[session.wins.length - 1].username} won {stageTitle(session.wins[session.wins.length - 1].stage)}!</strong>
              <span>
                +{session.wins[session.wins.length - 1].points.toLocaleString()} points · Now playing for {stageTitle(session.stage)}.
              </span>
            </div>
          )}
          <button className="bingo-call-button" type="button" disabled={busy} onClick={() => action({ action: "call-bingo" })}>
            CALL BINGO
          </button>

          <div className="bingo-caller">
            <span>Number called</span>
            <strong>{session.currentNumber ? `${letterForNumber(session.currentNumber)}-${session.currentNumber}` : "Get ready!"}</strong>
            <small>
              {session.secondsUntilNext === null
                ? "All numbers have been called"
                : `Next number in ${session.secondsUntilNext}s`}
            </small>
          </div>

          <p className="bingo-board-instructions">Tap a called number on your card to mark it. Scroll the page to see the full card and number history.</p>
          <div className="bingo-board-scroll">
            <div className="bingo-board" aria-label="Your Bingo card">
              {columnLetters.map((letter) => <div className="bingo-heading" key={letter}>{letter}</div>)}
              {session.card.flatMap((row, rowIndex) =>
                row.map((number, columnIndex) => {
                  if (number === null) {
                    return <div className="bingo-cell bingo-free" key={`${rowIndex}-${columnIndex}`}>FREE</div>;
                  }
                  const isCalled = called.has(number);
                  const isMarked = marked.has(number);
                  return (
                    <button
                      type="button"
                      key={`${rowIndex}-${columnIndex}`}
                      className={`bingo-cell${isCalled ? " bingo-called" : ""}${isMarked ? " bingo-marked" : ""}`}
                      aria-label={`${isMarked ? "Unmark" : "Mark"} number ${number}`}
                      aria-pressed={isMarked}
                      disabled={!isCalled || busy}
                      onClick={() => action({ action: "mark", number, marked: !isMarked })}
                    >
                      {number}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <section className="bingo-history" aria-live="polite">
            <h2>Last 5 numbers</h2>
            {session.recentNumbers.length ? (
              <div className="bingo-history-numbers">
                {session.recentNumbers.map((number) => (
                  <span key={number}><small>{letterForNumber(number)}</small>{number}</span>
                ))}
              </div>
            ) : <p>No numbers called yet.</p>}
          </section>
          {session.wins.length > 0 && (
            <section className="bingo-wins-list">
              <h2>Milestone winners</h2>
              {session.wins.map((win, index) => (
                <p key={`${win.playerId}-${win.stage}`}>
                  <strong>{stageTitle(win.stage)}:</strong> {win.username} · {win.points.toLocaleString()} points
                  {index === session.wins.length - 1 && session.stage !== "full-house" ? " · Everyone keeps playing" : ""}
                </p>
              ))}
            </section>
          )}
          {session.wins.length > 0 && (
            <section className="bingo-live-scores">
              <h2>Current points</h2>
              {sortedPlayers.map((item) => (
                <div key={item.id}><strong>{item.username}</strong><span>{item.points.toLocaleString()} pts</span></div>
              ))}
            </section>
          )}
        </section>
      )}

      {session?.status === "finished" && (
        <section className="lobby-card bingo-winner-card">
          <p className="quiz-kicker">Full house complete</p>
          <h1>{session.winner ? "BINGO!" : "Game over"}</h1>
          {session.winner ? (
            <p className="winner-line">
              <strong>{session.winner.username}</strong> won the {winnerPattern(session.winner)}
              {session.winner.points ? ` and earned ${session.winner.points.toLocaleString()} points.` : "."}
            </p>
          ) : <p className="waiting-copy">The game has ended.</p>}
          {session.wins.length > 0 && (
            <div className="bingo-final-wins">
              {session.wins.map((win) => (
                <p key={`${win.playerId}-${win.stage}`}>
                  <strong>{stageTitle(win.stage)}:</strong> {win.username} · {win.points.toLocaleString()} points
                </p>
              ))}
            </div>
          )}
          <div className="bingo-final-scores">
            {sortedPlayers.map((item, index) => (
                <div key={item.id}>
                  <strong>{index + 1}</strong><span>{item.avatar}</span><b>{item.username}</b><em>{item.points.toLocaleString()} pts</em>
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
