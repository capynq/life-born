import type { Camera } from '../camera'
import type { Framebuffer } from '../framebuffer'
import { drawMarks } from '../civMarks'
import type { BodyMarker } from '../sceneState'
import type { CivScene } from '../territoryScene'
import { shownAt } from './ease'
import { Focus } from './focus'
import { KEEP_PX, NEST_ZOOM } from './glass.constants'
import { Clashes, drawCapital, drawCrowns, drawNest, drawShips } from './glassMarks'
import { Ground, type GroundPose } from './ground'
import { HELD } from './held'
import { drawLanes } from './lanes'
import { Panes } from './panes'
import { drawShareRing } from './shareRing'
import type { StepBack } from './stepBack'

/* The civilisation map as stained glass (LB-133, design A). `under` lays the settled ground over the gas and under the stars, each spot in the dark colour of the people whose star is nearest, with one thin coast round it all, and the traffic over it; `keep` marks the held stars that keep their light while the rest of the art steps back (stepBack.ts); `over` puts the marks on top of the stars. */
export class CivGlass {
  readonly ground = new Ground()
  readonly panes = new Panes()
  readonly focus = new Focus()
  private readonly clashes = new Clashes()
  /* Lights drawn in the last scene. */
  lights = 0

  under(fb: Framebuffer, scene: CivScene, covered: Uint8Array | null = null): void {
    const { held, glass } = scene
    this.focus.update(glass.chosen, scene.at, glass.eased)
    if (glass.reach > 0 && held.n > 0) {
      const { x, y, zoom } = scene.pose
      const pose: GroundPose = { x: fb.width / 2 - x * zoom, y: fb.height / 2 - y * zoom, zoom, reach: glass.reach, beat: scene.stale, rest: glass.rest }
      this.ground.settle(fb, held, this.panes, pose)
      this.panes.paint({ view: scene.view, focus: this.focus, hovered: glass.hovered, zoom })
      this.ground.paint(fb, this.panes, pose, covered)
      for (let k = 0; k < held.n && scene.view && zoom >= NEST_ZOOM; k++) {
        if (held.plate[k] > 0 && held.grown[k] >= 1 && this.focus.lit(held.civ[k])) {
          drawNest(fb, held, k)
        }
      }
    }
    this.lights = drawLanes(fb, scene.lanes, glass.flow, this.focus)
  }

  /* `plated`: the plates just drawn, by host body id; an abandoned swarm is held by nobody and keeps its own colours too. */
  keep(back: StepBack, scene: CivScene, camera: Camera, plated: ReadonlyMap<number, BodyMarker>): void {
    const { held } = scene
    for (const [host, p] of plated) {
      if ((scene.swarms.get(host)?.civ ?? 0) < 0) {
        back.keepDisc(camera.worldToScreenX(p.x), camera.worldToScreenY(p.y), (p.px ?? 0) + KEEP_PX)
      }
    }
    for (let k = 0; k < held.n; k++) {
      if (this.focus.lit(held.civ[k]) && (held.plate[k] > 0 || (held.flags[k] & HELD.ended) === 0)) {
        back.keepDisc(held.x[k], held.y[k], held.core[k] + KEEP_PX)
      }
    }
  }

  over(fb: Framebuffer, scene: CivScene): void {
    const { held, glass } = scene
    const { zoom } = scene.pose
    drawShips(fb, scene.ships)
    this.clashes.draw(fb, held, zoom, glass.flow, this.focus)
    for (const ring of scene.shares) {
      drawShareRing(fb, ring, this.focus, glass.flow)
    }
    if (glass.crowns > 0) {
      for (let k = 0; k < held.n; k++) {
        if ((held.flags[k] & HELD.capital) !== 0 && shownAt(held.id[k], zoom) && this.focus.lit(held.civ[k])) {
          drawCapital(fb, held, k)
        }
      }
      drawCrowns(fb, held, glass.crowned, glass.crowns)
    }
    drawMarks(fb, scene)
  }

  draw(fb: Framebuffer, scene: CivScene): void {
    this.under(fb, scene)
    this.over(fb, scene)
  }
}
