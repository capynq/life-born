import { layoutGalaxyLabels } from '../../galaxies/labels'
import type { Point2 } from '../../render/camera'
import { Z0 } from '../../render/closeup'
import { darkAgesLine, openingLook } from '../../render/opening'
import { type SceneState, farZoomOf, memberTintOf, starLodAlpha } from '../../render/scene'
import type { LoopDeps } from '../loopDeps'
import type { LoopState } from '../loopState'
import type { TickContext } from '../tickContext'

const DRAW_SAMPLE_LIMIT = 600

type DrawPhaseDeps = Pick<LoopDeps, 'canvas' | 'cosmos' | 'client' | 'camera' | 'scene' | 'presenter' | 'framing' | 'glide' | 'closeGlide' | 'closeRigs' | 'attachCarry' | 'selection' | 'toasts' | 'hudBoxes' | 'opening' | 'bangFx' | 'fateDirector' | 'galaxies' | 'galaxyWatch' | 'galaxyLabels' | 'systemLabels' | 'habitability' | 'overlayPrefs' | 'milestones' | 'toastPolicy' | 'planetToasts' | 'focusAt' | 'darkMatter' | 'artMin' | 'fitZoom' | 'inCloseLock' | 'attachedKey' | 'resolveFocus' | 'buildCloseFocus' | 'selector' | 'lookup'>

export class DrawPhase {
  readonly drawSamples: number[] = []
  private lastCameraSig = ''
  private readonly carryAt: Point2 = { x: 0, y: 0 }
  private readonly d: DrawPhaseDeps
  private readonly ls: LoopState

  constructor(deps: DrawPhaseDeps, ls: LoopState) {
    this.d = deps
    this.ls = ls
  }

  steer(c: TickContext): void {
    const { canvas, framing, glide, closeGlide, selection, bangFx, galaxyWatch, fitZoom } = this.d
    const { at, frame, overSingularity } = c
    canvas.style.cursor = overSingularity ? 'pointer' : ''
    framing.step(at, frame === null ? null : frame.epoch, bangFx.zoomFor(at, fitZoom()), glide.active || closeGlide.active || selection.following || (galaxyWatch.sel !== null && galaxyWatch.sel.following))
  }

  compose(c: TickContext): void {
    const { cosmos, camera, glide, closeGlide, closeRigs, selection, opening, bangFx, fateDirector, galaxyWatch, galaxyLabels, habitability, overlayPrefs, milestones, darkMatter, artMin, inCloseLock, buildCloseFocus, selector } = this.d
    const ls = this.ls
    const { at, realTime, frame, epoch, haloRows, view, systemTime, galaxiesImaged, selected, hover, labelStarId, overSingularity } = c
    const showDarkMatter = darkMatter()
    closeRigs.beginFrame()
    const closeScene = frame !== null && selector.planet !== null && selection.id !== null && (inCloseLock() || closeGlide.active || (glide.active && camera.zoom > Z0)) ? buildCloseFocus(frame, view, systemTime) : null
    const cosmicOn = cosmos && epoch === 'cosmos'
    const cameraSig = `${camera.x}|${camera.y}|${camera.zoom}|${selection.id}|${galaxyWatch.sel?.uid ?? ''}`
    if (cameraSig !== this.lastCameraSig) {
      this.lastCameraSig = cameraSig
      ls.lastTouchAt = realTime
    }
    const cosmicAge = frame ? frame.epochTime : 0
    const darkLine = cosmicOn ? darkAgesLine(cosmicAge, milestones.has('star')) : null
    const firstLightNow = cosmicOn ? opening.firstLightAt(realTime, frame, camera.x, camera.y) : null
    const state: SceneState = {
      epoch,
      close: closeScene ?? undefined,
      time: frame ? frame.epochTime : 0,
      realTime,
      showDarkMatter,
      halos: haloRows.length > 0 ? frame?.halos : undefined,
      simTime: frame?.time,
      systemTime,
      labelStarId,
      focusStarId: selection.id ?? undefined,
      selected,
      hover,
      planetMarks: habitability,
      planetHighlight: overlayPrefs.enabled,
      singularity: epoch === 'singularity' ? bangFx.singularity(at, overSingularity) : undefined,
      bang: bangFx.look(at, artMin()) ?? undefined,
      galaxies: galaxiesImaged,
      opening: cosmicOn ? openingLook(cosmicAge) : undefined,
      firstLight: firstLightNow ?? undefined,
      redshift: cosmicOn && frame ? frame.hubble * frame.scale : undefined,
      borderFade: cosmicOn ? fateDirector.borderFade(cosmicAge, at) : undefined,
      tint: memberTintOf(galaxiesImaged, galaxyWatch.sel?.uid ?? galaxyLabels.hovered),
    }
    c.closeScene = closeScene
    c.cosmicOn = cosmicOn
    c.darkLine = darkLine
    c.sceneState = state
  }

  mark(c: TickContext): void {
    const { camera, attachCarry, selection, focusAt, attachedKey, resolveFocus, selector, lookup } = this.d
    const ls = this.ls
    const { frame, view, systemTime } = c
    attachCarry.mark(attachedKey(), ls.attached !== null && resolveFocus(ls.attached, view, systemTime, this.carryAt) ? this.carryAt : null)
    const focusBody = selection.followsBody && frame ? (ls.closeBody ?? selector.bodyOfSelection()) : null
    ls.focusScreen =
      focusBody !== null && lookup.focusWorld(focusBody, view, systemTime, focusAt)
        ? { x: camera.worldToScreenX(focusAt.x), y: camera.worldToScreenY(focusAt.y) }
        : null
  }

  draw(c: TickContext): void {
    const { camera, scene, hudBoxes } = this.d
    const ls = this.ls
    const { at, view, closeScene } = c
    const state = c.sceneState
    const drawBegin = import.meta.env.DEV ? performance.now() : 0
    scene.freeBoxes = hudBoxes.boxes(at)
    scene.draw(view, camera, state)
    ls.shownClose = closeScene
    if (import.meta.env.DEV) {
      this.drawSamples.push(performance.now() - drawBegin)
      if (this.drawSamples.length > DRAW_SAMPLE_LIMIT) {
        this.drawSamples.shift()
      }
    }
  }

  labels(c: TickContext): void {
    const { client, camera, scene, toasts, galaxies, galaxyWatch, galaxyLabels, systemLabels, toastPolicy, planetToasts } = this.d
    const { at, galaxiesImaged } = c
    systemLabels.update(scene.systemLabels)
    const farGlows = starLodAlpha(camera.zoom, farZoomOf(galaxies.list)) < 1
    galaxyLabels.update(layoutGalaxyLabels(galaxiesImaged, camera, galaxyWatch.labelList, scene.borders, galaxyWatch.sel?.uid ?? null, galaxyWatch.avoid(at), farGlows), galaxyWatch.sel?.uid ?? null)
    toasts.push(planetToasts.observe(scene.systemVisibility))
    if (client.latest) {
      toasts.push(toastPolicy.onPairs(client.latest))
    }
  }

  present(): void {
    const { scene, presenter } = this.d
    presenter.present(scene.fb, scene.bloom, scene.activeClouds())
  }
}
