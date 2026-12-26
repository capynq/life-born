import type { Input } from '../flight/input'
import { OVER } from '../grow/grow.constants'
import { isPiece } from '../grow/grown'
import { groundAt, seenAt } from '../hands/bench'
import type { Goal } from '../hands/hullSpots'
import { isBall, type Item } from '../hands/things/load'
import { MARK } from '../land/aboard/aboard.constants'
import type { LandScene, Phase } from '../land/landScene'
import { nearestOf } from '../land/footing'
import type { Cell } from '../land/here'
import { LEAP } from '../leap/leap.constants'
import { apart } from '../village/lay/lie'
import type { Role } from '../village/roles/role'
import type { Body } from './clear'
import type { Act, Cue, Place } from './cue'
import { GROUND_CUE, type Sign } from './hints.constants'
import { Looked } from './looked'
import { atEdge, isOut } from '../yonder/edge'

const PLACES: Partial<Record<Phase, Place>> = { down: 'down', low: 'low', foot: 'foot', aboard: 'aboard', hop: 'down' }
/* What a gift makes of someone, in one small picture. */
const COMES: Record<Role, Sign> = { smith: 'hammer', carrier: 'drop', gardener: 'flower' }
/* What was done when she went from one of these to the other. */
const STEPS: Record<string, Act> = { 'foot>in': 'aboard', 'aboard>up': 'rise', 'down>up': 'rise', 'aboard>set': 'out', 'low>up': 'rise', 'low>set': 'land', 'aboard>hop': 'go', 'low>hop': 'go' }

/* What can be done now on a ground and aboard, and what of it was done; read off the landing as it stands. */
export class GroundCues {
  private readonly looked = new Looked()
  private phase: Phase = 'none'
  private bore: string | null = null
  private sent = 0
  private slept = false
  private flew = false
  private crossed = false
  private hot: { left: number } | null = null
  private from: Cell | null = null
  private walks = false
  private shore: Cell | null = null
  private due = 0
  /* He stands where only a leap goes on. */
  private edge = false

  constructor(private readonly land: LandScene, private readonly input: Input, private readonly did: (act: Act) => void) {}

  get place(): Place {
    const { phase, afoot } = this.land
    if (phase === 'foot' && afoot.pilot.springs) {
      return 'sprung'
    }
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
    this.leaps()
  }

