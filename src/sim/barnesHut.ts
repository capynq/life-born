import type { Bodies } from './bodies'
import type { GravitySolver } from './gravity'

const MAX_DEPTH = 40
const INITIAL_NODES = 1024
const STACK_SIZE = 4 * MAX_DEPTH + 8
const BOX_PADDING = 1.0001
const MIN_SPAN = 1

function widenFloat(source: Float64Array, capacity: number): Float64Array<ArrayBuffer> {
  const next = new Float64Array(capacity)
  next.set(source)
  return next
}

function widenInt(source: Int32Array, capacity: number): Int32Array<ArrayBuffer> {
  const next = new Int32Array(capacity)
  next.set(source)
  return next
}

export class BarnesHutGravity implements GravitySolver {
  private readonly invTheta: number
  private capacity = INITIAL_NODES
  private nodeCount = 0
  private centreX = new Float64Array(INITIAL_NODES)
  private centreY = new Float64Array(INITIAL_NODES)
  private halfSize = new Float64Array(INITIAL_NODES)
  private nodeMass = new Float64Array(INITIAL_NODES)
  private comX = new Float64Array(INITIAL_NODES)
  private comY = new Float64Array(INITIAL_NODES)
  private offset = new Float64Array(INITIAL_NODES)
  private firstChild = new Int32Array(INITIAL_NODES)
  private leafHead = new Int32Array(INITIAL_NODES)
  private bucketNext = new Int32Array(0)
  private readonly stack = new Int32Array(STACK_SIZE)

  constructor(theta = 0.6) {
    this.invTheta = theta > 0 ? 1 / theta : Infinity
  }

  compute(b: Bodies, G: number, softening: number): void {
    const n = b.count
    b.ax.fill(0, 0, n)
    b.ay.fill(0, 0, n)
    this.build(b)
    if (this.nodeCount === 0) {
      return
    }
    this.accumulate(b, G, softening)
  }

  private build(b: Bodies): void {
    const n = b.count
    const { x, y, mass } = b
    this.nodeCount = 0
    if (this.bucketNext.length < n) {
      this.bucketNext = new Int32Array(Math.max(n, this.bucketNext.length * 2))
    }
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    let massive = 0
    for (let i = 0; i < n; i++) {
      if (mass[i] > 0) {
        massive++
        minX = Math.min(minX, x[i])
        maxX = Math.max(maxX, x[i])
        minY = Math.min(minY, y[i])
        maxY = Math.max(maxY, y[i])
      }
    }
    if (massive === 0) {
      return
    }
    const span = Math.max(maxX - minX, maxY - minY, MIN_SPAN)
    this.newNode((minX + maxX) / 2, (minY + maxY) / 2, 0.5 * span * BOX_PADDING)
    for (let i = 0; i < n; i++) {
      if (mass[i] > 0) {
        this.insert(i, b)
      }
    }
    for (let node = 0; node < this.nodeCount; node++) {
      const m = this.nodeMass[node]
      if (m > 0) {
        this.comX[node] /= m
        this.comY[node] /= m
        this.offset[node] = Math.hypot(this.comX[node] - this.centreX[node], this.comY[node] - this.centreY[node])
      }
    }
  }

  private insert(body: number, b: Bodies): void {
    const px = b.x[body]
    const py = b.y[body]
    const m = b.mass[body]
    let node = 0
    let depth = 0
    this.addToNode(node, m, px, py)
    for (;;) {
      if (this.firstChild[node] === -1) {
        const head = this.leafHead[node]
        if (head === -1) {
          this.leafHead[node] = body
          this.bucketNext[body] = -1
          return
        }
        if (depth >= MAX_DEPTH) {
          this.bucketNext[body] = head
          this.leafHead[node] = body
          return
        }
        this.subdivide(node)
        this.leafHead[node] = -1
        const hx = b.x[head]
        const hy = b.y[head]
        const oldChild = this.childOf(node, hx, hy)
        this.addToNode(oldChild, b.mass[head], hx, hy)
        this.leafHead[oldChild] = head
        this.bucketNext[head] = -1
      }
      node = this.childOf(node, px, py)
      depth++
      this.addToNode(node, m, px, py)
    }
  }

