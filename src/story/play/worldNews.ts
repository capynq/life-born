import { CIV_LIGHT_COLUMNS, CIV_ROW_COLUMNS } from '../../features/civs/frame'
import { lifeRowsOf, type LifeRow } from '../../features/life/frame'
import { actRowsOf, type ActRow } from '../../systems/acts'
import { GAME_MASS_PER_SUN } from '../../systems/star'
import type { FrameData } from '../../worker/protocol'
import { rigPrepsOf } from '../globes/rigPreps'
import { QUIET, type Night } from '../land/aboard/steer/night'
import type { News } from '../land/ports'
import { starInk } from '../sky/starInk'
import type { VillageWatch } from '../village/villageWatch'
import { hopeOf, type Hope } from '../system/sown'
import type { StorySystem } from '../system/storySystem'
import { RIPENS } from '../system/turn.constants'
import { BORN_AT, COLONY_AT, PEOPLE_AT } from './play.constants'
import { NightNews, type Sky } from './night/nightNews'
import { systemOf, type StarWatch } from './starWatch'

/* A people was born here, sits here or has settled here. */
function peopled({ civRows: rows, civLights: lights }: FrameData, starId: number, slot: number): boolean {
  for (let o = 0; o < rows.length; o += CIV_ROW_COLUMNS) {
    if (PEOPLE_AT.some((at) => rows[o + at.host] === starId && rows[o + at.slot] === slot)) {
      return true
    }
  }
  for (let o = 0; o < lights.length; o += CIV_LIGHT_COLUMNS) {
    if (lights[o + COLONY_AT.host] === starId && lights[o + COLONY_AT.slot] === slot) {
      return true
    }
  }
  return false
}

/* The stars that have a people on one of their worlds. */
export function livedAt({ civRows: rows, civLights: lights }: Pick<FrameData, 'civRows' | 'civLights'>): ReadonlySet<number> {
  const stars = new Set<number>()
  for (let o = 0; o < rows.length; o += CIV_ROW_COLUMNS) {
    PEOPLE_AT.forEach((at) => stars.add(rows[o + at.host]))
  }
  for (let o = 0; o < lights.length; o += CIV_LIGHT_COLUMNS) {
    stars.add(lights[o + COLONY_AT.host])
  }
  return stars
}

/* What each frame of the simulation says of the world she stands on. Nothing is read while she flies. */
export class WorldNews {
  private at = -1
  private system: StorySystem
  private life: LifeRow[] = []
  private acts: readonly ActRow[] = []
  private readonly held = new Map<number, boolean>()
  private readonly turns = new Map<number, number | null>()
  private end: number | null = null
  private readonly night = new NightNews()

  constructor(private readonly latest: () => FrameData | null, private readonly watch: StarWatch, private readonly villages: VillageWatch) {
    this.system = systemOf(watch.facts)
  }

  /* `moon` of the planet in that slot, -1 for the planet itself. */
  of(slot: number, moon: number): News {
    this.read()
    const { system, watch } = this
    const { facts } = system
    const planet = facts.planets.findIndex((p) => p.slot === slot)
    const id = system.worlds.findIndex((w) => w.planet === planet && w.moon === moon)
    const row = moon < 0 ? this.life.find((k) => k.slot === slot) : undefined
    const peopled = this.hasPeople(slot)
    const place = slot >= 0 && moon < 0 ? { sysId: facts.sysId, slot } : null
    const people = this.villages.look(place, performance.now(), { year: this.at, bornIn: this.bornIn })
    /* What he would miss: a world that can carry life, sown or not, and one where people live. */
    const alive = new Set(this.life.filter((k) => k.mode > 0).map((k) => k.slot))
    const cared = new Set([...alive, ...facts.planets.map((p) => p.slot).filter((k) => this.hasPeople(k)), ...(people === null ? [] : [slot])])
    const turnOf = (at: number): number | null => this.turnOf(at, !alive.has(at))
    const all = new Map([...cared].map((at) => [at, turnOf(at)] as const).filter((k): k is [number, number] => k[1] !== null))
    const turns = [...all.values()]
    return {
      year: this.at, turn: moon < 0 && cared.has(slot) ? turnOf(slot) : null, turns, prep: id < 0 ? null : rigPrepsOf(system)[id].prep, mode: row?.mode ?? 0, rung: row?.rung ?? 0,
      peopled, lived: peopled || (place !== null && this.villages.isKnown(place)), people, acts: this.acts, star: watch.star, arrived: this.arrived, sun: starInk(facts.mass / GAME_MASS_PER_SUN),
      night: this.nightOf(place === null ? -1 : slot, all),
    }
  }

