import { CloseGlobe } from '../../src/render/closeGlobe'
import { Framebuffer } from '../../src/render/framebuffer'
import { ALONE, type Around } from '../../src/render/living/around'
import { LivingLayer } from '../../src/render/living/livingLayer'
import { livingWorldOf, type LivingWorld } from '../../src/render/living/livingWorld'
import { SKY_TURN_S } from '../../src/render/relief/cloud.constants'
import { reliefLookOf } from '../../src/render/relief/reliefLook'
import { PortraitSurface } from '../../src/render/surfaceSlot'
import { planetSeed, representativeTempK, samplePlanet } from '../../src/surface'
import { NEUTRAL_LOOK, type PlanetLook } from '../../src/surface/look'
import type { PlanetClass, PlanetSpec } from '../../src/systems/types'

const HOST = 101

export function slotOf(cls: PlanetClass, index: number, look: Partial<PlanetLook> = {}, tempK = representativeTempK(cls), planet: Partial<PlanetSpec> = {}): PortraitSurface {
  const slot = new PortraitSurface()
  slot.select({ ...samplePlanet(cls, planetSeed(HOST, index)), ...planet }, cls, HOST, index, tempK, 0.25, 0.3, { ...NEUTRAL_LOOK, ...look })
  return slot
}

export function worldOf(slot: PortraitSurface, around: Around = ALONE): LivingWorld {
  const surface = slot.current
  const facts = slot.facts
  if (surface === null || facts === null) {
    throw new Error('no world')
  }
  const climate = slot.climateMap ?? undefined
  return livingWorldOf(surface, climate, reliefLookOf(surface, climate), facts, around, slot.locked)
}

export const seconds = (from: number, to: number, step: number): number[] => Array.from({ length: Math.ceil((to - from) / step) }, (_, k) => from + k * step)

/* A globe drawn at a moment of the clouds' clock, its night side toward the viewer's left. */
export function pictureAt(globe: CloseGlobe, slot: PortraitSurface, s: number, options: { clouds?: boolean; ambient?: number; sample?: boolean } = {}, R = 90, light = { x: 0.95, y: 0.2 }): Framebuffer {
  const fb = new Framebuffer(220, 220)
  fb.clear(0)
  globe.draw(fb, 110, 110, R, slot, light, 0, { sky: s / SKY_TURN_S, ...options })
  return fb
}

export function settled(slot: PortraitSurface, R = 90): CloseGlobe {
  const globe = new CloseGlobe()
  globe.living = new LivingLayer()
  globe.settle(slot, R)
  return globe
}

export const samePixels = (a: Framebuffer, b: Framebuffer): boolean => a.pixels.every((v, i) => v === b.pixels[i]) && a.emissive.every((v, i) => v === b.emissive[i])

/* The same globe with nothing happening on it. */
export function bare(slot: PortraitSurface, R = 90): CloseGlobe {
  const globe = new CloseGlobe()
  globe.settle(slot, R)
  return globe
}

/* How many pixels of two pictures differ, in ink or in light. */
export const pixelsApart = (a: Framebuffer, b: Framebuffer): number => a.pixels.reduce((n, v, i) => n + (v === b.pixels[i] && [0, 1, 2].every((c) => a.emissive[3 * i + c] === b.emissive[3 * i + c]) ? 0 : 1), 0)
