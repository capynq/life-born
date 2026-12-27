import { describe, expect, test } from 'bun:test'
import { HINT, PRESS_FROM_S, PRESS_HEARD_S } from '../src/app/touch/touch.constants'
import { TouchState } from '../src/app/touch/touchState'
import { Framebuffer } from '../src/render/framebuffer'
import { C } from '../src/render/palette'
import { drawSpark, sparkOf } from '../src/render/touch/spark'

const DT = 1 / 60

function scene(more: { calm?: boolean; ready?: () => boolean } = {}) {
  const state = new TouchState(0, 0, more.calm ?? false, more.ready ?? (() => true))
  let bangs = 0
  const run = (seconds: number, each: () => void = () => undefined): void => {
    for (let t = 0; t < seconds; t += DT) {
      bangs += state.step(DT) ? 1 : 0
      each()
    }
  }
  return { state, run, bangs: () => bangs }
}

describe('the pilot before the Singularity', () => {
  test('is the nearer the nearer the pointer is, never quite there, and drifts back when it goes', () => {
    const at = (pointer: number): number => {
      const { state, run } = scene()
      state.pointer = pointer
      run(8)
      return state.near
    }
    const stands = [0.9, 0.5, 0.25, 0.02].map(at)
    expect(stands).toEqual([...stands].sort((a, b) => a - b))
    expect(new Set(stands).size).toBe(4)
    expect(stands[3]).toBeLessThan(0.95)
    const { state, run } = scene()
    state.pointer = 0
    run(6)
    const near = state.near
    state.pointer = 0.9
    run(6)
    expect(state.near).toBeLessThan(near / 2)
  })

  test('moves with weight: no step of his is large, the press included', () => {
    const { state, run } = scene()
    let last = state.near
    let most = 0
    const watch = (): void => {
      most = Math.max(most, Math.abs(state.near - last))
      last = state.near
    }
    run(2, watch)
    state.pointer = 0
    run(1, watch)
    state.press()
    run(3, watch)
    expect(state.near).toBe(1)
    expect(most).toBeLessThan(0.03)
  })

  test('a press while the cards still go is kept, and he sets out when they are gone; the one that opened them is none', () => {
    const { state, run, bangs } = scene()
    run(PRESS_HEARD_S / 2)
    expect(state.press()).toBe(false)
    run(PRESS_HEARD_S)
    expect(state.press()).toBe(true)
    expect(state.reaching).toBe(false)
    run(PRESS_FROM_S)
    expect(state.reaching).toBe(true)
    run(12)
    expect(bangs()).toBe(1)
  })

  test('a press bangs once, however often it is made', () => {
    const { state, run, bangs } = scene()
    run(PRESS_FROM_S * 1.5)
    expect(state.press()).toBe(true)
    expect(state.press()).toBe(false)
    run(12)
    expect(state.press()).toBe(false)
    expect(bangs()).toBe(1)
  })

  test('touched, he waits in the hush until the new universe can come', () => {
    let made = false
    const { state, run, bangs } = scene({ ready: () => made })
    run(1.5)
    state.press()
    run(10)
    expect([bangs(), state.gather, state.hush]).toEqual([0, 0, 1])
    made = true
    run(6)
    expect(bangs()).toBe(1)
  })

  test('is shown what to press within two seconds, and no longer once he goes', () => {
    const { state, run } = scene()
    run(HINT.afterS - 0.5)
    expect(state.hint).toBe(0)
    run(2 - HINT.afterS + 0.5)
    expect(state.hint).toBe(1)
    state.press()
    run(1)
    expect(state.hint).toBe(0)
  })

  test('calm eyes get no tremble', () => {
    const { state, run } = scene({ calm: true })
    run(1.5)
    state.press()
    let most = 0
    run(8, () => {
      most = Math.max(most, state.charge)
    })
    expect(most).toBe(0)
  })
})

describe('the dark after the touch', () => {
  const lit = (p: { dark: number; calm: boolean }): number => {
    const fb = new Framebuffer(80, 60)
    drawSpark(fb, 40, 30, p)
    return fb.pixels.reduce((n, ink) => n + (ink === C.void ? 0 : 1), 0)
  }

  test('has a spark within half a second, that lives as long as the universe is waited for', () => {
    const { state, run, bangs } = scene({ ready: () => state.gather === 0 })
    run(PRESS_FROM_S + 0.1)
    state.press()
    let black = 0
    let most = 0
    run(12, () => {
      black = state.gather >= 0.86 && lit(state) < 30 ? black + DT : 0
      most = Math.max(most, black)
    })
    expect(state.gather).toBe(1)
    expect(most).toBeLessThan(0.5)
    expect(bangs()).toBe(0)
    expect(lit(state)).toBeGreaterThan(30)
  })

  test('its spark beats slower than thrice a second and never goes out, and is steady for calm eyes', () => {
    const at = (calm: boolean): number[] => Array.from({ length: 300 }, (_, k) => sparkOf({ dark: 1 + k / 60, calm }))
    const beats = at(false)
    const tops = beats.filter((v, k) => k > 0 && k < beats.length - 1 && v > beats[k - 1] && v >= beats[k + 1]).length
    expect(tops / 5).toBeLessThan(3)
    expect(Math.min(...beats)).toBeGreaterThan(0.5)
    expect(new Set(at(true)).size).toBe(1)
  })
})
