import { describe, expect, test } from 'bun:test'
import { drawCloser, prepareCloser, resolveCloser } from '../src/render/closer/draw'
import { GROUND } from '../src/render/closer/ground'
import { layLots, makeLayers, RING } from '../src/render/closer/layers'
import { ROLE } from '../src/render/closer/palette'
import { sampleCity } from '../src/render/closer/sample'
import { sinkSpecks } from '../src/render/closer/specks'
import { CAUSE, VIEW_H, VIEW_W, type CloserCity } from '../src/render/closer/types'
import { ERA, PURPOSE } from '../src/systems/world/config'

/* The Closer renderer (LB-124 W2): pixel pins over a fixed grid of synthetic records (the model has no camps-era towns and raises no impact or drowned causes, so the grid is built from sampleCity: 5 families x 8 eras plus the ruins column x 3 purposes, one seed), determinism, the old core kept across an era change, and floors on how far apart eras, families, purposes and ruin causes draw. */
const PIXELS = VIEW_W * VIEW_H

function render(city: CloserCity, night = 0, time = 3.3): Uint8Array {
  const scene = prepareCloser(city)
  drawCloser(scene, city, time)
  const out = new Uint8Array(PIXELS * 4)
  resolveCloser(scene, city, night, out)
  return out
}

function fnv(rgba: Uint8Array): number {
  let h = 0x811c9dc5
  for (let i = 0; i < rgba.length; i++) {
    if ((i & 3) !== 3) {
      h = Math.imul(h ^ rgba[i], 16777619) >>> 0
    }
  }
  return h
}

/* The share of the view whose colour moved by more than a small step (sum of channel differences over 30). */
function moved(a: Uint8Array, b: Uint8Array): number {
  let n = 0
  for (let i = 0; i < a.length; i += 4) {
    if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 30) {
      n++
    }
  }
  return n / PIXELS
}

const BARE = new Map<number, Uint8Array>()

/* The bare site of a family (no town): the reference for what a town covers. */
function bare(family: number): Uint8Array {
  let b = BARE.get(family)
  if (b === undefined) {
    b = render(sampleCity(family, ERA.villages, 0, { size: 0, peak: 0 }))
    BARE.set(family, b)
  }
  return b
}

/* The share of the town's own pixels (those that differ from the bare site in either render) whose colour moved: a village is judged on the village, not on the fields round it. */
function townMoved(a: Uint8Array, b: Uint8Array, family: number): number {
  const g = bare(family)
  let town = 0
  let n = 0
  for (let i = 0; i < a.length; i += 4) {
    const da = Math.abs(a[i] - g[i]) + Math.abs(a[i + 1] - g[i + 1]) + Math.abs(a[i + 2] - g[i + 2])
    const db = Math.abs(b[i] - g[i]) + Math.abs(b[i + 1] - g[i + 1]) + Math.abs(b[i + 2] - g[i + 2])
    if (da > 30 || db > 30) {
      town++
      if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 30) {
        n++
      }
    }
  }
  return n / Math.max(1, town)
}

function luma(rgba: Uint8Array, i: number): number {
  return 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]
}

const RUINS = 8
const FAMILIES = [0, 1, 2, 3, 4]
const GRID_PURPOSES = [PURPOSE.capital, PURPOSE.farming, PURPOSE.port]

function gridCity(family: number, era: number, purpose: number): CloserCity {
  return era === RUINS ? sampleCity(family, ERA.space, purpose, { cause: CAUSE.fall, ruinAge: 5e6 }) : sampleCity(family, era, purpose)
}

