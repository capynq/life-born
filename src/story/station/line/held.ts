import type { Swing } from '../../line/swing'
import type { Wrap } from '../../line/wrap'
import type { Ringed } from './aim'
import { LIFTS, LINE, VIEW } from './line.constants'
import type { Piece } from './scrap'
import type { Walker } from '../walk/walker'

/* What the line holds, and how it runs there. */
export interface Held {
  what: Ringed
  swing: Swing
  /* None where the thing itself comes along. */
  wrap: Wrap | null
  prey: Piece | null
  /* His boots keep him where he stands, and only the thing moves. */
  braced: boolean
  /* The rope is drawn in by itself until he takes the reel over. */
  own: boolean
  first: number
  /* The way round he pushes, for as long as the key is down. */
  sense: number
  side: number
  reel: number
  /* How hard it has pulled at him of late: a jolt alone does not lift him. */
  hard: number
}

/* The view goes along with him, a little toward what holds him; null while he is not so fast. */
export function viewOf(held: Held | null, { middle: { x, y }, body: { vx, vy, mode }, inside }: Walker): { x: number; y: number } | null {
  if (mode === 'stand' || (held === null && Math.hypot(vx, vy) < VIEW.fast) || inside) {
    return null
  }
  const to = held === null || held.prey !== null ? { x, y } : held.swing.far
  return { x: x + (to.x - x) * VIEW.held, y: y + (to.y - y) * VIEW.held }
}

/* His feet or his hands have hold of something, and he can lean against what he pulls. */
export const braces = (mode: Walker['body']['mode']): boolean => mode !== 'air' && mode !== 'lost'

/* A first pull toward each other, by their weight. */
export function tugs({ far, near }: Swing): void {
  const d = Math.hypot(near.x - far.x, near.y - far.y) || 1
  const [nx, ny] = [(near.x - far.x) / d, (near.y - far.y) / d]
  const [a, b] = [far, near].map(({ mass }) => (mass === Infinity ? 0 : 1 / mass))
  far.vx += (nx * LINE.tug * a) / (a + b)
  far.vy += (ny * LINE.tug * a) / (a + b)
  near.vx -= (nx * LINE.tug * b) / (a + b)
  near.vy -= (ny * LINE.tug * b) / (a + b)
}

/* A and D push whatever hangs on it round the other end; the way round is settled as the key goes down. */
export function pushes(dt: number, held: Held, side: number): void {
  const { swing, swing: { far, near } } = held
  if (side !== held.side) {
    const down = near.y - far.y
    const d = swing.apart || 1
    const level = -down / d
    const flip = held.prey === null ? 1 : -1
    const sways = held.prey === null ? level : -level
    held.sense = side === 0 ? 0 : Math.abs(sways) > 0.3 ? Math.sign(side * sways) : Math.abs(swing.round) > 12 ? Math.sign(swing.round) : side * flip * Math.sign(far.x - near.x || 1)
    held.side = side
  }
  if (held.sense === 0) {
    return
  }
  const d = swing.apart || 1
  const [tx, ty] = [(-(near.y - far.y) / d) * held.sense, ((near.x - far.x) / d) * held.sense]
  const goes = Math.max(0, 1 - Math.max(0, swing.round * held.sense) / LINE.most)
  const push = LINE.swing * goes * dt * (swing.round * held.sense < 0 ? LINE.brakes : 1)
  if (held.prey === null) {
    near.vx += tx * push
    near.vy += ty * push
    return
  }
  const heave = (push * (held.braced ? 1.6 * LIFTS.heaves : 1.6)) / Math.max(0.7, held.prey.mass)
  far.vx -= tx * heave
  far.vy -= ty * heave
  if (!held.braced) {
    near.vx += tx * push * 0.6
    near.vy += ty * push * 0.6
  }
}

/* What he swings from where he stands pulls at him: how fast it slides him along in one step, and how far he leans against it. */
export function drags(dt: number, { swing: { far, near, apart }, hard }: Held): { slides: number; leans: number } {
  const way = (far.x - near.x) / (apart || 1)
  return { slides: way * Math.max(0, hard - LIFTS.drags) * LIFTS.slides * dt, leans: -way * LIFTS.leans * Math.min(1, hard / LIFTS.at) }
}
