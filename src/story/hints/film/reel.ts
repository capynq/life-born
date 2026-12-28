import { clamp, TAU } from '../../base/math'
import type { Screen } from '../../base/screen'
import { clearOfAll, type Body } from '../near/clear'
import type { Cue } from '../cue'
import { INK, TOGETHER, type Way } from '../hints.constants'
import { paintKey, roomOf } from '../keycap'
import { CALM_S, FRAME, SHEET, TOWARD } from './film.constants'
import { FILMS, type Film } from './films'
import { Sheet } from './sheet'
import { Stage } from './stage'

const GAP = 4
const LEAD = 2
/* So far the drawn mouse goes to each side of its place, so far down on the way, and so often there and back in one round. */
const AIMS = { x: 7, y: 1.5, turns: 2 } as const

/* Beside a thing, small and going round: the key going down to the left, and what comes of it to the right. */
export class Reel {
  private readonly sheet = new Sheet()
  private readonly stage = new Stage()
  private film: Film | null = null
  /* How many times a film has come to its end. */
  rounds = 0
  private t = 0
  private due = 0

  /* `calm`: two still pictures instead of a film. */
  constructor(private readonly calm = false) {}

  step(dt: number): void {
    const { film, t } = this
    this.t += dt
    this.due -= dt
    if (film !== null && Math.floor(this.t / film.lasts) > Math.floor(t / film.lasts)) {
      this.rounds++
    }
  }

  private get share(): number {
    const { film, t } = this
    if (film === null) {
      return 0
    }
    return this.calm ? film.still[Math.floor(t / CALM_S) % 2] : (t / film.lasts) % 1
  }

  private redraw(film: Film, way: Way, { load = 'iron', bears = 'iron', toward = 'd', makes }: Cue): void {
    const { sheet, stage } = this
    const f = this.share
    stage.mouse = way.key === 'left' || way.key === 'right'
    stage.aims = way.and === 'aim'
    stage.load = load
    stage.bears = bears
    stage.makes = makes ?? null
    stage.toward = way.key === 'wasd' || way.and === 'wasd' ? toward : 'd'
    stage.draws = way.how === 'pull'
    stage.set(f, this.calm ? 1 : this.t, stage.draws ? film.pulls ?? film.down : film.down, film.before)
    film.play(stage)
    if (stage.toward === 'a') {
      stage.mirror()
    }
    sheet.clear()
    sheet.stage(stage.s)
    this.key(film, way, f)
  }

  /* The key in the middle of its place, lit while it is down; one that leads stands under it, and a bar tells how long one holds on. With the mouse on its button stands under all of that. */
  private key({ only: way }: Film, { key, and, how, or }: Way, f: number): void {
    const { s } = this.sheet
    const { down, held, toward } = this.stage
    const only = way?.(f, toward)
    const size = TOGETHER[key] === undefined ? 'film' : 'small'
    const room = roomOf(key, size)
    const lead = and === undefined ? null : roomOf(and, 'small')
    const wheel = or === 'wheel'
    const bar = how === 'hold' && and === undefined ? GAP + 2 : 0
    const too = or === undefined ? null : roomOf(or, 'small')
    const above = room.h + (lead === null ? bar : lead.h + LEAD)
    const high = above + (too === null ? 0 : too.h + LEAD + (wheel ? TOWARD.high : 0))
    const x = SHEET.pad + Math.floor((SHEET.key - room.w) / 2)
    const y = Math.floor((s.h - high) / 2)
    /* One press brings the view a part of the way. */
    paintKey(s, key, size, { x, y, a: 1, down: down && (key !== 'zoom' || Math.floor(held * TOWARD.beats) % 2 === 0), only: and === undefined ? only : undefined })
    if (and !== undefined && lead !== null) {
      /* The mouse is moved from side to side, all the time the film runs. */
      const off = and === 'aim' ? Math.sin(f * TAU * AIMS.turns) : 0
      paintKey(s, and, 'small', { x: SHEET.pad + Math.floor((SHEET.key - lead.w) / 2 + off * AIMS.x), y: y + room.h + LEAD + Math.round((1 - Math.abs(off)) * AIMS.y), a: 1, down, only })
    }
    if (or !== undefined && too !== null) {
      paintKey(s, or, 'small', { x: SHEET.pad + Math.floor((SHEET.key - too.w) / 2), y: y + above + LEAD, a: 1, down, roll: down ? Math.floor(held * TOWARD.rows) : 0 })
    }
    for (let i = 0; i < room.w && bar > 0; i++) {
      const c = down && i < held * room.w ? INK.lit : INK.side
      s.ink(x + i, y + room.h + GAP, c)
      s.ink(x + i, y + room.h + GAP + 1, c)
    }
    if (wheel) {
      this.toward(SHEET.pad + Math.floor(SHEET.key / 2), y + high - TOWARD.high + GAP - 1, down)
    }
  }

