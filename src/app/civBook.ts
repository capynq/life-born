import { CIV_EPITAPH_COLUMNS, CIV_LIGHT_COLUMNS, CIV_MARK, CIV_ROW_COLUMNS, CIV_SHIP_COLUMNS } from '../features/civs/frame'
import { Kind } from '../sim/bodies'
import { YEARS_PER_GAME_SECOND } from '../systems/star'
import type { FrameData } from '../worker/protocol'

/* The page's copy of the sim's civ tables (LB-9 C4, design 3.6), read once per new frame. The frame's buffers are recycled, so everything kept is copied. Lights and ships name systems by sysId; `indexOfSys` maps them to this frame's body index, and a light whose system the frame no longer holds is skipped by the readers. Each read also diffs the settled lights and probe marks against the last read, so the layer can pulse what changed; the first read after load only primes. */

export interface CivInfo {
  id: number
  parent: number
  homeHost: number
  slot: number
  capitalSys: number
  galaxy: number
  /* The galaxy it was born in: mergers move `galaxy`, never this. */
  birthGalaxy: number
  stage: number
  stageYear: number
  born: number
  lights: number
  peak: number
  tpMask: number
  flags: number
  pattern: number
  patternStart: number
  /* Cohesion and prosperity, 0 to 1 (the frame's civRows columns 15 and 16; tension is not shipped). */
  K: number
  P: number
  /* The lit share of the home world now (the frame's civRows column 18): it carries the stage's climb and the dents of famine, plague, war and a fall. */
  cover: number
  /* The seat world's host and slot (the birth world while unmoved, -1 while seatless), and a lost world's host, slot and the year it was lost (-1 for none, the year -1 once resettled). */
  seatHost: number
  seatSlot: number
  lostHost: number
  lostSlot: number
  lostAt: number
  /* The home ring, 0 to 1 (the frame's civRows column 24; W5, design 11.3): habitats are floor(ring x 12). */
  ring: number
  /* Its birth system for good, even once the star is gone (a breakaway's is the light it began on). `homeSysOf` is the system of the home star while the page can see it. */
  homeSys: number
  /* How many stars it ever lost to another people's force. */
  lostConflict: number
  /* Where unity and wealth are heading, change per Myr (the frame's civRows columns 28 and 29). */
  dK: number
  dP: number
  /* Years left to an end already fixed, -1 while none is (the frame's civRows column 30). */
  endIn: number
  /* The people they are at war with among the stars, -1 for none (column 31). */
  foe?: number
}

/* An ended civ (civEpitaphs): its birth galaxy, its home system, the years it was born and ended, why (END in systems/civ/config), its peak lights, the civ it broke away from (-1 for none), its birth slot (-1 for a breakaway), whether it lived under the ice and reached the stars, the civ it joined (-1 for none) and whether it ascended at its brink. */
export interface Epitaph {
  id: number
  homeSys: number
  born: number
  ended: number
  cause: number
  peak: number
  parent: number
  slot: number
  ice: boolean
  stars: boolean
  joined: number
  ascended: boolean
  birthGalaxy: number
}

export interface LightChange {
  sys: number
  civ: number
  mark: boolean
}

const LINKS = 4
/* How many reads pass before a home or seat host that showed no system is looked up again. */
const HOME_RETRY = 30
const KEY_CIV = 65536

const keyOf = (sys: number, civ: number, mark: boolean): number => (sys * KEY_CIV + civ) * 2 + (mark ? 1 : 0)

