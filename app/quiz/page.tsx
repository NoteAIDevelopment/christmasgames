"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

type QuizPlayer = { id: string; username: string; avatar: string; score: number };
type QuizQuestion = {
  question: string;
  answers: string[];
  correct?: number;
  answerCounts?: number[];
};
type SessionView = {
  status: "lobby" | "question" | "overview" | "finished";
  players: QuizPlayer[];
  enabledModes: string[];
  questionIndex: number;
  questionCount: number;
  responses: number;
  responsesNeeded: number;
  question: QuizQuestion | null;
  questionStartedAt: number | null;
};

export default function QuizPage() {
  const router = useRouter();
  const [session, setSession] = useState<SessionView | null>(null);
  const [host, setHost] = useState(false);
  const [player, setPlayer] = useState<{ id: string; username: string; avatar: string } | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const [seconds, setSeconds] = useState<number | null>(null);

  const load = useCallback(async () => {
    const response = await fetch("/api/quiz/session", { cache: "no-store" });
    if (response.status === 401) {
      router.replace("/");
      return;
    }
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Could not load quiz.");
      return;
    }
    setPlayer(data.player);
    setHost(Boolean(data.host));
    setSession(data.session);
  }, [router]);

  useEffect(() => {
    load();
    const timer = window.setInterval(load, 1000);
    return () => window.clearInterval(timer);
  }, [load]);

  useEffect(() => {
    setSelected(null);
  }, [session?.status, session?.questionIndex]);

  useEffect(() => {
    if (!session || session.status !== "question" || !session.enabledModes.includes("Quick Fire") || !session.questionStartedAt) {
      setSeconds(null);
      return;
    }
    const update = () => {
      setSeconds(Math.max(0, 15 - Math.floor((Date.now() - session.questionStartedAt!) / 1000)));
    };
    update();
    const timer = window.setInterval(update, 500);
    return () => window.clearInterval(timer);
  }, [session]);

  async function action(body: Record<string, unknown>) {
    setError("");
    const response = await fetch("/api/quiz/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    if (!response.ok) setError(data.error || "Action could not be completed.");
    await load();
  }

  async function answer(answer: number) {
    if (selected !== null) return;
    setSelected(answer);
    await action({ action: "answer", answer });
  }

  if (!session) {
    return (
      <main className="quiz-page">
        <header className="quiz-header">
          <Link className="back-link" href="/games">Back to games</Link>
          <strong>Christmas Quiz</strong>
          <span>Lobby</span>
        </header>
        <section className="lobby-card">
          <p className="quiz-kicker">Waiting room</p>
          <h1>Christmas Quiz lobby</h1>
          {host ? (
            <>
              <button className="primary-button" type="button" onClick={() => action({ action: "join" })}>
                Create lobby
              </button>
            </>
          ) : (
            <p className="waiting-copy">Waiting for Jack to open the lobby...</p>
          )}
          {error && <p className="form-error">{error}</p>}
        </section>
      </main>
    );
  }

  if (session.status === "lobby") {
    return (
      <main className="quiz-page">
        <header className="quiz-header">
          <Link className="back-link" href="/games">Back to games</Link>
          <strong>Christmas Quiz</strong>
          <span>{session.players.length} joined</span>
        </header>
        <section className="lobby-card">
          <p className="quiz-kicker">Waiting room</p>
          <h1>Get ready!</h1>
          {host && (
            <div className="mode-list">
              {["Classic", "Quick Fire"].map((mode) => (
                <button
                  key={mode}
                  type="button"
                  className={session.enabledModes.includes(mode) ? "mode-toggle enabled" : "mode-toggle"}
                  onClick={() => action({ action: "toggle-mode", mode })}
                >
                  <span>{mode}</span>
                  <strong>{session.enabledModes.includes(mode) ? "Enabled" : "Disabled"}</strong>
                </button>
              ))}
            </div>
          )}
          <div className="lobby-players">
            {session.players.map((item) => (
              <div key={item.id}>
                <span>{item.avatar}</span>
                <strong>{item.username}</strong>
              </div>
            ))}
          </div>
          {host && (
            <button className="primary-button" type="button" onClick={() => action({ action: "start" })}>
              Start quiz
            </button>
          )}
          {!host && <p className="waiting-copy">Waiting for Jack to start the quiz...</p>}
          {error && <p className="form-error">{error}</p>}
        </section>
      </main>
    );
  }

  if (session.status === "finished") {
    return (
      <main className="quiz-page">
        <header className="quiz-header">
          <Link className="back-link" href="/games">Back to games</Link>
          <strong>Christmas Quiz</strong>
          <span>Final results</span>
        </header>
        <section className="quiz-card">
          <div className="quiz-result">
            <span className="result-label">Quiz complete</span>
            <h1>Final leaderboard</h1>
            <div className="final-ranks">
              {session.players.map((item, index) => (
                <div key={item.id}>
                  <strong>{index + 1}</strong><span>{item.avatar}</span><b>{item.username}</b><em>{item.score} pts</em>
                </div>
              ))}
            </div>
            {host && <button className="primary-button" type="button" onClick={() => action({ action: "join" })}>Play again</button>}
            <Link className="secondary-button quiz-back" href="/games">Back to games</Link>
          </div>
        </section>
      </main>
    );
  }

  if (session.status === "question") {
    const waiting = selected !== null;
    return (
      <main className="quiz-page">
        <header className="quiz-header">
          <Link className="back-link" href="/games">Back to games</Link>
          <strong>Christmas Quiz</strong>
          <span>{session.questionIndex + 1} / {session.questionCount}</span>
        </header>
        {waiting ? (
          <section className="waiting-screen">
            <span className="waiting-mark" aria-hidden="true" />
            <h1>Answer submitted</h1>
            <p>Waiting for all players...</p>
            <strong>{session.responses} / {session.responsesNeeded}</strong>
            {host && <button className="secondary-button" type="button" onClick={() => action({ action: "skip" })}>Skip to results</button>}
          </section>
        ) : (
          <section className="quiz-card">
            {seconds !== null && <div className="quick-timer">Quick Fire <strong>{seconds}s</strong></div>}
            <p className="quiz-kicker">Question {session.questionIndex + 1}</p>
            <h1>{session.question?.question}</h1>
            <div className="answer-list">
              {session.question?.answers.map((answerText, answerIndex) => (
                <button key={answerText} type="button" className="answer" onClick={() => answer(answerIndex)}>
                  <span>{String.fromCharCode(65 + answerIndex)}</span>{answerText}
                </button>
              ))}
            </div>
            {host && <button className="secondary-button" type="button" onClick={() => action({ action: "skip" })}>Skip to stats</button>}
          </section>
        )}
      </main>
    );
  }

  return (
    <main className="quiz-page">
      <header className="quiz-header">
        <Link className="back-link" href="/games">Back to games</Link>
        <strong>Christmas Quiz</strong>
        <span>Overview</span>
      </header>
      <section className="quiz-card overview-card">
        <p className="quiz-kicker">Question {session.questionIndex + 1} overview</p>
        <h1>{session.question?.question}</h1>
        <div className="answer-overview">
          {session.question?.answers.map((answerText, answerIndex) => (
            <div key={answerText} className={answerIndex === session.question?.correct ? "overview-answer correct-answer" : "overview-answer"}>
              <span>{String.fromCharCode(65 + answerIndex)}</span>
              <strong>{answerText}</strong>
              <em>{session.question?.answerCounts?.[answerIndex] || 0}</em>
            </div>
          ))}
        </div>
        {host && (
          <button className="primary-button" type="button" onClick={() => action({ action: "advance" })}>
            {session.questionIndex === session.questionCount - 1 ? "Show final results" : "Next question"}
          </button>
        )}
        {!host && <p className="waiting-copy">Waiting for Jack to continue...</p>}
      </section>
    </main>
  );
}
