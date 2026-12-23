import { lineInk } from '../render/civInk'
import { STAGE } from '../systems/civ/config'
import { CIV_KIND, CIV_SHADE_RUIN, CIV_SHADE_SCORCH, LIFE_SHADE, civShadeOf } from './biomes'
import { CIV_COVER_STEPS, CIV_MODE, RUIN_COVER, civKeyOf, coverBucketOf, type CivLook } from './civLook'
import { civFieldsOf, type CivFields } from './civFields'
import { cellHash, isDryLand } from './lifePaint'
import { noteCivMarks } from './markedLand'
import type { OrbitSprite } from './overlay'
import { homeRingSprites } from './homeRing'
import { TERRAIN } from './terrain'
import type { Climate, Surface } from './types'

/* How a civilisation shows on its world's globe (LB-9 C6, design 1.2 and 2.3). Its cover (the lit share, which already carries famine, plague, war and the fall) sets how much of a fixed, seeded settlement pattern is painted: a dim tint on settled land by day, lights by night (from a few towns to bright city cores), and at the space age a few dots on a low orbit. Its running pattern then reshapes the marks: a golden age brightens them, a dark age and a stagnation dim them, a war cuts scars, an uprising flickers one region, a broken boom leaves wide blackouts and ruins. A world under the ice shows the same as a glow along its cracks, never a city; a settled world of a civ that lives elsewhere gets a lighter version; an ended civ leaves dark ruins. The inks are cool and dim, so nothing reads as a star. */
interface StageLook {
  /* The share of settled cells that carry a light, of those that are bright city cores, and of the rest that are tinted by day. */
  lit: number
  core: number
  tint: number
}

const STAGE_LOOK: Record<number, StageLook> = {
  [STAGE.settled]: { lit: 0.4, core: 0, tint: 0.5 },
  [STAGE.worldwide]: { lit: 0.55, core: 0.07, tint: 0.35 },
  [STAGE.spacefaring]: { lit: 0.62, core: 0.15, tint: 0.25 },
  [STAGE.starfaring]: { lit: 0.65, core: 0.2, tint: 0.25 },
  [STAGE.inward]: { lit: 0.62, core: 0.15, tint: 0.25 },
}
const COLONY_LOOK: StageLook = { lit: 0.5, core: 0, tint: 0.2 }
const UNCHANGED = -1
const RUIN_TINT = 0.6
const SETTLE_PER_COVER = 1.25
const SETTLE_MAX = 0.7
const COLONY_COVER_MAX = 0.18
const GOLDEN_GROWTH = 1.15
const BOOM_GROWTH = 1.12
const ICE_VEIN_BASE = 0.08
const ICE_VEIN_GROWTH = 0.12
const ICE_COVER_MAX = 0.55
const ICE_CORE_WIDEN = 1.6
const REGION_RADIUS = 0.6
const SCAR_WIDTH = 0.07
const SCAR_REACH = 1.6
const ORBIT_REACH = [1.08, 1.14]
const ORBIT_TILT = [0.3, 0.65]
const ORBIT_PERIOD = [26, 44]
const SALT_ORBIT = 0xb7c3

const SURFACE_KINDS = new Set(['temperate', 'ocean', 'desert', 'frozen', 'super-earth'])
const painted = new WeakMap<Climate, Map<number, Climate>>()

function isSettleable(code: number, floating: boolean): boolean {
  return isDryLand(code) || code === LIFE_SHADE.shoreLand || (floating && code === TERRAIN.shallowWater)
}

function settledShare(civ: CivLook): number {
  const cover = civ.colony ? Math.min(COLONY_COVER_MAX, civ.cover) : civ.stage === STAGE.ended ? RUIN_COVER : civ.cover
  const growth = civ.mode === CIV_MODE.golden ? GOLDEN_GROWTH : civ.mode === CIV_MODE.boom ? BOOM_GROWTH : 1
  return Math.min(SETTLE_MAX, cover * SETTLE_PER_COVER * growth)
}

