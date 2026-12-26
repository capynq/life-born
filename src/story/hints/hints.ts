import { clamp } from '../base/math'
import type { Screen } from '../base/screen'
import { Soft } from '../base/soft'
import { Still } from '../base/still'
import type { Lore } from '../lore/lore'
import type { Act, Cue, Place, ReelSeen, Tells } from './cue'
import { Reel } from './film/reel'
import { AFTER, BACK, COMES, LINE, LINES, MANNERS, REEL_SIGN, TOOL_SIGNS, PAIR, RESTS, THERE, TIMES, type Key, type Sign, type Told, type Way } from './hints.constants'
import { keyWay, mouseWay } from './manner'
import { paintHint, paintLine } from './paintHints'

const NONE: ReadonlySet<Key> = new Set()
const backOf = (act: Act): number => BACK[act] ?? TIMES.back

/* The picture beside the tool's key; what has a reel is the line. */
const signOf = (gear: Tells['gear']): Sign => (gear?.reel == null ? TOOL_SIGNS[gear?.chosen ?? ''] ?? 'spark' : 'hook')

/* One hint at a time beside the thing it is about: a moving picture of the act until one has done it a few times, then for a while the key alone; the picture comes back beside someone who hesitates. The line of keys stands above all the while. */
export class Hints {
  cue: Cue | null = null
  offered: readonly Cue[] = []
  /* What else can be done at the same thing, shown beside it. */
  other: Cue | null = null
  private place: Place = 'none'
  /* Seconds each act could have been done and was not. */
  private readonly idle = new Map<Act, number>()
  /* Seconds each has been shown in vain, and how long it then gives way to others. */
  private readonly shown = new Map<Act, number>()
  private readonly share = new Soft(0, TIMES.fades)
  private readonly line = new Soft(0, 4)
  /* From the key alone, 0, to the moving picture, 1. */
  private readonly moves = new Soft(1, TIMES.fades)
  private readonly reel: Reel
  private readonly quiet = new Still()
  private shows: ReadonlySet<Key> = new Set()
  private t = 0
  private dead: Key | null = null

  /* `hand` tells whether the mouse steers now, or the keys; `calm` asks for still pictures. */
  private tool: Sign = 'spark'
  /* The reel of the tool he holds, if it has one. */
  private wound: ReelSeen | null = null

  constructor(private readonly lore: Lore, private readonly hand: { mouse: boolean }, calm = false) {
    this.reel = new Reel(calm)
  }

  /* It was done, by the pilot's own hand. */
  readonly did = (act: Act): void => {
    this.lore.did(act)
    this.idle.delete(act)
    this.shown.delete(act)
  }

  /* Done so often, or `more` times so often, that it needs no showing. */
  private learned({ act }: Cue, more = 1): boolean {
    return this.lore.times(act) >= (RESTS[act] ?? TIMES.rests) * more
  }

  /* So often that not even the key alone is needed. */
  private known(cue: Cue): boolean {
    return this.learned(cue, BACK[cue.act] === undefined ? TIMES.keys : 1)
  }

  /* Whether it moves, or the key alone is enough. */
  private moving(cue: Cue): boolean {
    return !this.learned(cue) || (this.idle.get(cue.act) ?? 0) >= backOf(cue.act)
  }

  /* The act whose moving picture is shown now; of two at one thing they take turns, unless one keeps still. */
  get film(): Cue | null {
    const moving = [this.cue, this.other].filter((k) => k !== null && this.moving(k))
    const leads = moving.filter((k) => k?.still !== true)
    const both = leads.length === 0 ? moving : leads
    return both.length === 0 ? null : both[this.reel.rounds % both.length]
  }

  /* Whether it is time to show it. */
  private due(cue: Cue): boolean {
    const { act, soon } = cue
    const waits = this.known(cue) ? backOf(act) : soon === true ? TIMES.after : (AFTER[act] ?? TIMES.after)
    return (this.idle.get(act) ?? 0) >= waits && (this.shown.get(act) ?? 0) < TIMES.stays
  }

  private count(dt: number, cues: readonly Cue[]): void {
    for (const act of this.idle.keys()) {
      if (!cues.some((k) => k.act === act)) {
        this.idle.delete(act)
        this.shown.delete(act)
      }
    }
    for (const { act } of cues) {
      this.idle.set(act, (this.idle.get(act) ?? 0) + dt)
      const was = this.shown.get(act) ?? 0
      const more = was >= TIMES.stays ? was + dt : this.cue?.act === act || this.other?.act === act ? was + dt : was
      this.shown.set(act, more > TIMES.stays + TIMES.away ? 0 : more)
    }
  }

