import { astride } from '../beasts/hints/cue'
import { ANSWER } from '../dash/answer/answer.constants'
import { blaze, flees, fling, isGone, isLost } from '../danger/cues'
import type { Input } from '../flight/input'
import { KEYS } from '../flight/keys.constants'
import { groundAt } from '../hands/bench'
import { ARM } from '../hands/hands.constants'
import { boards } from '../hands/press/reach'
import { isBall, type Load } from '../hands/things/load'
import { dueSeam } from '../hands/weld/meant'
import type { Seam } from '../hands/weld/seam'
import { MARK } from '../land/aboard/aboard.constants'
import { LOW } from '../land/land.constants'
import type { LandScene, Phase } from '../land/landScene'
import { swing } from '../land/line/hints/cue'
import { nearestOf } from '../land/footing'
import type { Cell } from '../land/here'
import { LEAP } from '../leap/leap.constants'
import { apart } from '../village/lay/lie'
import { bodiesOf, gasps, isLaid, nearestThing, villagerBy } from './near/about'
import { burden } from './near/burden'
import { Irons } from './near/irons'
import { dam, lead } from '../river/hints/cues'
import { mend } from '../hurt/hints/cue'
import { aside } from '../hunters/hints/cue'
import { SuitCues } from '../suit/hints/cues'
import { wakes } from '../rod/hints/cue'
import type { Act, Cue, Place, Toward } from './cue'
import { isScan } from './echo/holds'
import { GROUND_CUE } from './hints.constants'
import { Looked } from './looked'
import { Visits } from './road/visits'
import { Placing } from './placing'
import { alongOf } from './legs'
import { isOut, overEdge } from '../yonder/edge'

const PLACES: Partial<Record<Phase, Place>> = { down: 'down', low: 'low', foot: 'foot', aboard: 'aboard', hop: 'down', in: 'aboard', up: 'fly' }
/* What was done when she went from one of these to the other. */
const STEPS: Record<string, Act> = { 'foot>in': 'aboard', 'aboard>up': 'rise', 'down>up': 'rise', 'aboard>set': 'out', 'aboard>low': 'lift', 'low>up': 'rise', 'aboard>hop': 'go', 'low>hop': 'go' }

/* What can be done now on a ground and aboard, and what of it was done; read off the landing as it stands. */
export class GroundCues {
  private readonly looked = new Looked()
  private readonly at: Placing
  private readonly suits: SuitCues
  private phase: Phase = 'none'
  private bore: Load | null = null
  private sent = 0
  private slept = false
  private flew = false
  /* She came down and he has not stood there yet. */
  private comes = false
  private crossed = false
  /* A beast bears him, and it is in the air. */
  private sat = false
  private bounds = false
  private hot: { left: number } | null = null
  private from: Cell | null = null
  private walks = false
  /* The nearest water, and that he is led to it: while his air is no longer full, until he brought her enough. */
  shore: Cell | null = null
  private thirsts = false
  private brought = false
  private due = 0
  /* He stands where only a leap goes on, and that way it goes. */
  private edge: Toward | null = null
  /* How often the rock that falls was pushed. */
  private pushed = 0
  /* How many streams he has set free on this ground: while they are new, no hint for a ball of water lies over them. */
  private streams = 0
  /* Seconds he has been away from a part that is set and not welded. */
  private leftS = 0
  private readonly visits = new Visits()
  readonly irons: Irons

  constructor(private readonly land: LandScene, private readonly input: Input, private readonly did: (act: Act) => void) {
    this.at = new Placing(land)
    this.irons = new Irons(land)
    this.suits = new SuitCues(land, this.at, did)
  }

  get place(): Place {
    const { phase, ship } = this.land
    if (phase === 'set') {
      return ship.z.x > LOW.free ? 'low' : 'foot'
    }
    if (phase === 'foot' && this.land.afoot.pilot.sits) {
      return 'rides'
    }
    if (phase === 'foot' && this.land.afoot.pilot.springs) {
      return 'sprung'
    }
    if (isLost(this.land)) {
      return 'none'
    }
    return this.asleep ? (this.land.board.sleep.held ? 'asleep' : 'none') : (PLACES[this.land.phase] ?? 'none')
  }

  private get asleep(): boolean {
    const { phase, board } = this.land
    return phase === 'aboard' && (board.sleep.asleep || board.dream.share > 0)
  }

