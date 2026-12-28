import type { Act, Cue, Toward } from '../hints/cue'
import type { Variant } from '../hints/film/films'
import type { StationScene } from './stationScene'
import { gapSide } from './feats'
import { walled } from './loads/arm'
import type { Lies } from './loads/lying'
import { HOLE, KEYED } from './breach/breach.constants'
import { behind, cover as coverOf, helps, shaftWay, throws } from './keeper/ways/cues'
import type { Spot } from './plans/plan'
import { SETS } from './relay/relay.constants'
import { FLAME, SOCKET } from './faults/faults.constants'
import { ARM } from './loads/carry.constants'
import { byFlame, SHOWS, type Work } from './loads/jobs'
import { CUE, HOP } from './view/view.constants'
import { BODY } from './walk/walk.constants'
import { PLATE } from './yard/yard.constants'

const FOOTED = new Set(['stand', 'mast'])
/* How each act looks out here. */
const FILM: Partial<Record<Act, Variant>> = { take: 'hullTake', reel: 'hullTake', set: 'plate', stow: 'hullStow', aboard: 'hullBoard', spring: 'hullSpring', over: 'hullOver', line: 'hullLine', steer: 'hullSteer' }

/* What can be done now on a dark station, each beside the thing it is about. */
export class HullCues {
  /* He has been away from his ship. */
  private been = false
  /* The last press of his hand's key that was for his flame, and when that was. */
  private meant = { nth: 0, at: -Infinity }

  constructor(private readonly at: StationScene, private readonly calm = false) {}

  all(): readonly Cue[] {
    const { walker, carry, fetcher, errands, keeper, plan: { dock } } = this.at
    const { mode } = walker.body
    if (keeper?.still === true) {
      const cue = behind(this.at, walker.middle)
      return cue === null || keeper.has ? [] : [cue]
    }
    if (fetcher.has && !errands.homeward) {
      return [this.steer(walker.middle)]
    }
    if (this.busy) {
      return []
    }
    const m = walker.middle
    if (!FOOTED.has(mode)) {
      const line = this.line(m, mode === 'lost' || walker.lostS > 0)
      return line === null ? [] : [line]
    }
    const cover = coverOf(this.at)
    const pressing = this.pressing(m, cover)
    if (pressing !== null) {
      return [pressing]
    }
    const bottle = throws(this.at, m)
    if (bottle !== null) {
      /* The lever right before him goes before it. */
      const lever = helps(this.at, m)
      return lever !== null && lever.far !== true ? [lever, bottle] : [bottle]
    }
    const out = [this.left(m), this.feeds(m), this.torn(), this.thing(m), this.works(m), this.rod(m), this.line(m, false), helps(this.at, m), cover].filter((k) => k !== null)
    if (walker.body.mode === 'mast') {
      return out
    }
    const home = Math.abs(m.x - dock.x) < CUE.ship
    if (home) {
      out.push({ ...this.cue(carry.hers ? 'stow' : 'aboard', dock.x, dock.y - dock.len / 2 - CUE.over), ...this.to(dock.x, errands.there('ship')), way: 'hullShip', bears: carry.first })
    }
    this.been ||= !home
    const down = shaftWay(this.at)
    if (down !== null) {
      out.push(down)
    } else if (!walker.inside && !(home && this.been)) {
      const side = gapSide(walker)
      const leap: Cue = { ...this.cue(side === 0 ? 'spring' : 'over', m.x, m.y - CUE.him), toward: side < 0 ? 'a' : 'd' }
      out.push(home ? { ...leap, ...this.aside(m) } : leap)
    }
    /* What he can do where he is goes before the way to anything else. */
    return out.sort((a, b) => Number(a.far === true) - Number(b.far === true))
  }

  /* He is on his way, or has his hands full. */
  private get busy(): boolean {
    const { walker, fetcher, eyes, hands, yard, afloat } = this.at
    return walker.bound || walker.roped !== null || yard?.weld.busy === true || hands.pull !== null || fetcher.has || !eyes.zoom.rests || afloat.lies
  }

  /* What goes before all else he could do: the hole in the wall, and the light that looks for him. */
  private pressing(m: Spot, cover: Cue | null): Cue | null {
    const night = this.night(m)
    return night !== null && night.far !== true ? night : cover?.need === 'now' ? cover : null
  }

  /* It has him, and he can lead it: the key that leads to his ship. */
  private steer({ x, y }: Spot): Cue {
    return { ...this.cue('steer', x, y - CUE.him), toward: x > this.at.plan.dock.out ? 'a' : 'd', need: 'now' }
  }