  step(dt: number, scene: Tells): void {
    const { place = 'none' } = scene
    this.t += dt
    this.wound = scene.gear?.reel ?? null
    this.tool = signOf(scene.gear)
    this.dead = scene.idle ?? null
    const now = scene.cues?.() ?? []
    this.offered = now
    this.count(dt, now)
    const ready = now.filter((k) => this.due(k))
    /* What is new to him goes before what he only may have forgotten. */
    const want = ready.find((k) => !this.learned(k)) ?? ready.at(0) ?? null
    const same = want !== null && want.act === this.cue?.act
    const share = this.share.step(same ? 1 : 0, dt)
    if (same || (want !== null && share < 0.06)) {
      if (!same) {
        this.moves.put(want !== null && this.moving(want) ? 1 : 0)
      }
      this.cue = want
    } else if (share < 0.06) {
      this.cue = null
    }
    this.other = this.cue?.pair !== true ? null : same ? (now.find((k) => k.pair === true && k.act !== want.act && !this.known(k)) ?? null) : this.other
    this.moves.step(this.film === null ? 0 : 1, dt)
    this.reel.step(dt)
    /* The line says the new place's keys at once: only its going is soft. */
    if (place !== 'none' || this.line.x < 0.06) {
      this.place = place
    }
    this.line.step(place === 'none' ? 0 : 1, dt)
  }

  /* `pressed`: the keys that light up in the line. `gone`: how far the hint gives way to something else. `told`: the keys a place tells of so far. */
  paint(s: Screen, pressed: ReadonlySet<Key> = NONE, gone = 0, told = (place: Place): readonly Told[] => LINES[place]): void {
    const { film } = this
    const moves = clamp(this.moves.x)
    const share = clamp(this.share.x) * (1 - gone)
    if (film !== null) {
      this.shows = new Set([mouseWay(film), keyWay(film)].flatMap(({ key, and = key }) => [key, and]))
    }
    if (this.line.x > 0.03) {
      this.lineOf(s, share * moves, pressed, told(this.place).filter(({ key }) => key !== this.dead))
    }
    if (film !== null && share > 0.03) {
      this.reel.paint(s, this.afar(film) ? { ...film, film: film.way ?? 'near' } : film, this.wayOf(film), share * moves)
    }
    if (this.cue !== null && share > 0.03) {
      this.keys(s, this.cue, share, film)
    }
  }

  /* The keys alone, going out as the picture comes; one that keeps still stays beside the other's picture. */
  private keys(s: Screen, cue: Cue, share: number, film: Cue | null): void {
    const { other } = this
    const less = 1 - clamp(this.moves.x)
    const by = film === null ? null : ([cue, other].find((k) => k !== film && k?.still === true) ?? null)
    if (by !== null) {
      this.one(s, by, share)
    }
    if (less <= 0.03) {
      return
    }
    if (by !== null || other === null) {
      this.one(s, by !== null && film !== null ? film : cue, share * less)
    } else {
      const x = clamp(cue.x, PAIR.edge, s.w - PAIR.edge)
      this.one(s, { ...cue, x: x - PAIR.apart }, share * less)
      this.one(s, { ...other, x: x + PAIR.apart }, share * less)
    }
  }

  /* The line stands still most of the time. */
  private lineOf(s: Screen, gone: number, pressed: ReadonlySet<Key>, line: readonly Told[]): void {
    const { place, shows } = this
    const [share, less] = [clamp(this.line.x), gone].map((k) => Math.round(k * LINE.steps) / LINE.steps)
    const { full, clicks } = this.wound ?? { full: 1, clicks: 0 }
    const beside = { line, mouse: this.hand.mouse, tool: this.tool, full: Math.floor(full * REEL_SIGN.steps) / REEL_SIGN.steps, aside: clicks > 0 ? Math.round(Math.sin(clicks * REEL_SIGN.shakes) * REEL_SIGN.far) : 0 }
    this.quiet.paint(s, `${place}|${this.hand.mouse}|${this.tool}|${beside.full}|${beside.aside}|${line.length}|${share}|${less}|${[...shows].join()}|${[...pressed].join()}`, [0, LINE.rows], (p) => paintLine(p, place, share, shows, less, pressed, beside))
  }

  private afar({ far = false }: Cue): boolean {
    return far
  }

  private wayOf(cue: Cue): Way {
    const way = this.afar(cue) ? THERE : keyWay(cue)
    const { key } = mouseWay(cue)
    return this.hand.mouse && key !== way.key ? { ...way, or: key } : way
  }

  private one(s: Screen, cue: Cue, a: number): void {
    paintHint(s, cue, this.wayOf(cue), cue.makes === undefined ? MANNERS[cue.act].sign : COMES[cue.makes], a, this.t)
  }
}
