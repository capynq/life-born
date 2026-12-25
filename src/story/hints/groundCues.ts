import type { Input } from '../flight/input'
import { apart, groundAt, seenAt } from '../hands/bench'
import type { Goal } from '../hands/hullSpots'
import { isBall } from '../hands/things/load'
import { MARK } from '../land/aboard/aboard.constants'
import type { LandScene, Phase } from '../land/landScene'
import { nearestOf } from '../land/footing'
import type { Cell } from '../land/here'
import type { Act, Cue, Place } from './cue'
import { GROUND_CUE } from './hints.constants'
import { Looked } from './looked'

const PLACES: Partial<Record<Phase, Place>> = { down: 'down', low: 'low', foot: 'foot', aboard: 'aboard' }
/* What was done when she went from one of these to the other. */
const STEPS: Record<string, Act> = { 'foot>in': 'aboard', 'aboard>up': 'rise', 'down>up': 'rise', 'aboard>set': 'out', 'low>up': 'rise', 'low>set': 'land' }

/* What can be done now on a ground and aboard, and what of it was done; read off the landing as it stands. */
export class GroundCues {
  private readonly looked = new Looked()
  private phase: Phase = 'none'
  private bore: string | null = null
  private sent = 0
  private slept = false
  private hot: { left: number } | null = null
  private from: Cell | null = null
  private walks = false
  private shore: Cell | null = null
  private due = 0

  constructor(private readonly land: LandScene, private readonly input: Input, private readonly did: (act: Act) => void) {}

  get place(): Place {
    return this.asleep ? 'asleep' : (PLACES[this.land.phase] ?? 'none')
  }

  private get asleep(): boolean {
    const { phase, board } = this.land
    return phase === 'aboard' && (board.sleep.asleep || board.dream.share > 0)
  }

  step(dt: number): void {
    const { land, phase, slept } = this
    this.seek(dt)
    const step = STEPS[`${phase}>${land.phase}`] as Act | undefined
    if (step !== undefined) {
      this.did(step)
    }
    this.phase = land.phase
    this.slept = this.asleep
    if (this.slept && !slept) {
      this.did('sleep')
    }
    if (this.looked.told(land.glass.scan.ray)) {
      this.did('scan')
    }
    this.hands()
    this.walked()
  }

  private hands(): void {
    const { held, loose, torch } = this.land.works.hands
    const bears = held.item?.kind ?? null
    if (this.phase === 'foot' && bears !== null && this.bore === null) {
      this.did(isBall(bears) ? 'scoop' : 'take')
    }
    if (loose.sent.length > this.sent && this.bore !== null && bears === null) {
      this.did(loose.sent.at(-1)?.to === 'hatch' ? 'stow' : 'set')
    }
    this.bore = bears
    this.sent = loose.sent.length
    if (this.hot !== null && this.hot.left === 0) {
      this.did('weld')
      this.hot = null
    }
    this.hot = torch.flame?.seam ?? this.hot
  }

  private walked(): void {
    const { pilot } = this.land.afoot
    if (this.phase !== 'foot') {
      this.from = null
    } else if (this.from === null) {
      this.from = { col: pilot.col, row: pilot.row }
      this.walks = false
    } else if (!this.walks && apart(pilot, this.from) > GROUND_CUE.walked) {
      this.did('walk')
      this.walks = true
    }
  }

  cues(): readonly Cue[] {
    const { phase, glass } = this.land
    if (this.asleep || glass.scan.up.x > 0.1) {
      return []
    }
    const all = phase === 'foot' ? this.foot() : phase === 'aboard' ? this.aboard() : phase === 'low' ? this.low() : []
    return all.filter((k) => k !== null)
  }

  private low(): (Cue | null)[] {
    const { here, ship } = this.land
    return [this.scan(ship), { act: 'land', x: here.x(ship.col), y: here.y(ship.row, ship.col) - ship.z.x - GROUND_CUE.ship }]
  }

  private aboard(): Cue[] {
    const { here, ship } = this.land
    const x = here.x(ship.col)
    const y = here.y(ship.row, ship.col)
    return [{ act: 'sleep', x: x + GROUND_CUE.beside, y: y - 8 }, { act: 'rise', x, y: y - MARK.up - 8 }, { act: 'out', x, y: y + GROUND_CUE.out }]
  }

