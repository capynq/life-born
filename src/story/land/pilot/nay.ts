import { NAY, TURNED } from './pilot.constants'

const MIRRORED = TURNED.map((row) => [...row].reverse().join(''))

/* While he shakes his head it looks to one side, ahead, and to the other; `left` is how long he still does, in seconds. */
export function shaken(body: readonly string[], left: number): readonly string[] {
  const turn = Math.round(2 * Math.sin((left / NAY.s) * NAY.turns * Math.PI))
  return turn === 0 || left === 0 ? body : [...(turn < 0 ? MIRRORED : TURNED), ...body.slice(TURNED.length)]
}