  /* Asked of any of her worlds, whichever one she stands on: unlike `of` it leaves the watch over the villages where it is. */
  hasPeople(slot: number): boolean {
    this.read()
    return this.held.get(slot) ?? false
  }

  /* What a planet of this star may still come to. */
  hopeOf(slot: number): Hope | null {
    this.read()
    const { mode = 0, rung = 0 } = this.life.find((k) => k.slot === slot) ?? {}
    return hopeOf(this.acts, this.system.facts.sysId, slot, { mode, rung, peopled: this.hasPeople(slot), year: this.at, lasts: (years) => this.watch.lasts(slot, years) })
  }

  /* The star is so near its end that no people can come up here any more, and none lives here: it goes out, or burns every world that bears life now. */
  get ends(): boolean {
    this.read()
    const { system: { facts: { planets } }, watch, end } = this
    const mild = planets.filter(({ slot }) => watch.lasts(slot, 0))
    return !planets.some(({ slot }) => this.hasPeople(slot)) && ((end ?? 0) < RIPENS || (mild.length > 0 && !mild.some(({ slot }) => watch.lasts(slot, RIPENS))))
  }

  private turnOf(slot: number, bare: boolean): number | null {
    let turn = this.turns.get(slot)
    if (turn === undefined) {
      turn = this.watch.turn(slot, bare)
      this.turns.set(slot, turn)
    }
    return turn
  }

  /* The year a people rose, as long as it lives. */
  private readonly bornIn = (civ: number): number | null => {
    const rows = this.latest()?.civRows ?? []
    for (let o = 0; o < rows.length; o += CIV_ROW_COLUMNS) {
      if (rows[o] === civ) {
        return rows[o + BORN_AT]
      }
    }
    return null
  }

  private nightOf(slot: number, turns: ReadonlyMap<number, number>): Night {
    const sky = this.sky()
    return sky === null ? QUIET : this.night.of(slot, sky, turns, this.end)
  }

  private sky(): Sky | null {
    const frame = this.latest()
    const { facts: { starId, sysId, planets } } = this.watch
    return frame === null ? null : { frame, starId, sysId, slots: planets.map((p) => p.slot), life: this.life, rowOf: (slot) => this.villages.rowOf(sysId, slot) }
  }

  private get arrived(): boolean {
    const frame = this.latest()
    return frame !== null && frame.runTo >= 0 && frame.worldYear >= frame.runTo
  }

  private read(): void {
    const { watch } = this
    const frame = this.latest()
    if (frame === null || frame.worldYear === this.at) {
      return
    }
    this.at = frame.worldYear
    watch.look()
    const { facts } = watch
    this.system = systemOf(facts)
    this.life = lifeRowsOf(frame.lifeRows).filter((row) => row.hostId === facts.starId)
    this.acts = actRowsOf(frame.acts)
    this.held.clear()
    this.turns.clear()
    this.end = watch.end
    for (const { slot } of facts.planets) {
      this.held.set(slot, peopled(frame, facts.starId, slot))
    }
    const sky = this.sky()
    if (sky !== null) {
      this.night.look(sky)
    }
  }
}
