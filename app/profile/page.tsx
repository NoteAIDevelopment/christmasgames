"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import BottomNav from "@/components/BottomNav";

const avatars = ["🎅", "🎄", "⛄", "🦌", "🎁", "❄️", "🧑‍🎄", "🔔", "🍪", "🐧", "🧝", "⭐"];
type Player = { username: string; avatar: string; totalPoints: number; gamesPlayed: number };

export default function ProfilePage() {
  const router = useRouter();
  const [player, setPlayer] = useState<Player | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  useEffect(() => {
    fetch("/api/me").then(async (response) => {
      if (response.status === 401) return router.replace("/");
      const data = await response.json();
      setPlayer(data.player);
    }).catch(() => router.replace("/"));
  }, [router]);

  async function changeAvatar(avatar: string) {
    setError("");
    setSaved("");
    const response = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ avatar }),
    });
    const data = await response.json();
    if (!response.ok) setError(data.error || "Could not update avatar.");
    else {
      setPlayer(data.player);
      setSaved("Avatar updated.");
    }
  }

  async function leave() {
    await fetch("/api/logout", { method: "POST" });
    router.replace("/");
  }

  if (!player) return <main className="loading-page">Loading...</main>;

  return (
    <main className="app-shell">
      <header className="app-header">
        <div className="brand compact"><span className="brand-tree" aria-hidden="true" /> Christmas Games</div>
      </header>
      <section className="content profile-content">
        <div className="page-title"><p>Player details</p><h1>Profile</h1></div>
        <section className="profile-card">
          <div className="profile-avatar">{player.avatar}</div>
          <div><span>Username</span><h2>{player.username}</h2></div>
        </section>
        <div className="stats-grid">
          <div><span>Points</span><strong>{player.totalPoints}</strong></div>
          <div><span>Games played</span><strong>{player.gamesPlayed}</strong></div>
        </div>
        <fieldset className="profile-avatars">
          <legend>Change avatar</legend>
          <div className="avatar-grid">
            {avatars.map((item) => (
              <button
                key={item}
                type="button"
                className={player.avatar === item ? "avatar-option selected" : "avatar-option"}
                aria-pressed={player.avatar === item}
                onClick={() => changeAvatar(item)}
              >
                {item}
              </button>
            ))}
          </div>
        </fieldset>
        {error && <p className="form-error" role="alert">{error}</p>}
        {saved && <p className="form-success" role="status">{saved}</p>}
        <button className="secondary-button" type="button" onClick={leave}>Leave player profile</button>
      </section>
      <BottomNav />
    </main>
  );
}