  /* The wheel is rolled toward the hand: two tips under it, one lit after the other. */
  private toward(x: number, y: number, down: boolean): void {
    const now = down ? Math.floor(this.stage.held * TOWARD.beats) % 2 : -1
    for (const n of [0, 1]) {
      for (let i = -TOWARD.half; i <= TOWARD.half; i++) {
        const c = n === now ? INK.lit : INK.edge
        const j = y + n * TOWARD.apart + TOWARD.half - Math.abs(i)
        this.sheet.s.ink(x + i, j, c)
        this.sheet.s.ink(x + i, j + 1, c)
      }
    }
  }

  /* Over its thing, or under one that leaves no room above; clear of the line of keys and of her sill. */
  paint(p: Screen, cue: Cue, way: Way, a: number): void {
    const film = FILMS[cue.film ?? cue.act]
    if (film !== this.film) {
      this.film = film
      this.t = 0
      this.due = 0
    }
    if (this.due <= 0) {
      this.due = 1 / SHEET.hz
      this.redraw(film, way, cue)
    }
    const at = placeOf(p, cue)
    this.sheet.lay(p, at.x, at.y, cue.to ?? (cue.hang === undefined ? cue : { x: cue.x, y: cue.hang - 1 }), a)
  }
}

type Where = Pick<Cue, 'x' | 'y' | 'hang' | 'clear'>

/* Where the sheet's upper left corner goes: where it would stand, or the nearest place where it and its point hide nobody. */
export function placeOf(p: Pick<Screen, 'w' | 'h'>, cue: Where): { x: number; y: number } {
  const { rim, top, foot, tail } = FRAME
  const own = ownPlace(p, cue)
  const [dx, dy] = [rim - tail, top + rim - tail]
  const at = clearOfAll({ w: p.w - dx * 2, h: p.h - foot + tail - dy }, { x: own.x - tail - dx, y: own.y - tail - dy, w: SHEET.w + tail * 2, h: SHEET.h + tail * 2 }, (cue.clear ?? []).map((k) => ({ ...k, x: k.x - dx, y: k.y - dy })))
  return { x: at.x + tail + dx, y: at.y + tail + dy }
}

/* The room it takes there, with its point. */
export function sheetAt(p: Pick<Screen, 'w' | 'h'>, cue: Where): Body {
  const { x, y } = placeOf(p, cue)
  return { x: x + SHEET.w / 2, y: y + SHEET.h + FRAME.tail, half: SHEET.w / 2 + FRAME.tail, high: SHEET.h + FRAME.tail * 2 }
}

function ownPlace(p: Pick<Screen, 'w' | 'h'>, { x, y, hang }: Where): { x: number; y: number } {
  const { over, rim, top, foot } = FRAME
  const least = top + rim
  const most = p.h - foot - SHEET.h
  const left = Math.round(clamp(x - SHEET.w / 2, rim, p.w - SHEET.w - rim))
  if (hang !== undefined) {
    return { x: left, y: Math.round(clamp(hang + over, least, most)) }
  }
  const above = Math.round(y - over - SHEET.h)
  if (above >= least) {
    return { x: left, y: Math.min(above, most) }
  }
  const aside = x > p.w / 2 ? x - SHEET.w - over * 2 : x + over * 2
  return { x: Math.round(clamp(aside, rim, p.w - SHEET.w - rim)), y: Math.round(clamp(y - SHEET.h / 2, least, most)) }
}