const PINS: Record<string, number> = {
  '0.0.0': 305638867,
  '0.0.1': 2663007033,
  '0.0.2': 2623122544,
  '0.1.0': 678650469,
  '0.1.1': 2961629106,
  '0.1.2': 2090392362,
  '0.2.0': 2296881778,
  '0.2.1': 2288801365,
  '0.2.2': 1023152418,
  '0.3.0': 3943093274,
  '0.3.1': 2265922672,
  '0.3.2': 3230368385,
  '0.4.0': 4210628714,
  '0.4.1': 2398472228,
  '0.4.2': 3026701989,
  '0.5.0': 71590733,
  '0.5.1': 1439922120,
  '0.5.2': 506641374,
  '0.6.0': 4211059095,
  '0.6.1': 3790167132,
  '0.6.2': 1908477223,
  '0.7.0': 4147085811,
  '0.7.1': 2922684822,
  '0.7.2': 3999931301,
  '0.8.0': 2989381240,
  '0.8.1': 2042088698,
  '0.8.2': 1329445292,
  '1.0.0': 3708048882,
  '1.0.1': 880259663,
  '1.0.2': 398813252,
  '1.1.0': 3028546986,
  '1.1.1': 981083607,
  '1.1.2': 1998869113,
  '1.2.0': 448695493,
  '1.2.1': 2505580245,
  '1.2.2': 2001296233,
  '1.3.0': 708886722,
  '1.3.1': 1086827865,
  '1.3.2': 2668648392,
  '1.4.0': 3830278004,
  '1.4.1': 3277512220,
  '1.4.2': 2170570368,
  '1.5.0': 4020713049,
  '1.5.1': 1327226221,
  '1.5.2': 2366778869,
  '1.6.0': 2853675166,
  '1.6.1': 2253158445,
  '1.6.2': 1614401072,
  '1.7.0': 3917834224,
  '1.7.1': 3491733164,
  '1.7.2': 3994780778,
  '1.8.0': 4010652823,
  '1.8.1': 1524010473,
  '1.8.2': 1374682453,
  '2.0.0': 3824948599,
  '2.0.1': 3755956802,
  '2.0.2': 3454133081,
  '2.1.0': 1507552723,
  '2.1.1': 2525562192,
  '2.1.2': 3876394406,
  '2.2.0': 3140402170,
  '2.2.1': 2787660418,
  '2.2.2': 837355548,
  '2.3.0': 1275742500,
  '2.3.1': 497377302,
  '2.3.2': 1566405723,
  '2.4.0': 3852049358,
  '2.4.1': 4188622572,
  '2.4.2': 2966850416,
  '2.5.0': 1864802276,
  '2.5.1': 1054014827,
  '2.5.2': 3796595343,
  '2.6.0': 3844179490,
  '2.6.1': 1333487812,
  '2.6.2': 203432156,
  '2.7.0': 1976796932,
  '2.7.1': 2053075224,
  '2.7.2': 1680421230,
  '2.8.0': 4058790099,
  '2.8.1': 1931897453,
  '2.8.2': 508272355,
  '3.0.0': 1887160557,
  '3.0.1': 3615542392,
  '3.0.2': 2505721595,
  '3.1.0': 3442737327,
  '3.1.1': 4070415061,
  '3.1.2': 1716607013,
  '3.2.0': 554744392,
  '3.2.1': 3159450084,
  '3.2.2': 1214717015,
  '3.3.0': 3911738022,
  '3.3.1': 4076080425,
  '3.3.2': 878909668,
  '3.4.0': 1211278950,
  '3.4.1': 3809609623,
  '3.4.2': 3843838120,
  '3.5.0': 2186029623,
  '3.5.1': 3585789544,
  '3.5.2': 3179334259,
  '3.6.0': 3583134633,
  '3.6.1': 930806055,
  '3.6.2': 2128754549,
  '3.7.0': 138670586,
  '3.7.1': 3205112894,
  '3.7.2': 3842907793,
  '3.8.0': 3800203063,
  '3.8.1': 4226460292,
  '3.8.2': 3423806703,
  '4.0.0': 3877061658,
  '4.0.1': 3877061658,
  '4.0.2': 3877061658,
  '4.1.0': 2446099494,
  '4.1.1': 1417419877,
  '4.1.2': 552053081,
  '4.2.0': 2108268353,
  '4.2.1': 4205129112,
  '4.2.2': 3035613035,
  '4.3.0': 4055945034,
  '4.3.1': 4116496957,
  '4.3.2': 4086583064,
  '4.4.0': 443635143,
  '4.4.1': 3028756032,
  '4.4.2': 3822754102,
  '4.5.0': 3307517223,
  '4.5.1': 3681640404,
  '4.5.2': 288828244,
  '4.6.0': 4109260160,
  '4.6.1': 3272279461,
  '4.6.2': 2009205973,
  '4.7.0': 3407905544,
  '4.7.1': 3138740909,
  '4.7.2': 2763541165,
  '4.8.0': 1406375318,
  '4.8.1': 1406375318,
  '4.8.2': 1406375318,
}

