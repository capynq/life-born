import { COSMIC } from '../config'
import type { Camera, FlyEnv } from '../render/camera'
import type { SimClient } from '../worker/client'

const FIT_FRACTION = 0.45
const OFF_SCREEN_FRACTION = 0.45

/* A screen point the follow can take without a flight: inside the central box a fresh follow blends to; past it, it flies. */
export function inFollowBox(camera: Pick<Camera, 'viewW' | 'viewH'>, sx: number, sy: number): boolean {
  return Math.abs(sx - camera.viewW / 2) <= camera.viewW * OFF_SCREEN_FRACTION && Math.abs(sy - camera.viewH / 2) <= camera.viewH * OFF_SCREEN_FRACTION
}

export interface ViewFitDeps {
  camera: Camera
  client: Pick<SimClient, 'latest'>
  worldScale: number
}

/* The size of the art area and what follows from it: the zoom that fits the universe or a galaxy, the shorter view side, and whether a point has left the middle of the view. */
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

  artH(): number {
    return this.height
  }

  artMin(): number {
    return Math.min(this.width, this.height)
  }

  fitZoom(): number {
    return (Math.min(this.width, this.height) * FIT_FRACTION) / (COSMIC.radius * this.d.worldScale)
  }

  galaxyFitZoom(radius: number): number {
    const camera = this.d.camera
    return Math.min(camera.maxZoom, Math.max(camera.minZoom, (Math.min(this.width, this.height) * FIT_FRACTION) / Math.max(radius, 1)))
  }

  viewMinPx(): number {
    return Math.max(1, Math.min(this.d.camera.viewW, this.d.camera.viewH))
  }

  flyEnv(): FlyEnv {
    return { period: this.d.client.latest ? this.d.client.latest.period : 0, viewMin: this.viewMinPx(), minZoom: this.d.camera.minZoom }
  }

  offScreenAt(wx: number, wy: number): boolean {
    const camera = this.d.camera
    return !inFollowBox(camera, camera.worldToScreenX(wx), camera.worldToScreenY(wy))
  }
}