  step(dt: number): void {
    const { land, phase, slept } = this
    const pushed = land.danger.rock?.pushed ?? 0
    if (pushed > this.pushed) {
      this.did('fling')
    }
    this.pushed = pushed
    this.seek(dt)
    this.at.guide.step(dt)
    const step = STEPS[`${phase}>${land.phase}`] as Act | undefined
    if (step !== undefined) {
      this.did(step)
    }
    this.comes ||= land.phase === 'down' || land.phase === 'low'
    if (this.comes && land.phase === 'foot') {
      this.comes = false
      this.did('land')
    }
    this.phase = land.phase
    this.slept = this.asleep
    if (this.slept && !slept) {
      this.did('sleep')
    }
    if (this.looked.told(land.glass.scan.ray)) {
      this.did('scan')
    }
    if (this.visits.step(land)) {
      this.did('visit')
    }
    this.turned()
    this.hands()
    this.walked()
    this.leaps()
    this.suits.step(dt)
    this.borne()
    if (land.works.line.bit) {
      this.did('line')
    }
    const { hands: { rod } } = land.works
    if (rod.blew) {
      rod.blew = false
      this.did('shock')
    }
    if (land.hunters.dodged) {
      land.hunters.dodged = false
      this.did('aside')
    }
    if (land.ashore.care.done) {
      land.ashore.care.done = false
      this.did('mend')
    }
  }

  /* One more was set free: out of its lake, whose stone was pushed or cracked, or led by her fire. */
  private turned(): void {
    const { live, stone } = this.land.rivers
    if (live.length > this.streams) {
      this.did(live.at(-1)?.lake == null ? 'lead' : stone?.ice === true ? 'crack' : 'turn')
    }
    this.streams = live.length
  }

  /* Borne by a beast that leapt, or whose back he has just left. */
  private borne(): void {
    const { afoot: { pilot: { sits } }, dealings: { riding: { who } } } = this.land
    const bounds = who?.aloft === true
    if (bounds && !this.bounds) {
      this.did('bound')
    }
    if (this.sat && !sits && this.phase === 'foot') {
      this.did('dismount')
    }
    this.bounds = bounds
    this.sat = sits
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
    const poured = this.poured(bears)
    if (poured) {
      this.did('douse')
    }
    if (loose.sent.length > this.sent && this.bore !== null && bears === null) {
      const stows = loose.sent.at(-1)?.to === 'hatch'
      this.brought ||= stows && this.bore === 'water'
      this.did(stows ? 'stow' : 'set')
    }
    if (!poured && this.bore !== null && bears === null && loose.sent.length === this.sent && this.phase === 'foot') {
      if (isLaid(this.land, this.bore)) {
        this.did('lay')
      } else if (villagerBy(this.land) !== null) {
        this.did('give')
      }
    }
    /* Or it went up the ladder with him. */
    if (this.bore !== null && bears === null && this.phase === 'in') {
      this.brought ||= this.bore === 'water'
      this.did('stow')
    }
    this.bore = bears
    this.sent = loose.sent.length
    if (this.hot !== null && this.hot.left === 0) {
      this.did('weld')
      this.hot = null
    }
    this.hot = torch.flame?.seam ?? this.hot
  }

  /* The water left his hands where a house burns. */
  private poured(bears: Load | null): boolean {
    return this.bore !== null && isBall(this.bore) && bears === null && this.phase === 'foot' && blaze(this.land) !== null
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
    const { phase, glass, danger, board } = this.land
    if (this.asleep || this.land.ashore.falling.on || isLost(this.land) || glass.scan.up.x > 0.1 || (phase === 'aboard' && board.steering.sign.left)) {
      return []
    }
    if (phase === 'foot' && danger.alarm) {
      return this.land.afoot.pilot.sits ? [] : fling(this.land).map((k) => ({ ...k, need: 'now', clear: bodiesOf(this.land) }))
    }
    /* While one comes at him nothing else is told. */
    const all = phase === 'foot' && this.land.hunters.near !== null ? [aside(this.land, this.at)] : phase === 'foot' ? this.suits.alone ?? [...this.suits.cues(), ...this.foot()] : phase === 'aboard' ? this.aboard() : phase === 'low' ? this.low() : []
    const clear = phase === 'foot' ? bodiesOf(this.land) : undefined
    return all.filter((k) => k !== null).map((k) => (clear === undefined ? k : { ...k, clear }))
  }

  /* The scanner in his hand or hers, and the sleep. */
  holds(code: string): Cue | null {
    const { phase, here, ship, ports: { input } } = this.land
    if (isScan(code) && (phase === 'foot' || phase === 'low')) {
      return phase === 'foot' ? { ...this.at.overHim('scan'), clear: bodiesOf(this.land) } : { act: 'scan', x: here.x(ship.col), y: here.y(ship.row, ship.col) - ship.z.x - GROUND_CUE.ship }
    }
    if (phase === 'foot' && (code === KEYS.hand[0] || (code === 'Left' && this.land.afoot.on({ x: input.mx, y: input.my })))) {
      return this.suits.held
    }
    const lies = code === KEYS.hop[0] || (code === 'Left' && ship.isAt(here, input.mx, input.my) && !ship.isMark(here, input.mx, input.my))
    return phase === 'aboard' && !this.asleep && lies ? this.sleep : null
  }

