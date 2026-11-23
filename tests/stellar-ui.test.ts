import { describe, expect, test } from 'bun:test'
import type { SimEvent } from '../src/engine/events'
import { takeCensus } from '../src/ui/census'
import { cardLines, describe as describeBody, formatAge, kindName, lifeLabel } from '../src/ui/describe'
import { remnantsLine } from '../src/ui/hud'
import { ToastPolicy } from '../src/ui/toastPolicy'
import { Flag, Kind } from '../src/sim/bodies'
import { say, type Message } from '../src/ui/messages'

function died(end: 'whiteDwarf' | 'neutronStar' | 'blackHole', supernova: boolean): SimEvent {
  return { type: 'starDied', time: 0, id: 1, x: 0, y: 0, mass: 20, end, remnantId: 2, ejectaMass: 1, supernova }
}

describe('stellar names', () => {
  test('a giant star is named RED GIANT; a main-sequence star keeps STAR', () => {
    expect(kindName(Kind.Star, Flag.Giant)).toBe('RED GIANT')
    expect(describeBody(Kind.Star, 3, Flag.Giant)).toBe('RED GIANT · 3.0')
    expect(kindName(Kind.Star, Flag.Icy)).toBe('STAR')
    expect(kindName(Kind.Star)).toBe('STAR')
  })

  test('remnant names', () => {
    expect(kindName(Kind.WhiteDwarf)).toBe('WHITE DWARF')
    expect(kindName(Kind.NeutronStar)).toBe('PULSAR')
    expect(describeBody(Kind.WhiteDwarf, 0.7)).toBe('WHITE DWARF · 0.7')
  })
})

describe('stellar card lines', () => {
  test('a main-sequence star shows stage, age and remaining life', () => {
    expect(cardLines(Kind.Star, 2, 0, 75, 0.3)).toMatchObject({
      title: 'STAR',
      stage: 'STAGE MAIN SEQUENCE',
      age: 'AGE 210 MILLION YEARS',
      life: 'ABOUT 620 BILLION YEARS LEFT',
    })
  })

  test('a red giant is titled and staged as a giant', () => {
    const lines = cardLines(Kind.Star, 3, Flag.Giant, 600, 0.9)
    expect(lines.title).toBe('RED GIANT')
    expect(lines.stage).toBeUndefined()
    expect(lines.age).toBe('AGE 1.7 BILLION YEARS')
    expect(lines.life).toBe('ABOUT 32 BILLION YEARS LEFT')
    expect(lines.remnant).toBe('An old star, swollen and cooling')
  })

  test('a white dwarf has a stage and a remnant line but no life line', () => {
    const lines = cardLines(Kind.WhiteDwarf, 0.7, 0, 4000)
    expect(lines.stage).toBeUndefined()
    expect(lines.remnant).toBe('The core a dead star leaves behind')
    expect(lines.life).toBeUndefined()
    expect(lines.age).toBe('AGE 11 BILLION YEARS')
  })

  test('a pulsar has a stage and a remnant line but no life line', () => {
    const lines = cardLines(Kind.NeutronStar, 1.4)
    expect(lines.stage).toBeUndefined()
    expect(lines.remnant).toBe('A spinning dead star sweeping a beam')
    expect(lines.life).toBeUndefined()
  })

  test('a black hole has a stage and a note, with its mass in suns', () => {
    const lines = cardLines(Kind.BlackHole, 36)
    expect(lines.stage).toBeUndefined()
    expect(lines.mass).toBe('MASS 3.0 SUN')
    expect(lines.life).toBeUndefined()
    expect(lines.remnant).toBe('Gravity so strong that light cannot leave')
  })

  test('dust has no stage or life line, and a note saying what it is for', () => {
    const lines = cardLines(Kind.Dust, 2)
    expect(lines.stage).toBeUndefined()
    expect(lines.life).toBeUndefined()
    expect(lines.remnant).toBe('The raw material of stars')
  })
})

describe('formatAge', () => {
  test('mm:ss below an hour and h:mm:ss from an hour up', () => {
    expect(formatAge(0)).toBe('00:00')
    expect(formatAge(59.9)).toBe('00:59')
    expect(formatAge(3599)).toBe('59:59')
    expect(formatAge(3600)).toBe('1:00:00')
    expect(formatAge(3661)).toBe('1:01:01')
    expect(formatAge(-5)).toBe('00:00')
  })
})