  private addToNode(node: number, m: number, px: number, py: number): void {
    this.nodeMass[node] += m
    this.comX[node] += m * px
    this.comY[node] += m * py
  }

  private childOf(node: number, px: number, py: number): number {
    const quadrant = (px >= this.centreX[node] ? 1 : 0) + (py >= this.centreY[node] ? 2 : 0)
    return this.firstChild[node] + quadrant
  }

  private subdivide(node: number): void {
    const cx = this.centreX[node]
    const cy = this.centreY[node]
    const h = this.halfSize[node] * 0.5
    const first = this.nodeCount
    for (let q = 0; q < 4; q++) {
      this.newNode(cx + (q & 1 ? h : -h), cy + (q & 2 ? h : -h), h)
    }
    this.firstChild[node] = first
  }

  private newNode(cx: number, cy: number, half: number): number {
    if (this.nodeCount === this.capacity) {
      this.grow()
    }
    const id = this.nodeCount++
    this.centreX[id] = cx
    this.centreY[id] = cy
    this.halfSize[id] = half
    this.nodeMass[id] = 0
    this.comX[id] = 0
    this.comY[id] = 0
    this.firstChild[id] = -1
    this.leafHead[id] = -1
    return id
  }

  private grow(): void {
    this.capacity *= 2
    this.centreX = widenFloat(this.centreX, this.capacity)
    this.centreY = widenFloat(this.centreY, this.capacity)
    this.halfSize = widenFloat(this.halfSize, this.capacity)
    this.nodeMass = widenFloat(this.nodeMass, this.capacity)
    this.comX = widenFloat(this.comX, this.capacity)
    this.comY = widenFloat(this.comY, this.capacity)
    this.offset = widenFloat(this.offset, this.capacity)
    this.firstChild = widenInt(this.firstChild, this.capacity)
    this.leafHead = widenInt(this.leafHead, this.capacity)
  }

  private accumulate(b: Bodies, G: number, softening: number): void {
    const n = b.count
    const { x, y, mass, ax, ay } = b
    const eps2 = softening * softening
    const { halfSize, nodeMass, comX, comY, offset, firstChild, leafHead, bucketNext, stack, invTheta } = this
    for (let i = 0; i < n; i++) {
      const xi = x[i]
      const yi = y[i]
      let axi = 0
      let ayi = 0
      let top = 0
      stack[top++] = 0
      while (top > 0) {
        const node = stack[--top]
        const m = nodeMass[node]
        if (m === 0) {
          continue
        }
        const first = firstChild[node]
        if (first === -1) {
          for (let j = leafHead[node]; j !== -1; j = bucketNext[j]) {
            if (j === i) {
              continue
            }
            const dx = x[j] - xi
            const dy = y[j] - yi
            const r2 = dx * dx + dy * dy + eps2
            const inv = 1 / (r2 * Math.sqrt(r2))
            const f = G * mass[j] * inv
            axi += f * dx
            ayi += f * dy
          }
          continue
        }
        const dx = comX[node] - xi
        const dy = comY[node] - yi
        const d2 = dx * dx + dy * dy
        const lim = 2 * halfSize[node] * invTheta + offset[node]
        if (d2 > lim * lim) {
          const r2 = d2 + eps2
          const inv = 1 / (r2 * Math.sqrt(r2))
          const f = G * m * inv
          axi += f * dx
          ayi += f * dy
        } else {
          stack[top++] = first
          stack[top++] = first + 1
          stack[top++] = first + 2
          stack[top++] = first + 3
        }
      }
      ax[i] = axi
      ay[i] = ayi
    }
  }
}
