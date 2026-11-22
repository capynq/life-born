import { describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import { Framebuffer } from '../src/render/framebuffer'
import { beamsAt } from '../src/render/sceneBodies'
import { drawPulsar, drawQuietNeutron } from '../src/render/stars'
import { NS_BIRTH_MASS, nsDeathPeriod, nsBeta, SEC_PER_GAME_S } from '../src/systems/spin'
import type { BodyView } from '../src/render/view'

function lit(fb: Framebuffer): number {
  let n = 0
  for (let i = 0; i < fb.pixels.length; i++) {
    if (fb.pixels[i] !== 0) {
      n++
    }
  }
  return n
}

function viewAt(age: number): BodyView {
  const born = (2 * Math.PI) / 0.11
  return { count: 1, kind: [Kind.NeutronStar], x: [0], y: [0], radius: [1], mass: [NS_BIRTH_MASS], age: [age], rot: [born], rotAge: [0] }
}

describe('a neutron star on the map beams only while it is a pulsar', () => {
  test('beams while young, none after the sim death line', () => {
    const offAt = (nsDeathPeriod(NS_BIRTH_MASS) ** 2 - 0.11 ** 2) / (nsBeta(NS_BIRTH_MASS) * SEC_PER_GAME_S)
    expect(beamsAt(viewAt(offAt * 0.5), 0)).toBe(true)
    expect(beamsAt(viewAt(offAt * 1.5), 0)).toBe(false)
  })

  test('a view without spin columns keeps the old beaming look', () => {
    expect(beamsAt({ count: 1, kind: [Kind.NeutronStar], x: [0], y: [0], radius: [1] }, 0)).toBe(true)
  })

  test('a quiet neutron star is a small dim point, far less than a pulsar', () => {
    const quiet = new Framebuffer(64, 64)
    const beam = new Framebuffer(64, 64)
    drawQuietNeutron(quiet, 32, 32)
    drawPulsar(beam, 32, 32, 5, 1.3)
    expect(lit(quiet)).toBeLessThan(lit(beam))
    expect(lit(quiet)).toBeGreaterThan(0)
  })
})
