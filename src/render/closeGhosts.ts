import type { SunIndex } from '../systems/pairStars'
import { WD_BASE_PX } from './closeRemnant'
import type { SelfGhost, SelfScene } from './closeSelfTypes'
import { drawSun } from './closeSun'
import { bodyRadiusPx, type CloseFrame } from './closeup'
import type { Framebuffer } from './framebuffer'
import type { SelfKind } from './selfKind'
import type { Stray } from './strays'

/* The stars of a pair that has ended, in the close-up of what is left (LB-137): each goes on with the surface it had. */

/* The surface the body itself is drawn with: a ghost keeps its own, so the body takes the other. */
export function ownRig(ghosts: SelfScene['ghosts']): SunIndex {
  return ghosts?.[0]?.rig === 0 ? 1 : 0
}

/* There are two surfaces: a star or dwarf needs one of them, a hole or neutron star none. */
export function ghostSuns({ dx, dy, ghosts }: Stray, { viewCx, viewCy, zoom }: CloseFrame, kind: SelfKind): SelfGhost[] {
  const taken = new Set<SunIndex>(kind === 'star' || kind === 'whiteDwarf' ? [ghosts[0].sun === 0 ? 1 : 0] : [])
  const out: SelfGhost[] = []
  for (const g of ghosts) {
    if (taken.has(g.sun)) {
      continue
    }
    taken.add(g.sun)
    const base = g.dwarf ? WD_BASE_PX : g.disc
    out.push({ id: g.id, mass: g.mass, age: g.age, giant: g.giant, dwarf: g.dwarf, omega: 0, rig: g.sun, x: viewCx + (g.dx - dx) * zoom, y: viewCy + (g.dy - dy) * zoom, r: bodyRadiusPx(base, zoom), base })
  }
  return out
}

export function drawSelfGhosts(fb: Framebuffer, s: SelfScene): void {
  for (const g of s.ghosts ?? []) {
    if (g.x + g.r > 0 && g.y + g.r > 0 && g.x - g.r < fb.width && g.y - g.r < fb.height) {
      drawSun(fb, s.rigs.suns[g.rig], g, s.rigs.phaseOf(g.rig) + s.viewLon, s.realTime, 1)
    }
  }
}
