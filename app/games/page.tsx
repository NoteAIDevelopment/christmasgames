"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import BottomNav from "@/components/BottomNav";

type Player = { username: string; avatar: string; totalPoints: number; gamesPlayed: number };

const games = [
  { name: "Christmas Quiz", description: "Test your Christmas knowledge.", status: "Available", href: "/quiz", tone: "quiz" },
  { name: "Higher or Lower", description: "Compare Christmas stats on presents, trees, lights and films.", status: "Available", href: "/higher-lower", tone: "number" },
  { name: "Emoji Christmas", description: "Decode eight Christmas films from emoji clues.", status: "Available", href: "/emoji-christmas", tone: "emoji" },
  { name: "Guess The Family Member", description: "Identify six family members as clues appear every 10 seconds.", status: "Available", href: "/guess-person", tone: "person" },
  { name: "Christmas Picture Round", description: "Race to identify five Christmas pictures.", status: "Available", href: "/christmas-picture", tone: "picture" },
  { name: "Bingo", description: "Mark called numbers and race to complete a line or full house.", status: "Available", href: "/bingo", tone: "bingo" },
];

export default function GamesPage() {
  const router = useRouter();
  const [player, setPlayer] = useState<Player | null>(null);

  useEffect(() => {
    fetch("/api/me").then(async (response) => {
      if (response.status === 401) return router.replace("/");
      const data = await response.json();
      setPlayer(data.player);
    }).catch(() => router.replace("/"));
  }, [router]);

  if (!player) return <main className="loading-page">Loading...</main>;

  return (
    <main className="app-shell">
      <header className="app-header">
        <div className="brand compact"><span className="brand-tree" aria-hidden="true" /> Christmas Games</div>
        <div className="player-summary">
          <span className="header-avatar">{player.avatar}</span>
          <span className="header-name">{player.username}</span>
          <strong>{player.totalPoints} pts</strong>
        </div>
      </header>
      <section className="content">
        <div className="welcome">
          <p>Christmas games</p>
          <h1>Good to see you, {player.username}!</h1>
          <span>Ready for some Christmas competition?</span>
        </div>
        <div className="section-heading">
          <h2>Games</h2>
          <span>{games.filter((game) => game.status === "Available").length} available</span>
        </div>
        <div className="games-grid">
          {games.map((game) => (
            <article className={`game-card ${game.tone}`} key={game.name}>
              <div className="game-accent" aria-hidden="true" />
              <div>
                <span className="status">{game.status}</span>
                <h3>{game.name}</h3>
                <p>{game.description}</p>
              </div>
              {game.href ? (
                <Link className="game-button" href={game.href}>Play game</Link>
              ) : (
                <button className="game-button disabled" disabled>Coming soon</button>
              )}
            </article>
          ))}
        </div>
      </section>
      <BottomNav />
    </main>
  );
}
