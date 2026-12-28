import { NAY, TURNED } from './pilot.constants'

const MIRRORED = TURNED.map((row) => [...row].reverse().join(''))

/* Where his head is while he shakes it: 0 ahead, 1 to one side and below 0 to the other; `left` is how long he still does, in seconds. */
export const turnOf = (left: number): number => (left === 0 ? 0 : Math.round(2 * Math.sin((left / NAY.s) * NAY.turns * Math.PI)))

export function shaken(body: readonly string[], left: number): readonly string[] {
  const turn = turnOf(left)
  return turn === 0 ? body : [...(turn < 0 ? MIRRORED : TURNED), ...body.slice(TURNED.length)]
}
