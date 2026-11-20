import { ART_SCALE } from '../../config'
import { hidesFocusTip } from '../../render/closeup'
import { type ProbeSample, followStats } from '../../render/followProbe'
import { hostSystemId, systemOfStar } from '../../systems'
import type { FrameData } from '../../worker/protocol'
import type { LoopDeps } from '../loopDeps'
import type { LoopState } from '../loopState'
import type { TickContext } from '../tickContext'

const SINGULARITY_TIP = 'The Singularity · click to begin'

type HoverPhaseDeps = Pick<LoopDeps, 'params' | 'camera' | 'scene' | 'glide' | 'closeGlide' | 'selection' | 'card' | 'tooltip' | 'bangFx' | 'galaxyWatch' | 'bodyOfSelection' | 'starOfSelection' | 'inCloseLock' | 'glidingToward' | 'planetMarker' | 'hitAt' | 'hoverOf' | 'bodyMarker'>

export class HoverPhase {
  private readonly d: HoverPhaseDeps
  private readonly ls: LoopState

  constructor(deps: HoverPhaseDeps, ls: LoopState) {
    this.d = deps
    this.ls = ls
  }

  sample(c: TickContext, frame: FrameData): void {
    const { params, camera, scene, glide, selection, galaxyWatch, planetMarker } = this.d
    const ls = this.ls
    const { at, index, view, systemTime, renderAlpha, elapsedMs } = c
    if (ls.probe !== null && at >= ls.probe.from && index >= 0 && selection.following && !glide.active && systemOfStar(params.seed, hostSystemId(frame, index)).planets.length > 0) {
      const k = ls.planetSel !== null ? ls.planetSel.index : 0
      const pm = planetMarker(view, index, hostSystemId(frame, index), k, systemTime).marker
      const starX = camera.worldToScreenX(view.x[index])
      const starY = camera.worldToScreenY(view.y[index])
      const planetX = camera.worldToScreenX(pm.x)
      const planetY = camera.worldToScreenY(pm.y)
      const sample: ProbeSample = {
        starX,
        starY,
        planetX,
        planetY,
        targetX: ls.probe.mode === 'planet' ? planetX : starX,
        targetY: ls.probe.mode === 'planet' ? planetY : starY,
        camX: camera.x,
        camY: camera.y,
        alpha: renderAlpha,
        simTime: systemTime,
        dtMs: elapsedMs,
      }
      ls.probe.samples.push(sample)
      if (ls.probe.samples.length >= ls.probe.wanted) {
        ls.probe.resolve(followStats(ls.probe.samples))
        ls.probe = null
      }
    }

    if (ls.probe !== null && ls.probe.mode === 'galaxy' && at >= ls.probe.from && galaxyWatch.sel !== null && galaxyWatch.sel.following && !glide.active) {
      const anchor = scene.borders.anchorOf(galaxyWatch.sel.uid)
      if (anchor !== undefined) {
        const gx = camera.worldToScreenX(anchor.x)
        const gy = camera.worldToScreenY(anchor.y)
        ls.probe.samples.push({
          starX: gx,
          starY: gy,
          planetX: gx,
          planetY: gy,
          targetX: camera.viewW / 2,
          targetY: camera.viewH / 2,
          camX: camera.x,
          camY: camera.y,
          alpha: renderAlpha,
          simTime: systemTime,
          dtMs: elapsedMs,
        })
        if (ls.probe.samples.length >= ls.probe.wanted) {
          ls.probe.resolve(followStats(ls.probe.samples))
          ls.probe = null
        }
      }
    }
  }

  hover(c: TickContext, frame: FrameData): void {
    const { closeGlide, tooltip, bangFx, bodyOfSelection, starOfSelection, inCloseLock, glidingToward, planetMarker, hitAt, hoverOf, bodyMarker } = this.d
    const ls = this.ls
    const { at, realTime, view, systemTime, overSingularity } = c
    if (overSingularity) {
      this.showSingularityTip()
    } else if (ls.pointer && !bangFx.tooltipQuiet(at)) {
      const hit = hitAt(view, frame, ls.pointer.x, ls.pointer.y, at, systemTime)
      if (hit !== null && hit.kind !== 'body') {
        const hovered = planetMarker(
          view,
          hit.starIndex,
          hostSystemId(frame, hit.starIndex),
          hit.planetIndex,
          systemTime,
          hit.kind === 'moon' ? hit.moonIndex : null,
        )
        c.hover = hovered.marker
        const hitMoon = hit.kind === 'moon' ? hit.moonIndex : null
        if (hidesFocusTip(bodyOfSelection(), { starId: hit.starId, planetIndex: hit.planetIndex, moonIndex: hitMoon }, closeGlide.active || inCloseLock() || glidingToward(at))) {
          tooltip.hide()
        } else {
          tooltip.show(hovered.name, ls.pointer.x * ART_SCALE, ls.pointer.y * ART_SCALE)
        }
      } else if (hit !== null) {
        c.hover = bodyMarker(view, hit.index, realTime)
        if (hidesFocusTip(starOfSelection(), { starId: frame.id[hit.index], planetIndex: null, moonIndex: null }, glidingToward(at))) {
          tooltip.hide()
        } else {
          tooltip.show(hoverOf(frame, hit.index), ls.pointer.x * ART_SCALE, ls.pointer.y * ART_SCALE)
        }
      } else {
        tooltip.hide()
      }
    } else {
      tooltip.hide()
    }
  }

  noFrame(c: TickContext): void {
    const { card, tooltip } = this.d
    const { overSingularity } = c
    card.hide()
    if (overSingularity) {
      this.showSingularityTip()
    } else {
      tooltip.hide()
    }
  }

  private showSingularityTip(): void {
    const { pointer } = this.ls
    if (pointer !== null) {
      this.d.tooltip.show(SINGULARITY_TIP, pointer.x * ART_SCALE, pointer.y * ART_SCALE)
    }
  }
}
