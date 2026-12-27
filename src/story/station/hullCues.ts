import type { Act, Cue, Toward } from '../hints/cue'
import type { Variant } from '../hints/film/films'
import type { StationScene } from './stationScene'
import { gapSide } from './feats'
import type { Lies } from './loads/lying'
import type { Spot } from './plans/plan'
import { SETS } from './relay/relay.constants'
import { FLAME, SOCKET } from './faults/faults.constants'
import type { Job } from './loads/jobs'
import { CUE } from './view/view.constants'
import { BODY } from './walk/walk.constants'
import { PLATE } from './yard/yard.constants'

const WORK: Record<Job, Act> = { hook: 'take', pile: 'take', seat: 'set', gap: 'weld' }
const FOOTED = new Set(['stand', 'mast'])
/* How each act looks out here. */
const FILM: Partial<Record<Act, Variant>> = { take: 'hullTake', reel: 'hullTake', set: 'plate', stow: 'hullStow', aboard: 'hullBoard', spring: 'hullSpring', over: 'hullOver', line: 'hullLine', steer: 'hullSteer' }

/* What can be done now on a dark station, each beside the thing it is about. */
export class HullCues {
  /* He has been away from his ship. */
  private been = false

  constructor(private readonly at: StationScene) {}

  all(): readonly Cue[] {
    const { walker, carry, fetcher, eyes, hands, errands, yard, plan: { dock } } = this.at
    const { mode } = walker.body
    if (fetcher.has && !errands.homeward) {
      return [this.steer(walker.middle)]
    }
    if (walker.bound || walker.roped !== null || yard?.weld.busy === true || hands.pull !== null || fetcher.has || !eyes.zoom.rests || this.at.afloat.lies) {
      return []
    }
    const m = walker.middle
    if (!FOOTED.has(mode)) {
      const line = this.line(m, mode === 'lost' || walker.lostS > 0)
      return line === null ? [] : [line]
    }
    const out = [this.left(m), this.feeds(m), this.torn(), this.thing(m), this.work(m), this.rod(m), this.line(m, false)].filter((k) => k !== null)
    if (walker.body.mode === 'mast') {
      return out
    }
    const home = Math.abs(m.x - dock.x) < CUE.ship
    if (home) {
      out.push({ ...this.cue(carry.hers ? 'stow' : 'aboard', dock.x, dock.y - dock.len / 2 - CUE.over), ...this.to(dock.x, errands.there('ship')), way: 'hullShip', bears: carry.first })
    }
    this.been ||= !home
    if (!walker.inside && !(home && this.been)) {
      const side = gapSide(walker)
      const leap: Cue = { ...this.cue(side === 0 ? 'spring' : 'over', m.x, m.y - CUE.him), toward: side < 0 ? 'a' : 'd' }
      out.push(home ? { ...leap, ...this.aside(m) } : leap)
    }
    return out
  }

  /* It has him, and he can lead it: the key that leads to his ship. */
  private steer({ x, y }: Spot): Cue {
    return { ...this.cue('steer', x, y - CUE.him), toward: x > this.at.plan.dock.out ? 'a' : 'd', need: 'now' }
  }

  /* What is ringed for his hook; out of his depth it is all he has. */
  private line(m: Spot, lost: boolean): Cue | null {
    const { ringed } = this.at.line
    return ringed === null ? null : { ...this.cue('line', m.x, m.y - CUE.him), ...(ringed.is === 'grip' ? { film: 'doorLine' } : {}), clear: [], need: lost ? 'now' : undefined }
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
    const cue: Cue = { ...this.cue('take', x, y - CUE.over), ...this.to(x, errands.there(load) || errands.above === near), bears: load }
    if (!this.up(near, m)) {
      return cue
    }
    /* Far over him it is out of the picture: there the way to it and up it is shown beside himself. */
    const { on, body } = this.at.walker
    const beside = { ...cue, ...this.onPicture(m.x, m.y - CUE.him) }
    return body.mode === 'mast' || on.atFoot(body) ? { ...beside, way: 'mast', toward: y < m.y ? 'w' : 's' } : { ...beside, ...this.to(on.plan.mast?.x0 ?? x, false) }
  }

  /* It is in a room, and he stands on the roof of it: no key leads there from here. */
  private under({ x, y }: Lies): boolean {
    const { walker, plan: { dock } } = this.at
    return !walker.inside && walker.body.y < dock.sole - CUE.roof && walker.on.holds({ x, y: y + BODY.middle })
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

  /* What his flame could close. */
  private torn(): Cue | null {
    const { faults, walker } = this.at
    const at = faults?.torn(walker, FLAME.near) ?? null
    return at === null || faults?.torch.flame !== null ? null : { ...this.cue('weld', at.at.x, at.at.y - CUE.over), ...this.to(at.at.x, faults.torn(walker) !== null), ...(at.is === 'cable' ? { film: 'cableWeld' } : {}) }
  }

  /* A hand for the folk of the yard. */
  private work(m: Spot): Cue | null {
    const { yard, errands } = this.at
    const work = yard?.near(m, CUE.work) ?? null
    return work === null ? null : { ...this.cue(WORK[work.job], work.x, work.y - CUE.over - (work.job === 'pile' ? 0 : PLATE.high)), ...this.to(work.x, errands.there(work.job)), bears: 'iron', ...(work.job === 'gap' ? { stays: true } : {}) }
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
