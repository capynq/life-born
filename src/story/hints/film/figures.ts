import type { RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { airLegs } from '../../leap/airPose'
import { springRows } from '../../leap/paintSprings'
import type { Pilot } from '../../land/pilot/pilot'
import type { Hurts } from '../../hurt/hurts'
import { marked } from '../../hurt/look'
import { maskedRows } from '../../suit/look/small'
import { ASTRIDE, BODY, GLASS_LIGHT, INKS, LEGS, OUTLINE, type Facing } from '../../land/pilot/pilot.constants'
import { EDGE, FOOT, GROWN, HAIR, LEG, LEGS as STEPS, PLAIN, SKINS } from '../../village/folk/folk.constants'
import { paintRole } from '../../village/roles/paintRole'
import type { Role } from '../../village/roles/role'
import { CRAFT } from './film.constants'
import type { Stage } from './stage'

interface Pose {
  face?: Facing
  /* Strides since he set out; none, and he stands. */
  gait?: number
  left?: boolean
  /* His arms are up, under what he bears. */
  arms?: boolean
  /* Off the ground: how fast he goes up, below 0 down. */
  lift?: number
  springs?: boolean
  /* Bent down on his knees. */
  bent?: boolean
  /* On the back of a beast. */
  sits?: boolean
  hurts?: Pick<Hurts, 'marks'>
  mask?: boolean
}

/* The rows of a figure with his feet at y, in an outline. */
function rowsOn(s: Screen, rows: readonly string[], inks: Readonly<Record<string, RGB>>, edge: RGB, x: number, y: number, left: boolean): void {
  const wide = rows[0].length
  const at = (i: number, j: number): RGB | undefined => inks[rows[j]?.[left ? wide - 1 - i : i] ?? '.']
  const x0 = Math.round(x - (wide - 1) / 2)
  const y0 = Math.round(y) - rows.length + 1
  for (let j = -1; j <= rows.length; j++) {
    for (let i = -1; i <= wide; i++) {
      const c = at(i, j)
      if (c !== undefined) {
        s.ink(x0 + i, y0 + j, c)
      } else if (j < rows.length && (at(i - 1, j) ?? at(i + 1, j) ?? at(i, j - 1) ?? at(i, j + 1)) !== undefined) {
        s.ink(x0 + i, y0 + j, edge, 0.62)
      }
    }
  }
}

const ABOVE = ['...........', '...........', '...........'] as const

/* His arms up beside the helmet, as he bears things on every ground. */
function raised(rows: readonly string[], side: boolean): string[] {
  return [...ABOVE, ...rows].map((row, k) => {
    const j = k - ABOVE.length
    return Array.from(row, (c, i) => {
      if (side) {
        return j <= 7 && (i === 4 || i === 5) && (j < 0 || j > 5) ? (j < -1 ? 'b' : 'w') : c
      }
      return i > 1 && i < 9 ? c : j > 8 ? '.' : j < -1 ? 'b' : i < 2 ? 'w' : 's'
    }).join('')
  })
}

/* The pilot himself, his feet at x, y. */
export function hero({ s }: Stage, x: number, y: number, { face = 'side', gait = 0, left = false, arms = false, lift, springs = false, bent = false, sits = false, hurts, mask = false }: Pose = {}): void {
  const kind = face === 'side' ? 'side' : 'front'
  const step = Math.floor(gait * 4) % 4
  const legs = sits ? ASTRIDE[kind] : lift === undefined ? LEGS[kind][step] : airLegs({ face, lift } as Pilot)
  const rows = [...marked([...BODY[face], ...legs.slice(bent ? 2 : 0)], face, hurts ?? null)]
  if (springs) {
    rows.push(...springRows(rows[rows.length - 1], { aloft: lift !== undefined, bend: bent ? 1 : 0 } as Pilot))
  }
  const up = gait > 0 && step % 2 === 1 ? 1 : 0
  const tucked = sits ? LEGS[kind][0].length - legs.length : 0
  const worn = mask ? maskedRows(rows, face) : rows
  rowsOn(s, arms ? raised(worn, face === 'side') : worn, INKS, OUTLINE, x, y - up - tucked, left)
  if (face !== 'back' && !mask) {
    s.glow(x + (face === 'side' ? (left ? -3 : 3) : 0), y - rows.length + 5 - up - tucked, 9, GLASS_LIGHT, 0.4, 4)
  }
}

/* So high over his feet a thing is that he bears. */
export const BORNE = 25

const CLOTH: Readonly<Record<string, RGB>> = { h: HAIR[1], H: HAIR[0], s: SKINS[1], S: SKINS[2], c: PLAIN[0], d: PLAIN[1], b: EDGE, l: LEG, L: LEG, f: FOOT }

/* One of those who live on the worlds; with a craft he wears its colour and has its tools. */
export function person({ s }: Stage, x: number, y: number, left: boolean, role: Role | null = null): void {
  const rows = [...GROWN.side, ...STEPS.side[0]]
  rowsOn(s, rows, role === null ? CLOTH : { ...CLOTH, ...CRAFT }, EDGE, x, y, left)
  paintRole(s, { role, load: null, bears: null, does: 'stand', since: 0, face: 'side', gait: 0, looks: { dye: CRAFT } }, { cx: Math.round(x), y: Math.round(y) - rows.length + 1, way: left ? -1 : 1 })
}
