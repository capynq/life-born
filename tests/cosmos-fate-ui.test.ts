import { describe, expect, test } from 'bun:test'
import { fateMilestones } from '../src/features/fate'
import { Camera } from '../src/render/camera'
import { openingLook, reddened, redshiftTint, shiftedTint } from '../src/render/opening'
import { SceneRenderer } from '../src/render/scene'
import { CONTROLS, COSMOS_CONTROLS } from '../src/ui/help'
import { scaleReadout } from '../src/ui/hud'
import { CRUNCH_CAP_RATE, FATE_CHOICES, FateDirector, FateEndLatch, RIP_BORDER_FADE_MS, fateEndView, fateSearch, fateStatLines } from '../src/ui/fate'
import { parseFate } from '../src/ui/params'

const WIDTH = 200
const HEIGHT = 120
const EMPTY_VIEW = { count: 0, kind: new Uint8Array(0), x: new Float64Array(0), y: new Float64Array(0), radius: new Float64Array(0) }
const BASE_BLUE_WHITE: readonly number[] = [0.86, 0.93, 1]
const SCENE_OFF_FB = 34872088
const SCENE_OFF_BLOOM = 917761317

function fnv(values: ArrayLike<number>): number {
  let h = 0x811c9dc5
  for (let i = 0; i < values.length; i++) {
    h ^= values[i] & 0xff
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h >>> 0
}

function at(fate: 'crunch' | 'rip', kind: string): number {
  const stone = fateMilestones(fate).find((m) => m.kind === kind)
  if (stone === undefined) {
    throw new Error(`no ${kind} milestone for ${fate}`)
  }
  return stone.at
}

describe('fate picker', () => {
  test('choosing an option writes the fate into the URL, and the boot reads it back', () => {
    for (const choice of FATE_CHOICES) {
      const search = fateSearch('?seed=5&cosmos=1', choice.fate)
      expect(parseFate(search)).toBe(choice.fate)
      expect(new URLSearchParams(search).get('seed')).toBe('5')
      expect(new URLSearchParams(search).get('cosmos')).toBe('1')
    }
  })

  test('the four options are the four fates in order, each with one plain sentence', () => {
    expect(FATE_CHOICES.map((c) => c.label)).toEqual(['Realistic', 'Freeze', 'Crunch', 'Rip'])
    expect(FATE_CHOICES.map((c) => c.fate)).toEqual(['lambda', 'freeze', 'crunch', 'rip'])
    for (const choice of FATE_CHOICES) {
      expect(choice.tip.endsWith('.')).toBe(true)
      expect(choice.tip.slice(0, -1).includes('. ')).toBe(false)
    }
  })

  test('the help rows explain the fate, in the cosmos rows only', () => {
    expect(COSMOS_CONTROLS.some((row) => row.keys === 'Fate')).toBe(true)
    expect(CONTROLS.some((row) => row.keys === 'Fate')).toBe(false)
  })
})

describe('finale beats', () => {
  test('turnaround toasts once', () => {
    const director = new FateDirector('crunch')
    const first = director.onEvent('turnaround')
    expect(first.messages.map((m) => m.text)).toEqual(['Space stops growing — the universe begins to fall back'])
    expect(director.onEvent('turnaround').messages).toEqual([])
  })

  test('ripGalaxies and ripSystems each toast once', () => {
    const director = new FateDirector('rip')
    const galaxies = director.onEvent('ripGalaxies')
    expect(galaxies.messages.filter((m) => m.key === 'fateRipGalaxies').length).toBe(1)
    expect(galaxies.messages.map((m) => m.text)).toContain('Slowing down so you can watch')
    expect(director.onEvent('ripGalaxies').messages).toEqual([])
    const systems = director.onEvent('ripSystems')
    expect(systems.messages.map((m) => m.text)).toEqual(['Expansion is now tearing star systems and worlds apart'])
    expect(director.onEvent('ripSystems').messages).toEqual([])
  })

  test('the end kinds are the end screen, not toasts', () => {
    expect(new FateDirector('crunch').onEvent('crunch').messages).toEqual([])
    expect(new FateDirector('rip').onEvent('rip').messages).toEqual([])
  })

  test('ripGalaxies drops the speed to 1x once', () => {
    const director = new FateDirector('rip')
    expect(director.onEvent('ripGalaxies').rate).toBe(1)
    expect(director.onEvent('ripGalaxies').rate).toBeUndefined()
  })

  test('a crunch caps the speed at 4x once, when contracting below scale 1.25', () => {
    const director = new FateDirector('crunch')
    expect(director.onFrame({ hubble: -1e-3, scale: 1.4 }, 64)).toBeNull()
    expect(director.onFrame({ hubble: 1e-3, scale: 1.1 }, 64)).toBeNull()
    expect(director.onFrame({ hubble: -1e-3, scale: 1.2 }, 0)).toBeNull()
    const cap = director.onFrame({ hubble: -1e-3, scale: 1.2 }, 64)
    expect(cap?.rate).toBe(CRUNCH_CAP_RATE)
    expect(cap?.messages.map((m) => m.text)).toEqual(['Slowing down so you can watch'])
    expect(director.onFrame({ hubble: -1e-3, scale: 1.1 }, 64)).toBeNull()
  })

  test('the crunch cap leaves a slow run alone but still counts as used', () => {
    const director = new FateDirector('crunch')
    const beat = director.onFrame({ hubble: -1e-3, scale: 1.2 }, 2)
    expect(beat?.rate).toBeUndefined()
    expect(beat?.messages).toEqual([])
    expect(director.onFrame({ hubble: -1e-3, scale: 1.2 }, 64)).toBeNull()
  })

  test('the crunch cap never applies to a rip or to a universe that is not contracting', () => {
    expect(new FateDirector('rip').onFrame({ hubble: -1e-3, scale: 1.1 }, 64)).toBeNull()
    expect(new FateDirector('lambda').onFrame({ hubble: -1e-3, scale: 1.1 }, 64)).toBeNull()
  })

  test('the scale line reads shrinking after a crunch turnaround and tearing after ripGalaxies', () => {
    const crunch = new FateDirector('crunch')
    expect(crunch.scaleNote(at('crunch', 'turnaround') - 1)).toBeUndefined()
    expect(crunch.scaleNote(at('crunch', 'turnaround') + 1)).toBe('shrinking')
    const rip = new FateDirector('rip')
    expect(rip.scaleNote(at('rip', 'ripGalaxies') - 1)).toBeUndefined()
    expect(rip.scaleNote(at('rip', 'ripGalaxies') + 1)).toBe('tearing')
    expect(new FateDirector('lambda').scaleNote(1e6)).toBeUndefined()
    expect(scaleReadout(1.8, 'shrinking')).toBe('Space ×1.8 · shrinking')
  })

  test('galaxy outlines fade to nothing over about 3 s real after ripGalaxies, and stay full before it', () => {
    const rip = new FateDirector('rip')
    const tear = at('rip', 'ripGalaxies')
    expect(rip.borderFade(tear - 1, 1000)).toBe(1)
    expect(rip.borderFade(tear + 1, 1000)).toBe(1)
    expect(rip.borderFade(tear + 2, 1000 + RIP_BORDER_FADE_MS / 2)).toBeCloseTo(0.5, 9)
    expect(rip.borderFade(tear + 3, 1000 + RIP_BORDER_FADE_MS)).toBe(0)
    expect(rip.borderFade(tear + 4, 1000 + 2 * RIP_BORDER_FADE_MS)).toBe(0)
    expect(new FateDirector('lambda').borderFade(1e6, 5000)).toBe(1)
  })
})

describe('end screen', () => {
  test('the end screen shows on fateEnd with both buttons', () => {
    const latch = new FateEndLatch()
    expect(latch.observe(null)).toBe(false)
    expect(latch.isOpen).toBe(false)
    expect(latch.observe('crunch')).toBe(true)
    expect(latch.isOpen).toBe(true)
    const crunch = fateEndView('crunch')
    expect(crunch.title).toBe('The Big Crunch')
    expect(crunch.line).toBe('Everything has fallen back together.')
    expect([crunch.again, crunch.lookAround]).toEqual(['Begin again', 'Look around'])
    expect(fateEndView('rip').title).toBe('The Big Rip')
    expect(fateEndView('rip').line).toBe('Space has torn everything apart.')
  })

  test('Look around closes it, and it does not come back', () => {
    const latch = new FateEndLatch()
    latch.observe('rip')
    latch.lookAround()
    expect(latch.isOpen).toBe(false)
    expect(latch.observe('rip')).toBe(false)
    expect(latch.isOpen).toBe(false)
  })

  test('the end screen stats are age, stars, galaxies and worlds', () => {
    const lines = fateStatLines(3600, 1036, 1, 12)
    expect(lines.length).toBe(4)
    expect(lines[0].startsWith('Age')).toBe(true)
    expect(lines[1]).toContain('1,036')
    expect(lines[2].startsWith('Galaxies')).toBe(true)
    expect(lines[3].startsWith('Worlds')).toBe(true)
  })
})

describe('blueshift', () => {
  test('a contracting box tints far glows bluer, and the centre is untinted', () => {
    const tint = shiftedTint(BASE_BLUE_WHITE, 1800, -0.001)
    expect(tint[2] - tint[0]).toBeGreaterThan(BASE_BLUE_WHITE[2] - BASE_BLUE_WHITE[0])
    expect(tint[0]).toBeLessThan(BASE_BLUE_WHITE[0])
    expect(shiftedTint(BASE_BLUE_WHITE, 0, -0.001)).toEqual([...BASE_BLUE_WHITE] as [number, number, number])
  })

  test('the blueshift is as strong as the redshift of the same rate, and the redshift is unchanged', () => {
    expect(redshiftTint(1800, -0.001)).toBe(redshiftTint(1800, 0.001))
    expect(redshiftTint(1800, -0.001)).toBeGreaterThan(0)
    expect(redshiftTint(0, -0.001)).toBe(0)
    expect(shiftedTint(BASE_BLUE_WHITE, 1800, 0.001)).toEqual(reddened(BASE_BLUE_WHITE, redshiftTint(1800, 0.001)))
  })
})

describe('cosmos off is unchanged', () => {
  test('the scene is the same pixels as before the fate work (checksum pinned from the old code)', () => {
    const scene = new SceneRenderer(WIDTH, HEIGHT, 7)
    const camera = new Camera()
    camera.setView(WIDTH, HEIGHT)
    camera.zoom = 0.25
    scene.draw(EMPTY_VIEW, camera, { epoch: 'cosmos', time: 40, realTime: 2, showDarkMatter: false, opening: openingLook(40), simTime: 40 })
    expect(fnv(scene.fb.pixels)).toBe(SCENE_OFF_FB)
    expect(fnv(scene.bloom.rgba)).toBe(SCENE_OFF_BLOOM)
  })

  test('the HUD scale line keeps its readout when no fate note is given', () => {
    expect(scaleReadout(2.5)).toBe('Space ×2.5 since the beginning')
  })
})
