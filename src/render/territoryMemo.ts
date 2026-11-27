import type { CivScene } from './territory'

/* Territory's memory between ticks (LB-124). Settling the regions is the layer's main cost, and from one tick to the next the stamps barely move: the log keeps every pixel the last settle wrote, and while each stamp stays within half a cell (at least MOVE_PX) of where it was settled, finer than the settle resolves, with the same group, team and inks and its alpha within ALPHA_STEP, the next tick replays the log instead of settling again. While the camera holds still a settle also stands for `scene.stale` seconds though lights came or went, so a busy clock settles a few times a second, not every frame. */

const MOVE_PX = 0.5
const ALPHA_STEP = 1 / 32
const ZOOM_STEP = 0.002

/* Pixel writes: index, then two inks. The fill log's second ink is a flag (1: write only over a background pixel); the edge log's two inks are the fronts' two flash phases. */
export class PaintLog {
  index = new Int32Array(4096)
  a = new Uint8Array(4096)
  b = new Uint8Array(4096)
  n = 0

  clear(): void {
    this.n = 0
  }

  push(i: number, a: number, b: number): void {
    if (this.n === this.index.length) {
      const size = this.n * 2
      const index = new Int32Array(size)
      const na = new Uint8Array(size)
      const nb = new Uint8Array(size)
      index.set(this.index)
      na.set(this.a)
      nb.set(this.b)
      this.index = index
      this.a = na
      this.b = nb
    }
    this.index[this.n] = i
    this.a[this.n] = a
    this.b[this.n] = b
    this.n++
  }

  replayFill(pixels: Uint8Array, backgroundMax: number): void {
    const { index, a, b, n } = this
    for (let t = 0; t < n; t++) {
      const i = index[t]
      if (b[t] === 0 || pixels[i] <= backgroundMax) {
        pixels[i] = a[t]
      }
    }
  }

  replayEdge(pixels: Uint8Array, flash: number): void {
    const { index, a, b, n } = this
    const inks = flash === 1 ? b : a
    for (let t = 0; t < n; t++) {
      pixels[index[t]] = inks[t]
    }
  }
}

/* The stamps as they were last settled, and the scene settings the settle read. */
export class StampSnapshot {
  private n = -1
  private x = new Float32Array(0)
  private y = new Float32Array(0)
  private r = new Float32Array(0)
  private alpha = new Float32Array(0)
  private key = new Int32Array(0)
  private inks = new Int32Array(0)
  private setting = ''
  private settledAt = 0
  private readonly pose = { x: 0, y: 0, zoom: 1 }

  forget(): void {
    this.n = -1
  }

  same(scene: CivScene, width: number, height: number, cell: number): boolean {
    const s = scene.stamps
    const move = Math.max(MOVE_PX, cell / 2)
    if (this.n < 0 || this.setting !== settingOf(scene, width, height)) {
      return false
    }
    const p = scene.pose
    const still = Math.abs((p.x - this.pose.x) * p.zoom) <= move && Math.abs((p.y - this.pose.y) * p.zoom) <= move && Math.abs(p.zoom / this.pose.zoom - 1) < ZOOM_STEP
    if (still && scene.at >= this.settledAt && scene.at - this.settledAt < scene.stale) {
      return true
    }
    if (s.n !== this.n) {
      return false
    }
    for (let k = 0; k < s.n; k++) {
      if (
        Math.abs(s.x[k] - this.x[k]) > move ||
        Math.abs(s.y[k] - this.y[k]) > move ||
        Math.abs(s.r[k] - this.r[k]) > move ||
        Math.abs(s.alpha[k] - this.alpha[k]) > ALPHA_STEP ||
        this.key[k * 2] !== s.group[k] ||
        this.key[k * 2 + 1] !== s.team[k] ||
        this.inks[k] !== inksOf(scene, k)
      ) {
        return false
      }
    }
    return true
  }

  take(scene: CivScene, width: number, height: number): void {
    const s = scene.stamps
    if (this.x.length < s.n) {
      const size = Math.max(s.n, this.x.length * 2, 64)
      this.x = new Float32Array(size)
      this.y = new Float32Array(size)
      this.r = new Float32Array(size)
      this.alpha = new Float32Array(size)
      this.key = new Int32Array(size * 2)
      this.inks = new Int32Array(size)
    }
    this.n = s.n
    this.setting = settingOf(scene, width, height)
    this.settledAt = scene.at
    this.pose.x = scene.pose.x
    this.pose.y = scene.pose.y
    this.pose.zoom = scene.pose.zoom
    this.x.set(s.x.subarray(0, s.n))
    this.y.set(s.y.subarray(0, s.n))
    this.r.set(s.r.subarray(0, s.n))
    this.alpha.set(s.alpha.subarray(0, s.n))
    for (let k = 0; k < s.n; k++) {
      this.key[k * 2] = s.group[k]
      this.key[k * 2 + 1] = s.team[k]
      this.inks[k] = inksOf(scene, k)
    }
  }
}

function settingOf(scene: CivScene, width: number, height: number): string {
  return `${width}x${height}|${scene.density}|${scene.sharedDensity}|${scene.stripes ? 1 : 0}|${scene.quiet ? 1 : 0}|${scene.view ? 1 : 0}|${scene.fronts ? 1 : 0}`
}

function inksOf(scene: CivScene, k: number): number {
  const s = scene.stamps
  return s.fill[k] | (s.wash[k] << 8) | (s.edge[k] << 16) | (s.ended[k] << 24)
}
