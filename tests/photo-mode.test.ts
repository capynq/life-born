import { describe, expect, test } from 'bun:test'
import { inflateSync } from 'node:zlib'
import { composeFrom, captionFor, PhotoMode, type PhotoDeps, type PhotoScale } from '../src/ui/photoMode'
import { Framebuffer } from '../src/render/framebuffer'
import { PALETTE_RGB } from '../src/render/palette'
import { yearsOf } from '../src/ui/timeScale'

const ZERO = { time: 0, epochTime: 0 }

interface Decoded {
  width: number
  height: number
  rgba: Uint8Array
}

function decodePng(png: Uint8Array): Decoded {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength)
  const width = view.getUint32(16)
  const height = view.getUint32(20)
  const idat: Uint8Array[] = []
  let offset = 8
  while (offset < png.length) {
    const length = view.getUint32(offset)
    const type = String.fromCharCode(...png.subarray(offset + 4, offset + 8))
    if (type === 'IDAT') {
      idat.push(png.subarray(offset + 8, offset + 8 + length))
    }
    offset += 12 + length
  }
  const raw = inflateSync(Buffer.concat(idat))
  const stride = width * 4
  const rgba = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    rgba.set(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), y * stride)
  }
  return { width, height, rgba }
}

interface Harness {
  deps: PhotoDeps
  state: { uiHidden: boolean; paused: boolean }
  downloads: { png: Uint8Array; filename: string }[]
  captions: string[]
}

function harness(name: string | null, time: number, fb: Framebuffer, uiHidden = false, paused = false): Harness {
  const state = { uiHidden, paused }
  const downloads: { png: Uint8Array; filename: string }[] = []
  const captions: string[] = []
  const composed = composeFrom(fb, null, null)
  const deps: PhotoDeps = {
    isUiHidden: () => state.uiHidden,
    setUiHidden: (hidden) => {
      state.uiHidden = hidden
    },
    isPaused: () => state.paused,
    setPaused: (value) => {
      state.paused = value
    },
    subject: () => ({ name, time, clock: { time: 0, epochTime: 0 } }),
    size: composed.size,
    compose: composed.compose,
    drawCaption: (_rgba, _w, _h, caption) => {
      captions.push(caption)
    },
    download: (png, filename) => {
      downloads.push({ png, filename })
    },
  }
  return { deps, state, downloads, captions }
}

function sampleFramebuffer(): Framebuffer {
  const fb = new Framebuffer(4, 3)
  for (let i = 0; i < fb.pixels.length; i++) {
    fb.pixels[i] = (i * 7) % 40
  }
  return fb
}

describe('caption', () => {
  test('name, Gyr after the Big Bang', () => {
    expect(captionFor('Fenosa', 9.8e9 / yearsOf(1), ZERO)).toBe('Fenosa · 9.8 Gyr after the Big Bang')
  })

  test('no name leaves the age alone', () => {
    expect(captionFor(null, 9.8e9 / yearsOf(1), ZERO)).toBe('9.8 Gyr after the Big Bang')
    expect(captionFor('  ', 9.8e9 / yearsOf(1), ZERO)).toBe('9.8 Gyr after the Big Bang')
  })

  test('younger universes use the same conversion with smaller units', () => {
    expect(captionFor('Ash', 180e6 / yearsOf(1), ZERO)).toBe('Ash · 180 Myr after the Big Bang')
    expect(captionFor(null, 0, { time: 0, epochTime: 0 })).toBe('0 yr after the Big Bang')
  })
})

describe('photo export', () => {
  test('PNG sizes at 1, 2 and 4 times the framebuffer', () => {
    const fb = sampleFramebuffer()
    const h = harness('Fenosa', 9.8e9 / yearsOf(1), fb)
    const photo = new PhotoMode(h.deps)
    const sizes: [number, number][] = []
    for (const scale of [1, 2, 4] as PhotoScale[]) {
      const decoded = decodePng(photo.shoot(scale))
      sizes.push([decoded.width, decoded.height])
    }
    expect(sizes).toEqual([[4, 3], [8, 6], [16, 12]])
  })

  test('nearest-neighbour upscaling keeps every source pixel as a crisp block', () => {
    const fb = sampleFramebuffer()
    const h = harness(null, 0, fb)
    const photo = new PhotoMode(h.deps)
    const decoded = decodePng(photo.shoot(4))
    for (let y = 0; y < fb.height; y++) {
      for (let x = 0; x < fb.width; x++) {
        const p = fb.pixels[y * fb.width + x] * 3
        for (let dy = 0; dy < 4; dy++) {
          for (let dx = 0; dx < 4; dx++) {
            const o = ((y * 4 + dy) * decoded.width + (x * 4 + dx)) * 4
            expect([decoded.rgba[o], decoded.rgba[o + 1], decoded.rgba[o + 2], decoded.rgba[o + 3]]).toEqual([
              PALETTE_RGB[p],
              PALETTE_RGB[p + 1],
              PALETTE_RGB[p + 2],
              255,
            ])
          }
        }
      }
    }
  })

  test('the caption reaches the hook and the file is downloaded under its scale', () => {
    const h = harness('Fenosa', 9.8e9 / yearsOf(1), sampleFramebuffer())
    const photo = new PhotoMode(h.deps)
    const png = photo.shoot(2)
    expect(h.captions).toEqual(['Fenosa · 9.8 Gyr after the Big Bang'])
    expect(h.downloads.length).toBe(1)
    expect(h.downloads[0].filename).toBe('life-born-2x.png')
    expect(h.downloads[0].png).toEqual(png)
  })
})

describe('enter and exit', () => {
  test('enter hides the UI and pauses; exit restores both', () => {
    const h = harness(null, 0, sampleFramebuffer(), false, false)
    const photo = new PhotoMode(h.deps, { pauseOnEnter: true })
    photo.enter()
    expect(photo.isActive).toBe(true)
    expect(h.state).toEqual({ uiHidden: true, paused: true })
    photo.exit()
    expect(photo.isActive).toBe(false)
    expect(h.state).toEqual({ uiHidden: false, paused: false })
  })

  test('a state the user already had is kept', () => {
    const h = harness(null, 0, sampleFramebuffer(), true, true)
    const photo = new PhotoMode(h.deps, { pauseOnEnter: true })
    photo.enter()
    photo.exit()
    expect(h.state).toEqual({ uiHidden: true, paused: true })
  })

  test('without pauseOnEnter the clock is left alone', () => {
    const h = harness(null, 0, sampleFramebuffer())
    const photo = new PhotoMode(h.deps)
    photo.enter()
    expect(h.state.paused).toBe(false)
    photo.exit()
    expect(h.state).toEqual({ uiHidden: false, paused: false })
  })

  test('Escape exits only while active', () => {
    const h = harness(null, 0, sampleFramebuffer())
    const photo = new PhotoMode(h.deps)
    expect(photo.handleKey('Escape')).toBe(false)
    photo.enter()
    expect(photo.handleKey('Enter')).toBe(false)
    expect(photo.handleKey('Escape')).toBe(true)
    expect(photo.isActive).toBe(false)
    expect(h.state.uiHidden).toBe(false)
  })

  test('enter and exit are idempotent', () => {
    const h = harness(null, 0, sampleFramebuffer(), false, false)
    const photo = new PhotoMode(h.deps, { pauseOnEnter: true })
    photo.enter()
    photo.enter()
    photo.exit()
    photo.exit()
    expect(h.state).toEqual({ uiHidden: false, paused: false })
  })
})
