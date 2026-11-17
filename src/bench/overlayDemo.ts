import { C } from '../render/palette'
import type { LayerSpec } from '../surface/overlay'
import { TERRAIN, type Surface } from '../surface'

function cellHash(cell: number): number {
  let h = Math.imul(cell ^ 0x9e3779b9, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

function isLand(surface: Surface, cell: number): boolean {
  const code = surface.terrain[cell]
  return code !== TERRAIN.deepWater && code !== TERRAIN.shallowWater
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v
}

export function lifeLayer(surface: Surface, level: number, order = 1): LayerSpec {
  const n = surface.cols * surface.rows
  const code = new Uint8Array(n)
  const cover = new Float32Array(n)
  for (let cell = 0; cell < n; cell++) {
    if (!isLand(surface, cell)) {
      continue
    }
    code[cell] = TERRAIN.lowland + 1
    cover[cell] = clamp01((level - 0.5 * cellHash(cell)) / 0.5)
  }
  return { kind: 'paint', id: 'life', order, code, cover }
}

function hotspots(surface: Surface, count: number): Array<{ col: number; row: number; radius: number }> {
  const out: Array<{ col: number; row: number; radius: number }> = []
  const colLo = Math.floor(surface.cols * 0.78)
  const span = surface.cols - colLo
  for (let k = 0; out.length < count && k < 10000; k++) {
    const row = Math.floor(surface.rows * (0.2 + 0.6 * cellHash(k * 31 + 7)))
    const col = colLo + Math.floor(cellHash(k * 17 + 3) * span)
    if (!isLand(surface, row * surface.cols + col)) {
      continue
    }
    out.push({ col, row, radius: 3.5 + 2 * cellHash(k + 101) })
  }
  return out
}

export function cityLightsLayer(surface: Surface, order = 1): LayerSpec {
  const n = surface.cols * surface.rows
  const level = new Float32Array(n)
  const spots = hotspots(surface, 16)
  for (let cell = 0; cell < n; cell++) {
    if (!isLand(surface, cell)) {
      continue
    }
    const col = cell % surface.cols
    const row = Math.floor(cell / surface.cols)
    let best = 0
    for (const spot of spots) {
      let dc = Math.abs(col - spot.col)
      dc = Math.min(dc, surface.cols - dc)
      const d = Math.hypot(dc, row - spot.row) / spot.radius
      if (d < 1) {
        best = Math.max(best, (1 - d) * (0.55 + 0.45 * cellHash(cell + 3)))
      }
    }
    level[cell] = clamp01(best * 1.8)
  }
  return { kind: 'light', id: 'cities', order, level, color: C.starYellow, when: 'night' }
}

export function satelliteLayer(order = 2): LayerSpec {
  return {
    kind: 'orbit',
    id: 'satellites',
    order,
    sprites: [{ a: 1.8, tilt: 1.0, phase: 0.4, period: 30, glyph: 'cross', color: C.white }],
  }
}

function craterCentre(surface: Surface): { col: number; row: number } {
  const row0 = Math.floor(surface.rows * 0.5)
  const col0 = Math.floor(surface.cols * 0.05)
  for (let k = 0; k < 400; k++) {
    const col = col0 + (k % 9) - 4
    const row = row0 + Math.floor(k / 9) - 4
    if (isLand(surface, row * surface.cols + col)) {
      return { col, row }
    }
  }
  return { col: col0, row: row0 }
}

export function craterLayers(surface: Surface, radius = 8): LayerSpec[] {
  const n = surface.cols * surface.rows
  const { col: cc, row: cr } = craterCentre(surface)
  const scar = new Uint8Array(n)
  const scarCover = new Float32Array(n)
  const molten = new Float32Array(n)
  for (let cell = 0; cell < n; cell++) {
    const col = cell % surface.cols
    const row = Math.floor(cell / surface.cols)
    let dc = Math.abs(col - cc)
    dc = Math.min(dc, surface.cols - dc)
    const d = Math.hypot(dc, row - cr) / radius
    if (d >= 1) {
      continue
    }
    scar[cell] = TERRAIN.scar + 1
    scarCover[cell] = clamp01(1.7 - d)
    molten[cell] = d < 0.45 ? 1 - 0.6 * (d / 0.45) : 0
  }
  return [
    { kind: 'paint', id: 'scar', order: 1, code: scar, cover: scarCover },
    { kind: 'light', id: 'molten', order: 2, level: molten, color: C.lava, when: 'always' },
  ]
}

export function ashLayers(surface: Surface): LayerSpec[] {
  const n = surface.cols * surface.rows
  const ash = new Uint8Array(n)
  const ashCover = new Float32Array(n)
  const dead = new Uint8Array(n)
  for (let cell = 0; cell < n; cell++) {
    if (isLand(surface, cell)) {
      ash[cell] = TERRAIN.regolith + 1
      ashCover[cell] = clamp01(0.8 + 0.6 * (cellHash(cell) - 0.5))
    } else {
      dead[cell] = TERRAIN.basin + 1
    }
  }
  return [
    { kind: 'paint', id: 'ash', order: 1, code: ash, cover: ashCover },
    { kind: 'paint', id: 'deadOcean', order: 2, code: dead },
  ]
}

export function benchLayers(surface: Surface): LayerSpec[] {
  return [lifeLayer(surface, 0.6, 1), cityLightsLayer(surface, 2), satelliteLayer(3)]
}
