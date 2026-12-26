import { clamp } from '../base/math'
import type { Screen } from '../base/screen'
import { Soft } from '../base/soft'
import type { Lore } from '../lore/lore'
import type { Act, Cue, Place, Tells } from './cue'
import { Reel } from './film/reel'
import { AFTER, BACK, COMES, MANNERS, PAIR, RESTS, THERE, TIMES, type Key, type Way } from './hints.constants'
import { paintHint, paintLine } from './paintHints'

const backOf = (act: Act): number => BACK[act] ?? TIMES.back

/* One hint at a time beside the thing it is about: a moving picture of the act until one has done it a few times, then for a while the key alone; the picture comes back beside someone who hesitates. The line of keys stands above all the while. */
export class Hints {
  cue: Cue | null = null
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
  private shows: ReadonlySet<Key> = new Set()
  private t = 0

  /* `hand` tells whether the mouse steers now, or the keys; `calm` asks for still pictures. */
  constructor(private readonly lore: Lore, private readonly hand: { byMouse: boolean }, calm = false) {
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

  /* The act whose moving picture is shown now; of two at one thing they take turns. */
  get film(): Cue | null {
    const both = [this.cue, this.other].filter((k) => k !== null && this.moving(k))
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
    const now = scene.cues?.() ?? []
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
    const line = this.line.step(place === this.place && place !== 'none' ? 1 : 0, dt)
    if (line < 0.06) {
      this.place = place
    }
  }

  paint(s: Screen): void {
    const { film } = this
    const moves = clamp(this.moves.x)
    if (film !== null) {
      const { mouse, keys } = MANNERS[film.act]
      this.shows = new Set([mouse, keys].flatMap(({ key, and = key }) => [key, and]))
    }
    if (this.line.x > 0.03) {
      paintLine(s, this.place, clamp(this.line.x), this.shows, clamp(this.share.x) * moves)
    }
    if (film !== null && this.share.x > 0.03) {
      this.reel.paint(s, this.afar(film) ? { ...film, film: film.way ?? 'near' } : film, this.wayOf(film), clamp(this.share.x) * moves)
    }
    if (this.cue !== null && this.share.x > 0.03 && moves < 0.97) {
      const { cue, other } = this
      if (other === null) {
        this.one(s, cue)
      } else {
        const x = clamp(cue.x, PAIR.edge, s.w - PAIR.edge)
        this.one(s, { ...cue, x: x - PAIR.apart })
        this.one(s, { ...other, x: x + PAIR.apart })
      }
    }
  }

  private afar({ far = false }: Cue): boolean {
    return far && !this.hand.byMouse
  }

  private wayOf(cue: Cue): Way {
    const { mouse, keys } = MANNERS[cue.act]
    return this.hand.byMouse ? mouse : this.afar(cue) ? THERE : keys
  }

  private one(s: Screen, cue: Cue): void {
    paintHint(s, cue, this.wayOf(cue), cue.makes === undefined ? MANNERS[cue.act].sign : COMES[cue.makes], clamp(this.share.x) * (1 - clamp(this.moves.x)), this.t)
  }
}