  private get sleep(): Cue {
    const { here, ship } = this.land
    const y = here.y(ship.row, ship.col)
    return { act: 'sleep', x: here.x(ship.col) + GROUND_CUE.beside, y: y - 8, hang: y + GROUND_CUE.out }
  }

  private low(): (Cue | null)[] {
    const { here, ship, fire, landfall } = this.land
    if (fire.on) {
      return []
    }
    if (isGone(this.land)) {
      return [{ act: 'rise', need: 'now', x: here.x(ship.col), y: here.y(ship.row, ship.col) - ship.z.x - GROUND_CUE.ship }]
    }
    return [lead(this.land), this.visit(), this.scan(ship), landfall.atSea ? null : { act: 'land', film: 'down', x: here.x(ship.col), y: here.y(ship.row, ship.col) - ship.z.x - GROUND_CUE.ship }]
  }

  private aboard(): (Cue | null)[] {
    const { here, ship } = this.land
    const x = here.x(ship.col)
    const y = here.y(ship.row, ship.col)
    return [this.visit(), this.sleep, { act: 'lift', x: x - GROUND_CUE.beside, y: y - 8, hang: y + GROUND_CUE.out }, { act: 'rise', x, y: y - MARK.up - 8 }, { act: 'out', x, y: y + GROUND_CUE.out, hang: y + GROUND_CUE.out }]
  }

  private foot(): (Cue | null)[] {
    const { works, afoot, danger } = this.land
    const { pilot } = afoot
    /* On a beast's back the keys are the beast's. */
    if (pilot.sits) {
      return astride(this.land, this.at, () => this.home('now'))
    }
    /* He is on his way to do it, or at it, or in the air. */
    if (pilot.goal !== null || pilot.aloft || works.hands.busy) {
      return []
    }
    if (flees(this.land)) {
      return [this.home('now')]
    }
    const { item } = works.hands.held
    const well = mend(this.land, this.at, () => this.home('soon'))
    if (item !== null) {
      return well !== null ? [well] : burden(this.land, this.at, item, gasps(this.land) ? this.shore : null)
    }
    const water = blaze(this.land) === null ? null : this.scoop(true)
    if (water !== null) {
      return [water]
    }
    if (well !== null && well.far !== true) {
      return [well]
    }
    const { open } = works.hands.torch
    const beside = [dam(this.land, this.at), this.take(), swing(this.land, this.at), wakes(this.land, this.at), danger.passed ? null : this.scoop()]
    /* A part that is set and not welded hides nothing he stands beside, only what leads him elsewhere, and that not for long. */
    if (open !== undefined && this.leftS < GROUND_CUE.left) {
      return [this.seam(open), ...beside.filter((k) => k?.far !== true || k.close === true)]
    }
    const walk = this.walks ? null : this.at.under(this.at.onGround('walk', pilot, -GROUND_CUE.under))
    const leap = afoot.springs.may(works) ? { ...this.at.overHim(this.edge === null ? 'spring' : 'over'), toward: this.edge ?? undefined } : null
    return [well, open === undefined ? null : this.seam(open), walk, leap, ...beside, this.scan(pilot), this.visit(), this.home()]
  }

  /* A part is set and not yet welded. By her one of them has its sign, and it stays: he steps to it himself. From farther off only the key leads back. */
  private seam(open: Seam): Cue | null {
    const { hands } = this.land.works
    const { spots } = hands
    const due = dueSeam(hands)
    const weld: Cue = { ...this.at.onHull('weld', (due ?? open).part), far: false }
    return due !== undefined ? { ...weld, stays: true } : this.at.led({ ...weld, way: 'seam', still: apart(this.land.afoot.pilot, this.land.ship) > GROUND_CUE.byHer }, spots.stand(open.part), GROUND_CUE.stand)
  }

  /* The hand's key, where it takes him aboard; else he is led to her ladder and up it, from `anywhere` if he needs it. */
  private home(need?: Cue['need'], anywhere = need !== undefined): Cue | null {
    const { works: { hands }, afoot: { pilot, door }, here, ship } = this.land
    const cue: Cue = { act: 'aboard', need, way: 'home', far: false, off: apart(pilot, door), x: here.x(ship.col), y: here.y(ship.row, ship.col) - GROUND_CUE.ship }
    return boards(hands) ? cue : anywhere || apart(pilot, ship) < GROUND_CUE.home ? this.at.home(cue) : null
  }

