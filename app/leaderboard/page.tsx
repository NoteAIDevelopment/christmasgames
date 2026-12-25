"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import BottomNav from "@/components/BottomNav";

type Row = { id: string; username: string; avatar: string; totalPoints: number; gamesPlayed: number };

export default function LeaderboardPage() {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([fetch("/api/me"), fetch("/api/leaderboard")]).then(async ([meResponse, boardResponse]) => {
      if (meResponse.status === 401) return router.replace("/");
      const board = await boardResponse.json();
      if (!boardResponse.ok) setError(board.error || "Could not load leaderboard.");
      else setRows(board.players);
    }).catch(() => setError("Could not load leaderboard."));
  }, [router]);

  return (
    <main className="app-shell">
      <header className="app-header">
        <div className="brand compact"><span className="brand-tree" aria-hidden="true" /> Christmas Games</div>
      </header>
      <section className="content">
        <div className="page-title"><p>Family standings</p><h1>Leaderboard</h1></div>
        {error && <p className="form-error">{error}</p>}
        <div className="leaderboard">
          {rows.map((row, index) => (
            <article className={`rank-row rank-${index + 1}`} key={row.id}>
              <strong className="rank-number">{index + 1}</strong>
              <span className="rank-avatar">{row.avatar}</span>
              <div className="rank-name"><strong>{row.username}</strong><span>{row.gamesPlayed} games played</span></div>
              <strong className="rank-points">{row.totalPoints}<span> pts</span></strong>
            </article>
          ))}
          {!error && rows.length === 0 && <p className="empty-state">No players yet.</p>}
        </div>
      </section>
      <BottomNav />
    </main>
  );
}
