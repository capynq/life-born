import type { Framebuffer } from '../framebuffer'
import { MAP_INK } from '../civInk'
import { chance } from './ease'
import type { Focus } from './focus'
import { glassInks } from './glassInks'
import { LANE_COUNTED_PX, LANE_END_PX, LANES_LIT, LEAD_LEAST_PX, LEAD_LEVEL, LIGHT_GAP_PX, LIGHT_LOOP_PX, LIGHT_SPEED_PX, LIGHTS_BUSY_KEEP, LIGHTS_MAX, TAIL_END_PX, THREAD_END_PX, THREAD_EVERY_PX, THREADS, THREADS_CHOSEN } from './lanes.constants'

/* Trade and travel on the glass (LB-133): each lane bows from a light to the one its goods run to, and small lights with a tail move along it, closer together the busier the lane is. A light is whole pixels of one ink, on or off by its own fixed number (its place along the lane, the same at every level), never dithered, so none blinks as it moves or as its lane grows busier. */

export interface Lane {
  civ: number
  hue: number
  tone: number
  /* How busy it is: 0 to 3, and the same unrounded for its rank among the lanes in view. */
  level: number
  busy: number
  /* From, to and the point it bows toward. */
  ax: number
  ay: number
  bx: number
  by: number
  mx: number
  my: number
  length: number
  seed: number
  /* How far it has come in, 0 to 1. */
  shown: number
}

const at = { x: 0, y: 0 }

function along(l: Lane, u: number): void {
  const a = (1 - u) * (1 - u)
  const m = 2 * u * (1 - u)
  const c = u * u
  at.x = Math.round(a * l.ax + m * l.mx + c * l.bx)
  at.y = Math.round(a * l.ay + m * l.my + c * l.by)
}

function dot(fb: Framebuffer, x: number, y: number, ink: number): void {
  if (x >= 0 && y >= 0 && x < fb.width && y < fb.height) {
    fb.pixels[y * fb.width + x] = ink
  }
}

const busier = (p: Lane, q: Lane): number => q.busy - p.busy || p.seed - q.seed

/* Each people's busiest lane in view: it always carries its lights, so no people that trades stands still. */
export function leadsOf(lanes: readonly Lane[]): Set<Lane> {
  const best = new Map<number, Lane>()
  for (const l of lanes) {
    const had = best.get(l.civ)
    if (l.length >= LEAD_LEAST_PX && (had === undefined || busier(l, had) < 0)) {
      best.set(l.civ, l)
    }
  }
  return new Set(best.values())
}

/* The busiest lanes and each people's lead, a thread of single dots each; a chosen people's are brighter, and its busiest are whole lines. */
function threads(fb: Framebuffer, lanes: readonly Lane[], leads: ReadonlySet<Lane>, focus: Focus): void {
  const busiest = lanes.filter((l) => l.level > 0).sort(busier)
  const most = lanes.some((l) => focus.of(l.civ) > 0) ? THREADS_CHOSEN : THREADS
  const main = new Set(busiest.filter((l) => focus.of(l.civ) > 0).slice(0, LANES_LIT))
  for (const l of new Set([...busiest.slice(0, most), ...main, ...leads])) {
    const inks = glassInks(l.hue, l.tone)
    const ink = focus.of(l.civ) > 0 ? inks.fill : inks.tint
    const every = main.has(l) ? 1 : THREAD_EVERY_PX
    for (let k = 1; k * every < l.length; k++) {
      const u = (k * every) / l.length
      if (u * l.length < THREAD_END_PX || (1 - u) * l.length < THREAD_END_PX || chance(l.seed, k) >= l.shown) {
        continue
      }
      along(l, u)
      dot(fb, at.x, at.y, ink)
    }
  }
}

/* A light by how busy its lane is: a faint spark on the frontier, a bright one with a long tail on a trunk. */
function tailOf(l: Lane): readonly number[] {
  const i = glassInks(l.hue, l.tone)
  return l.level === 0 ? [i.pale, i.shade] : l.level === 1 ? [i.pale, i.line, i.shade] : [MAP_INK.ship, i.pale, i.shade, i.tint]
}

/* The share of the lights that fit in view. */
export function lightsKept(lanes: readonly Lane[]): number {
  let sum = 0
  for (const l of lanes) {
    sum += (Math.min(l.length, LANE_COUNTED_PX) * l.shown) / LIGHT_GAP_PX[l.level]
  }
  return Math.min(1, LIGHTS_MAX / Math.max(1, sum))
}

/* The moving lights at traffic clock `flow` (seconds, still while the game is paused); returns how many. */
function lights(fb: Framebuffer, lanes: readonly Lane[], leads: ReadonlySet<Lane>, flow: number): number {
  const kept = lightsKept(lanes)
  let drawn = 0
  for (const l of lanes) {
    const tail = tailOf(l)
    const lead = leads.has(l)
    const gap = LIGHT_GAP_PX[lead ? Math.max(l.level, LEAD_LEVEL) : l.level]
    const run = flow * LIGHT_SPEED_PX + (l.seed % 1024)
    const first = -Math.floor(run / gap) * gap
    const share = l.shown * (lead ? 1 : l.level > 1 ? Math.max(kept, LIGHTS_BUSY_KEEP) : kept)
    for (let place = first; place + run <= l.length - LANE_END_PX; place += gap) {
      const d = place + run
      if (d < LANE_END_PX || chance(l.seed, ((place % LIGHT_LOOP_PX) + LIGHT_LOOP_PX) % LIGHT_LOOP_PX) >= share) {
        continue
      }
      drawn++
      for (let t = tail.length - 1; t >= 0; t--) {
        if (d - t >= TAIL_END_PX) {
          along(l, (d - t) / l.length)
          dot(fb, at.x, at.y, tail[t])
        }
      }
    }
  }
  return drawn
}

/* The traffic of the scene; with a people chosen, theirs alone, the others' thinning out as they lose their colour. */
export function drawLanes(fb: Framebuffer, lanes: readonly Lane[], flow: number, focus: Focus): number {
  const seen: Lane[] = []
  for (const l of lanes) {
    const out = Math.max(0, -focus.of(l.civ))
    if (out < 1) {
      seen.push(out > 0 ? { ...l, shown: l.shown * (1 - out) } : l)
    }
  }
  const leads = leadsOf(seen)
  threads(fb, seen, leads, focus)
  return lights(fb, seen, leads, flow)
}

