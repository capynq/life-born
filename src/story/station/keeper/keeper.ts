import { mix } from '../../base/math'
import type { Hurts } from '../../hurt/hurts'
import type { Input } from '../../flight/input'
import { KEYS } from '../../flight/keys.constants'
import type { Faults } from '../faults/faults'
import type { GuardKept } from '../kept'
import type { Plan, Spot } from '../plans/plan'
import type { Worn } from '../line/find'
import type { Walker } from '../walk/walker'
import { Eye } from './eye'
import { Grip } from './grip'
import { Hiding } from './hiding'
import { Space } from './house/space'
import { HOMES, type Home } from './homes.constants'
import { EYE, HIDE, NOISE, PACE, TOUCH } from './keeper.constants'
import { Mind } from './mind'
import { Noise } from './noise'
import { Panes } from './panes'
import { Round, type Task } from './round'
import { Warm } from './warm/warm'
import { DARKNESS } from './ways/ways.constants'
import { Ways } from './ways/ways'

interface With {
  kept: GuardKept
  seed: number
  plan: Plan
  walker: Walker
  faults: Faults | null
  hurts: Hurts | null
  calm: boolean
  gear?: Worn
}

/* His hand's key or his hand itself. All of it is taken here, so that no press of it sends him off once he is out again. */
const pulls = (input: Input): boolean => [input.took(KEYS.hand[0]), input.grip(), input.click()].includes(true)

/* The keys that lead him away. */
const walks = (input: Input): boolean => input.down(...KEYS.right) !== input.down(...KEYS.left) || input.down(KEYS.hop[0]) === 1 || input.down(...KEYS.ahead) === 1

/* The old one that keeps house in a dead station for people long gone, and what is left of its round where it does not hunt. */
export class Keeper {
  readonly home: Home
  /* What it does by the seed of its station, whether one meets it or not. */
  readonly tasks: readonly Task[]
  readonly panes: Panes
  /* One meets it here. */
  readonly awake: boolean
  readonly mind: Mind
  readonly eye: Eye
  readonly noise: Noise
  readonly hiding: Hiding
  readonly grip: Grip
  /* What helps him past it, where one meets it. */
  readonly ways: Ways | null
  t = 0
  private touched = false
  private readonly warms = new Warm()
  /* So long its light has been on his legs by now. */
  private litS = 0
  /* The last noise it heard, for the picture. */
  heard: Spot | null = null

  constructor(readonly at: With) {
    const { kept, seed, plan, hurts, walker, gear } = at
    this.home = HOMES[plan.kind === 'yard' ? 'watch' : plan.kind]
    const space = Space.of(plan, this.home)
    this.noise = new Noise(space)
    const round = new Round(this.home, seed)
    this.tasks = round.tasks
    this.awake = kept.hunts
    this.panes = new Panes(this.home.panes)
    this.mind = new Mind(this.home, round)
    this.eye = new Eye(plan, space)
    this.hiding = new Hiding(this.home)
    this.grip = new Grip(space, plan, hurts)
    this.ways = kept.hunts ? new Ways({ home: this.home, kept, walker, mind: this.mind, noise: this.noise, space, gear }) : null
  }

  /* It has him just now. */
  get has(): boolean {
    return this.grip.has
  }

  /* The light of its house is back, by his hand: that of its own room, or where that never went out, of all the others. */
  get warm(): boolean {
    const { at: { faults }, home: { rooms } } = this
    const dead = faults?.broken.dead ?? []
    const own = dead.filter((k) => rooms.includes(k.room))
    return dead.length > 0 && (own.length > 0 ? own : dead).every((k) => faults?.livesIn(k.room)?.all === true)
  }

  /* It looks for him. */
  get hunts(): boolean {
    return this.awake && !this.warm
  }

  /* It is about near him, so that to hide is of use; and `sought`: it looks for him. */
  get comes(): boolean {
    const { mind, at: { walker } } = this
    return this.hunts && walker.inside && Math.abs(mind.x - walker.middle.x) < EYE.r
  }

  get sought(): boolean {
    return this.hunts && this.mind.sight !== 'calm'
  }

  /* It could see him within a moment: it looks for him, looks his way, or will soon turn. */
  get soon(): boolean {
    const { mind, at: { walker: { middle } } } = this
    const left = middle.x < mind.x
    return this.comes && (this.sought || mind.does !== 'round' || mind.left === left || mind.round.turnsTo(left, mind.x, PACE.round * this.home.strides) < HIDE.soonS)
  }

  /* He is held, or keeps still behind a thing: then nothing else he could do is done. */
  get still(): boolean {
    return this.has || this.hiding.at !== null
  }

  /* No weight where it is: it goes by the rail. */
  get hangs(): boolean {
    const { plan, walker } = this.at
    return walker.on.weightAt(this.mind.x, this.home.floor - 8) === 'none' && plan.weighs.within !== 'none'
  }

  /* From outside, whether he is there or not. */
  glows(dt: number, out: boolean): void {
    this.panes.warm = this.warm
    this.panes.step(dt, out)
  }

  /* How much its lamp burns, 0 to 1: it sees by nothing else. */
  get shines(): number {
    const { mind, ways } = this
    return (ways?.power ?? 1) * (mind.fell === 'shock' ? 1 - mind.down : 1)
  }

