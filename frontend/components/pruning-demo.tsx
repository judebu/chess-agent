"use client";

import { ArrowRight, RotateCcw } from "lucide-react";
import { useState } from "react";

const steps = [
  "White chooses the higher score. Black chooses the lower score on each branch.",
  "The left branch returns min(5, 8) = 5. The root can already guarantee 5, so α becomes 5.",
  "The first leaf on the right is 3. Black can hold this branch to at most 3, so β becomes 3.",
  "Since β ≤ α, the remaining leaf cannot affect White’s choice. The engine prunes it and chooses the left branch.",
];

export function PruningDemo() {
  const [step, setStep] = useState(0);
  return <div className="tree-demo">
    <div className="tree-caption"><span>Example game tree</span><span className="meta">Step {step + 1} / {steps.length}</span></div>
    <div className="tree-plot" aria-hidden="true">
      <svg className="tree-links" viewBox="0 0 400 160" preserveAspectRatio="none">
        <path d="M200 24 L100 82 M200 24 L300 82 M100 82 L50 142 M100 82 L150 142 M300 82 L250 142" />
        <path className={step === 3 ? "pruned-edge" : ""} d="M300 82 L350 142" />
      </svg>
      <div className={`tree-node root-node ${step >= 1 ? "passed-node" : ""}`}>{step >= 1 ? "MAX · 5" : "MAX"}</div>
      <div className={`tree-node left-node ${step >= 1 ? "passed-node" : ""}`}>{step >= 1 ? "MIN · 5" : "MIN"}</div>
      <div className={`tree-node right-node ${step >= 2 ? "bounded-node" : ""}`}>{step >= 2 ? "MIN · ≤3" : "MIN"}</div>
      <div className={`tree-node leaf leaf-one ${step >= 1 ? "passed-node" : ""}`}>5</div>
      <div className={`tree-node leaf leaf-two ${step >= 1 ? "passed-node" : ""}`}>8</div>
      <div className={`tree-node leaf leaf-three ${step >= 2 ? "bounded-node" : ""}`}>3</div>
      <div className={`tree-node leaf leaf-four ${step === 3 ? "pruned-node" : ""}`}>{step === 3 ? "×" : "?"}</div>
    </div>
    <p aria-live="polite">{steps[step]}</p>
    <div className="tree-controls">
      <button type="button" className="secondary-button" onClick={() => setStep(0)} disabled={step === 0}><RotateCcw size={14} /> Reset</button>
      <button type="button" className="primary-button" disabled={step === 3} onClick={() => setStep(step + 1)}>Next step <ArrowRight size={14} /></button>
    </div>
  </div>;
}
