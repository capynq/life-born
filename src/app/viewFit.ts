import { COSMIC } from '../config'
import type { Camera, FlyEnv } from '../render/camera'
import type { SimClient } from '../worker/client'

const FIT_FRACTION = 0.45
const OFF_SCREEN_FRACTION = 0.45

/* A screen point the follow can take without a flight: inside the central box a fresh follow blends to; past it, it flies. */
export function inFollowBox(camera: Pick<Camera, 'viewW' | 'freeH' | 'centreY'>, sx: number, sy: number): boolean {
  return Math.abs(sx - camera.viewW / 2) <= camera.viewW * OFF_SCREEN_FRACTION && Math.abs(sy - camera.centreY) <= camera.freeH * OFF_SCREEN_FRACTION
}

export interface ViewFitDeps {
  camera: Camera
  client: Pick<SimClient, 'latest'>
  worldScale: number
}

/* The size of the art area and what follows from it: the zoom that fits the universe or a galaxy in its free part, the shorter side of the whole view (the measure of a flight's length, so a card never bends a path in the air), and whether a point has left the middle of the free part. */
export class ViewFit {
  private width = 1
  private height = 1
  private readonly d: ViewFitDeps

  constructor(deps: ViewFitDeps) {
    this.d = deps
  }

  set(artW: number, artH: number): void {
    this.width = artW
    this.height = artH
  }

  artW(): number {
    return this.width
  }

  /* The free height: what the fits are taken in. */
  artH(covered = this.d.camera.covered): number {
    return this.height - covered
  }

  artMin(covered?: number): number {
    return Math.min(this.width, this.artH(covered))
  }

  /* `covered` is the camera's unless the caller fits for rows of its own, as the home view does. */
  fitZoom(covered?: number): number {
    return (this.artMin(covered) * FIT_FRACTION) / (COSMIC.radius * this.d.worldScale)
  }

  galaxyFitZoom(radius: number): number {
    const camera = this.d.camera
    return Math.min(camera.maxZoom, Math.max(camera.minZoom, (this.artMin() * FIT_FRACTION) / Math.max(radius, 1)))
  }

  viewMinPx(): number {
    return Math.max(1, Math.min(this.d.camera.viewW, this.d.camera.viewH))
  }

  flyEnv(): FlyEnv {
    return { period: this.d.client.latest ? this.d.client.latest.period : 0, viewMin: this.viewMinPx(), minZoom: this.d.camera.minZoom }
  }

  /* Whether a world point is drawn in the free part at all: a follow that flies to one keeps the zoom. */
  inViewAt(wx: number, wy: number): boolean {
    const camera = this.d.camera
    const sx = camera.worldToScreenX(wx)
    const sy = camera.worldToScreenY(wy)
    return sx >= 0 && sy >= 0 && sx <= camera.viewW && sy <= camera.freeH
  }

  offScreenAt(wx: number, wy: number): boolean {
    const camera = this.d.camera
    return !inFollowBox(camera, camera.worldToScreenX(wx), camera.worldToScreenY(wy))
  }
}