export class CivBook {
  readonly civs = new Map<number, CivInfo>()
  readonly ended = new Map<number, number>()
  readonly epitaphs = new Map<number, Epitaph>()
  readonly indexOfSys = new Map<number, number>()
  count = 0
  /* The highest id of any people read, -1 before the first. */
  topCiv = -1
  /* Bumps whenever the civ rows or the lights changed, for what indexes them. */
  rev = 0
  sys = new Int32Array(0)
  host = new Int32Array(0)
  civ = new Int32Array(0)
  /* The planet slot a settled light shows its colony on (-1 for none). */
  colony = new Int32Array(0)
  share = new Float32Array(0)
  /* Each light's stock (the frame's civLights column 4): the trade flow on a link is the sim's rate times the gap of its two lights' stock. */
  stock = new Float32Array(0)
  since = new Float64Array(0)
  flags = new Uint8Array(0)
  links = new Int32Array(0)
  /* Each light's four link flows (the frame's civLights columns 12 to 15, same order as `links`): the stock the link moved per year, positive away from this light, 0 for no link or a quiet one. */
  flow = new Float32Array(0)
  ships: Float64Array = new Float64Array(0)
  worldYear = 0
  /* The commanded years a wall second (the player's pick times the eased pace scale; 0 while paused), from the frame's speed. */
  yearsPerSecond = 0
  readonly added: LightChange[] = []
  readonly removed: LightChange[] = []
  private keys = new Set<number>()
  private spare = new Set<number>()
  private lastFrame: FrameData | null = null
  private lastLights: Float64Array = new Float64Array(0)
  private lastRows: Float64Array = new Float64Array(0)
  private lastEpitaphs: Float64Array = new Float64Array(0)
  private primed = false
  private readonly hostSys = new Map<number, number>()
  private homeRetry = HOME_RETRY

  /* The last frame read, or null before the first. */
  get readFrame(): FrameData | null {
    return this.lastFrame
  }

  /* Reads the frame's tables; false when this frame was read already. */
  read(frame: FrameData): boolean {
    if (frame === this.lastFrame) {
      return false
    }
    this.lastFrame = frame
    this.worldYear = frame.worldYear
    this.yearsPerSecond = frame.speed * frame.paceScale * YEARS_PER_GAME_SECOND
    this.mapSystems(frame)
    this.added.length = 0
    this.removed.length = 0
    this.ships = copyInto(this.ships, frame.civShips)
    if (!sameTable(this.lastRows, frame.civRows) || !sameTable(this.lastEpitaphs, frame.civEpitaphs)) {
      this.lastRows = copyInto(this.lastRows, frame.civRows)
      this.lastEpitaphs = copyInto(this.lastEpitaphs, frame.civEpitaphs)
      this.readRows(frame.civRows, frame.civEpitaphs)
      this.rev++
    }
    if (!sameTable(this.lastLights, frame.civLights)) {
      this.lastLights = copyInto(this.lastLights, frame.civLights)
      this.readLights(frame.civLights)
      this.rev++
    }
    this.resolveHomes(frame)
    this.primed = true
    return true
  }

  /* The sysId of a civ's home light, or -1 while no frame has shown its host. */
  homeSysOf(info: CivInfo): number {
    return this.hostSys.get(info.homeHost) ?? -1
  }

  /* The sysId of a host star seen in a light row or looked up for a home, or -1. */
  sysOfHost(host: number): number {
    return this.hostSys.get(host) ?? -1
  }

  /* The capital's system: the seat world's (the civRows seat column), else the model's capital light, else home. */
  capitalSysOf(info: CivInfo): number {
    const seat = info.seatHost >= 0 ? (this.hostSys.get(info.seatHost) ?? -1) : -1
    if (seat >= 0) {
      return seat
    }
    return info.capitalSys >= 0 ? info.capitalSys : this.homeSysOf(info)
  }

