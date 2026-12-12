import type { CloseGlobe } from '../render/closeGlobe'
import type { WorldMap } from '../render/worldMap'
import { siteOf } from '../render/worldSite'
import { FACE_EASE_MS, FACE_GIVE_UP_MS, FACE_NEAR } from './citySurface.constants'
import { turnDrift } from './citySurfaceRules'

/* The strip's war mark asks the close-up to turn the watched world's globe so a region faces the viewer (LB-133). Each asked turn runs once, eased over a few frames through the close-up's one turn lever, and only while no city is shown (the surface level holds the turn then). The longitude that faces the viewer is the one projectGlobeCell puts at the disc's middle. */
export interface FaceAsk {
  region: number
  seq: number
}

export class GlobeFace {
  private done = 0
  private goal: { region: number; at: number } | null = null

  /* Each tick with the watched world's globe in the close-up; returns the turn to add (radians), 0 for none. */
  step(ask: FaceAsk | null, map: WorldMap, globe: CloseGlobe, wall: number, dt: number): number {
    if (ask !== null && ask.seq !== this.done) {
      this.done = ask.seq
      this.goal = { region: ask.region, at: wall }
    }
    const goal = this.goal
    if (goal === null) {
      return 0
    }
    const cell = siteOf(map.land, goal.region)
    if (cell < 0 || wall - goal.at > FACE_GIVE_UP_MS) {
      this.goal = null
      return 0
    }
    const cols = map.land.cols
    const want = ((cell % cols) + 0.5) / cols - 0.75
    const off = turnDrift(want, globe.shownTurns)
    if (Math.abs(off) < FACE_NEAR) {
      this.goal = null
      return 0
    }
    return off * Math.min(1, dt / FACE_EASE_MS) * Math.PI * 2
  }

  cancel(): void {
    this.goal = null
  }
}
