import { clamp } from '../base/math'
import type { Screen } from '../base/screen'
import { Soft } from '../base/soft'
import { Still } from '../base/still'
import type { Lore } from '../lore/lore'
import type { Act, Cue, Place, ReelSeen, Talk, Tells } from './cue'
import { Reel, sheetAt } from './film/reel'
import { BY_HAND, COMES, FADES, LEADS, LINE, LINES, MANNERS, REEL_SIGN, type Key, type Sign, type Told, type Way } from './hints.constants'
import { keyWay, mouseWay, signOf } from './manner'
import { boxOf, paintHint, paintLine } from './paintHints'
import type { Body } from './near/clear'
import { offOf } from './road/beside'
import { AT_HAND, BRINGS, DONE_WITH, KEY, KNOWS } from './road/road.constants'
import { Far } from './road/far'
import { Road } from './road/road'

const NONE: ReadonlySet<Key> = new Set()

/* One hint at a time beside the thing it is about: the moving picture of what the road tells now, else the small key of a deed he stands before and does not know well yet. The line of keys stands above all the while. */
export class Hints {
  cue: Cue | null = null
  offered: readonly Cue[] = []
  readonly road: Road
  private place: Place = 'none'
  /* It is told with its moving picture, and not by its key alone. */
  private told = false
  /* Seconds each act could have been done and was not. */
  private readonly idle = new Map<Act, number>()
  private readonly far = new Far()
  private readonly share = new Soft(0, FADES)
  private readonly line = new Soft(0, 4)
  /* From the key alone, 0, to the moving picture, 1. */
  private readonly moves = new Soft(1, FADES)
  private readonly reel: Reel
  private readonly quiet = new Still()
  private shows: ReadonlySet<Key> = new Set()
  private t = 0
  private dead: Key | null = null
  private tool: Sign = 'spark'
  /* He works with his hands by the keys. */
  private byKeys = false
  /* The reel or the light of the tool he holds, if it has one. */
  private wound: Partial<ReelSeen> | null = null
  /* The size of the picture it was painted on last. */
  private p: { w: number; h: number } | null = null

  /* `hand` tells whether the mouse steers now, or the keys; `calm` asks for still pictures. */
  constructor(private readonly lore: Lore, private readonly hand: { mouse: boolean }, calm = false) {
    this.reel = new Reel(calm)
    this.road = new Road(lore)
  }

  /* It was done, by the pilot's own hand. */
  readonly did = (act: Act): void => {
    this.lore.did(act)
    this.road.did(act)
    this.far.did(act)
    this.idle.delete(act)
  }

  /* The act whose moving picture is shown now. */
  get film(): Cue | null {
    return this.told ? this.cue : null
  }

  private count(dt: number, cues: readonly Cue[]): void {
    for (const act of this.idle.keys()) {
      if (!cues.some((k) => k.act === act)) {
        this.idle.delete(act)
      }
    }
    for (const { act } of cues) {
      this.idle.set(act, (this.idle.get(act) ?? 0) + dt)
    }
  }

  /* What he needs badly has its key there at once, danger first, however well he knows it. Else it is the key of the nearest thing he stands before: at once until he knows it, later only when he hesitates. */
  private atHand(cues: readonly Cue[], open: boolean): Cue | null {
    const need = cues.find((k) => k.need === 'now') ?? cues.find((k) => k.need === 'soon')
    if (need !== undefined || !this.road.settled) {
      return need ?? null
    }
    const stands = this.cue?.act ?? null
    return cues.filter(({ act, far }) => {
      if (far === true) {
        return false
      }
      const knows = this.lore.times(act) >= (KNOWS[act] ?? KNOWS.any)
      /* What he knows well does not come before the sign of what is open. */
      if (knows && open) {
        return false
      }
      return AT_HAND.has(act) && !(knows && DONE_WITH.has(act)) && (this.idle.get(act) ?? 0) >= (knows ? KEY.back : KEY.after)
    }).sort((a, b) => offOf(a, stands) - offOf(b, stands)).at(0) ?? null
  }

  step(dt: number, scene: Tells): void {
    const { place = 'none' } = scene
    this.t += dt
    this.wound = scene.gear?.reel ?? scene.gear?.charge ?? null
    this.tool = signOf(scene.gear)
    this.byKeys = scene.gear?.habit?.byKeys === true
    this.dead = scene.idle ?? null
    const cues = scene.cues?.() ?? []
    const { talk } = scene
    const serves = (act: Act): boolean => talk?.serves?.(act) !== false
    this.offered = cues
    this.count(dt, cues)
    this.road.step(dt, { place, busy: talk?.busy === true, cues, stands: talk?.stands ?? null, waits: talk?.waits, serves })
    const { tip } = this.road
    const open = cues.find((k) => k.stays === true) ?? null
    /* The sign of what is open waits while his thought stands: it is told of once. */
    const near = tip ?? this.atHand(cues, open !== null) ?? (talk?.busy === true ? null : open)
    /* What he has begun and left, and what she lacks, leads him there by its key, while nothing else speaks. */
    const afar = cues.find(({ act, far, asked }) => far === true && (BRINGS.has(act) || (asked === true && serves(act))))
    const far = this.far.step(dt, afar ?? null, near === null && (talk?.waits ?? false) === false && this.road.settled, talk?.stands ?? null)
    const want = seen(near ?? far, talk?.thinks === true)
    /* The key of what cannot wait says it all: his thought comes after it. */
    talk?.tipped(this.road.speaks || want?.need === 'now', !this.road.stood && want?.need !== 'now', presses(want))
    /* Another tool is only taken in hand: that has no moving picture. */
    this.show(dt, want, tip !== null && tip.first === undefined)
    this.reel.step(dt)
    this.tells(talk)
    /* The line says the new place's keys at once: only its going is soft. */
    if (place !== 'none' || this.line.x < 0.06) {
      this.place = place
    }
    this.line.step(place === 'none' ? 0 : 1, dt)
  }

