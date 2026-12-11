import { BIN_S, hazardRow } from '../systems/bombardment'
import { impactorsOfBin, scratchImpactors } from '../systems/impactor'
import { hostBornAt, hostCut, hostForming, hostMask, hostSystemId, hostsSystem, slotStatus } from '../systems'
import type { ImpactWiring } from '../app/impactWiring'
import type { FrameData } from '../worker/protocol'

export interface ImpactCandidate {
  starId: number
  sysId: number
  slot: number
  tier: number
  bin: number
}

export interface ImpactReadout {
  host: number
  storeHost: number
  stamp: number
  hold: number
  armed: boolean
  rows: { key: number; slot: number; tier: number; shielded: boolean; landed: boolean; glow: number; yearsToHit: number; sizeKm: number; hitStep: number; hitYear: number }[]
}

export interface ImpactHooks {
  impacts(): ImpactReadout
  findImpact(opts?: { tier?: number; bins?: number }): ImpactCandidate[]
  cometScreen(key: number): { x: number; y: number; endX: number; endY: number; shown: number; rAU: number; years: number } | null
  selectComet(key: number): boolean
  closeComet(): { key: number; x: number; y: number; r: number; rAU: number } | null
}

/* What the probes read to place a comet on screen: the drawn star positions of the last frame, the camera that drew them, the selection and the close-up shown. */
export interface ImpactProbePorts {
  drawn: () => { pick: { id: ArrayLike<number>; x: ArrayLike<number>; y: ArrayLike<number>; count: number } } | null
  toScreen: (x: number, y: number) => { x: number; y: number }
  zoom: () => number
  artScale: number
  selectComet: (starId: number, slot: number, key: number) => void
  shownComet: () => { key: number; cx: number; cy: number; r: number; look: { rAU: number } } | null
}

export interface ImpactHookDeps {
  seed: number
  latest: () => FrameData | null
  wiring: Pick<ImpactWiring, 'look' | 'slow'>
  probe?: ImpactProbePorts
}

const out = scratchImpactors()

/* The scheduled hits of every host star in the frame for the open bin and the next ones, soonest first: a finder for probes, from the pure schedule and the page's own reading of each host's born-at, never-formed and lost slots. It does not know a shower bin or a shield, so it can list a hit the worker will not ship; the rows are the truth. */
export function findImpacts(seed: number, frame: FrameData, opts: { tier?: number; bins?: number } = {}): ImpactCandidate[] {
  const found: ImpactCandidate[] = []
  const first = Math.floor(frame.time / BIN_S)
  const last = first + (opts.bins ?? 1)
  for (let i = 0; i < frame.count; i++) {
    if (!hostsSystem(frame.kind[i], frame.sysId[i])) {
      continue
    }
    const sysId = hostSystemId(frame, i)
    const row = hazardRow(seed, sysId)
    const born = hostBornAt(frame, i)
    const mask = hostMask(frame, i)
    const cut = hostCut(frame, i)
    const forming = hostForming(frame, i)
    for (let bin = first; bin <= last; bin++) {
      const n = impactorsOfBin(row, bin, born < 0 ? -Infinity : born, false, out)
      for (let k = 0; k < n; k++) {
        const planet = row.planets.find((p) => p.index === out[k].slot)
        if (planet !== undefined && slotStatus(planet, mask, cut, forming) === null && (opts.tier === undefined || out[k].tier === opts.tier)) {
          found.push({ starId: frame.id[i], sysId, slot: out[k].slot, tier: out[k].tier, bin })
        }
      }
    }
  }
  return found.sort((a, b) => a.bin - b.bin || a.starId - b.starId || a.slot - b.slot)
}

export function impactHooksOf(deps: ImpactHookDeps): ImpactHooks {
  const { look, slow } = deps.wiring
  return {
    impacts: () => ({
      host: look.set.hostId,
      storeHost: look.store.host,
      stamp: look.store.stamp,
      hold: look.store.hold,
      armed: slow.armed,
      rows: look.set.items.map((i) => ({ key: i.key, slot: i.slot, tier: i.tier, shielded: i.shielded, landed: i.landed, glow: i.glow, yearsToHit: i.years, sizeKm: i.sizeKm, hitStep: i.hitStep, hitYear: i.hitYear })),
    }),
    findImpact: (opts) => {
      const frame = deps.latest()
      return frame === null ? [] : findImpacts(deps.seed, frame, opts)
    },
    cometScreen: (key) => {
      const p = deps.probe
      const drawn = p?.drawn() ?? null
      const item = look.set.items.find((i) => i.key === key)
      if (p === undefined || drawn === null || item === undefined) {
        return null
      }
      let at = -1
      for (let i = 0; i < drawn.pick.count; i++) {
        at = drawn.pick.id[i] === look.set.hostId ? i : at
      }
      if (at < 0) {
        return null
      }
      const star = p.toScreen(drawn.pick.x[at], drawn.pick.y[at])
      const z = p.zoom()
      const s = p.artScale
      return { x: (star.x + item.dx * z) * s, y: (star.y + item.dy * z) * s, endX: (star.x + item.endDx * z) * s, endY: (star.y + item.endDy * z) * s, shown: item.shown, rAU: item.rAU, years: item.years }
    },
    selectComet: (key) => {
      const item = look.liveItem(key)
      if (deps.probe === undefined || item === undefined) {
        return false
      }
      deps.probe.selectComet(look.set.hostId, item.slot, key)
      return true
    },
    closeComet: () => {
      const c = deps.probe?.shownComet() ?? null
      const s = deps.probe?.artScale ?? 1
      return c === null ? null : { key: c.key, x: c.cx * s, y: c.cy * s, r: c.r * s, rAU: c.look.rAU }
    },
  }
}

export function installImpactHooks(deps: ImpactHookDeps): void {
  const debugWindow = window as Window & { __lifeborn?: object }
  debugWindow.__lifeborn = Object.assign(debugWindow.__lifeborn ?? {}, impactHooksOf(deps))
}
