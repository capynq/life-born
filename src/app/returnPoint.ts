import { fateScale, type Fate } from '../features/fate'
import type { Camera, ViewPose } from '../render/camera'
import type { SimClient } from '../worker/client'

/* Where the view was before the first dive, so Back can fly home to it. It also maps a point in time to the cosmic scale of that moment. */
export class ReturnPoint {
  private saved: ViewPose | null = null
  private savedScale = 1
  private readonly camera: Camera
  private readonly client: Pick<SimClient, 'latest'>
  private readonly fate: Fate

  constructor(camera: Camera, client: Pick<SimClient, 'latest'>, fate: Fate) {
    this.camera = camera
    this.client = client
    this.fate = fate
  }

  get pose(): ViewPose | null {
    return this.saved
  }

  get scale(): number {
    return this.savedScale
  }

  clear(): void {
    this.saved = null
  }

  remember(): void {
    this.saved = this.camera.pose()
    this.savedScale = this.currentScale()
  }

  rememberOnce(): void {
    if (this.saved === null) {
      this.remember()
    }
  }

  /* A wheel step out past the remembered view: the player is further out than the place Back would fly to, so it is stale. */
  forgetIfBeyond(): void {
    if (this.saved !== null && this.camera.zoom < this.saved.zoom) {
      this.saved = null
    }
  }

  currentScale(): number {
    return this.client.latest?.scale ?? 1
  }

  scaleAtTime(time: number | undefined): number {
    const latest = this.client.latest
    if (time === undefined || !latest) {
      return this.currentScale()
    }
    return fateScale(this.fate, Math.max(0, time - (latest.time - latest.epochTime)))
  }
}