  /* What is ringed for his hook; out of his depth it is all he has. */
  private line(m: Spot, lost: boolean): Cue | null {
    const { line: { ringed }, keeper } = this.at
    /* F is the rod's as long as there is a spark in it for the old one, and drawn over that. */
    return ringed === null || keeper?.ways?.sparks === true ? null : { ...this.cue('line', m.x, m.y - CUE.him), ...(ringed.is === 'grip' ? { film: 'doorLine' } : ringed.is === 'guard' ? { film: undefined, still: true, stays: true } : {}), clear: [], need: lost ? 'now' : undefined }
  }

  /* Under him, or where the picture ends too soon for that, at his side: so his ship stays in sight. */
  private aside(m: Spot): Partial<Cue> {
    const him = this.onPicture(m.x, m.y)
    const hang = this.onPicture(m.x, m.y + CUE.hang).y
    return hang + CUE.sheet.h < this.at.h ? { hang } : { x: him.x + CUE.sheet.w, to: him }
  }

  /* The line that waits for him. */
  private left(m: Spot): Cue | null {
    const { line: { find }, errands } = this.at
    const { reel, bit } = find
    return find.near(m, CUE.near) ? { ...this.cue('reel', reel.x, reel.y - CUE.over), ...this.to(bit.x, errands.there('line')), bears: 'reel' } : null
  }

  /* What lies there, also when it is up the mast he stands by. */
  private thing(m: Spot): Cue | null {
    const { lying, errands } = this.at
    const near = lying.near(m, CUE.near, (k) => !this.under(k)) ?? lying.all.find((k) => this.up(k, m)) ?? null
    if (near === null) {
      return null
    }
    const { load, x, y } = near
    const cue: Cue = { ...this.cue('take', x, y - CUE.over), ...this.to(x, (errands.there(load) && errands.reach !== 'bottle' && errands.reach !== 'breaker') || errands.above === near), bears: load, ...(this.at.yard?.home.lives === true ? { stays: true } : {}) }
    if (!this.up(near, m)) {
      return cue
    }
    /* Far over him it is out of the picture: there the way to it and up it is shown beside himself. */
    const { on, body } = this.at.walker
    const beside = { ...cue, ...this.onPicture(m.x, m.y - CUE.him) }
    return body.mode === 'mast' || on.atFoot(body) ? { ...beside, way: 'mast', toward: y < m.y ? 'w' : 's' } : { ...beside, ...this.to(on.plan.mast?.x0 ?? x, false) }
  }

  /* It is in a room, and he is on the roof of it or by a wall of it: no key leads there from here. */
  private under(k: Lies): boolean {
    const { walker, plan: { dock, kind } } = this.at
    const { on, body, inside, middle } = walker
    return !inside && on.holds({ x: k.x, y: k.y + BODY.middle }) && (body.y < dock.sole - CUE.roof || (kind === 'husk' && walled(walker, middle, k)))
  }

  private up({ x, y }: Lies, m: Spot): boolean {
    const { walker: { on, body }, errands } = this.at
    return on.byMast(x, y) && !errands.there('tip') && (body.mode === 'mast' || (Math.abs(m.x - on.mastAt(on.plan.mast?.y0 ?? NaN)) < CUE.mast && m.y > y))
  }

  /* A box that wants the cell he has with him. */
  private feeds(m: Spot): Cue | null {
    const { errands } = this.at
    const box = errands.hungry(m, SOCKET.near)
    return box === null ? this.seeks(m) : { ...this.cue('set', box.at.x, box.at.y - CUE.over), ...this.to(box.at.x, errands.there('socket')), film: 'cellSet', bears: 'cell' }
  }

  /* One that starves while he has no cell: the way to the next one. What his line can draw up needs none. */
  private seeks(m: Spot): Cue | null {
    const { faults, line } = this.at
    const box = faults?.cells.hungry(m, SOCKET.near) ?? null
    const leads = faults?.cells.leads
    if (box === null || leads?.box !== box || (box.is === 'door' && line.worn)) {
      return null
    }
    const next = leads.way.slice(1).find((k) => Math.abs(k.x - m.x) > CUE.over) ?? m
    return { ...this.cue('set', box.at.x, box.at.y - CUE.over), ...this.to(next.x, false), way: 'cellSeek', bears: 'cell' }
  }

  /* The hand's key would do something here. */
  private get able(): boolean {
    const { errands } = this.at
    return errands.reach !== null || errands.above !== null
  }

  /* What his flame could close: its key stands there as long as nothing else is in reach, and comes after what is there for his hand. */
  private torn(): Cue | null {
    const { faults, walker, errands } = this.at
    const at = faults?.torn(walker, FLAME.near) ?? null
    if (at === null || faults?.torch.flame !== null) {
      return null
    }
    const there = faults.torn(walker) !== null
    const to = this.to(at.at.x, there)
    const cue: Cue = { ...this.cue('weld', at.at.x, at.at.y - CUE.over - this.hop), ...to, ...(at.is === 'cable' ? { film: 'cableWeld' } : {}) }
    const { reach } = errands
    return there && !this.able ? { ...cue, stays: true } : reach === null || reach === 'ship' || reach === 'hide' ? cue : { ...cue, off: to.off + ARM.reach }
  }

