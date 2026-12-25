import { FORE } from '../land/field'
import type { AirDot, Site } from '../town/stand'
import { N_UP } from '../light/normals'
import type { Picture } from '../light/picture'

/* Draws what hangs in the air into a finished picture, where nothing nearer the viewer stands before it. */
export function hangAir(site: Site, p: Picture): void {
  const { ox, oy } = site.f.frame
  const put = (d: AirDot): void => {
    const i = Math.round(d.x) + ox
    const row = Math.round(d.y * FORE) + oy
    const o = (row - Math.round(d.z)) * p.w + i
    if (i < 0 || i >= p.w || o < 0 || o >= p.mat.length || ((p.cell[o] / p.w) | 0) > row) {
      return
    }
    p.mat[o] = d.mat
    p.way[o] = N_UP
    p.high[o] = Math.round(d.z)
    p.crease[o] = 0
  }
  site.air.forEach((dots) => dots.forEach(put))
}
