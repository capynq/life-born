import { deflateSync, inflateSync } from 'node:zlib'

/* PNG in, indexed PNG out (LB-124 guides): the guide pictures are flat pixel UI, so 256 colours chosen by median cut keep them sharp at a fraction of the bytes. Reads the 8-bit, non-interlaced RGB or RGBA PNGs Chrome writes; no dependency. */

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  }
  return c >>> 0
})

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (const b of bytes) {
    c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  }
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type: string, data: Uint8Array): Buffer {
  const head = Buffer.alloc(8)
  head.writeUInt32BE(data.length, 0)
  head.write(type, 4, 'ascii')
  const tail = Buffer.alloc(4)
  tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0)
  return Buffer.concat([head, data, tail])
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c
  const pa = Math.abs(p - a)
  const pb = Math.abs(p - b)
  const pc = Math.abs(p - c)
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c
}

export function decodePng(png: Uint8Array): { w: number; h: number; rgb: Uint32Array } {
  const buf = Buffer.from(png)
  let at = 8
  let w = 0
  let h = 0
  let channels = 0
  const parts: Buffer[] = []
  while (at < buf.length) {
    const len = buf.readUInt32BE(at)
    const type = buf.toString('ascii', at + 4, at + 8)
    const data = buf.subarray(at + 8, at + 8 + len)
    if (type === 'IHDR') {
      w = data.readUInt32BE(0)
      h = data.readUInt32BE(4)
      if (data[8] !== 8 || data[12] !== 0 || (data[9] !== 2 && data[9] !== 6)) {
        throw new Error('only 8-bit non-interlaced RGB or RGBA PNGs')
      }
      channels = data[9] === 6 ? 4 : 3
    } else if (type === 'IDAT') {
      parts.push(data)
    }
    at += 12 + len
  }
  const raw = inflateSync(Buffer.concat(parts))
  const stride = w * channels
  const out = new Uint8Array(stride * h)
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (stride + 1)]
    const src = y * (stride + 1) + 1
    const row = y * stride
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? out[row + x - channels] : 0
      const b = y > 0 ? out[row - stride + x] : 0
      const c = x >= channels && y > 0 ? out[row - stride + x - channels] : 0
      const v = raw[src + x]
      out[row + x] = (filter === 0 ? v : filter === 1 ? v + a : filter === 2 ? v + b : filter === 3 ? v + ((a + b) >> 1) : v + paeth(a, b, c)) & 0xff
    }
  }
  const rgb = new Uint32Array(w * h)
  for (let i = 0; i < w * h; i++) {
    rgb[i] = (out[i * channels] << 16) | (out[i * channels + 1] << 8) | out[i * channels + 2]
  }
  return { w, h, rgb }
}

interface Box {
  colors: number[]
  weight: number
}

function channel(c: number, k: number): number {
  return (c >> (16 - 8 * k)) & 0xff
}

function spread(box: Box): { k: number; range: number } {
  let best = { k: 0, range: -1 }
  for (let k = 0; k < 3; k++) {
    let lo = 255
    let hi = 0
    for (const c of box.colors) {
      const v = channel(c, k)
      lo = Math.min(lo, v)
      hi = Math.max(hi, v)
    }
    if (hi - lo > best.range) {
      best = { k, range: hi - lo }
    }
  }
  return best
}

function medianCut(counts: Map<number, number>, size: number): number[] {
  const boxes: Box[] = [{ colors: [...counts.keys()], weight: [...counts.values()].reduce((s, v) => s + v, 0) }]
  while (boxes.length < size) {
    let pick = -1
    let score = 0
    for (let i = 0; i < boxes.length; i++) {
      const s = boxes[i].colors.length > 1 ? spread(boxes[i]).range * Math.sqrt(boxes[i].weight) : 0
      if (s > score) {
        score = s
        pick = i
      }
    }
    if (pick < 0) {
      break
    }
    const box = boxes[pick]
    const { k } = spread(box)
    box.colors.sort((a, b) => channel(a, k) - channel(b, k))
    let acc = 0
    let cut = 1
    for (; cut < box.colors.length - 1; cut++) {
      acc += counts.get(box.colors[cut - 1]) ?? 0
      if (acc >= box.weight / 2) {
        break
      }
    }
    const left = box.colors.slice(0, cut)
    const right = box.colors.slice(cut)
    const weigh = (list: number[]): number => list.reduce((s, c) => s + (counts.get(c) ?? 0), 0)
    boxes.splice(pick, 1, { colors: left, weight: weigh(left) }, { colors: right, weight: weigh(right) })
  }
  return boxes.map((box) => {
    const sum = [0, 0, 0]
    let n = 0
    for (const c of box.colors) {
      const m = counts.get(c) ?? 0
      for (let k = 0; k < 3; k++) {
        sum[k] += channel(c, k) * m
      }
      n += m
    }
    return (Math.round(sum[0] / n) << 16) | (Math.round(sum[1] / n) << 8) | Math.round(sum[2] / n)
  })
}

function nearest(palette: readonly number[], c: number): number {
  let best = 0
  let dist = Infinity
  for (let i = 0; i < palette.length; i++) {
    const p = palette[i]
    const dr = channel(p, 0) - channel(c, 0)
    const dg = channel(p, 1) - channel(c, 1)
    const db = channel(p, 2) - channel(c, 2)
    const d = 3 * dr * dr + 4 * dg * dg + 2 * db * db
    if (d < dist) {
      dist = d
      best = i
    }
  }
  return best
}

export function indexedPng(png: Uint8Array): Buffer {
  const { w, h, rgb } = decodePng(png)
  const counts = new Map<number, number>()
  for (const c of rgb) {
    counts.set(c, (counts.get(c) ?? 0) + 1)
  }
  const palette = counts.size <= 256 ? [...counts.keys()] : medianCut(counts, 256)
  const index = new Map<number, number>()
  for (const c of counts.keys()) {
    index.set(c, nearest(palette, c))
  }
  const raw = Buffer.alloc((w + 1) * h)
  for (let y = 0; y < h; y++) {
    raw[y * (w + 1)] = 0
    for (let x = 0; x < w; x++) {
      raw[y * (w + 1) + 1 + x] = index.get(rgb[y * w + x]) ?? 0
    }
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(w, 0)
  header.writeUInt32BE(h, 4)
  header[8] = 8
  header[9] = 3
  const plte = Buffer.alloc(palette.length * 3)
  palette.forEach((c, i) => {
    plte[i * 3] = channel(c, 0)
    plte[i * 3 + 1] = channel(c, 1)
    plte[i * 3 + 2] = channel(c, 2)
  })
  return Buffer.concat([SIGNATURE, chunk('IHDR', header), chunk('PLTE', plte), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', new Uint8Array(0))])
}
