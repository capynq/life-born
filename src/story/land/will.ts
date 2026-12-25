import type { Input } from '../flight/input'

/* What the player wants in this step, whatever it was said with. */
export interface Will {
  /* The way the keys push, right and toward the viewer, a unit long; 0 without keys. */
  x: number
  y: number
  keys: boolean
  /* Where the picture was clicked, if it was. */
  click: { x: number; y: number } | null
  held: boolean
  rise: boolean
  act: boolean
  /* The key that acts is still down. */
  rest: boolean
}

/* Down now, or tapped so briefly since the last frame that it is up again. */
function pushed(i: Input, key: string, arrow: string): number {
  const tapped = [i.took(key), i.took(arrow)].includes(true)
  return tapped ? 1 : i.down(key, arrow)
}

export function readWill(i: Input): Will {
  const x = pushed(i, 'KeyD', 'ArrowRight') - pushed(i, 'KeyA', 'ArrowLeft')
  const y = pushed(i, 'KeyS', 'ArrowDown') - pushed(i, 'KeyW', 'ArrowUp')
  const n = Math.hypot(x, y) || 1
  return { x: x / n, y: y / n, keys: x !== 0 || y !== 0, click: i.click() ? { x: i.mx, y: i.my } : null, held: i.held, rise: i.down('ShiftLeft', 'ShiftRight') === 1, act: i.took('Space'), rest: i.down('Space') === 1 }
}
