import { expect, test } from "@playwright/test";
import { Chess } from "chess.js";
import { join } from "node:path";

test("plays three turns against the real Java backend and inspects the game", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("expected-score")).toHaveText("50.6%");
  await page.getByRole("button", { name: "New game" }).click();
  await page.getByRole("radio", { name: /Beginner/ }).check();
  await page.getByRole("button", { name: "Start game" }).click();
  const chess = new Chess();
  for (let turn = 0; turn < 3; turn++) {
    const move = turn === 0 ? chess.moves({ verbose: true }).find((choice) => choice.san === "e4")! :
      chess.moves({ verbose: true })[0];
    const source = page.locator(`[data-square="${move.from}"]`);
    const destination = page.locator(`[data-square="${move.to}"]`);
    const response = page.waitForResponse((reply) => reply.url().endsWith("/api/engine/move") && reply.ok());
    if (turn === 1) {
      const from = (await source.boundingBox())!;
      const to = (await destination.boundingBox())!;
      await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
      await page.mouse.down();
      await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 10 });
      await page.mouse.up();
    } else {
      await source.click();
      await destination.click();
    }
    chess.move(move);
    const engine = (await (await response).json()) as { move: string; nodesSearched: number };
    expect(engine.nodesSearched).toBeGreaterThan(0);
    const reply = chess.move({ from: engine.move.slice(0, 2), to: engine.move.slice(2, 4), promotion: engine.move[4] });
    await expect(page.getByRole("button", { name: `Move ${turn + 1}, Black: ${reply.san}` })).toBeVisible();
  }

  await page.getByRole("button", { name: "Starting position" }).click();
  await expect(page.getByText("Viewing the starting position")).toBeVisible();
  await expect(page.getByRole("button", { name: "e2, White pawn" })).toBeAttached();
  await page.getByRole("button", { name: "Next move" }).click();
  await expect(page.getByText("Viewing ply 1")).toBeVisible();
  await page.getByRole("button", { name: "Back to live" }).click();
  await expect(page.getByRole("button", { name: /^Move 3, Black:/ })).toHaveAttribute("aria-current", "step");

  await page.getByRole("tab", { name: "Analysis" }).click();
  await expect(page.getByRole("heading", { name: "Feature contributions" })).toBeVisible();
  await page.getByRole("button", { name: "Find best move" }).click();
  await expect(page.locator(".analysis-best")).toBeVisible();
  if (process.env.CHESS_SCREENSHOTS_DIR) {
    await page.screenshot({ path: join(process.env.CHESS_SCREENSHOTS_DIR, "play.png"), fullPage: true });
  }

  await page.getByRole("tab", { name: "Engine" }).click();
  await expect(page.getByText("Nodes searched")).toBeVisible();

  await page.getByRole("tab", { name: "Moves" }).click();
  await page.getByRole("button", { name: "Undo last turn" }).click();
  await expect(page.getByText("4 plies")).toBeVisible();

  await page.getByRole("button", { name: "Flip board" }).click();
  await expect(page.getByRole("group", { name: "Chessboard, black at the bottom" })).toBeVisible();

  await page.getByRole("button", { name: "More options" }).click();
  await page.getByRole("menuitem", { name: "Resign" }).click();
  await page.getByRole("button", { name: "Resign game", exact: true }).click();
  await expect(page.getByText("Botfish wins")).toBeVisible();
});

test("explains the engine with interactive demos and alpha-beta pruning", async ({ page }) => {
  await page.goto("/how-it-works");
  await expect(page.getByRole("heading", { name: "How Botfish works" })).toBeVisible();
  await expect(page.getByText("Figure 1.")).toBeVisible();
  await expect(page.getByText("Figure 2.")).toBeVisible();
  if (process.env.CHESS_SCREENSHOTS_DIR) {
    await page.screenshot({ path: join(process.env.CHESS_SCREENSHOTS_DIR, "how-it-works.png") });
  }
  const next = page.getByRole("button", { name: "Next step" });
  while (!(await next.isDisabled())) {
    await next.click();
  }
  await expect(page.getByText(/Optimal move selects branch A with minimax value 5/)).toBeVisible();
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(page.getByText("Step 1 /")).toBeVisible();
});