function litKind(civ: CivLook, f: CivFields, cell: number, look: StageLook, cols: number): number {
  const lit = f.lit[cell] < look.lit
  const core = f.core[cell] < look.core
  const v = f.flick[cell]
  const p = f.patch[cell]
  if (!lit) {
    return (f.lit[cell] - look.lit) / (1 - look.lit) < look.tint ? CIV_KIND.land : UNCHANGED
  }
  const plain = core ? CIV_KIND.bright : CIV_KIND.light
  switch (civ.mode) {
    case CIV_MODE.plague:
      return v < 0.3 ? UNCHANGED : v < 0.75 ? CIV_KIND.dim : CIV_KIND.light
    case CIV_MODE.war:
      return p < 0.4 ? (v < 0.35 ? UNCHANGED : CIV_KIND.dim) : plain
    case CIV_MODE.uprising:
      return f.region[cell] < REGION_RADIUS ? ((cell % cols) + Math.floor(cell / cols)) % 2 === 0 ? CIV_KIND.bright : UNCHANGED : plain
    case CIV_MODE.golden:
      return core || v < 0.75 ? CIV_KIND.bright : CIV_KIND.light
    case CIV_MODE.stagnation:
      return v < 0.6 ? CIV_KIND.dim : plain
    case CIV_MODE.boom:
      return core || v < 0.35 ? CIV_KIND.bright : CIV_KIND.light
    case CIV_MODE.broken:
      return CIV_KIND.dim
    case CIV_MODE.dark:
      return v < 0.7 ? CIV_KIND.dim : plain
    default:
      return plain
  }
}

/* The shade a settled cell takes, 0 to leave it. */
function settledShade(civ: CivLook, f: CivFields, cell: number, look: StageLook, cols: number): number {
  const p = f.patch[cell]
  const v = f.flick[cell]
  if (civ.stage === STAGE.ended) {
    return f.lit[cell] < RUIN_TINT ? CIV_SHADE_RUIN : 0
  }
  if (civ.mode === CIV_MODE.famine && p < 0.3) {
    return 0
  }
  if (civ.mode === CIV_MODE.broken && p < 0.5) {
    return v < 0.45 ? CIV_SHADE_RUIN : 0
  }
  if (civ.mode === CIV_MODE.dark && p < 0.3 && v < 0.7) {
    return CIV_SHADE_RUIN
  }
  const kind = litKind(civ, f, cell, look, cols)
  return kind === UNCHANGED ? 0 : civShadeOf(civ.hue, kind)
}

function paintSurfaceWorld(base: Climate, f: CivFields, civ: CivLook, cols: number): Uint8Array {
  const shade = Uint8Array.from(base.shade)
  const share = settledShare(civ)
  const look = civ.colony ? COLONY_LOOK : (STAGE_LOOK[civ.stage] ?? STAGE_LOOK[STAGE.settled])
  const scarred = civ.mode === CIV_MODE.war
  for (let cell = 0; cell < shade.length; cell++) {
    const was = shade[cell]
    const r = f.rank[cell]
    if (!isSettleable(was, f.floating)) {
      continue
    }
    if (scarred && r < share * SCAR_REACH && f.scar[cell] < SCAR_WIDTH) {
      shade[cell] = CIV_SHADE_SCORCH
    } else if (r < share) {
      const code = settledShade(civ, f, cell, look, cols)
      if (code > 0) {
        shade[cell] = code
      }
    }
  }
  return shade
}

/* A world under the ice: the glow runs along the cracks, in blobs that spread with the cover. The same blackouts and flickers apply; there are no scars and no ruins under a shell. */
function paintIceWorld(base: Climate, f: CivFields, civ: CivLook, cols: number): Uint8Array {
  const shade = Uint8Array.from(base.shade)
  const share = Math.min(1, settledShare(civ) / SETTLE_MAX)
  const look = civ.colony ? COLONY_LOOK : (STAGE_LOOK[civ.stage] ?? STAGE_LOOK[STAGE.settled])
  const width = ICE_VEIN_BASE + ICE_VEIN_GROWTH * Math.min(1, (civ.colony ? Math.min(COLONY_COVER_MAX, civ.cover) : civ.cover) / ICE_COVER_MAX)
  for (let cell = 0; cell < shade.length; cell++) {
    const reach = f.core[cell] < look.core ? width * ICE_CORE_WIDEN : width
    if (f.vein[cell] >= reach || f.blob[cell] >= 0.4 + 0.6 * share) {
      continue
    }
    const kind = litKind(civ, f, cell, { lit: 1, core: look.core, tint: 0 }, cols)
    if (kind !== UNCHANGED && kind !== CIV_KIND.land) {
      shade[cell] = civShadeOf(civ.hue, kind)
    }
  }
  return shade
}