describe('closer render', () => {
  test('pixel pins: 5 families x 9 eras x 3 purposes', () => {
    const got: Record<string, number> = {}
    for (const f of FAMILIES) {
      for (let e = 0; e <= RUINS; e++) {
        for (const p of GRID_PURPOSES) {
          got[`${f}.${e}.${p}`] = fnv(render(gridCity(f, e, p)))
        }
      }
    }
    if (process.env.CLOSER_PRINT === '1') {
      console.log(JSON.stringify(got))
    }
    expect(Object.keys(got).length).toBe(135)
    expect(got).toEqual(PINS)
  })

  test('deterministic: a fresh scene draws the same pixels, and a day and a night of one scene repeat', () => {
    const city = sampleCity(0, ERA.space, PURPOSE.port)
    expect(fnv(render(city))).toBe(fnv(render({ ...city, site: sampleCity(0, ERA.space, PURPOSE.port).site })))
    expect(fnv(render(city, 1))).toBe(fnv(render(city, 1)))
    const other = sampleCity(0, ERA.space, PURPOSE.port, { seed: city.seed + 1 })
    expect(fnv(render(other))).not.toBe(fnv(render(city)))
  })

  test('the old core stays put across an era change', () => {
    const report: string[] = []
    for (let e = ERA.kingdoms; e < ERA.mega; e++) {
      const a = sampleCity(0, e, PURPOSE.port)
      const b = { ...a, eraNow: e + 1 }
      const sa = prepareCloser(a)
      const sb = prepareCloser(b)
      expect(Array.from(sb.plan.x)).toEqual(Array.from(sa.plan.x))
      expect(Array.from(sb.plan.y)).toEqual(Array.from(sa.plan.y))
      const la = layLots(a, sa.plan, sa.ground, makeLayers(sa.plan.count))
      const lb = layLots(b, sb.plan, sb.ground, makeLayers(sb.plan.count))
      const core = Math.min(RING[ERA.kingdoms], la.now)
      let kept = 0
      for (let k = la.downtown; k < core; k++) {
        kept += la.era[k] === lb.era[k] ? 1 : 0
      }
      const share = kept / Math.max(1, core - la.downtown)
      report.push(`E${e}->E${e + 1} ${share.toFixed(2)}`)
      expect(share).toBeGreaterThanOrEqual(0.4)
    }
    console.log('old core kept:', report.join(', '))
  })

  test('eras of one town, families at one era, purposes and ruin causes draw apart', () => {
    const eras: number[] = []
    for (const f of FAMILIES) {
      for (let e = 0; e < ERA.mega; e++) {
        eras.push(townMoved(render(sampleCity(f, e, 0)), render(sampleCity(f, e + 1, 0)), f))
      }
    }
    const fams: number[] = []
    for (let e = 0; e <= ERA.mega; e++) {
      const r = FAMILIES.map((f) => render(sampleCity(f, e, 0)))
      for (let a = 0; a < 5; a++) {
        for (let b = a + 1; b < 5; b++) {
          fams.push(moved(r[a], r[b]))
        }
      }
    }
    const purposes: number[] = []
    const allowed = (p: number, e: number): boolean => e >= ([1, 1, 1, 2, 1, 2, 4, 4, 5][p] ?? 9) && !(p === PURPOSE.fortress && e > ERA.industrial)
    for (const e of [ERA.villages, ERA.kingdoms, ERA.industrial, ERA.space, ERA.mega]) {
      const ps = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((p) => allowed(p, e))
      const r = ps.map((p) => render(sampleCity(0, e, p)))
      for (let a = 0; a < ps.length; a++) {
        for (let b = a + 1; b < ps.length; b++) {
          purposes.push(townMoved(r[a], r[b], 0))
        }
      }
    }
    const causes: number[] = []
    for (const e of [ERA.kingdoms, ERA.industrial, ERA.interstellar]) {
      const life = [5e4, 5e4, 5e6, 5e6, 5e7, 5e7, 5e8, 5e8][e] * 0.2
      const r = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((c) => render(sampleCity(0, e, 0, c === 0 ? {} : { cause: c, ruinAge: life })))
      for (let a = 0; a < r.length; a++) {
        for (let b = a + 1; b < r.length; b++) {
          causes.push(townMoved(r[a], r[b], 0))
        }
      }
    }
    const gravity: number[] = []
    for (const e of [ERA.space, ERA.interstellar, ERA.mega]) {
      const r = [0.6, 1, 1.4].map((g) => render(sampleCity(0, e, 0, { gravity: g })))
      gravity.push(townMoved(r[0], r[1], 0), townMoved(r[1], r[2], 0))
    }
    const min = (v: number[]): number => Math.min(...v)
    if (process.env.CLOSER_PRINT === '1') {
      console.log(JSON.stringify({ eras: eras.map((v) => +v.toFixed(3)), purposes: purposes.map((v) => +v.toFixed(3)), causes: causes.map((v) => +v.toFixed(3)) }))
    }
    console.log(`min moved share of the town: eras ${min(eras).toFixed(3)}, families ${min(fams).toFixed(3)}, purposes ${min(purposes).toFixed(3)}, causes ${min(causes).toFixed(3)}, gravity ${min(gravity).toFixed(3)}`)
    expect(min(gravity)).toBeGreaterThan(FLOOR.gravity)
    expect(min(eras)).toBeGreaterThan(FLOOR.eras)
    expect(min(fams)).toBeGreaterThan(FLOOR.families)
    expect(min(purposes)).toBeGreaterThan(FLOOR.purposes)
    expect(min(causes)).toBeGreaterThan(FLOOR.causes)
  })

  test('one beacon per town: at most one beacon light in any view', () => {
    for (const f of FAMILIES) {
      for (let e = 0; e <= ERA.mega; e++) {
        for (const p of [PURPOSE.capital, PURPOSE.fortress, PURPOSE.spaceport, PURPOSE.port]) {
          const city = sampleCity(f, e, p)
          const scene = prepareCloser(city)
          const pix = drawCloser(scene, city, 3.3)
          let n = 0
          for (const v of pix) {
            n += v === ROLE.beacon ? 1 : 0
          }
          expect(n).toBeLessThanOrEqual(1)
        }
      }
    }
  })

  test('night: only the lights are bright, and the town is darker than by day', () => {
    for (const f of FAMILIES) {
      for (const e of [ERA.villages, ERA.industrial, ERA.mega]) {
        const city = sampleCity(f, e, 0)
        const day = render(city, 0)
        const night = render(city, 1)
        let bright = 0
        let dayL = 0
        let nightL = 0
        for (let i = 0; i < day.length; i += 4) {
          bright += luma(night, i) > 150 ? 1 : 0
          dayL += luma(day, i)
          nightL += luma(night, i)
        }
        expect(bright / PIXELS).toBeLessThan(0.06)
        expect(nightL).toBeLessThan(dayL * 0.4)
      }
    }
  })
})

