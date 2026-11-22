import { gameSecondsOfYears } from '../systems/star'
import { LATE_RANK } from './lateEras'

export const GYR_S = gameSecondsOfYears(1e9)
export const LAST_STAR_FLOOR_S = 2 * GYR_S
export const LAST_STAR_GAP_FACTOR = 3
export const WORLDS_MIN_PEAK = 20
export const WORLDS_PEAK_HOLD_S = 60
export const HALF_WORLDS_HOLD_S = 120
export const LAST_WORLD_HOLD_S = GYR_S
export const GALAXY_PASS_S = 30
export const GALAXY_MIN_STARS = 12
export const GALAXY_MIN_WORLDS = 3
export const GALAXY_QUIET_S = 2 * GYR_S
export const GALAXY_ZERO_HOLD_S = GYR_S
export const GALAXY_STATES_CAP = 128

export type UniverseBeat = 'lastStar' | 'halfWorlds' | 'lastWorld'
export type GalaxyBeatKind = 'lastWorld' | 'lastBirth'

export interface BeatGalaxy {
  uid: number
  name: string
  x: number
  y: number
  stars: number
  habitable: number
  youngest: number
}

export interface BeatInput {
  time: number
  rank: number
  habitable: number
  births: readonly number[]
  galaxies: () => readonly BeatGalaxy[]
}

export type BeatEvent = { scope: 'universe'; beat: UniverseBeat; time: number } | { scope: 'galaxy'; beat: GalaxyBeatKind; time: number; galaxy: BeatGalaxy }

export interface GalaxyBeatState {
  peakStars: number
  peakWorlds: number
  lastBirthAt: number
  zeroSince: number | null
  said: GalaxyBeatKind[]
}

export interface LateBeatsState {
  lastBirthAt: number | null
  longestGap: number
  peakWorlds: number
  stableSince: number | null
  stableLow: number
  halfSince: number | null
  zeroSince: number | null
  said: UniverseBeat[]
  nextGalaxyPass: number
  galaxies: [number, GalaxyBeatState][]
}

/* Lasts need a quiet stretch before they are called, and each fires once. The last star waits for a gap three times the longest gap since WANING (never under two Gyr); worlds are counted from a peak that held for a minute, so one bright flicker never sets the bar. */
export class LateBeats {
  private lastBirthAt: number | null = null
  private longestGap = 0
  private peakWorlds = 0
  private stableSince: number | null = null
  private stableLow = 0
  private halfSince: number | null = null
  private zeroSince: number | null = null
  private readonly said = new Set<UniverseBeat>()
  private nextGalaxyPass = 0
  private readonly galaxies = new Map<number, GalaxyBeatState>()

  constructor(state?: LateBeatsState) {
    if (state !== undefined) {
      this.lastBirthAt = state.lastBirthAt
      this.longestGap = state.longestGap
      this.peakWorlds = state.peakWorlds
      this.stableSince = state.stableSince
      this.stableLow = state.stableLow
      this.halfSince = state.halfSince
      this.zeroSince = state.zeroSince
      this.nextGalaxyPass = state.nextGalaxyPass
      state.said.forEach((beat) => this.said.add(beat))
      state.galaxies.forEach(([uid, g]) => this.galaxies.set(uid, { ...g, said: [...g.said] }))
    }
  }

  exportState(): LateBeatsState {
    return {
      lastBirthAt: this.lastBirthAt,
      longestGap: this.longestGap,
      peakWorlds: this.peakWorlds,
      stableSince: this.stableSince,
      stableLow: this.stableLow,
      halfSince: this.halfSince,
      zeroSince: this.zeroSince,
      said: [...this.said],
      nextGalaxyPass: this.nextGalaxyPass,
      galaxies: [...this.galaxies].map(([uid, g]) => [uid, { ...g, said: [...g.said] }]),
    }
  }

  observe(input: BeatInput): BeatEvent[] {
    const out: BeatEvent[] = []
    const late = input.rank >= LATE_RANK.waning
    this.noteBirths(input, late)
    this.lastStar(input, late, out)
    this.worlds(input, late, out)
    if (late && input.time >= this.nextGalaxyPass) {
      this.nextGalaxyPass = input.time + GALAXY_PASS_S
      this.galaxyPass(input.time, input.galaxies(), out)
    }
    return out
  }

