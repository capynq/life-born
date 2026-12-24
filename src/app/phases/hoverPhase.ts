import { ART_SCALE } from '../../config'
import { hidesFocusTip } from '../../render/closeup'
import { type ProbeSample, followStats } from '../../render/followProbe'
import { formedPlanets, hostForming, hostSystemId, systemOfStar } from '../../systems'
import type { FrameData } from '../../worker/protocol'
import type { Input } from '../input'
import type { BangFx } from '../../render/bangFx'
import { Camera } from '../../render/camera'
import type { SceneRenderer } from '../../render/scene'
import type { GalaxyLabels } from '../../ui/galaxyLabels'
import type { InfoCard } from '../../ui/infoCard'
import type { SelectionView } from '../../ui/selection'
import type { BodyTooltip } from '../../ui/tooltip'
import { COMET_TIP } from '../../ui/cometText'
import { tripMarkAt } from '../../render/craftMarks'
import type { CivPage } from '../civWiring'
import { coversGlobe } from '../citySurfaceRules'
import { tripHoverAt } from '../tripHover'
import { moonBaseWord, worksHoverAt, type WorkHover } from '../worksHover'
import type { GalaxyWatch } from '../galaxies'
import type { CameraControl } from '../cameraControl'
import type { CloseUp } from '../closeUp'
import type { Markers } from '../markers'
import { starBody, type SelectionControl } from '../selectionControl'
import type { WorldLookup } from '../worldLookup'
import type { TickContext } from '../tickContext'

const COMET_HOVER_PX = 2
const SINGULARITY_TIP = 'The Singularity · click to begin'

function firstFormed(seed: number, frame: FrameData, index: number): number {
  const formed = formedPlanets(systemOfStar(seed, hostSystemId(frame, index)).planets, hostForming(frame, index))
  return formed.length > 0 ? formed[0].index : -1
}

export interface HoverPhaseDeps {
  params: { seed: number }
  camera: Camera
  scene: SceneRenderer
  cam: CameraControl
  selection: SelectionView
  card: InfoCard
  tooltip: BodyTooltip
  bangFx: BangFx
  galaxyWatch: GalaxyWatch
  galaxyLabels: Pick<GalaxyLabels, 'hoverFromCanvas'>
  selector: SelectionControl
  lookup: WorldLookup
  markers: Markers
  closeUp: CloseUp
  civPage: Pick<CivPage, 'layer'>
  input: Pick<Input, 'pointer'>
}

export class HoverPhase {
  private readonly d: HoverPhaseDeps

  constructor(deps: HoverPhaseDeps) {
    this.d = deps
  }

  sample(c: TickContext, frame: FrameData): void {
    const { params, camera, scene, cam, selection, galaxyWatch, selector, markers } = this.d
    const { at, index, view, systemTime, renderAlpha, elapsedMs } = c
    if (cam.sampler.probe !== null && at >= cam.sampler.probe.from && index >= 0 && selection.following && !cam.glide.active && firstFormed(params.seed, frame, index) >= 0) {
      const k = selector.planet !== null ? selector.planet.index : firstFormed(params.seed, frame, index)
      const pm = markers.planetMarker(view, index, hostSystemId(frame, index), k, systemTime).marker
      const starX = camera.worldToScreenX(view.x[index])
      const starY = camera.worldToScreenY(view.y[index])
      const planetX = camera.worldToScreenX(pm.x)
      const planetY = camera.worldToScreenY(pm.y)
      const sample: ProbeSample = {
        starX,
        starY,
        planetX,
        planetY,
        targetX: cam.sampler.probe.mode === 'planet' ? planetX : starX,
        targetY: cam.sampler.probe.mode === 'planet' ? planetY : starY,
        camX: camera.x,
        camY: camera.y,
        alpha: renderAlpha,
        simTime: systemTime,
        dtMs: elapsedMs,
      }
      cam.sampler.probe.samples.push(sample)
      if (cam.sampler.probe.samples.length >= cam.sampler.probe.wanted) {
        cam.sampler.probe.resolve(followStats(cam.sampler.probe.samples))
        cam.sampler.end()
      }
    }

    if (cam.sampler.probe !== null && cam.sampler.probe.mode === 'galaxy' && at >= cam.sampler.probe.from && galaxyWatch.sel !== null && galaxyWatch.sel.following && !cam.glide.active) {
      const anchor = scene.borders.anchorOf(galaxyWatch.sel.uid)
      if (anchor !== undefined) {
        const gx = camera.worldToScreenX(anchor.x)
        const gy = camera.worldToScreenY(anchor.y)
        cam.sampler.probe.samples.push({
          starX: gx,
          starY: gy,
          planetX: gx,
          planetY: gy,
          targetX: camera.viewW / 2,
          targetY: camera.centreY,
          camX: camera.x,
          camY: camera.y,
          alpha: renderAlpha,
          simTime: systemTime,
          dtMs: elapsedMs,
        })
        if (cam.sampler.probe.samples.length >= cam.sampler.probe.wanted) {
          cam.sampler.probe.resolve(followStats(cam.sampler.probe.samples))
          cam.sampler.end()
        }
      }
    }
  }

