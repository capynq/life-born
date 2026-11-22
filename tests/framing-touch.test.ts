import { describe, expect, test } from 'bun:test'
import { DrawPhase, type DrawPhaseDeps } from '../src/app/phases/drawPhase'
import type { TickContext } from '../src/app/tickContext'

interface Sig {
  lastCameraSig: string
}

function rig(framingMoves: boolean) {
  const camera = { x: 1, y: 2, zoom: 3 }
  const canvas = { style: { cursor: '' } }
  const cam = {
    riding: false,
    glide: { active: false },
    stepFraming: () => {
      if (framingMoves) {
        camera.zoom *= 0.99
        camera.x += 0.1
      }
    },
  }
  const deps = { canvas, camera, cam, selection: { following: false }, galaxyWatch: { sel: null }, closeUp: { glide: { active: false } } }
  const phase = new DrawPhase(deps as unknown as DrawPhaseDeps)
  const sig = phase as unknown as Sig
  const key = () => `${camera.x}|${camera.y}|${camera.zoom}`
  const ctx = { at: 0, frame: null, overSingularity: false } as unknown as TickContext
  return { phase, sig, camera, key, ctx }
}

describe('the default framing is not a camera touch', () => {
  test('the framing moving the pose moves the last signature with it', () => {
    const r = rig(true)
    r.sig.lastCameraSig = `${r.key()}|sel|gal`
    r.phase.steer(r.ctx)
    expect(r.sig.lastCameraSig).toBe(`${r.key()}|sel|gal`)
    r.phase.steer(r.ctx)
    expect(r.sig.lastCameraSig).toBe(`${r.key()}|sel|gal`)
  })

  test('a pose set by input between ticks is left different, so compose counts it as a touch', () => {
    const r = rig(true)
    r.sig.lastCameraSig = `${r.key()}|sel|gal`
    const before = r.sig.lastCameraSig
    r.camera.zoom *= 2
    r.phase.steer(r.ctx)
    expect(r.sig.lastCameraSig).toBe(before)
    expect(r.sig.lastCameraSig).not.toBe(`${r.key()}|sel|gal`)
  })

  test('no framing motion changes nothing', () => {
    const r = rig(false)
    r.sig.lastCameraSig = `${r.key()}|sel|gal`
    const before = r.sig.lastCameraSig
    r.phase.steer(r.ctx)
    expect(r.sig.lastCameraSig).toBe(before)
  })
})
