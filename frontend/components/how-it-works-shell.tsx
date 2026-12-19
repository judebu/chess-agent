"use client";

import { Blocks, Cpu, GitBranch, Layers3, Workflow } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

const TOC_ITEMS = [
  { id: "board-representation", label: "Board representation", num: "01", Icon: Layers3 },
  { id: "model", label: "Machine learning model", num: "02", Icon: Cpu },
  { id: "search", label: "Adversarial search", num: "03", Icon: GitBranch },
  { id: "training", label: "Training pipeline", num: "04", Icon: Workflow },
  { id: "architecture", label: "System architecture", num: "05", Icon: Blocks },
];

export function HowItWorksShell({ children }: { children: ReactNode }) {
  const [activeId, setActiveId] = useState(TOC_ITEMS[0].id);

  useEffect(() => {
    const sections = TOC_ITEMS.map((item) => document.getElementById(item.id)).filter(
      (el): el is HTMLElement => el !== null,
    );
    if (sections.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target.id) {
          setActiveId(visible[0].target.id);
        }
      },
      { rootMargin: "-15% 0px -65% 0px", threshold: 0.05 },
    );

    sections.forEach((sec) => observer.observe(sec));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="docs-layout">
      <nav className="docs-toc" aria-label="On this page">
        <div className="docs-toc-label">Contents</div>
        <ul>
          {TOC_ITEMS.map((item) => {
            const Icon = item.Icon;
            const active = activeId === item.id;
            return (
              <li key={item.id}>
                <a
                  href={`#${item.id}`}
                  className={active ? "is-active" : undefined}
                  aria-current={active ? "location" : undefined}
                >
                  <span className="toc-num">{item.num}</span>
                  <Icon size={14} aria-hidden="true" />
                  <span>{item.label}</span>
                </a>
              </li>
            );
          })}
        </ul>
      </nav>

      <article className="docs-article">{children}</article>
    </div>
  );
}
