import { haloRowsOf } from '../../galaxies/haloRows'
import { EFFECT_CAP } from '../../render/effectsSpawn'
import { C } from '../../render/palette'
import type { SceneRenderer, SceneState } from '../../render/scene'
import { reducedMotion } from '../../ui/motion'
import { say } from '../../ui/messages'
import type { Milestones } from '../../ui/milestones'
import type { ToastSink } from '../../ui/toastPolicy'
import type { SimClient } from '../../worker/client'
import type { GalaxyWatch } from '../galaxies'
import type { Opening } from '../opening'
import type { SelectionControl } from '../selectionControl'
import type { TickContext } from '../tickContext'

const PING_S = 2.4
const PING_HEADROOM = 6

export interface GalaxyPhaseDeps {
  client: SimClient
  scene: Pick<SceneRenderer, 'effects'>
  toasts: ToastSink
  opening: Opening
  galaxyWatch: GalaxyWatch
  milestones: Milestones
  selector: SelectionControl
}

export class GalaxyPhase {
  private readonly d: GalaxyPhaseDeps

  constructor(deps: GalaxyPhaseDeps) {
    this.d = deps
  }

  watch(c: TickContext): void {
    const { client, toasts, opening, galaxyWatch, milestones, selector } = this.d
    const { at } = c
    const frame = client.latest
    const epoch: SceneState['epoch'] = frame ? frame.epoch : 'singularity'
    if (frame !== null) {
      opening.onFrame(frame, at, c.realTime)
    }
    const haloRows = frame ? haloRowsOf(frame.halos) : []
    if (frame) {
      galaxyWatch.onFrame(frame, at, haloRows)
    }
    if (galaxyWatch.established) {
      milestones.notify('galaxy', at)
    }
    this.ping(c.realTime)
    const tracking = galaxyWatch.track(frame, at)
    if (tracking.lost?.kind === 'rewound') {
      selector.clear('galaxy-rewound')
    } else if (tracking.lost?.kind === 'dissolved') {
      toasts.push([say('galaxyDispersed', tracking.lost.name)])
      selector.clear('galaxy-dissolved')
    }
    const trackedGalaxy = tracking.tracked
    const galaxyNow = galaxyWatch.readout()
    c.frame = frame
    c.epoch = epoch
    c.haloRows = haloRows
    c.trackedGalaxy = trackedGalaxy
    c.galaxyNow = galaxyNow
  }

  private ping(realTime: number): void {
    const { scene, galaxyWatch } = this.d
    for (const spot of galaxyWatch.takePings()) {
      if (!reducedMotion() && scene.effects.list.length < EFFECT_CAP - PING_HEADROOM) {
        scene.effects.add({ kind: 'shockwave', x: spot.x, y: spot.y, born: realTime, duration: PING_S, maxRadius: spot.radius, color: C.steel })
      }
    }
  }
}
