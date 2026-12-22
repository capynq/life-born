const MAX_DRAWS = 2000
const STEADY = 5

/* Draws until the engine runs the drawing compiled: after other tests have fed the same loop other kinds of world, it can take it some hundred draws to compile it again. Stops at `limitMs` a draw, five times in a row, or after MAX_DRAWS. */
export function warmDraw(draw: () => void, limitMs: number): void {
  let steady = 0
  for (let i = 0; i < MAX_DRAWS && steady < STEADY; i++) {
    const t0 = performance.now()
    draw()
    steady = performance.now() - t0 < limitMs ? steady + 1 : 0
  }
}