  /* Home and seat hosts are learned from the light rows; one not settled (a civ before its leap, one that stayed home, or a seat world whose star is not a light) is looked up in the frame's body ids, and a miss (-1) is looked up again every HOME_RETRY reads, so a host that showed no system once is not lost for good. */
  private resolveHomes(frame: FrameData): void {
    let missing: Set<number> | null = null
    const retry = --this.homeRetry <= 0
    for (const info of this.civs.values()) {
      for (const host of [info.homeHost, info.seatHost]) {
        const sys = this.hostSys.get(host)
        if (host >= 0 && (sys === undefined || (retry && sys < 0))) {
          missing ??= new Set<number>()
          missing.add(host)
        }
      }
    }
    if (retry) {
      this.homeRetry = HOME_RETRY
    }
    if (missing === null) {
      return
    }
    for (let i = 0; i < frame.count; i++) {
      if (missing.has(frame.id[i]) && frame.sysId[i] >= 0) {
        this.hostSys.set(frame.id[i], frame.sysId[i])
      }
    }
    for (const host of missing) {
      if (!this.hostSys.has(host)) {
        this.hostSys.set(host, -1)
      }
    }
  }

  /* Whether a light row's system is still in this frame. */
  indexOfRow(row: number): number {
    return this.indexOfSys.get(this.sys[row]) ?? -1
  }

  isMark(row: number): boolean {
    return (this.flags[row] & CIV_MARK) !== 0
  }

  /* Each system's host body; a rogue planet keeps its origin system's id, so planets are skipped (a civ's worlds and lights hang on the host star, never on a rogue). */
  private mapSystems(frame: FrameData): void {
    const map = this.indexOfSys
    map.clear()
    const sys = frame.sysId
    for (let i = 0; i < frame.count; i++) {
      const s = sys[i]
      if (s >= 0 && frame.kind[i] !== Kind.Planet) {
        map.set(s, i)
      }
    }
  }

  private readRows(rows: Float64Array, epitaphs: Float64Array): void {
    const seen = new Set<number>()
    for (let o = 0; o + CIV_ROW_COLUMNS <= rows.length; o += CIV_ROW_COLUMNS) {
      const id = rows[o]
      seen.add(id)
      this.topCiv = Math.max(this.topCiv, id)
      let info = this.civs.get(id)
      if (info === undefined) {
        info = { id, parent: -1, homeHost: -1, slot: -1, capitalSys: -1, galaxy: -1, birthGalaxy: -1, stage: 0, stageYear: 0, born: 0, lights: 0, peak: 0, tpMask: 0, flags: 0, pattern: -1, patternStart: 0, K: 0, P: 0, cover: 0, seatHost: -1, seatSlot: -1, lostHost: -1, lostSlot: -1, lostAt: -1, ring: 0, homeSys: -1, lostConflict: 0, dK: 0, dP: 0, endIn: -1, foe: -1 }
        this.civs.set(id, info)
      }
      info.parent = rows[o + 1]
      info.homeHost = rows[o + 2]
      info.slot = rows[o + 3]
      info.capitalSys = rows[o + 4]
      info.galaxy = rows[o + 5]
      info.stage = rows[o + 6]
      info.stageYear = rows[o + 7]
      info.born = rows[o + 8]
      info.lights = rows[o + 9]
      info.peak = rows[o + 10]
      info.tpMask = rows[o + 11]
      info.flags = rows[o + 12]
      info.pattern = rows[o + 13]
      info.patternStart = rows[o + 14]
      info.K = rows[o + 15]
      info.P = rows[o + 16]
      info.cover = rows[o + 18]
      info.seatHost = rows[o + 19]
      info.seatSlot = rows[o + 20]
      info.lostHost = rows[o + 21]
      info.lostSlot = rows[o + 22]
      info.lostAt = rows[o + 23]
      info.ring = rows[o + 24] ?? 0
      info.homeSys = rows[o + 25]
      info.lostConflict = rows[o + 26]
      info.birthGalaxy = rows[o + 27]
      info.dK = rows[o + 28]
      info.dP = rows[o + 29]
      info.endIn = rows[o + 30]
      info.foe = rows[o + 31]
    }
    for (const id of [...this.civs.keys()]) {
      if (!seen.has(id)) {
        this.civs.delete(id)
      }
    }
    for (let o = 0; o + CIV_EPITAPH_COLUMNS <= epitaphs.length; o += CIV_EPITAPH_COLUMNS) {
      this.topCiv = Math.max(this.topCiv, epitaphs[o])
      this.ended.set(epitaphs[o], epitaphs[o + 1])
      this.epitaphs.set(epitaphs[o], { id: epitaphs[o], homeSys: epitaphs[o + 1], born: epitaphs[o + 2], ended: epitaphs[o + 3], cause: epitaphs[o + 4], peak: epitaphs[o + 5], parent: epitaphs[o + 6], slot: epitaphs[o + 7], ice: epitaphs[o + 8] === 1, stars: epitaphs[o + 9] === 1, joined: epitaphs[o + 10], ascended: epitaphs[o + 11] === 1, birthGalaxy: epitaphs[o + 12] })
    }
  }