  private foot(): (Cue | null)[] {
    const { works, afoot, here, ship } = this.land
    const { held, spots } = works.hands
    const { pilot } = afoot
    /* He is on his way to do it, or at it. */
    if (pilot.goal !== null || works.hands.busy) {
      return []
    }
    if (held.item !== null) {
      const to = spots.open(held.item.kind).at(0) ?? 'hatch'
      return [this.onHull(to === 'hatch' ? 'stow' : 'set', to)]
    }
    const seam = spots.seams.find((k) => k.left > 0)
    if (seam !== undefined) {
      return [this.onHull('weld', seam.part)]
    }
    const walk = this.walks ? null : { act: 'walk' as const, x: here.x(pilot.col), y: here.y(pilot.row, pilot.col) - GROUND_CUE.pilot }
    const home = apart(pilot, ship) < GROUND_CUE.home ? { act: 'aboard' as const, x: here.x(ship.col), y: here.y(ship.row, ship.col) - GROUND_CUE.ship } : null
    return [walk, this.take(), this.scoop(), this.scan(pilot), home]
  }

  /* Over the place it is about, but clear of the ship herself. */
  private onHull(act: Act, goal: Goal): Cue {
    const { here, works, ship } = this.land
    const at = works.hands.spots.at(goal)
    const to = { x: here.x(at.x), y: here.flat(at.y) }
    return { act, x: to.x, y: Math.min(to.y - 6, here.y(ship.row, ship.col) - GROUND_CUE.ship), to }
  }

  private onGround(act: Act, at: Cell, over: number): Cue {
    const { here } = this.land
    return { act, x: here.x(at.col), y: here.flat(seenAt(here, at)) - over }
  }

  /* What the pointer is on, in the picture of the ground. */
  private get pointed(): { x: number; y: number } | null {
    const { input, land } = this
    return input.seen && input.byMouse ? { x: input.mx - land.here.x(0), y: input.my - land.here.flat(0) } : null
  }

  private take(): Cue | null {
    const { nearby } = this.land.works.hands
    const at = this.pointed
    const thing = nearby.thing ?? (at === null ? null : nearby.at(at.x, at.y)) ?? this.nearest(this.land.afoot.pilot)
    return thing === null ? null : this.onGround('take', thing, 8)
  }

  /* The water she needs, before he has found his way to it. */
  private seek(dt: number): void {
    const { works, afoot, phase, ports } = this.land
    this.due -= dt
    if (this.due <= 0) {
      this.due = GROUND_CUE.looks
      this.shore = phase === 'foot' && ports.needs.air < GROUND_CUE.thirst ? nearestOf(afoot.pilot, GROUND_CUE.water, (c) => works.bench.water(c) !== null) : null
    }
  }

  private scoop(): Cue | null {
    const { works, here } = this.land
    const at = this.pointed
    const under = at === null ? null : groundAt(here, at.x, at.y)
    const pool = works.hands.nearby.pool ?? (under !== null && works.bench.water(under) !== null ? under : this.shore)
    if (pool === null) {
      return null
    }
    const { pilot } = this.land.afoot
    const cue = { ...this.onGround('scoop', pool, 4), far: works.hands.nearby.pool === null }
    /* Beside him it would cover him: it stands over his head and leads down to the water. */
    return apart(pool, pilot) < GROUND_CUE.pilot ? { ...this.onGround('scoop', pilot, GROUND_CUE.pilot), to: { x: cue.x, y: cue.y + 4 } } : cue
  }

  /* The nearest thing that lies about and is still told nothing of. */
  private scan(from: Cell): Cue | null {
    const thing = this.nearest(from)
    return thing === null ? null : this.onGround('scan', thing, 8)
  }

  private nearest(from: Cell): (Cell & { kind: string }) | null {
    let best: number = GROUND_CUE.near
    let out: (Cell & { kind: string }) | null = null
    for (const k of this.land.works.bench.yard.things) {
      const d = apart(k, from)
      if (d < best && k.air === null) {
        best = d
        out = k
      }
    }
    return out
  }
}
