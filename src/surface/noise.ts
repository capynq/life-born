export class ValueNoise3 {
  private readonly perm = new Uint8Array(512)
  private readonly vals = new Float32Array(256)

  constructor(seed: number) {
    let s = seed >>> 0
    const next = (): number => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0
      return s / 4294967296
    }
    const table = new Uint8Array(256)
    for (let i = 0; i < 256; i++) {
      table[i] = i
    }
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(next() * (i + 1))
      const tmp = table[i]
      table[i] = table[j]
      table[j] = tmp
    }
    for (let i = 0; i < 512; i++) {
      this.perm[i] = table[i & 255]
    }
    for (let i = 0; i < 256; i++) {
      this.vals[i] = next() * 2 - 1
    }
  }

  sample(x: number, y: number, z: number): number {
    const xf = Math.floor(x)
    const yf = Math.floor(y)
    const zf = Math.floor(z)
    const fx = x - xf
    const fy = y - yf
    const fz = z - zf
    const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10)
    const uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
    const uz = fz * fz * fz * (fz * (fz * 6 - 15) + 10)
    const p = this.perm
    const v = this.vals
    const x0 = xf & 255
    const y0 = yf & 255
    const z0 = zf & 255
    const x1 = (x0 + 1) & 255
    const a = p[x0] + y0
    const b = p[x1] + y0
    const aa = p[a] + z0
    const ab = p[a + 1] + z0
    const ba = p[b] + z0
    const bb = p[b + 1] + z0
    const c000 = v[p[aa]]
    const c001 = v[p[aa + 1]]
    const c010 = v[p[ab]]
    const c011 = v[p[ab + 1]]
    const c100 = v[p[ba]]
    const c101 = v[p[ba + 1]]
    const c110 = v[p[bb]]
    const c111 = v[p[bb + 1]]
    const k00 = c000 + (c100 - c000) * ux
    const k01 = c001 + (c101 - c001) * ux
    const k10 = c010 + (c110 - c010) * ux
    const k11 = c011 + (c111 - c011) * ux
    const k0 = k00 + (k10 - k00) * uy
    const k1 = k01 + (k11 - k01) * uy
    return k0 + (k1 - k0) * uz
  }

  fbm(x: number, y: number, z: number, octaves: number): number {
    let sum = 0
    let amp = 1
    let norm = 0
    let fx = x
    let fy = y
    let fz = z
    for (let o = 0; o < octaves; o++) {
      sum += amp * this.sample(fx, fy, fz)
      norm += amp
      amp *= 0.5
      fx = fx * 2.03 + 17.1
      fy = fy * 2.03 + 5.3
      fz = fz * 2.03 + 9.7
    }
    return sum / norm
  }

  ridged(x: number, y: number, z: number, octaves: number): number {
    let sum = 0
    let amp = 1
    let norm = 0
    let fx = x
    let fy = y
    let fz = z
    for (let o = 0; o < octaves; o++) {
      const r = 1 - Math.abs(this.sample(fx, fy, fz))
      sum += amp * r * r
      norm += amp
      amp *= 0.5
      fx = fx * 2.03 + 11.9
      fy = fy * 2.03 + 2.6
      fz = fz * 2.03 + 4.4
    }
    return sum / norm
  }
}