  /* What is left of the light of his own lamp: he shades it when he hides, and it is weak when the breaker is down. */
  get shades(): number {
    return (this.hiding.at === null ? 1 : HIDE.lamp) * mix(DARKNESS.lamp, 1, this.ways?.power ?? 1)
  }

  /* `free`: nothing else has him; `at`: where the pointer is. True while he is held or hidden. */
  step(dt: number, input: Input, free: boolean, at: Spot): boolean {
    this.t += dt
    const { hiding, grip, mind, eye, noise, ways, at: { walker, faults, kept } } = this
    if (ways === null) {
      return false
    }
    if (!free && !this.has) {
      hiding.leaves()
    }
    const { hunts } = this
    mind.warm = !hunts
    if (!hunts) {
      this.settles(dt)
    }
    if (hiding.at !== null && this.elsewhere(input, at)) {
      hiding.leaves()
    }
    const [hidden, bears] = [hiding.at !== null, ways.bottle.his]
    ways.step(dt, input, at, { may: free && !this.has, hidden, rests: !hunts, airless: faults !== null && faults.harms.airless(walker) !== null })
    hiding.step(dt, { draws: hidden && (bears ? input.took(KEYS.hand[0]) : pulls(input)), off: walks(input) })
    noise.step(dt, walker, faults, this.still || !walker.inside || !hunts)
    this.touches()
    eye.dark = this.shines < 1
    eye.looks(mind.lamp, mind.looksTo)
    const sees = hunts && free && this.sees
    /* Drawn in they are out of it at once; a moment beside them is no more than that moment. */
    this.litS = hiding.shows ? Math.max(0, this.litS + (sees ? dt : -dt)) : 0
    mind.step(dt, { sees, him: hiding.legsAt(walker.middle) })
    this.hears(ways)
    ways.goesOn()
    if (free) {
      this.gets()
    }
    if (grip.step(dt, mind, walker)) {
      kept.caught++
      mind.sure = 0
      mind.begins('round')
    }
    return this.still
  }

  /* A click on something else than what he is behind is a way to go: he comes out, and it stays there for his feet. */
  private elsewhere(input: Input, { x, y }: Spot): boolean {
    const { at } = this.hiding
    return input.mouse && input.clicked && at !== null && (Math.abs(x - at.x) > HIDE.point || y > this.home.floor)
  }

  /* What comes to it through the metal. */
  private hears(ways: Ways): void {
    const { noise, mind } = this
    const ring = noise.hears(mind.shoulder)
    if (ring === null || this.has || !this.hunts) {
      return
    }
    this.heard = { x: ring.x, y: ring.y }
    if (mind.hears(ring) && ring.glass) {
      ways.heard()
    }
  }

  /* It gets hold of him: in the open at once, behind a thing when its light has long enough been on his legs. */
  private gets(): void {
    const { mind, hiding, grip, at: { walker } } = this
    if (mind.does === 'after' && (hiding.at === null || this.litS > HIDE.litS) && grip.reaches(mind, walker)) {
      hiding.leaves()
      grip.takes(walker)
      mind.begins('bears')
    }
  }

  /* It lets him be, whatever it was about, and he has nothing to hide from. */
  private settles(dt: number): void {
    const { grip, hiding, mind, eye, at: { walker: { inside, middle } } } = this
    hiding.leaves()
    if (grip.holds) {
      grip.lets()
    }
    if (!grip.has) {
      this.warms.step(dt, mind, inside && eye.box.holds(middle) ? middle : null)
    }
  }

  /* It walks into him, or he into it: that is a bump like any other. */
  private touches(): void {
    const { still, mind, home, noise, at: { walker: { inside, middle } } } = this
    const on = !still && this.hunts && mind.does !== 'down' && inside && Math.abs(middle.x - mind.x) < TOUCH.wide && home.floor - middle.y < TOUCH.high
    if (on && !this.touched) {
      noise.makes(middle, NOISE.bump)
    }
    this.touched = on
  }

  /* Its light is on him, or on the legs of his that hang out. */
  private get sees(): boolean {
    const { hiding, eye, has, at: { walker } } = this
    if (has || !walker.inside) {
      return false
    }
    return hiding.at === null ? eye.sees(walker.middle) : hiding.points !== null && eye.sees(walker.middle, hiding.points)
  }

  /* He gets behind what is by him. */
  hides(): void {
    const { hiding, at: { walker } } = this
    const at = this.near
    if (at !== null) {
      hiding.goes(at, walker)
    }
  }

  /* What he could get behind that the pointer is on. */
  under({ x, y }: Spot): Home['hides'][number] | null {
    const { hunts, hiding, home: { hides, floor }, eye: { box } } = this
    return !hunts || hiding.at !== null || y > floor || !box.holds({ x, y }) ? null : (hides.find((k) => Math.abs(k.x - x) < HIDE.point) ?? null)
  }

  /* What he could get behind just now. */
  get near(): Home['hides'][number] | null {
    return this.nears(HIDE.reach)
  }

  /* What of that is no farther than `r`. */
  nears(r: number): Home['hides'][number] | null {
    const { hiding, at: { walker } } = this
    return !this.hunts || hiding.at !== null ? null : hiding.near(walker, r)
  }
}
