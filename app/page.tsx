"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const avatars = ["🎅", "🎄", "⛄", "🦌", "🎁", "❄️", "🧑‍🎄", "🔔", "🍪", "🐧", "🧝", "⭐"];

export default function JoinPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [avatar, setAvatar] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch("/api/me").then((response) => response.json()).then((data) => {
      if (data.player) router.replace("/games");
    }).catch(() => {});
  }, [router]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");

    const normalizedUsername = username.trim().replace(/\s+/g, " ");
    if (normalizedUsername.length < 2) {
      setError("Username must be at least 2 characters.");
      return;
    }
    if (normalizedUsername.length > 20) {
      setError("Username must be 20 characters or fewer.");
      return;
    }
    if (!avatars.includes(avatar)) {
      setError("Please select a Christmas avatar.");
      return;
    }

    setUsername(normalizedUsername);
    setLoading(true);
    try {
      const response = await fetch("/api/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: normalizedUsername, avatar }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Could not join.");
        return;
      }
      router.push("/games");
      router.refresh();
    } catch {
      setError("Could not connect. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="join-page">
      <section className="join-panel" aria-labelledby="join-title">
        <div className="brand"><span className="brand-tree" aria-hidden="true" /> Christmas Games</div>
        <h1 id="join-title">Welcome to Christmas!</h1>
        <p className="join-copy">Your family&apos;s Christmas games start here.</p>
        <form onSubmit={submit}>
          <label htmlFor="username">Username</label>
          <input
            id="username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder="Enter your name"
            minLength={2}
            maxLength={20}
            autoComplete="nickname"
            required
          />
          <fieldset>
            <legend>Choose your avatar</legend>
            <div className="avatar-grid">
              {avatars.map((item) => (
                <button
                  key={item}
                  type="button"
                  className={avatar === item ? "avatar-option selected" : "avatar-option"}
                  aria-pressed={avatar === item}
                  aria-label={`Choose ${item} avatar`}
                  onClick={() => setAvatar(item)}
                >
                  {item}
                </button>
              ))}
            </div>
          </fieldset>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="primary-button" type="submit" disabled={loading}>
            {loading ? "Joining..." : "Let's Play"}
          </button>
        </form>
      </section>
    </main>
  );
}
