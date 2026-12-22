import { drawSystem, drawSystemBack, systemStarRadiusPx } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/planetSystem'
import { planetRadiusPx, planetAnchorInto, moonBoundPx, moonVisible, moonOrbitsBlendPx, moonAnchorInto, moonDrawPx } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/planetGeometry'
import { bodyRadiusPx } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/closeup'
import { drawnOrbitRadius, planetStateFor, starLight, WORLD_PER_X, type PlanetSpec, type SystemSpec } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/systems'
import type { Framebuffer } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/framebuffer'
import { C } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/palette'
import { bake2, level } from './bake2'
import { thumbOf, drawTiny, type Thumb } from './tiny'
const cache = new Map<string, Thumb>()
export function thumbFor(p: PlanetSpec, cls: string, id: number): Thumb { const k = p.name + cls; let t = cache.get(k); if (!t) { t = thumbOf(level(bake2({ cls: cls as never, seed: id * 31 + p.index, R: 56, spec: p, tempK: planetTemp(p), name: p.name } as never), 20)); cache.set(k, t) } return t }
const planetTemp = (p: PlanetSpec): number | undefined => (p as never as { tempK?: number }).tempK
export function drawSystem2(fb: Framebuffer, cx: number, cy: number, z: number, spec: SystemSpec, m: number, t: number, id: number, grow = 1): void {
  const light = starLight(m as never)
  drawSystem(fb, cx, cy, z, { ...spec, planets: [] } as never, m, t, { emissive: true })
  void drawSystemBack; void systemStarRadiusPx
  const a = { x: 0, y: 0 }, q = { x: 0, y: 0 }
  for (const p of spec.planets) orbit(fb, cx, cy, z, p, t)
  spec.planets.forEach((p, i) => { const cls = planetStateFor(p, light).cls; planetAnchorInto(a, cx, cy, z, p, t); const base = planetRadiusPx(p.radiusEarth), r = bodyRadiusPx(base, z) * grow
    const bound = p.moons.length ? moonBoundPx(spec, i, z) : 0, th = thumbFor(p, cls, id)
    const orbs = p.moons.length ? moonOrbitsBlendPx(r, p, bound, z, [] as never) : []
    const moons = p.moons.map((mn, j) => { moonAnchorInto(q, a.x, a.y, orbs[j], mn, t); return { x: Math.round(q.x), y: Math.round(q.y), ok: moonVisible(orbs[j]) } })
    drawTiny(fb, a.x, a.y, r, th, cx - a.x, cy - a.y, (t * 0.03 + i * 0.37) % 1)
    /* moons: at most the four largest are drawn at this distance, half dimmed on the side away from the star */
    p.moons.map((mn, j) => ({ j, s: mn.radiusEarth })).sort((A, B) => B.s - A.s).slice(0, 4).forEach(({ j }, n) => { const o = moons[j]; if (!o.ok) return; const icy = p.x > light.frostX; fb.set(o.x, o.y, n === 0 ? (icy ? C.glacier : C.rock) : icy ? C.steel : C.darkRock) })
    void moonDrawPx })
}
/* The orbit as an even dotted line, with a brighter trail behind the planet that says which way it goes. */
function orbit(fb: Framebuffer, cx: number, cy: number, z: number, p: PlanetSpec, t: number): void {
  const now = { x: 0, y: 0 }, soon = { x: 0, y: 0 }; planetAnchorInto(now, cx, cy, z, p, t); planetAnchorInto(soon, cx, cy, z, p, t + 0.01)
  const dir = Math.sign((now.x - cx) * (soon.y - cy) - (now.y - cy) * (soon.x - cx)) || 1, a = p.x * WORLD_PER_X, b = a * Math.sqrt(1 - p.e * p.e), R = drawnOrbitRadius(a) * z, dots = Math.max(16, Math.round((6.2832 * R) / 4)), cw = Math.cos(p.omega), sw = Math.sin(p.omega), at = Math.atan2(now.y - cy, now.x - cx)
  for (let k = 0; k < dots; k++) { const E = (6.2832 * k) / dots, px = a * (Math.cos(E) - p.e), py = b * Math.sin(E), l = Math.hypot(px, py), s = (drawnOrbitRadius(l / WORLD_PER_X) / l) * z, X = (px * cw - py * sw) * s, Y = (px * sw + py * cw) * s
    let back = (at - Math.atan2(Y, X)) * dir; back -= Math.floor(back / 6.2832) * 6.2832; const trail = back < 0.9 ? 1 - back / 0.9 : 0
    fb.set(Math.round(cx + X), Math.round(cy + Y), trail > 0.6 ? C.steel : trail > 0 ? C.slate : C.deep) }
}