/* The dots on a low orbit (the space age and beyond): a few at the space age, more at the stars, none for a settled world. A dark age or a broken boom halves them. */
function stationsOf(civ: CivLook, seed: number): readonly OrbitSprite[] {
  if (civ.colony || civ.stage === STAGE.ended || civ.stage < STAGE.spacefaring) {
    return NO_ORBITS
  }
  if (civ.ice && civ.stage < STAGE.starfaring) {
    return NO_ORBITS
  }
  let count = civ.stage === STAGE.spacefaring ? 2 + Math.round(Math.max(0, Math.min(1, (civ.cover - 0.45) / 0.1)) * 3) : civ.stage === STAGE.starfaring ? 6 : 3
  if (civ.mode === CIV_MODE.dark || civ.mode === CIV_MODE.broken) {
    count = Math.ceil(count / 2)
  }
  const out: OrbitSprite[] = []
  for (let k = 0; k < count; k++) {
    const h = (slot: number): number => cellHash(seed ^ SALT_ORBIT, k * 8 + slot)
    out.push({
      a: ORBIT_REACH[0] + (ORBIT_REACH[1] - ORBIT_REACH[0]) * h(0),
      tilt: ORBIT_TILT[0] + (ORBIT_TILT[1] - ORBIT_TILT[0]) * h(1),
      phase: 2 * Math.PI * ((k + h(2) * 0.6) / count),
      period: ORBIT_PERIOD[0] + (ORBIT_PERIOD[1] - ORBIT_PERIOD[0]) * h(3),
      glyph: 'dot',
      color: lineInk(civ.hue),
    })
  }
  return out
}

const NO_ORBITS: readonly OrbitSprite[] = []

function kindOf(surface: Surface): string {
  return surface.kind ?? surface.cls
}

/* Whether a civilisation shows on this world: not on one it cannot live on, nor under the ice once it has ended. */
export function paintsCiv(surface: Surface, civ: CivLook | undefined): boolean {
  const kind = kindOf(surface)
  return civ !== undefined && (kind === 'icy-ocean' ? civ.stage !== STAGE.ended : SURFACE_KINDS.has(kind))
}

/* The climate with the civilisation on it, over the life paint: the marks depend on the world's seed and the civ's look, and the result is cached per climate and look, so a frame costs nothing. A look with no civ, or a world a civilisation cannot live on, returns the climate as it is. */
export function civClimate(base: Climate, surface: Surface, civ: CivLook | undefined): Climate {
  if (civ === undefined || !paintsCiv(surface, civ)) {
    return base
  }
  const ice = kindOf(surface) === 'icy-ocean'
  const key = civKeyOf({ ...civ, ice })
  let mine = painted.get(base)
  if (mine === undefined) {
    mine = new Map()
    painted.set(base, mine)
  }
  let hit = mine.get(key)
  if (hit === undefined) {
    const f = civFieldsOf(surface)
    const look = { ...civ, ice, cover: coverBucketOf(civ.cover) / CIV_COVER_STEPS }
    const ring = civ.stage === STAGE.ended ? [] : homeRingSprites(look)
    const orbits = ring.length === 0 ? stationsOf(look, surface.seed) : [...stationsOf(look, surface.seed), ...ring]
    hit = { ...base, shade: ice ? paintIceWorld(base, f, look, surface.cols) : paintSurfaceWorld(base, f, look, surface.cols), ...(orbits.length > 0 ? { orbits } : {}) }
    noteCivMarks(hit.shade, { under: base.shade, civ: look })
    mine.set(key, hit)
  }
  return hit
}
