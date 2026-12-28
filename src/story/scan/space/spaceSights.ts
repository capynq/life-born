import { clamp } from '../../base/math'
import type { Flight } from '../../flight/flight'
import { rigPrepsOf } from '../../globes/rigPreps'
import { isWorth } from '../../rounds/facts'
import { AT_ONCE } from '../../rounds/rounds.constants'
import type { Rock, World } from '../../system/storySystem'
import type { Look, Sight } from '../pick'
import { OLD_SHIP, REACH, ROCKS, STATION, STONE, TELL, type Tell } from './space.constants'
import { tellOf } from './tells'

const SUN_ID = 'sun'
const WORLD_ID = 'world'

/* The world a sight stands for: null for the sun, undefined for a stone and for a dark station. */
export function worldOf({ worlds }: { worlds: readonly World[] }, { id }: Sight): World | null | undefined {
  return id === SUN_ID ? null : id.startsWith(WORLD_ID) ? worlds[Number(id.slice(WORLD_ID.length))] : undefined
}

/* Where the light lies on a large body: under the pointer if it goes so far, else on its near side; from right over it, before her nose. */
function touch(l: Look, x: number, y: number, r: number): { x: number; y: number; wide: boolean; meant?: boolean } {
  const { aim } = l
  const d = Math.hypot(x - l.x, y - l.y)
  const meant = aim !== null && Math.hypot(aim.x - x, aim.y - y) < r
  if (meant && Math.hypot(aim.x - l.x, aim.y - l.y) < l.reach) {
    return { ...aim, wide: true }
  }
  if (d < r) {
    const far = Math.min(REACH.over, r - 1)
    return { x: l.x + Math.cos(l.dir) * far, y: l.y + Math.sin(l.dir) * far, wide: true }
  }
  const e = clamp(r, REACH.least, REACH.most)
  const k = (d - r + Math.min(r, e)) / d
  return { x: l.x + (x - l.x) * k, y: l.y + (y - l.y) * k, wide: false, meant }
}

/* A body as it stands on the picture; only what is disc of it is run over by the light. */
function bodySight(l: Look, id: string, at: { x: number; y: number; r: number }, { model, c, word, use }: Tell, world?: World): Sight {
  const e = clamp(at.r, REACH.least, REACH.most)
  const on = touch(l, at.x, at.y, at.r)
  const dx = on.x - at.x
  const dy = on.y - at.y
  const rounds = world !== undefined && model !== OLD_SHIP.model
  return { ...on, id, rounds, part: rounds && !isWorth(world) ? AT_ONCE : undefined, rx: e, ry: e, model, seed: 0, c, word, use, top: at.y - at.r, cover: (i, j) => Math.hypot(dx + i, dy + j) <= at.r }
}

function rockSight(k: Rock, x: number, y: number, r: number): Sight {
  const word = k.icy ? 'ice' : k.shape % 7 === 0 ? 'iron' : k.shape % 3 === 0 ? 'nickel' : 'silicon'
  const e = Math.max(4, r + STONE.more)
  return { id: `rock${k.shape}`, x, y, rx: e, ry: e, model: 'stone', seed: k.shape, c: ROCKS[word], word }
}

/* All her light can find, in cells of the picture: the sun, the worlds and their moons, and the stones of a belt. `old`: the world that tells of the old ship. */
export function spaceSights(f: Flight, l: Look, old: World | null = null): Sight[] {
  const { lens, system, rocks } = f
  const preps = rigPrepsOf(system)
  const out: Sight[] = []
  const near = (x: number, y: number, r: number): boolean => Math.hypot(x - l.x, y - l.y) - r < l.reach
  const sun = { x: lens.x(0), y: lens.y(0), r: system.sunR * lens.z }
  if (near(sun.x, sun.y, sun.r)) {
    out.push(bodySight(l, SUN_ID, sun, TELL.sun))
  }
  for (const w of system.worlds) {
    const at = { x: lens.x(w.x), y: lens.y(w.y), r: w.r * lens.z }
    if (near(at.x, at.y, at.r)) {
      out.push(bodySight(l, `${WORLD_ID}${w.id}`, at, w === old ? OLD_SHIP : tellOf(w, preps[w.id].prep), w))
    }
  }
  for (const anchor of system.anchors) {
    if (anchor.world === null || anchor.near >= 0.5) {
      continue
    }
    const at = anchor.middle(lens.z)
    const [x, y, r] = [lens.x(at.x), lens.y(at.y), Math.max(STATION.least, STATION.r * anchor.size(lens.z))]
    if (near(x, y, r)) {
      out.push({ id: 'station', x, y, rx: r * 1.6, ry: r * 0.7, seed: 0, ...TELL.silent })
    }
  }
  if (lens.z > STONE.zoom) {
    for (const k of rocks) {
      const x = lens.x(k.x)
      const y = lens.y(k.y)
      if (k.size >= STONE.least && near(x, y, 0)) {
        out.push(rockSight(k, x, y, k.size * lens.z))
      }
    }
  }
  return out
}
