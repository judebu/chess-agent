"use client";

import { ArrowUpRight, Github } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function Navigation() {
  const page = usePathname();
  const github = process.env.NEXT_PUBLIC_GITHUB_URL || "https://github.com/judebu/chess-agent";
  return <header className="site-header">
    <div className="nav-shell">
      <a className="skip-link" href="#main">Skip to content</a>
      <Link className="brand" href="/" aria-label="Chess AI home">
        <svg viewBox="0 0 36 36" width="32" height="32" aria-hidden="true">
          <rect width="36" height="36" fill="var(--text)" />
          <path d="M11 27h15v-3c0-4-2-8-5.5-11.7L19 8.5l-2.5 3-3 1.5L9 20l3.4 1.7 4.5-3.3c-.4 3.2-2.2 5.5-5.9 6.5V27Z"
            fill="var(--surface)" stroke="var(--surface)" strokeWidth="1.3" strokeLinejoin="round" />
          <circle cx="15.5" cy="15.2" r="1" fill="var(--text)" />
        </svg>
        <span>Chess AI</span>
      </Link>
      <nav aria-label="Main navigation">
        <Link href="/" aria-current={page === "/" ? "page" : undefined}>Play</Link>
        <Link href="/how-it-works" aria-current={page === "/how-it-works" ? "page" : undefined}>How it works</Link>
      </nav>
      <a className="github-link" href={github} target="_blank" rel="noreferrer" aria-label="GitHub repository (opens in a new tab)">
        <Github size={17} /><span>GitHub</span><ArrowUpRight size={13} className="external-arrow" />
      </a>
    </div>
  </header>;
}
