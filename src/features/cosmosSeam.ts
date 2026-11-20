import { COSMOS } from '../config'
import type { Region } from '../engine/region'
import type { System } from '../engine/systems'
import { haloRecords } from './halos/model'
import { cosmosState, since, wrapInto } from './cosmosBox'

/* Each seam line runs through the emptiest strip of projected mass (halo masses included at their anchors), so group finders and other galaxy-scale rules, which average raw positions, see whole galaxies. Moving the window only relabels positions by whole periods. */
function seamAxis(region: Region, a: number, centre: number, axis: 'x' | 'y'): number {
  const { bodies } = region
  const bins = COSMOS.seamBins
  const size = COSMOS.size
  const hist = new Float64Array(bins)
  const low = centre - 0.5 * size
  const coord = axis === 'x' ? bodies.x : bodies.y
  const add = (v: number, m: number): void => {
    const q = wrapInto(v / a, centre, size)
    const k = Math.min(bins - 1, Math.max(0, Math.floor(((q - low) / size) * bins)))
    hist[k] += m
  }
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.mass[i] > 0) {
      add(coord[i], bodies.mass[i])
    }
  }
  for (const rec of haloRecords(region)) {
    const index = bodies.indexOf(rec.anchorId)
    if (index >= 0 && rec.M > 0) {
      add(coord[index], rec.M)
    }
  }
  let best = 0
  let bestMass = Infinity
  for (let k = 0; k < bins; k++) {
    const m = hist[(k + bins - 1) % bins] + 2 * hist[k] + hist[(k + 1) % bins]
    if (m < bestMass) {
      bestMass = m
      best = k
    }
  }
  const seam = low + ((best + 0.5) / bins) * size
  return wrapInto(seam + 0.5 * size, 0, size)
}

export const seamSystem: System = {
  id: 'cosmos.seam',
  phase: 'post',
  order: 50,
  update(region: Region): void {
    const st = cosmosState(region)
    const t = region.epochTime()
    if (region.bodies.count === 0 || since(t, st.lastSeam) < COSMOS.seamSeconds) {
      return
    }
    st.lastSeam = t
    const a = region.cosmic === null ? 1 : region.cosmic.scale(t)
    const nx = seamAxis(region, a, st.cx, 'x')
    const ny = seamAxis(region, a, st.cy, 'y')
    if (nx !== st.cx || ny !== st.cy) {
      st.seamMoves++
    }
    st.cx = nx
    st.cy = ny
  },
}