describe('lifeLabel', () => {
  test('years left are (1 - life) of the star lifetime, clamped to 0..1', () => {
    expect(lifeLabel(0, 12)).toBe('ABOUT 10 BILLION YEARS LEFT')
    expect(lifeLabel(0.5, 12)).toBe('ABOUT 5 BILLION YEARS LEFT')
    expect(lifeLabel(1.2, 12)).toBe('NEARLY SPENT')
    expect(lifeLabel(-0.1, 12)).toBe('ABOUT 10 BILLION YEARS LEFT')
  })
})

describe('takeCensus', () => {
  test('counts stars, remnants and giants over the live count only', () => {
    const census = takeCensus({
      count: 4,
      kind: Uint8Array.from([Kind.Star, Kind.WhiteDwarf, Kind.Star, Kind.NeutronStar]),
      flags: Uint8Array.from([0, 0, Flag.Giant, 0]),
    })
    expect(census).toEqual({ stars: 2, remnants: 2, giant: true })
  })

  test('stale recycled entries past count are ignored', () => {
    const census = takeCensus({
      count: 2,
      kind: Uint8Array.from([Kind.Star, Kind.Dust, Kind.Star, Kind.WhiteDwarf]),
      flags: Uint8Array.from([0, 0, Flag.Giant, 0]),
    })
    expect(census).toEqual({ stars: 1, remnants: 0, giant: false })
  })

  test('a giant flag shared with the icy bit is still a giant', () => {
    const census = takeCensus({ count: 1, kind: Uint8Array.from([Kind.Star]), flags: Uint8Array.from([Flag.Icy | Flag.Giant]) })
    expect(census.giant).toBe(true)
  })

  test('a missing frame is an empty census', () => {
    expect(takeCensus(null)).toEqual({ stars: 0, remnants: 0, giant: false })
  })
})

describe('remnantsLine', () => {
  test('formats the remnant count for the HUD', () => {
    expect(remnantsLine(0)).toBe('DEAD STARS 0')
    expect(remnantsLine(12)).toBe('DEAD STARS 12')
  })
})

describe('ToastPolicy stellar messages', () => {
  test('the first supernova toasts with the pulsar it leaves', () => {
    const policy = new ToastPolicy()
    expect(policy.onEvent(died('neutronStar', true), 0)).toEqual([say('supernova'), { ...say('pulsar'), where: { subject: { kind: 'star', id: 2 }, x: 0, y: 0, time: 0 } }])
    expect(policy.onEvent(died('neutronStar', true), 100)).toEqual([])
  })

  test('the first white dwarf, pulsar and dying-star black hole each toast once', () => {
    const policy = new ToastPolicy()
    expect(policy.onEvent(died('whiteDwarf', false), 0)).toEqual([say('whiteDwarf')])
    expect(policy.onEvent(died('whiteDwarf', false), 10000)).toEqual([])
    expect(policy.onEvent(died('blackHole', false), 0)).toEqual([say('stellarBlackHole')])
    expect(policy.onEvent(died('blackHole', false), 10000)).toEqual([])
  })

  test('supernova counts are log-only and the first-only messages never repeat', () => {
    const policy = new ToastPolicy()
    const all: Message[] = []
    for (let n = 1; n <= 100; n++) {
      all.push(...policy.onEvent(died('neutronStar', true), n * 10000))
    }
    expect(all.filter((message) => message.text.includes('supernovae so far'))).toEqual([])
    expect(all.filter((message) => message.key === 'supernova')).toHaveLength(1)
    expect(all.filter((message) => message.key === 'pulsar')).toHaveLength(1)
  })

  test('a burst inside the rate window adds no repeats and no count toast', () => {
    const policy = new ToastPolicy()
    const burst: Message[] = []
    for (let n = 1; n <= 9; n++) {
      burst.push(...policy.onEvent(died('blackHole', true), n * 100))
    }
    expect(burst).toEqual([say('supernova'), say('stellarBlackHole')])
    expect(policy.onEvent(died('blackHole', true), 1000)).toEqual([])
  })

  test('first-only messages do not return once the rate window has passed', () => {
    const policy = new ToastPolicy()
    policy.onEvent(died('neutronStar', true), 0)
    expect(policy.onEvent(died('neutronStar', true), 6000)).toEqual([])
  })

  test('the first red giant is announced from a census once', () => {
    const policy = new ToastPolicy()
    expect(policy.onCensus({ stars: 3, remnants: 0, giant: false })).toEqual([])
    expect(policy.onCensus({ stars: 3, remnants: 0, giant: true })).toEqual([say('redGiant')])
    expect(policy.onCensus({ stars: 3, remnants: 0, giant: true })).toEqual([])
  })
})
