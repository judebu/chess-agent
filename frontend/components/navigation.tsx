"use client";

import { motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, Github, Menu, Moon, Sun, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useTheme } from "./providers";

const navItems = [
  { href: "/", label: "Play" },
  { href: "/how-it-works", label: "How it works" },
];

export function Navigation() {
  const page = usePathname();
  const { theme, toggleTheme } = useTheme();
  const reduceMotion = useReducedMotion();
  const [menuPath, setMenuPath] = useState<string | null>(null);
  const menuOpen = menuPath === page;
  const setMenuOpen = (open: boolean) => setMenuPath(open ? page : null);
  const github = process.env.NEXT_PUBLIC_GITHUB_URL || "https://github.com/judebu/chess-agent";

  return (
    <header className="site-header">
      <div className="nav-shell">
        <a className="skip-link" href="#main">Skip to content</a>
        <Link className="brand" href="/" aria-label="Botfish home">
          <Image src="/icon.svg" alt="" width={24} height={24} unoptimized />
          <span>Botfish</span>
        </Link>

        <nav className="nav-links" aria-label="Main navigation">
          {navItems.map((item) => {
            const active = page === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={active ? "is-active" : undefined}
                aria-current={active ? "page" : undefined}
              >
                <span>{item.label}</span>
                {active && (
                  <motion.span
                    layoutId="nav-active-rule"
                    className="nav-active-rule"
                    aria-hidden="true"
                    transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 460, damping: 36 }}
                  />
                )}
              </Link>
            );
          })}
        </nav>

        <div className="nav-actions">
          <button
            type="button"
            className="nav-icon-btn"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            title={theme === "dark" ? "Light theme" : "Dark theme"}
          >
            {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
          </button>

          <a
            className="github-link"
            href={github}
            target="_blank"
            rel="noreferrer"
            aria-label="GitHub repository (opens in a new tab)"
          >
            <Github size={16} />
            <span>GitHub</span>
            <ArrowUpRight size={12} className="external-arrow" />
          </a>

          <button
            type="button"
            className="nav-menu-toggle"
            aria-expanded={menuOpen}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="mobile-nav-drawer" role="region" aria-label="Mobile navigation">
          {navItems.map((item) => {
            const active = page === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={active ? "is-active" : undefined}
                aria-current={active ? "page" : undefined}
                onClick={() => setMenuOpen(false)}
              >
                {item.label}
              </Link>
            );
          })}
          <a href={github} target="_blank" rel="noreferrer" onClick={() => setMenuOpen(false)}>
            <span>GitHub repository</span>
            <ArrowUpRight size={13} />
          </a>
        </div>
      )}
    </header>
  );
}