  private noteBirths(input: BeatInput, late: boolean): void {
    for (const at of input.births) {
      if (late && this.lastBirthAt !== null) {
        this.longestGap = Math.max(this.longestGap, at - this.lastBirthAt)
      }
      this.lastBirthAt = at
    }
  }

  private lastStar(input: BeatInput, late: boolean, out: BeatEvent[]): void {
    if (!late || this.said.has('lastStar') || this.lastBirthAt === null) {
      return
    }
    const quiet = input.time - this.lastBirthAt
    if (quiet >= Math.max(LAST_STAR_FLOOR_S, LAST_STAR_GAP_FACTOR * this.longestGap)) {
      this.said.add('lastStar')
      out.push({ scope: 'universe', beat: 'lastStar', time: this.lastBirthAt })
    }
  }

  private worlds(input: BeatInput, late: boolean, out: BeatEvent[]): void {
    const { time, habitable } = input
    if (this.stableSince === null) {
      this.stableSince = time
      this.stableLow = habitable
    } else {
      this.stableLow = Math.min(this.stableLow, habitable)
      if (time - this.stableSince >= WORLDS_PEAK_HOLD_S) {
        this.peakWorlds = Math.max(this.peakWorlds, this.stableLow)
        this.stableSince = time
        this.stableLow = habitable
      }
    }
    if (!late || this.peakWorlds < WORLDS_MIN_PEAK) {
      return
    }
    this.halfSince = this.held(this.halfSince, habitable * 2 <= this.peakWorlds, time)
    if (!this.said.has('halfWorlds') && this.halfSince !== null && time - this.halfSince >= HALF_WORLDS_HOLD_S) {
      this.said.add('halfWorlds')
      out.push({ scope: 'universe', beat: 'halfWorlds', time: this.halfSince })
    }
    this.zeroSince = this.held(this.zeroSince, habitable === 0, time)
    if (!this.said.has('lastWorld') && this.zeroSince !== null && time - this.zeroSince >= LAST_WORLD_HOLD_S) {
      this.said.add('lastWorld')
      out.push({ scope: 'universe', beat: 'lastWorld', time: this.zeroSince })
    }
  }

  private held(since: number | null, holds: boolean, time: number): number | null {
    if (!holds) {
      return null
    }
    return since ?? time
  }

  private galaxyPass(time: number, list: readonly BeatGalaxy[], out: BeatEvent[]): void {
    const live = new Set(list.map((g) => g.uid))
    for (const uid of [...this.galaxies.keys()]) {
      if (!live.has(uid)) {
        this.galaxies.delete(uid)
      }
    }
    for (const g of list) {
      const state = this.galaxies.get(g.uid) ?? { peakStars: 0, peakWorlds: 0, lastBirthAt: Number.MIN_SAFE_INTEGER, zeroSince: null, said: [] }
      if (this.galaxies.size < GALAXY_STATES_CAP || this.galaxies.has(g.uid)) {
        this.galaxies.set(g.uid, state)
      }
      this.galaxyBeats(time, g, state, out)
    }
  }

  private galaxyBeats(time: number, g: BeatGalaxy, state: GalaxyBeatState, out: BeatEvent[]): void {
    state.peakStars = Math.max(state.peakStars, g.stars)
    state.peakWorlds = Math.max(state.peakWorlds, g.habitable)
    if (g.stars > 0) {
      state.lastBirthAt = Math.max(state.lastBirthAt, time - g.youngest)
    }
    if (!state.said.includes('lastBirth') && state.peakStars >= GALAXY_MIN_STARS && time - state.lastBirthAt >= GALAXY_QUIET_S) {
      state.said.push('lastBirth')
      out.push({ scope: 'galaxy', beat: 'lastBirth', time: state.lastBirthAt, galaxy: g })
    }
    state.zeroSince = this.held(state.zeroSince, g.habitable === 0 && state.peakWorlds >= GALAXY_MIN_WORLDS, time)
    if (!state.said.includes('lastWorld') && state.zeroSince !== null && time - state.zeroSince >= GALAXY_ZERO_HOLD_S) {
      state.said.push('lastWorld')
      out.push({ scope: 'galaxy', beat: 'lastWorld', time: state.zeroSince, galaxy: g })
    }
  }
}
