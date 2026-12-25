import { SKY } from '../../play/play.constants'
import { DRAW, FIRST, WHOLE } from '../map.constants'
import type { Light } from './reach'

/* The view one draws back to first. */
export interface First {
  /* How large the box stands when her system has just closed to a point, and there. */
  near: number
  box: number
  /* The cell her star stands on: not the middle when her neighbours all lie to one side. */
  x: number
  y: number
}

/* So near that her closest neighbours just fill the picture, clear of its edge and of the dashboard. Before that one stands as close as sets her nearest one off from her. */
export function firstOf(lights: readonly Light[], w: number, h: number): First {
  const round = lights.slice(0, FIRST.stars)
  const span = (at: (l: Light) => number): { from: number; to: number } => ({ from: Math.min(0, ...round.map(at)), to: Math.max(0, ...round.map(at)) })
  const across = span((l) => l.du)
  const down = span((l) => l.dv)
  const wide = w - 2 * FIRST.edge
  const high = h - FIRST.edge - FIRST.dash
  const fits = Math.min(wide / Math.max(1e-9, across.to - across.from), high / Math.max(1e-9, down.to - down.from))
  const box = Math.max(w * WHOLE, Math.min(FIRST.most, fits))
  const next = round.length === 0 ? 1 : Math.hypot(round[0].du, round[0].dv)
  return {
    near: Math.max(box, SKY.box, Math.min(FIRST.most, FIRST.apart / Math.max(1e-9, next))), box,
    x: Math.round(FIRST.edge + wide / 2 - ((across.from + across.to) / 2) * box), y: Math.round(FIRST.edge + high / 2 - ((down.from + down.to) / 2) * box),
  }
}

/* How far the wheel is drawn for that view: `Draw.wide` and `Bend.look` the other way round. */
export function drawnTo({ near, box }: Pick<First, 'near' | 'box'>, w: number): number {
  const wide = Math.log(box / near) / Math.log((w * WHOLE) / near)
  const part = 0.5 - Math.sin(Math.asin(1 - 2 * Math.min(1, Math.max(0, wide))) / 3)
  return DRAW.stars + (1 - DRAW.stars) * part
}
