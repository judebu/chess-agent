import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { GameBoard } from "@/components/game-board";
import { replay } from "@/lib/chess";

it("opens a promotion dialog and sends the selected underpromotion in UCI", () => {
  const onMove = vi.fn(() => true);
  const { container } = render(<GameBoard onMove={onMove} orientation="white" canPlay
    board={replay([], "7k/P7/8/8/8/8/8/7K w - - 0 1")} />);
  fireEvent.click(container.querySelector("[data-square='a7']")!);
  fireEvent.click(container.querySelector("[data-square='a8']")!);
  expect(onMove).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Promote to knight" }));
  expect(onMove).toHaveBeenCalledWith("a7a8n");
});

it("supports selecting a move from the keyboard and rejects invalid squares", () => {
  const onMove = vi.fn(() => true);
  render(<GameBoard onMove={onMove} orientation="white" canPlay board={replay([])} />);
  fireEvent.click(screen.getByRole("button", { name: "e2, White pawn" }));
  fireEvent.click(screen.getByRole("button", { name: "e5, empty" }));
  expect(onMove).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "e2, White pawn" }));
  fireEvent.click(screen.getByRole("button", { name: "e4, empty, legal destination" }));
  expect(onMove).toHaveBeenCalledWith("e2e4");
});