  hover(c: TickContext, frame: FrameData): void {
    const { tooltip, bangFx, cam, selector, lookup, markers, closeUp, input, galaxyLabels, scene, camera } = this.d
    const pointer = input.pointer
    const { at, realTime, view, systemTime, overSingularity } = c
    let galaxy: number | null = null
    if (overSingularity) {
      this.showSingularityTip()
    } else if (pointer && !bangFx.tooltipQuiet(at)) {
      const body = markers.hitAt(view, frame, pointer.x, pointer.y, systemTime)
      /* The craft and works of the globe are still drawn under a city's picture, and named until it covers them. */
      const covered = closeUp.city !== null && coversGlobe(closeUp.city.depth)
      const work = covered || body?.kind === 'comet' ? null : this.workAt(c, frame, pointer)
      const craft = work === null ? null : tripMarkAt(pointer.x, pointer.y)
      const workFirst = work !== null && (craft === null || work.off <= Math.hypot(craft.x - pointer.x, craft.y - pointer.y))
      const trip = covered ? null : tripHoverAt(pointer.x, pointer.y, realTime, lookup, (body !== null && !('disc' in body)) || workFirst)
      const hit = trip === null && work === null ? body : null
      if (trip !== null) {
        c.hover = { x: camera.screenToWorldX(trip.mark.x + 0.5), y: camera.screenToWorldY(trip.mark.y + 0.5), r: COMET_HOVER_PX / camera.zoom, px: COMET_HOVER_PX }
        tooltip.show(trip.text, pointer.x * ART_SCALE, pointer.y * ART_SCALE)
      } else if (work !== null) {
        c.hover = { x: camera.screenToWorldX(work.x + 0.5), y: camera.screenToWorldY(work.y + 0.5), r: work.px / camera.zoom, px: work.px }
        tooltip.show(work.text, pointer.x * ART_SCALE, pointer.y * ART_SCALE)
      } else if (hit !== null && hit.kind === 'comet') {
        const item = lookup.comets(hit.key)
        if (item !== undefined) {
          c.hover = { x: view.x[hit.starIndex] + item.dx, y: view.y[hit.starIndex] + item.dy, r: COMET_HOVER_PX / camera.zoom, px: COMET_HOVER_PX }
          tooltip.show(COMET_TIP, pointer.x * ART_SCALE, pointer.y * ART_SCALE)
        }
      } else if (hit !== null && hit.kind !== 'body') {
        const hovered = markers.planetMarker(
          view,
          hit.starIndex,
          hostSystemId(frame, hit.starIndex),
          hit.planetIndex,
          systemTime,
          hit.kind === 'moon' ? hit.moonIndex : null,
        )
        c.hover = hovered.marker
        c.hoverIndex = hit.starIndex
        const hitMoon = hit.kind === 'moon' ? hit.moonIndex : null
        if (hidesFocusTip(selector.bodyOfSelection(), { starId: hit.starId, planetIndex: hit.planetIndex, moonIndex: hitMoon }, closeUp.glide.active || closeUp.inLock() || cam.glidingToward(at))) {
          tooltip.hide()
        } else {
          const word = hit.kind === 'moon' ? moonBaseWord(lookup.moonBaseOf(frame, hit.starIndex, hit.planetIndex, hit.moonIndex)) : lookup.dwellerWordOf(hit.starId, hit.planetIndex)
          tooltip.show(word === '' ? hovered.name : `${hovered.name} · ${word}`, pointer.x * ART_SCALE, pointer.y * ART_SCALE)
        }
      } else if (hit !== null) {
        c.hover = markers.bodyMarker(view, hit.index, hit.sun)
        c.hoverIndex = hit.index
        if (hidesFocusTip(selector.starOfSelection() ?? (selector.self ? selector.bodyOfSelection() : null), starBody(frame.id[hit.index], hit.sun), cam.glidingToward(at) || (selector.self && closeUp.inLock()))) {
          tooltip.hide()
        } else {
          tooltip.show(lookup.hoverOf(frame, hit.index, hit.sun), pointer.x * ART_SCALE, pointer.y * ART_SCALE)
        }
      } else {
        galaxy = scene.borders.galaxyAt(camera, pointer.x, pointer.y)
        tooltip.hide()
      }
    } else {
      tooltip.hide()
    }
    galaxyLabels.hoverFromCanvas(galaxy)
  }

  /* What a people built or flies that is under the pointer, before the world it stands by. */
  private workAt(c: TickContext, frame: FrameData, pointer: { x: number; y: number }): WorkHover | null {
    const { params, lookup, civPage } = this.d
    return worksHoverAt(pointer.x, pointer.y, c.realTime, {
      seed: params.seed,
      nameOf: (sysId) => {
        const index = civPage.layer.book.indexOfSys.get(sysId)
        return lookup.hostSpecOf(sysId, index === undefined ? undefined : frame.id[index]).designation
      },
    })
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
    const { pointer } = this.d.input
    if (pointer !== null) {
      this.d.tooltip.show(SINGULARITY_TIP, pointer.x * ART_SCALE, pointer.y * ART_SCALE)
    }
  }
}