  /* Up and down again, and over something he could not have walked. */
  private leaps(): void {
    const { afoot, here } = this.land
    const { aloft, col, row } = afoot.pilot
    if (aloft && !this.flew) {
      this.did('spring')
      this.crossed = false
    } else if (!aloft && this.flew && this.crossed && !isOut(here, afoot.pilot)) {
      this.did('over')
    }
    this.crossed = aloft && !afoot.springs.fling.on && (this.crossed || isOut(here, { col, row }))
    this.flew = aloft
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
    if (this.bore !== null && bears === null && loose.sent.length === this.sent && this.phase === 'foot' && this.villager() !== null) {
      this.did('give')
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
    const clear = phase === 'foot' ? this.bodies() : undefined
    return all.filter((k) => k !== null).map((k) => (clear === undefined ? k : { ...k, clear }))
  }

  private low(): (Cue | null)[] {
    const { here, ship } = this.land
    return [this.smoke(), this.scan(ship), { act: 'land', x: here.x(ship.col), y: here.y(ship.row, ship.col) - ship.z.x - GROUND_CUE.ship }]
  }

  private aboard(): (Cue | null)[] {
    const { here, ship } = this.land
    const x = here.x(ship.col)
    const y = here.y(ship.row, ship.col)
    return [this.smoke(), { act: 'sleep', x: x + GROUND_CUE.beside, y: y - 8 }, { act: 'rise', x, y: y - MARK.up - 8 }, { act: 'out', x, y: y + GROUND_CUE.out }]
  }

  private foot(): (Cue | null)[] {
    const { works, afoot, here, ship } = this.land
    const { held, spots } = works.hands
    const { pilot } = afoot
    /* He is on his way to do it, or at it, or in the air. */
    if (pilot.goal !== null || pilot.aloft || works.hands.busy) {
      return []
    }
    if (held.item !== null) {
      const to = spots.open(held.item.kind).at(0) ?? 'hatch'
      const hull = this.onHull(to === 'hatch' ? 'stow' : 'set', to, isPiece(held.item.kind) ? OVER.aside : 0)
      const lay = afoot.springs.vain ? this.overHim('lay') : null
      return [lay, this.give(held.item), hull]
    }
    const seam = spots.seams.find((k) => k.left > 0)
    if (seam !== undefined) {
      return [this.onHull('weld', seam.part)]
    }
    const walk = this.walks ? null : this.onGround('walk', pilot, -GROUND_CUE.under)
    const home = apart(pilot, ship) < GROUND_CUE.home ? { act: 'aboard' as const, x: here.x(ship.col), y: here.y(ship.row, ship.col) - GROUND_CUE.ship } : null
    const leap = afoot.springs.may(works) ? this.overHim(this.edge ? 'over' : 'spring') : null
    return [walk, leap, this.take(), this.scoop(), this.scan(pilot), this.smoke(), home]
  }

  /* He himself, and the one of the others he has to do with. */
  private bodies(): Body[] {
    const { here, works: { hands: { held } } } = this.land
    const body = (at: Cell, half: number, high: number): Body => ({ x: here.x(at.col), y: here.y(at.row, at.col) + 2, half, high })
    const { pilot } = this.land.afoot
    const { half, high, laden } = GROUND_CUE.body
    const who = held.item === null ? this.villager() : (this.land.villages.folk.waits(held.item)?.at ?? this.villager())
    return [body(pilot, half, held.item === null ? high : laden), ...(who === null ? [] : [body(who, GROUND_CUE.other.half, GROUND_CUE.other.high)])]
  }

  /* Over the head of the one who waits for it, and what would come of it; for shy ones over the nearest. */
  private give(item: Item): Cue | null {
    const { villages: { folk }, afoot: { pilot }, ship } = this.land
    const waits = folk.waits(item)
    const who = isPiece(item.kind) ? null : (waits?.at ?? this.villager())
    return who === null || (waits !== null && waits.role === null) || apart(pilot, who) >= apart(pilot, ship) ? null : { ...this.onGround('give', who, GROUND_CUE.folk), ...(waits?.role == null ? {} : { sign: COMES[waits.role] }) }
  }

  /* Smoke far off, where someone lives. */
  private smoke(): Cue | null {
    const { afar } = this.land.villages
    return afar.share < 1 ? null : { act: 'go', x: afar.foot.x, y: afar.foot.y - GROUND_CUE.smoke }
  }

  /* The nearest of those who live here, if one is near. */
  private villager(): Cell | null {
    const { villages, afoot } = this.land
    const near = villages.folk.all.filter((k) => !k.hidden && apart(k, afoot.pilot) < GROUND_CUE.near)
    return near.reduce<Cell | null>((best, k) => (best === null || apart(k, afoot.pilot) < apart(best, afoot.pilot) ? k : best), null)
  }

  private overHim(act: Act): Cue {
    return this.onGround(act, this.land.afoot.pilot, GROUND_CUE.pilot)
  }

  /* Over the place it is about, but clear of the ship herself, and `aside` of the sockets that are seen there. */
  private onHull(act: Act, goal: Goal, aside = 0): Cue {
    const { here, works, ship } = this.land
    const at = works.hands.spots.at(goal)
    const to = { x: here.x(at.x), y: here.flat(at.y) }
    return { act, x: to.x + aside, y: Math.min(to.y - 6, here.y(ship.row, ship.col) - GROUND_CUE.ship), to }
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
      const { springs, pilot } = afoot
      this.edge = phase === 'foot' && pilot.springs && atEdge(this.land.here, pilot, LEAP.stand * springs.leap.lasts(true))
      this.shore = phase === 'foot' && ports.needs.air < GROUND_CUE.thirst ? nearestOf(afoot.pilot, GROUND_CUE.water, (c) => works.bench.water(c) !== null) : null
    }
  }

  /* Not while any of those who live here are about him, or come to him with something. */
  private scoop(): Cue | null {
    const { works, here, villages: { folk }, afoot: { pilot: him } } = this.land
    if (folk.all.some((k) => !k.hidden && (k.bears !== null || apart(k, him) < GROUND_CUE.company))) {
      return null
    }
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
      if (d < best && k.air === null && !(k.laid === true && this.land.villages.folk.among(k))) {
        best = d
        out = k
      }
    }
    return out
  }
}
