"use client";

import { useState } from "react";
import { Dialog } from "./dialog";

const features = [
  ["Pawn material", "Pawn count difference × 100"],
  ["Knight material", "Knight count difference × 310"],
  ["Bishop material", "Bishop count difference × 335"],
  ["Rook material", "Rook count difference × 510"],
  ["Queen material", "Queen count difference × 950"],
  ["Piece placement", "Centralization, pawn advancement, development and early queen activity"],
  ["Pawn structure", "Passed pawn bonus with doubled and isolated pawn penalties"],
  ["Rook activity", "Open and semi-open files and rooks on the seventh rank"],
  ["King activity & safety", "Pawn shelter early, centralization and mating pressure late"],
  ["Bishop pair", "Bonus for a side with two or more bishops"],
  ["Tempo", "Small advantage for the side to move"],
];

export function ModelFeatures() {
  const [open, setOpen] = useState(false);

  return <>
    <button type="button" className="secondary-button features-button" aria-haspopup="dialog"
      onClick={() => setOpen(true)}>View Features</button>
    {open && <Dialog title="Model features" close={() => setOpen(false)}>
      <table className="docs-features">
        <thead><tr><th scope="col">Feature</th><th scope="col">What it measures</th></tr></thead>
        <tbody>
          {features.map(([name, description]) => <tr key={name}>
            <th scope="row">{name}</th>
            <td>{description}</td>
          </tr>)}
        </tbody>
      </table>
    </Dialog>}
  </>;
}
