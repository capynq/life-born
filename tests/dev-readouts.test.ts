import { describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import { cameraReadoutOf, fieldShare, frameReadout, galaxyRow, holeShareOf, hudLinesOf, kindCounts } from '../src/ui/devReadouts'

describe('camera readout', () => {
  const base = { x: 10, y: -4, zoom: 2.5, stop: 'system', bodyFollow: false, bodyId: null, galaxyFollow: false, galaxyUid: null }

  test('is free when nothing is followed, with the game stop as the mode', () => {
    expect(cameraReadoutOf(base)).toEqual({ x: 10, y: -4, zoom: 2.5, following: false, followId: null, followKind: null, mode: 'system' })
  })

  test('a followed body is a body follow with its star id', () => {
    const out = cameraReadoutOf({ ...base, stop: 'close', bodyFollow: true, bodyId: 42, galaxyUid: 7, galaxyFollow: false })
    expect(out).toEqual({ x: 10, y: -4, zoom: 2.5, following: true, followId: 42, followKind: 'body', mode: 'close' })
  })

  test('a followed galaxy is a galaxy follow with its uid, not a body id', () => {
    const out = cameraReadoutOf({ ...base, galaxyFollow: true, galaxyUid: 7 })
    expect(out.following).toBe(true)
    expect(out.followKind).toBe('galaxy')
    expect(out.followId).toBe(7)
  })

  test('a body follow wins over a galaxy follow for the id', () => {
    const out = cameraReadoutOf({ ...base, bodyFollow: true, bodyId: 42, galaxyFollow: true, galaxyUid: 7 })
    expect(out.followKind).toBe('body')
    expect(out.followId).toBe(42)
  })
})

describe('hud readout', () => {
  test('lists the visible lines as plain text, in order', () => {
    const lines = hudLinesOf([
      { hidden: false, textContent: 'LIFE-BORN' },
      { hidden: true, textContent: 'SAVED' },
      { hidden: false, textContent: 'The universe has ended' },
      { hidden: false, textContent: null },
    ])
    expect(lines).toEqual(['LIFE-BORN', 'The universe has ended', ''])
  })
})

describe('kind tally', () => {
  test('counts stars, gas clouds, dark matter and dead stars, and ignores the rest', () => {
    const kind = Uint8Array.from([Kind.Star, Kind.Dust, Kind.DarkMatter, Kind.WhiteDwarf, Kind.NeutronStar, Kind.Planet, Kind.Star, 99])
    expect(kindCounts(kind, 7)).toEqual({ stars: 2, gas: 1, dark: 1, remnants: 2 })
    expect(kindCounts(kind, 0)).toEqual({ stars: 0, gas: 0, dark: 0, remnants: 0 })
  })
})

describe('field share', () => {
  test('is one minus the share of stars that sit inside any galaxy', () => {
    const kind = Uint8Array.from([Kind.Star, Kind.Star, Kind.Star, Kind.Star, Kind.Dust])
    const ids = Uint32Array.from([10, 11, 12, 13, 14])
    const galaxiesMembers = [new Set([10, 11]), new Set([14])]
    expect(fieldShare(kind, ids, 5, galaxiesMembers)).toBeCloseTo(0.5, 9)
    expect(fieldShare(kind, ids, 5, [])).toBe(1)
  })

  test('is null when there are no stars at all', () => {
    expect(fieldShare(Uint8Array.from([Kind.Dust]), Uint32Array.from([1]), 1, [])).toBeNull()
  })
})

describe('galaxy row', () => {
  test('has the documented fields, with the hole share as hole mass over its stars', () => {
    const row = galaxyRow({
      uid: 7,
      name: 'Aster',
      count: 120,
      type: 'spiral',
      hole: { mass: 30, stellarMass: 600 },
      worldX: 1000,
      worldY: 2000,
      screenX: 640,
      screenY: 400,
      radiusPx: 55,
      outlined: true,
      labelShown: false,
    })
    expect(row).toEqual({
      id: 7,
      name: 'Aster',
      stars: 120,
      type: 'spiral',
      holeShare: 0.05,
      x: 640,
      y: 400,
      worldX: 1000,
      worldY: 2000,
      radiusPx: 55,
      outlined: true,
      labelShown: false,
    })
  })

  test('the hole share is null without central hole facts or stellar mass', () => {
    expect(holeShareOf(undefined)).toBeNull()
    expect(holeShareOf({ mass: 1, stellarMass: 0 })).toBeNull()
    expect(holeShareOf({ mass: 1, stellarMass: 4 })).toBe(0.25)
  })
})

describe('frame readout', () => {
  test('has time, epoch, scale, hubble, period, origin, fate end, bodies and kind counts', () => {
    const kind = Uint8Array.from([Kind.Star, Kind.Dust, Kind.DarkMatter, Kind.BlackHole])
    const out = frameReadout({
      time: 12.5,
      epoch: 'cosmos',
      scale: 1.4,
      hubble: -0.001,
      period: 900,
      originX: -450,
      originY: -450,
      fateEnd: 'crunch',
      count: 4,
      kind,
    })
    expect(Object.keys(out).sort()).toEqual(['bodies', 'epoch', 'fateEnd', 'hubble', 'kinds', 'originX', 'originY', 'period', 'scale', 'time'])
    expect(out.bodies).toBe(4)
    expect(out.kinds).toEqual({ stars: 1, gas: 1, dark: 1, remnants: 0 })
    expect(out.fateEnd).toBe('crunch')
  })
})