  /* The mark at the edge, where someone lives out of sight. On foot he walks to those of this ground; to all others she flies, and he goes to her first. */
  private visit(): Cue | null {
    const { villages: { afar }, near, phase } = this.land
    if (afar.share < 1) {
      return null
    }
    if (phase !== 'foot' || afar.whose?.hamlet !== null) {
      return { act: 'visit', x: afar.foot.x, y: afar.foot.y - GROUND_CUE.mark / near.z }
    }
    const up = this.home(undefined, true)
    return up && { ...up, act: 'visit', film: 'aboard' }
  }

  /* What the pointer is on, in the picture of the ground. */
  private get pointed(): { x: number; y: number } | null {
    const { input, land } = this
    return input.seen && input.byMouse ? { x: input.mx - land.here.x(0), y: input.my - land.here.flat(0) } : null
  }

  private take(): Cue | null {
    const { nearby } = this.land.works.hands
    const at = this.pointed
    const { dropped } = this.land.ashore
    const iron = this.irons.next
    const thing = nearby.thing ?? (at === null ? null : nearby.at(at.x, at.y)) ?? dropped ?? iron ?? nearestThing(this.land, this.land.afoot.pilot)
    if (thing === null) {
      return null
    }
    const cue: Cue = { ...this.at.byThing('take', thing, 8), load: thing.kind, far: false, asked: thing === iron || thing === dropped }
    if (thing === nearby.thing) {
      return cue
    }
    const led = this.at.led(cue, thing, ARM.reach)
    if (led === null && this.at.guide.cut('take')) {
      if (thing === dropped) {
        this.land.ashore.leaves()
      } else if (thing === iron) {
        this.irons.passes(thing)
      }
    }
    return led
  }

  /* The water she needs, before he has found his way to it. */
  private seek(dt: number): void {
    const { works, afoot, phase, ports } = this.land
    const { within, open } = works.hands.torch
    this.leftS = open === undefined || open === within ? 0 : this.leftS + dt
    this.due -= dt
    if (this.due <= 0) {
      this.due = GROUND_CUE.looks
      const { springs, pilot } = afoot
      const over = phase === 'foot' && pilot.springs ? overEdge(this.land.here, pilot, LEAP.stand * springs.leap.lasts(true)) : null
      this.edge = over === null ? null : alongOf(Math.cos(over), Math.sin(over))
      this.brought &&= this.place !== 'fly' && phase !== 'down' && phase !== 'none'
      this.thirsts = ports.needs.air < (this.brought ? ANSWER.well : GROUND_CUE.thirst)
      this.shore = phase === 'foot' ? nearestOf(afoot.pilot, GROUND_CUE.water, (c) => works.bench.water(c) !== null) : null
    }
  }

  /* Until he first mended her the iron goes before the water, unless her air is all but gone. Not while any of those who live here are about him, or come to him with something, unless a house of theirs burns. */
  private scoop(burns = false): Cue | null {
    const { works, here, villages: { folk }, afoot: { pilot: him } } = this.land
    if (!burns && (this.streams > 0 || folk.all.some((k) => !k.hidden && (k.bears !== null || apart(k, him) < GROUND_CUE.company)))) {
      return null
    }
    const at = this.pointed
    const under = at === null ? null : groundAt(here, at.x, at.y)
    const pool = works.hands.nearby.pool ?? (under !== null && works.bench.water(under) !== null ? under : burns || this.thirsts ? this.shore : null)
    if (pool === null) {
      return null
    }
    const { pilot } = this.land.afoot
    const by: Cue = { ...this.at.byThing('scoop', pool, 4), load: works.bench.water(pool) ?? undefined, far: false, need: burns ? 'now' : gasps(this.land) ? 'soon' : undefined }
    const cue = pool === works.hands.nearby.pool ? by : this.at.led(by, pool, ARM.pool)
    if (cue === null) {
      return null
    }
    /* Beside him it would cover him: it stands over his head and leads down to the water. */
    return apart(pool, pilot) < GROUND_CUE.pilot ? { ...cue, ...this.at.onGround('scoop', pilot, GROUND_CUE.pilot), hang: undefined, to: { x: cue.x, y: cue.y + 4 } } : cue
  }

  /* The nearest thing that lies about and is still told nothing of. */
  private scan(from: Cell): Cue | null {
    const thing = nearestThing(this.land, from)
    return thing === null ? null : { ...this.at.byThing('scan', thing, 8), load: thing.kind }
  }
}
