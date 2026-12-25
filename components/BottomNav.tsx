"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function BottomNav() {
  const pathname = usePathname();
  const links = [
    { href: "/games", label: "Home" },
    { href: "/games", label: "Games" },
    { href: "/leaderboard", label: "Leaderboard" },
    { href: "/profile", label: "Profile" },
  ];
  return (
    <nav className="bottom-nav" aria-label="Main navigation">
      {links.map((link) => (
        <Link
          key={link.label}
          href={link.href}
          className={pathname === link.href ? "nav-link active" : "nav-link"}
        >
          <span className="nav-mark" aria-hidden="true" />
          <span>{link.label}</span>
        </Link>
      ))}
    </nav>
  );
}