  private readLights(table: Float64Array): void {
    const n = Math.floor(table.length / CIV_LIGHT_COLUMNS)
    if (this.sys.length < n) {
      const size = Math.max(n, this.sys.length * 2, 64)
      this.sys = new Int32Array(size)
      this.host = new Int32Array(size)
      this.civ = new Int32Array(size)
      this.colony = new Int32Array(size)
      this.share = new Float32Array(size)
      this.stock = new Float32Array(size)
      this.since = new Float64Array(size)
      this.flags = new Uint8Array(size)
      this.links = new Int32Array(size * LINKS)
      this.flow = new Float32Array(size * LINKS)
    }
    const next = this.spare
    next.clear()
    for (let r = 0; r < n; r++) {
      const o = r * CIV_LIGHT_COLUMNS
      this.sys[r] = table[o]
      this.host[r] = table[o + 1]
      this.civ[r] = table[o + 2]
      this.colony[r] = table[o + 11]
      this.share[r] = table[o + 3]
      this.stock[r] = table[o + 4]
      this.since[r] = table[o + 5]
      this.flags[r] = table[o + 6]
      if (table[o + 1] >= 0) {
        this.hostSys.set(table[o + 1], table[o])
      }
      for (let k = 0; k < LINKS; k++) {
        this.links[r * LINKS + k] = table[o + 7 + k]
        this.flow[r * LINKS + k] = table[o + 12 + k]
      }
      const mark = (table[o + 6] & CIV_MARK) !== 0
      const key = keyOf(table[o], table[o + 2], mark)
      next.add(key)
      if (this.primed && !this.keys.has(key)) {
        this.added.push({ sys: table[o], civ: table[o + 2], mark })
      }
    }
    if (this.primed) {
      for (const key of this.keys) {
        if (!next.has(key)) {
          const mark = key % 2 === 1
          const rest = Math.floor(key / 2)
          this.removed.push({ sys: Math.floor(rest / KEY_CIV), civ: rest % KEY_CIV, mark })
        }
      }
    }
    this.spare = this.keys
    this.keys = next
    this.count = n
  }

  linkOf(row: number, k: number): number {
    return this.links[row * LINKS + k]
  }

  /* The flow row p's link toward system `sys` reports (positive away from p), or 0 when it lists none. */
  flowToward(row: number, sys: number): number {
    for (let k = 0; k < LINKS; k++) {
      if (this.links[row * LINKS + k] === sys) {
        return this.flow[row * LINKS + k]
      }
    }
    return 0
  }

  get shipCount(): number {
    return Math.floor(this.ships.length / CIV_SHIP_COLUMNS)
  }
}

function sameTable(a: Float64Array, b: Float64Array): boolean {
  if (a.length !== b.length) {
    return false
  }
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) {
      return false
    }
  }
  return true
}

function copyInto(into: Float64Array, from: Float64Array): Float64Array {
  if (into.length !== from.length) {
    return new Float64Array(from)
  }
  into.set(from)
  return into
}
