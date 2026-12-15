"use client";

import { ArrowUpRight, Github } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function Navigation() {
  const page = usePathname();
  const github = process.env.NEXT_PUBLIC_GITHUB_URL || "https://github.com/judebu/chess-agent";
  return <header className="site-header">
    <div className="nav-shell">
      <a className="skip-link" href="#main">Skip to content</a>
      <Link className="brand" href="/" aria-label="Botfish home">
        <Image src="/icon.svg" alt="" width={26} height={26} unoptimized />
        <span>Botfish</span>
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
