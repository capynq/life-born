import { describe, expect, test } from 'bun:test'
import type { Bloom } from '../../src/render/bloom'
import { Framebuffer } from '../../src/render/framebuffer'
import { Presenter } from '../../src/render/present'
import { drawBand, drawGlobe, drawTemp, drawTempShift } from '../../src/ui/cardPictures'
import { CivPortrait } from '../../src/ui/civPortrait'
import type { FaceStudio } from '../../src/ui/faces/faceStudio'
import type { FaceLook } from '../../src/ui/faces/kit'
import { drawSparkline } from '../../src/ui/sparkline'
import { TrojanPicture } from '../../src/ui/trojanPicture'
import type { BandFacts, TempFacts } from '../../src/ui/worldFacts'
import { withStubDom, type StubElement } from '../helpers/stubDom'

/* The canvas loses what was on it, the browser gives it back: what it shows before and after. */
function lostAndGivenBack(canvas: HTMLCanvasElement): [string, string] {
  const stub = canvas as unknown as { drawn: string; toDataURL(): string }
  const before = stub.toDataURL()
  stub.drawn = ''
  expect(stub.toDataURL()).not.toBe(before)
  canvas.oncontextrestored?.(new Event('contextrestored'))
  return [before, stub.toDataURL()]
}

const blank = (): HTMLCanvasElement => document.createElement('canvas')

describe('a picture painted only when its facts change', () => {
  test("a world card's pictures and a people's growth line are painted again after a restore", () => {
    withStubDom(() => {
      const paints: ((canvas: HTMLCanvasElement) => void)[] = [
        (canvas) => drawBand(canvas, { inner: 0.3, outer: 0.5, frost: 0.8, at: 0.4, tone: 0.5, cls: 'rocky' } as unknown as BandFacts),
        (canvas) => drawTemp(canvas, { at: 0.4, k: 280 } as unknown as TempFacts),
        (canvas) => drawTempShift(canvas, 0.3, 0.6),
        (canvas) => drawGlobe(canvas, null),
        (canvas) => drawSparkline(canvas, [1, 3, 9], '#336699', 9),
      ]
      for (const paint of paints) {
        const canvas = blank()
        canvas.width = 24
        canvas.height = 12
        paint(canvas)
        const [before, after] = lostAndGivenBack(canvas)
        expect(after).toBe(before)
      }
    })
  })

  test('a portrait of a people is painted again after a restore', () => {
    withStubDom(() => {
      const picture = new Uint8Array([1, 2, 3, 4])
      const studio = { ask: () => new Map([['rest', picture]]) } as unknown as FaceStudio
      const portrait = new CivPortrait(studio)
      portrait.show(1, 'The Kor', { civ: 1, gone: true } as FaceLook, 0)
      const [before, after] = lostAndGivenBack((portrait.root as unknown as { children: HTMLCanvasElement[] }).children[0])
      expect(after).toBe(before)
    })
  })

  test('the swarms of an orbit are drawn again after a restore', () => {
    withStubDom(() => {
      const swarms = new TrojanPicture(32)
      swarms.show(7)
      const [before, after] = lostAndGivenBack(swarms.canvas)
      expect(after).toBe(before)
    })
  })

  test('a globe or a portrait on a presenter is presented again after a restore', () => {
    withStubDom(() => {
      const canvas = blank()
      const context = canvas.getContext('2d') as unknown as { drawImage: () => void }
      let drawn = 0
      context.drawImage = (): void => void drawn++
      canvas.getContext = (() => context) as unknown as typeof canvas.getContext
      const presenter = new Presenter(canvas)
      const stub = canvas as unknown as StubElement
      stub.fire('contextrestored')
      expect(drawn).toBe(0)
      presenter.present(new Framebuffer(4, 4), { width: 0, height: 0 } as unknown as Bloom)
      const once = drawn
      expect(once).toBeGreaterThan(0)
      stub.fire('contextrestored')
      expect(drawn).toBe(once * 2)
    })
  })
})
