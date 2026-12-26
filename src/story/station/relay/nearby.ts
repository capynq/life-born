import type { Light } from '../../map/stars/reach'
import { inkOf } from '../../map/suns'
import { GLASS } from './relay.constants'
import type { Nearby } from './relay'

/* The nearest lights about a star, drawn together so that the farthest of them stands at the rim. */
export function nearbyOf(lights: readonly Light[], lived: ReadonlySet<number>): Nearby[] {
  const near = lights.slice(0, GLASS.stars)
  const far = Math.max(1e-9, ...near.map((k) => Math.hypot(k.du, k.dv)))
  return near.map(({ id, du, dv, suns, kind }) => {
    /* What is close by would else all stand on one cell. */
    const d = Math.hypot(du, dv) / far
    const k = d === 0 ? 0 : Math.sqrt(d) / d / far
    return { x: du * k, y: dv * k, ink: inkOf({ kind, suns }), lived: lived.has(id) }
  })
}