  /* A hand for the folk of the yard; in the rooms the one thing he can do: with his hand, or where that has nothing, with his flame; else the nearest to go to. */
  private works(m: Spot): Cue | null {
    const { yard, errands } = this.at
    if (yard?.home.lives !== true) {
      return this.work(m)
    }
    const night = this.night(m)
    if (night !== null) {
      return night
    }
    if (yard.home.holds) {
      const { ball } = yard.home.deeds
      return { ...this.cue('fling', ball.x, ball.y - CUE.over), ...this.to(ball.x, true), film: undefined, still: true, stays: true }
    }
    if (this.able) {
      const hand = yard.near(m)
      return this.deed(m, hand?.job === errands.reach ? hand : null)
    }
    const [hand, flame] = [yard.near(m, CUE.deed), yard.near(m, CUE.deed, 'leak')]
    return this.deed(m, yard.home.burns(m) || (hand?.off ?? Infinity) > (flame?.off ?? Infinity) ? flame : hand)
  }

  /* The hole in the wall before all else: what his hand has to do about it, then his flame; from farther off the way to whichever comes first. */
  private night(m: Spot): Cue | null {
    const breach = this.at.yard?.home.breach
    if (breach?.open !== true) {
      return null
    }
    const need = breach.phase === 'blows' ? 'now' : undefined
    const hand = this.at.yard?.near(m) ?? null
    if (hand?.job === 'haul' || hand?.job === 'slab') {
      return this.nights(m, hand, need)
    }
    const near = breach.near(m)
    if (!near && need === undefined && (this.able || !breach.beside(m))) {
      return null
    }
    const top = breach.ready ? null : (this.at.yard?.near(m, Infinity, 'slab') ?? null)
    return top !== null ? this.nights(m, top, need) : { ...this.cue('weld', KEYED.x, KEYED.y - (near ? this.hop : 0)), ...this.to(HOLE.x, near), film: undefined, still: true, stays: true, need }
  }

  private nights(m: Spot, hand: Work, need: Cue['need']): Cue | null {
    const cue = this.deed(m, hand)
    return cue === null ? null : { ...cue, ...(hand.job === 'slab' ? this.onPicture(KEYED.x, KEYED.y) : {}), need }
  }

  private work(m: Spot): Cue | null {
    const { yard, errands } = this.at
    const work = yard?.near(m) ?? yard?.near(m, CUE.work) ?? null
    const hop = work !== null && byFlame(work.job) ? this.hop : 0
    return work === null ? null : { ...this.cue(SHOWS[work.job], work.x, work.y - CUE.over - (work.job === 'pile' ? 0 : PLATE.high) - hop), ...this.to(work.x, errands.there(work.job)), bears: 'iron', ...(work.job === 'gap' ? { stays: true } : {}) }
  }

  /* Its key stands there as long as he does, however often he did it. */
  private deed(m: Spot, work: Work | null): Cue | null {
    const { yard, errands } = this.at
    if (work === null) {
      return null
    }
    const flame = byFlame(work.job)
    return { ...this.cue(SHOWS[work.job], work.x, work.y - CUE.over - (work.under ?? 0) - (flame ? this.hop : 0)), ...this.to(work.x, flame ? yard?.home.burns(m) === true : errands.there(work.job)), film: undefined, still: true, stays: true }
  }

  /* The key of his flame hops where he pressed that of his hand; for calm eyes it rises once. */
  private get hop(): number {
    const { at: { errands: { flames }, t }, calm, meant } = this
    if (flames !== meant.nth) {
      Object.assign(meant, { nth: flames, at: t })
    }
    const f = (t - meant.at) / HOP.s
    return f < 1 ? Math.round(Math.abs(Math.sin(f * (calm ? 1 : HOP.times) * Math.PI)) * HOP.high) : 0
  }

  /* The bare end of a relay's rod, once he has what belongs there. */
  private rod(m: Spot): Cue | null {
    const { errands } = this.at
    const { wants } = errands
    return wants === null || Math.hypot(wants.x - m.x, wants.y - m.y) >= SETS.near ? null : { ...this.cue('rod', wants.x, wants.y - CUE.over), ...this.to(wants.x, errands.there('rod')), bears: 'tip' }
  }

  private to(x: number, there: boolean): { far: boolean; off: number; way: Variant; toward: Toward } {
    const by = x - this.at.walker.middle.x
    return { far: !there, off: Math.abs(by), way: 'hullNear', toward: by < 0 ? 'a' : 'd' }
  }

  private onPicture(x: number, y: number): Spot {
    const { x: sx, y: sy } = this.at.onPicture(x, y)
    return { x: sx, y: sy }
  }

  private cue(act: Act, x: number, y: number): Cue {
    return { act, ...this.onPicture(x, y), film: FILM[act] }
  }
}
