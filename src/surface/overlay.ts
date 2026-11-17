const TAU = 2 * Math.PI

export interface OrbitSprite {
  a: number
  tilt: number
  phase: number
  period: number
  glyph: 'dot' | 'cross' | 'arc'
  color: number
  arc?: number
}

interface LayerBase {
  readonly id: string
  readonly order: number
  readonly version: number
}

export interface PaintLayer extends LayerBase {
  readonly kind: 'paint'
  readonly code: Uint8Array
  readonly cover?: Float32Array
}

export interface LightLayer extends LayerBase {
  readonly kind: 'light'
  readonly level: Float32Array
  readonly color: number
  readonly when: 'night' | 'always'
}

export interface OrbitLayer extends LayerBase {
  readonly kind: 'orbit'
  readonly sprites: readonly OrbitSprite[]
}

export type SurfaceLayer = PaintLayer | LightLayer | OrbitLayer

export type LayerSpec = Omit<PaintLayer, 'version'> | Omit<LightLayer, 'version'> | Omit<OrbitLayer, 'version'>

export interface BodyOverlay {
  readonly version: number
  readonly layers: readonly SurfaceLayer[]
}

export interface LightCells {
  readonly always: Float32Array
  readonly alwaysColour: Uint8Array
  readonly night: Float32Array
  readonly nightColour: Uint8Array
}

export interface OrbitSample {
  u: number
  v: number
  depth: number
}

export const ORBIT_HIDDEN = 0
export const ORBIT_BACK = 1
export const ORBIT_FRONT = 2

const EMPTY_LAYERS: readonly SurfaceLayer[] = []
const EMPTY_OVERLAY: BodyOverlay = { version: 0, layers: EMPTY_LAYERS }

export function bodyKey(sysId: number | string, planet: number, moon: number | null = null): string {
  return `${sysId}:${planet}:${moon ?? -1}`
}

interface BodyEntry {
  version: number
  layers: SurfaceLayer[]
  overlay: BodyOverlay
}

export class SurfaceState {
  private readonly bodies = new Map<string, BodyEntry>()

  version(key: string): number {
    return this.bodies.get(key)?.version ?? 0
  }

  overlay(key: string): BodyOverlay {
    return this.bodies.get(key)?.overlay ?? EMPTY_OVERLAY
  }

  add(key: string, spec: LayerSpec): SurfaceLayer {
    const entry = this.entryFor(key)
    if (entry.layers.some((layer) => layer.id === spec.id)) {
      throw new Error(`surface layer ${spec.id} already exists on ${key}`)
    }
    const layer = { ...spec, version: 1 } as SurfaceLayer
    entry.layers.push(layer)
    this.touch(entry)
    return layer
  }

  update(key: string, id: string, spec: LayerSpec): boolean {
    const entry = this.bodies.get(key)
    const index = entry === undefined ? -1 : entry.layers.findIndex((layer) => layer.id === id)
    if (entry === undefined || index < 0) {
      return false
    }
    const prev = entry.layers[index]
    if (prev.kind !== spec.kind) {
      throw new Error(`surface layer ${id} is ${prev.kind}, not ${spec.kind}`)
    }
    entry.layers[index] = { ...spec, version: prev.version + 1 } as SurfaceLayer
    this.touch(entry)
    return true
  }

  remove(key: string, id: string): boolean {
    const entry = this.bodies.get(key)
    const index = entry === undefined ? -1 : entry.layers.findIndex((layer) => layer.id === id)
    if (entry === undefined || index < 0) {
      return false
    }
    entry.layers.splice(index, 1)
    this.touch(entry)
    return true
  }

  private entryFor(key: string): BodyEntry {
    let entry = this.bodies.get(key)
    if (entry === undefined) {
      entry = { version: 0, layers: [], overlay: EMPTY_OVERLAY }
      this.bodies.set(key, entry)
    }
    return entry
  }

  private touch(entry: BodyEntry): void {
    entry.version += 1
    const layers = entry.layers.slice().sort((a, b) => a.order - b.order)
    entry.overlay = { version: entry.version, layers }
  }
}

export function buildLightCells(layers: readonly SurfaceLayer[], count: number): LightCells | null {
  let out: { always: Float32Array; alwaysColour: Uint8Array; night: Float32Array; nightColour: Uint8Array } | null = null
  for (const layer of layers) {
    if (layer.kind !== 'light') {
      continue
    }
    if (out === null) {
      out = { always: new Float32Array(count), alwaysColour: new Uint8Array(count), night: new Float32Array(count), nightColour: new Uint8Array(count) }
    }
    const level = out.always
    const colour = out.alwaysColour
    const target = layer.when === 'night' ? out.night : level
    const targetColour = layer.when === 'night' ? out.nightColour : colour
    const n = Math.min(count, layer.level.length)
    for (let cell = 0; cell < n; cell++) {
      const v = layer.level[cell]
      if (v > 0 && v >= target[cell]) {
        target[cell] = v
        targetColour[cell] = layer.color
      }
    }
  }
  return out
}

export function orbitAngle(sprite: OrbitSprite, time: number): number {
  return sprite.period > 0 ? (TAU * time) / sprite.period + sprite.phase : sprite.phase
}

export function orbitSample(sprite: OrbitSprite, angle: number, out: OrbitSample): OrbitSample {
  const y = sprite.a * Math.sin(angle)
  out.u = sprite.a * Math.cos(angle)
  out.v = y * Math.cos(sprite.tilt)
  out.depth = y * Math.sin(sprite.tilt)
  return out
}

export function orbitVisibility(sample: OrbitSample): number {
  if (sample.depth >= 0) {
    return ORBIT_FRONT
  }
  return sample.u * sample.u + sample.v * sample.v < 1 ? ORBIT_HIDDEN : ORBIT_BACK
}