/* Measured minima at landing (share of the town's pixels): eras 0.393, families 0.838, purposes 0.107, causes 0.102, gravity 0.293. */
const FLOOR = { eras: 0.3, families: 0.6, purposes: 0.08, causes: 0.08, gravity: 0.2 }

describe('nothing is cut into stray blocks', () => {
  test('a port draws no pier across the edge of the picture, however wide its town', () => {
    const cities = [20, 60, 120, 250].flatMap((size) => [ERA.industrial, ERA.space].flatMap((era) => [PURPOSE.port, PURPOSE.industry].map((purpose) => sampleCity(0, era, purpose, { size, peak: size }))))
    for (const city of cities) {
      const got = render(city, 0, 0)
      const site = render({ ...city, size: 0, peak: 0 }, 0, 0)
      let run = 0
      for (let y = 0; y < VIEW_H; y++) {
        const i = (y * VIEW_W + VIEW_W - 1) * 4
        run = Math.abs(got[i] - site[i]) + Math.abs(got[i + 1] - site[i + 1]) + Math.abs(got[i + 2] - site[i + 2]) > 30 ? run + 1 : 0
        expect(run).toBeLessThan(3)
      }
    }
  })

  test('a small lone patch of paler sea sinks into the deep; one by the shallows stays', () => {
    const w = 40
    const kind = new Uint8Array(w * 40).fill(GROUND.deep)
    const put = (x: number, y: number, g: number): void => {
      for (let k = 0; k < 9; k++) {
        kind[(y + Math.floor(k / 3)) * w + x + (k % 3)] = g
      }
    }
    put(5, 5, GROUND.sea)
    put(20, 20, GROUND.sea)
    put(23, 20, GROUND.shallow)
    sinkSpecks(kind, w, 40, GROUND.sea, GROUND.deep)
    expect(kind[5 * w + 5]).toBe(GROUND.deep)
    expect(kind[20 * w + 20]).toBe(GROUND.sea)
  })
})
