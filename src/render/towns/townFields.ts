import { CIV_SHADE_BASE, CIV_SHADE_SCORCH } from '../../surface/biomes'
import { cellHash } from '../../surface/lifePaint'
import { civMarksOf } from '../../surface/markedLand'
import type { PaintLayer } from '../../surface/overlay'
import { TERRAIN } from '../../surface/terrain'
import type { Climate, Surface } from '../../surface/types'
import { STAGE } from '../../systems/civ/config'
import { landOf } from '../relief/landCodes'
import { FARM_CODE } from '../relief/landCodes.constants'
import type { WorldMap, WorldTown } from '../worldMap'
import { sizeClass } from '../worldRoads'
import { CLEARED, FARMABLE, FIELD_SALT, FIELDS_AROUND, FIELDS_CLASS, FIELDS_EDGE, FIELDS_KEPT, FIELDS_WHOLE } from './towns.constants'
import { eraOfStage, townMapOf, townsStanding } from './townSites'

/* The farmland of a people (LB-134), painted over the map its globe is drawn from: round its real towns where the page holds them, else over the open land its picture gives it. It lies only on ground that grows something, and stays when a town is lit or dark. */
const PAINTED = FARM_CODE + 1
const layers = new Map<string, PaintLayer | null>()
const keys = new WeakMap<Uint8Array, number>()
let lands = 0

function idOf(land: Uint8Array): number {
  let key = keys.get(land)
  if (key === undefined) {
    key = ++lands
    keys.set(land, key)
  }
  return key
}

/* The ground fields are laid on: what grows there, and the scars and rivers they leave clear. */
interface Ground {
  land: Uint8Array
  terrain: Uint8Array
  river: Uint8Array
}

const growsAt = ({ land, terrain, river }: Ground, cell: number): boolean => FARMABLE.has(land[cell]) && terrain[cell] !== TERRAIN.scar && !(river[cell] >= 1)

const layerOf = (code: Uint8Array): PaintLayer | null => (code.some((c) => c > 0) ? { id: 'fields', kind: 'paint', order: 0, version: 0, code } : null)

function roundTowns(ground: Ground, map: WorldMap, seed: number): PaintLayer | null {
  const { cols, rows } = map.land
  const code = new Uint8Array(ground.land.length)
  const cleared = CLEARED[map.era] ?? 1
  for (const town of townsWithFields(map)) {
    const reach = FIELDS_AROUND[sizeClass(town.size)]
    const col = town.cell % cols
    const row = (town.cell - col) / cols
    for (let dr = -reach; dr <= reach; dr++) {
      const r = row + dr
      if (r < 0 || r >= rows) {
        continue
      }
      const squeeze = Math.sin(((r + 0.5) * Math.PI) / rows)
      const wide = Math.min(cols >> 1, Math.ceil(reach / Math.max(0.1, squeeze)))
      for (let dc = -wide; dc <= wide; dc++) {
        const far = Math.hypot(dr, dc * squeeze) / (reach + 0.5)
        const cell = r * cols + ((col + dc + cols) % cols)
        if (far < 1 && growsAt(ground, cell) && cellHash(seed ^ FIELD_SALT, cell) < cleared * (FIELDS_WHOLE + (FIELDS_EDGE - FIELDS_WHOLE) * far)) {
          code[cell] = PAINTED
        }
      }
    }
  }
  return layerOf(code)
}

function onOpenLand(ground: Ground, shade: Uint8Array, stage: number, seed: number): PaintLayer | null {
  const share = stage === STAGE.ended ? 0 : CLEARED[eraOfStage(stage)] * FIELDS_WHOLE
  return layerOf(shade.map((code, cell) => (code >= CIV_SHADE_BASE && code < CIV_SHADE_SCORCH && growsAt(ground, cell) && cellHash(seed ^ FIELD_SALT, cell) < share ? PAINTED : 0)))
}

/* The farmland of a world as it is now, by its map wherever the page holds one; the same object while nothing about it changes, null where none is. */
export function fieldsLayerOf(surface: Surface, climate: Climate | undefined, held: WorldMap | null): PaintLayer | null {
  const map = townMapOf(held)
  let last = climate
  while (last?.mix !== undefined) {
    last = last.mix.b.climate
  }
  const marks = last === undefined ? undefined : civMarksOf(last.shade)
  if (climate === undefined || last === undefined || (map === null && (marks === undefined || marks.civ.ice))) {
    return null
  }
  const ground: Ground = { land: landOf(last), terrain: surface.terrain, river: climate.river }
  const by = map ?? last.shade
  const known = latest.get(ground.land)
  if (known !== undefined && known.by === by && known.terrain === ground.terrain && known.river === ground.river) {
    return known.layer
  }
  const key = `${idOf(ground.land)}|${idOf(ground.terrain)}|${idOf(ground.river)}|${map === null ? idOf(last.shade) : mapFields(map)}`
  let hit = layers.get(key)
  if (hit === undefined) {
    hit = map === null ? onOpenLand(ground, last.shade, marks?.civ.stage ?? STAGE.ended, surface.seed) : roundTowns(ground, map, surface.seed)
  }
  layers.delete(key)
  layers.set(key, hit)
  if (layers.size > FIELDS_KEPT) {
    layers.delete(layers.keys().next().value as string)
  }
  latest.set(ground.land, { by, terrain: ground.terrain, river: ground.river, layer: hit })
  return hit
}

const latest = new WeakMap<Uint8Array, { by: object; terrain: Uint8Array; river: Uint8Array; layer: PaintLayer | null }>()
const digests = new WeakMap<WorldMap, string>()

const townsWithFields = (map: WorldMap): readonly WorldTown[] => townsStanding(map).filter((t) => sizeClass(t.size) >= FIELDS_CLASS)

function mapFields(map: WorldMap): string {
  let digest = digests.get(map)
  if (digest === undefined) {
    digest = `${map.era}:${townsWithFields(map).map((t) => `${t.cell}:${sizeClass(t.size)}`).join(' ')}`
    digests.set(map, digest)
  }
  return digest
}
