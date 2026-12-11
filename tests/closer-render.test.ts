import { describe, expect, test } from 'bun:test'
import { drawCloser, prepareCloser, resolveCloser } from '../src/render/closer/draw'
import { layLots, makeLayers, RING } from '../src/render/closer/layers'
import { ROLE } from '../src/render/closer/palette'
import { sampleCity } from '../src/render/closer/sample'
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
  '0.0.0': 2325862385,
  '0.0.1': 1809465065,
  '0.0.2': 2019673730,
  '0.1.0': 4288772083,
  '0.1.1': 4130601959,
  '0.1.2': 3567788160,
  '0.2.0': 2219386441,
  '0.2.1': 3114592024,
  '0.2.2': 531919303,
  '0.3.0': 2662382382,
  '0.3.1': 2911002297,
  '0.3.2': 2836363653,
  '0.4.0': 247250918,
  '0.4.1': 3978655419,
  '0.4.2': 3802167589,
  '0.5.0': 368768433,
  '0.5.1': 532653436,
  '0.5.2': 2135222010,
  '0.6.0': 2684737322,
  '0.6.1': 3306360555,
  '0.6.2': 2957978903,
  '0.7.0': 583881742,
  '0.7.1': 834969149,
  '0.7.2': 1117163690,
  '0.8.0': 648492801,
  '0.8.1': 3784338131,
  '0.8.2': 2869952104,
  '1.0.0': 1784378638,
  '1.0.1': 1813976097,
  '1.0.2': 1159972285,
  '1.1.0': 706218712,
  '1.1.1': 935920746,
  '1.1.2': 3608873050,
  '1.2.0': 2644905372,
  '1.2.1': 2349072594,
  '1.2.2': 1564286357,
  '1.3.0': 642031102,
  '1.3.1': 4092022358,
  '1.3.2': 2998933103,
  '1.4.0': 2830358497,
  '1.4.1': 3331997584,
  '1.4.2': 1649450681,
  '1.5.0': 3731717360,
  '1.5.1': 1460004433,
  '1.5.2': 849709998,
  '1.6.0': 666078104,
  '1.6.1': 2341601198,
  '1.6.2': 3525270912,
  '1.7.0': 3424514290,
  '1.7.1': 3286229330,
  '1.7.2': 2650994360,
  '1.8.0': 1086795577,
  '1.8.1': 2526467689,
  '1.8.2': 2150931981,
  '2.0.0': 2132809849,
  '2.0.1': 814391136,
  '2.0.2': 353058266,
  '2.1.0': 530872736,
  '2.1.1': 4141959616,
  '2.1.2': 2726495547,
  '2.2.0': 4108532109,
  '2.2.1': 2149179611,
  '2.2.2': 1360246714,
  '2.3.0': 1321759826,
  '2.3.1': 229313809,
  '2.3.2': 2213772376,
  '2.4.0': 2530270865,
  '2.4.1': 410020018,
  '2.4.2': 2502637238,
  '2.5.0': 474382426,
  '2.5.1': 3048451941,
  '2.5.2': 1123997164,
  '2.6.0': 3002842037,
  '2.6.1': 1076067010,
  '2.6.2': 3728946893,
  '2.7.0': 436129045,
  '2.7.1': 3976611886,
  '2.7.2': 1873663362,
  '2.8.0': 385628368,
  '2.8.1': 3074469812,
  '2.8.2': 2567267588,
  '3.0.0': 322431269,
  '3.0.1': 4275927450,
  '3.0.2': 1598425258,
  '3.1.0': 3511623387,
  '3.1.1': 720251846,
  '3.1.2': 2894177464,
  '3.2.0': 4246424092,
  '3.2.1': 21335909,
  '3.2.2': 2942105633,
  '3.3.0': 2264744446,
  '3.3.1': 278635321,
  '3.3.2': 4178188961,
  '3.4.0': 2355537255,
  '3.4.1': 2849434175,
  '3.4.2': 3960936872,
  '3.5.0': 102278588,
  '3.5.1': 236587448,
  '3.5.2': 2294803716,
  '3.6.0': 3697771986,
  '3.6.1': 361154229,
  '3.6.2': 3457957600,
  '3.7.0': 911876822,
  '3.7.1': 4086683097,
  '3.7.2': 353639560,
  '3.8.0': 626071384,
  '3.8.1': 2510516985,
  '3.8.2': 97706617,
  '4.0.0': 2268175557,
  '4.0.1': 2268175557,
  '4.0.2': 2268175557,
  '4.1.0': 2069218535,
  '4.1.1': 3311599673,
  '4.1.2': 3209346592,
  '4.2.0': 30874012,
  '4.2.1': 1219374753,
  '4.2.2': 626665406,
  '4.3.0': 3945889322,
  '4.3.1': 2671662185,
  '4.3.2': 736318060,
  '4.4.0': 3607936591,
  '4.4.1': 3489128111,
  '4.4.2': 2096895818,
  '4.5.0': 2433861832,
  '4.5.1': 2503567786,
  '4.5.2': 2961638203,
  '4.6.0': 1482569318,
  '4.6.1': 4153074884,
  '4.6.2': 3000419695,
  '4.7.0': 1032162433,
  '4.7.1': 1244159299,
  '4.7.2': 290911988,
  '4.8.0': 2731445305,
  '4.8.1': 2731445305,
  '4.8.2': 2731445305,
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
