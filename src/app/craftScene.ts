import type { HueBook } from '../render/civHues'
import type { CraftLeg, SystemCraft } from '../render/trafficTypes'
import { LIGHT_FLAG, STAGE } from '../systems/civ/config'
import type { BodyView } from '../render/view'
import type { CivBook } from './civBook'
import type { CivFx } from './civFx'
import type { SwarmIndex } from './civSwarms'
import { legU } from './craftLegs'
import { hueOrFixed } from './swarmScene'
import { buildersOf, seatCraftOf, swarmGrows } from './systemTraffic'
import { MAX_LEGS } from './systemTraffic.constants'

const KEY_CIV = 65536
const lightKey = (sys: number, civ: number): number => sys * KEY_CIV + civ

/* What the system view's traffic needs from the civ tables (LB-133 step 6): per host star, the seated people's hops and shuttles and the swarm's builders (rebuilt only when the tables, the swarms, the hues or a pattern's phase change), and each tick the legs of real launches leaving or reaching a system in view. */
export class CraftScene {
  readonly craft = new Map<number, SystemCraft>()
  readonly legs: CraftLeg[] = []
  private readonly colony = new Map<number, number>()
  private key = ''
  /* Whether a world's latest record has ended (WorldWatch.rowOf(sysId, slot).ended >= 0), set once watch mode is wired; read on every sync, since the world rows change apart from the civ tables. */
  worldLeft: (sysId: number, slot: number) => boolean = () => false

  sync(book: Pick<CivBook, 'civs' | 'rev' | 'count' | 'sys' | 'civ' | 'colony' | 'flags' | 'sysOfHost'>, swarms: Pick<SwarmIndex, 'byHost' | 'rev'>, hues: Pick<HueBook, 'hueOf' | 'changes' | 'size'>, phase: ReadonlyMap<number, number>): void {
    let phases = ''
    for (const [civ, p] of phase) {
      phases += `${civ}:${p},`
    }
    const key = `${book.rev}|${swarms.rev}|${hues.changes}|${hues.size}|${phases}`
    if (key === this.key) {
      this.markLeft()
      return
    }
    this.key = key
    this.craft.clear()
    this.colony.clear()
    const short = new Set<number>()
    for (let r = 0; r < book.count; r++) {
      const k = lightKey(book.sys[r], book.civ[r])
      this.colony.set(k, book.colony[r])
      if ((book.flags[r] & LIGHT_FLAG.short) !== 0) {
        short.add(k)
      }
    }
    const hueOf = (civ: number): number => hueOrFixed(hues, civ)
    const entry = (host: number, sysId: number): SystemCraft => {
      let c = this.craft.get(host)
      if (c === undefined) {
        c = { sysId, civ: -1, hue: 0, seat: -1, left: false, hops: 0, busy: 0, habitats: 0, ring: 0, builders: 0, builderHue: 0, builderSeat: -1, swarm: 0 }
        this.craft.set(host, c)
      }
      return c
    }
    for (const info of book.civs.values()) {
      const seat = seatCraftOf(info)
      const sysId = book.sysOfHost(info.seatHost)
      if (seat.hops === 0 || sysId < 0 || info.stage === STAGE.ended) {
        continue
      }
      const c = entry(info.seatHost, sysId)
      if (c.civ >= 0 && c.hops >= seat.hops) {
        continue
      }
      Object.assign(c, { civ: info.id, hue: hueOf(info.id), seat: info.seatSlot, hops: seat.hops, busy: seat.busy, habitats: seat.habitats, ring: Math.min(1, Math.max(0, info.ring)) })
    }
    for (const mark of swarms.byHost.values()) {
      const info = mark.civ < 0 ? undefined : book.civs.get(mark.civ)
      if (info === undefined) {
        continue
      }
      const home = info.homeHost === mark.host
      if (!swarmGrows(info, phase.get(info.id) ?? 0, home, short.has(lightKey(mark.sysId, mark.civ)))) {
        continue
      }
      const builders = buildersOf(info, home, mark.swarm)
      if (builders > 0) {
        Object.assign(entry(mark.host, mark.sysId), { builders, builderHue: hueOf(info.id), builderSeat: info.seatHost === mark.host ? info.seatSlot : -1, swarm: mark.swarm })
      }
    }
    this.markLeft()
  }

  private markLeft(): void {
    for (const c of this.craft.values()) {
      c.left = c.seat >= 0 && this.worldLeft(c.sysId, c.seat)
    }
  }

  /* The legs shown this tick: each flight the galaxy layer flies whose departure or arrival is inside its LEG_S, at a system this frame holds, heading toward the other end through the view's positions. A departure leaves the civ's seat world when it leaves its seat's star, else the light's colony world; an arrival lands on the colony world once the light shows one, else at the star. */
  placeLegs(book: Pick<CivBook, 'civs' | 'indexOfSys'>, fx: Pick<CivFx, 'flights' | 'clock'>, view: Pick<BodyView, 'x' | 'y' | 'id' | 'count'>, hueOf: (civ: number) => number): void {
    this.legs.length = 0
    const clock = fx.clock
    for (const f of fx.flights.values()) {
      for (const inbound of [false, true]) {
        const u = legU(f, inbound, clock)
        const here = book.indexOfSys.get(inbound ? f.to : f.from)
        const there = book.indexOfSys.get(inbound ? f.from : f.to)
        if (u < 0 || here === undefined || there === undefined || here >= view.count || there >= view.count || this.legs.length >= MAX_LEGS) {
          continue
        }
        const dx = view.x[there] - view.x[here]
        const dy = view.y[there] - view.y[here]
        const len = Math.hypot(dx, dy)
        if (!(len > 0) || view.id === undefined) {
          continue
        }
        const host = view.id?.[here] ?? -1
        const info = book.civs.get(f.civ)
        const sys = inbound ? f.to : f.from
        const slot = info !== undefined && info.seatHost === host ? info.seatSlot : (this.colony.get(lightKey(sys, f.civ)) ?? -1)
        this.legs.push({ host, hue: hueOf(f.civ), slot, dx: dx / len, dy: dy / len, u, inbound, probe: f.probe })
      }
    }
  }
}