  /* One goes before another comes: at once if there is another, softly if nothing takes its place. */
  private show(dt: number, want: Cue | null, told: boolean): void {
    const same = want !== null && want.act === this.cue?.act
    if (want !== null && !same) {
      this.share.put(0)
    }
    const share = this.share.step(same ? 1 : 0, dt)
    if (same || share < 0.06) {
      if (!same) {
        this.moves.put(told ? 1 : 0)
      }
      this.told = want !== null && told
      this.cue = want
    }
    this.moves.step(this.told ? 1 : 0, dt)
  }

  /* `pressed`: the keys that light up in the line. `gone`: how far the hint gives way to something else. `told`: the keys a place tells of so far. */
  paint(s: Screen, pressed: ReadonlySet<Key> = NONE, gone = 0, told = (place: Place): readonly Told[] => LINES[place]): void {
    const { cue, film } = this
    this.p = { w: s.w, h: s.h }
    /* The one sheet is gone before the other comes. */
    const [moves, small] = [clamp(this.moves.x * 2 - 1), clamp(1 - this.moves.x * 2)]
    const share = clamp(this.share.x) * (1 - gone)
    if (film !== null) {
      this.shows = new Set([this.wayOf(film), keyWay(film)].flatMap(({ key, and = key }) => [key, and]))
    }
    if (this.line.x > 0.03) {
      this.lineOf(s, share * moves, pressed, told(this.place).filter(({ key }) => key !== this.dead))
    }
    if (cue === null || share <= 0.03) {
      return
    }
    if (moves > 0.03) {
      this.reel.paint(s, this.afar(cue) ? { ...cue, film: cue.way ?? 'near' } : cue, this.wayOf(cue), share * moves)
    }
    if (small > 0.03) {
      this.one(s, cue, share * small)
    }
  }

  /* The line stands still most of the time. */
  private lineOf(s: Screen, gone: number, pressed: ReadonlySet<Key>, line: readonly Told[]): void {
    const { place, shows } = this
    const [share, less] = [clamp(this.line.x), gone].map((k) => Math.round(k * LINE.steps) / LINE.steps)
    const { full = 1, clicks = 0 } = this.wound ?? {}
    const beside = { line, mouse: this.hand.mouse, tool: this.tool, full: Math.floor(full * REEL_SIGN.steps) / REEL_SIGN.steps, aside: clicks > 0 ? Math.round(Math.sin(clicks * REEL_SIGN.shakes) * REEL_SIGN.far) : 0 }
    this.quiet.paint(s, `${place}|${this.hand.mouse}|${this.tool}|${beside.full}|${beside.aside}|${line.map((k) => k.key).join()}|${share}|${less}|${[...shows].join()}|${[...pressed].join()}`, [0, LINE.rows], (p) => paintLine(p, place, share, shows, less, pressed, beside))
  }

  private afar({ far = false }: Cue): boolean {
    return far
  }

  private tells(talk: Talk | undefined): void {
    if (talk !== undefined) {
      talk.hint = this.stands
    }
  }

  /* Where its key or its moving picture stands. */
  private get stands(): Body | null {
    const { cue, p } = this
    if (cue === null || p === null) {
      return null
    }
    if (this.told) {
      return sheetAt(p, cue)
    }
    const { x, y, w, h } = boxOf(p, cue, this.wayOf(cue), this.signOn(cue))
    return { x: x + w / 2, y: y + h, half: w / 2, high: h }
  }

  private wayOf(cue: Cue): Way {
    const way = keyWay(cue)
    if (cue.far !== true && cue.first === undefined && BY_HAND.has(cue.act)) {
      return this.byKeys ? way : mouseWay(cue)
    }
    const { key } = mouseWay(cue)
    /* What is aimed at is aimed at by the mouse in either way: no second button beside it. */
    return this.hand.mouse && way.and !== 'aim' && key !== way.key ? { ...way, or: key } : way
  }

  private signOn(cue: Cue): Sign | undefined {
    const own = cue.first?.sign ?? (cue.makes === undefined ? MANNERS[cue.act].sign : COMES[cue.makes])
    return this.afar(cue) ? LEADS[cue.act] ?? own : own
  }

  private one(s: Screen, cue: Cue, a: number): void {
    paintHint(s, cue, this.wayOf(cue), this.signOn(cue), a, this.t)
  }
}

/* One key in sight at a time: beside a thought, which shows its own, only what can not wait. */
const presses = (cue: Cue | null): boolean => cue?.need === 'now' && cue.yields !== true
const seen = (cue: Cue | null, thinks: boolean): Cue | null => (thinks && !presses(cue) ? null : cue)
