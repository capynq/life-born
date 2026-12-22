import { C, PALETTE_RGB } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/palette'
import { BAYER4 } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/dither'
import { DEFAULT_TILT, TAU, type GlobeLight } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/globe'
import { closeLightInto } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/closeGlobeShade'
import type { Framebuffer } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/framebuffer'
import type { RingSpec } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/surface/rings'
import { MATS } from './mats'

/* What a world is baked to once: per texel a material, two slopes, a glow; and for weather a cloud map with its own slopes. */
export interface Baked { W: number; H: number; mat: Uint8Array; dE: Int8Array; dN: Int8Array; glow: Uint8Array | null; ramps: Uint8Array; cloud: Uint8Array | null; cw: number; ch: number; atm: { day: number; night: number; haze: number } | null; light: Uint8Array | null; ring: RingLook | null; giant: boolean; heat: number; relief: number; gain?: number }
export interface RingLook { spec: RingSpec; density: Float32Array; ink: Uint8Array; dark: Uint8Array }
const CT = Math.cos(DEFAULT_TILT), ST = Math.sin(DEFAULT_TILT)
const S = 1 / 127
const CLOUD = [C.navy, C.steel, C.haze, C.mist, C.snow, C.white]
const L: GlobeLight = { x: 0, y: 0, z: 0 }
const RT = 256
export interface Draw2 { light: { x: number; y: number }; rot: number; cloudRot?: number; axial?: number; season?: number }

/* geometry of a globe of radius R, kept between frames as the game's own globe table is */
interface Geo { n: number; dx: Int16Array; dy: Int16Array; u: Float32Array; v: Float32Array; z: Float32Array; qy: Float32Array; qz: Float32Array; ic: Float32Array; lf: Float32Array; la: Float32Array; d: Float32Array }
const geos = new Map<number, Geo>()
function geoOf(R: number): Geo { let g = geos.get(R); if (g) return g; const e = Math.ceil(R + 1), q: number[][] = []
  for (let y = -e; y < e; y++) for (let x = -e; x < e; x++) { const a = x + 0.5, b = y + 0.5, d2 = a * a + b * b; if (d2 >= (R + 1) * (R + 1)) continue; const u = a / R, v = -b / R, out = d2 >= R * R, z = out ? -1 : Math.sqrt(1 - u * u - v * v), qy = v * CT - z * ST, qz = v * ST + z * CT; q.push([x, y, u, v, z, qy, qz, 1 / Math.max(0.05, Math.sqrt(Math.max(0, 1 - qy * qy))), (Math.atan2(qz, u) + Math.PI) / TAU, 0.5 - Math.asin(Math.max(-1, Math.min(1, qy))) / Math.PI, R - Math.sqrt(d2)]) }
  const f = (k: number): Float32Array => Float32Array.from(q, (t) => t[k]); g = { n: q.length, dx: Int16Array.from(q, (t) => t[0]), dy: Int16Array.from(q, (t) => t[1]), u: f(2), v: f(3), z: f(4), qy: f(5), qz: f(6), ic: f(7), lf: f(8), la: f(9), d: f(10) }; geos.set(R, g); return g }
const POW = Float32Array.from({ length: 513 }, (_, i) => Math.pow(i / 256, 0.8) * 5.2)
const mWater = new Uint8Array(256), mRel = new Float32Array(256), mNight = new Uint8Array(256); MATS.forEach((m, i) => { mWater[i] = m.water ? 1 : 0; mRel[i] = m.relief; mNight[i] = m.night })
export function drawWorld2(fb: Framebuffer, cxf: number, cyf: number, R: number, b: Baked, o: Draw2): void {
  const cx = Math.round(cxf), cy = Math.round(cyf)
  closeLightInto(L, o.light, o.axial ?? 0, o.season ?? 0)
  const { x: lx, y: ly, z: lz } = L
  const { W, H, mat, dE, dN, ramps, glow, cloud, cw, ch, atm, light, ring } = b
  if (ring) ringHalf(fb, cx, cy, R, ring, false)
  const px = fb.pixels, em = fb.emissive, fw = fb.width
  const k = b.relief
  const le0 = ly * ST + lz * CT, ln0 = ly * CT - lz * ST
  /* the half vector of the star's light and the eye, for the glint on open water */
  const hn = Math.hypot(lx, ly, lz + 1), hx = lx / hn, hy = ly / hn, hz = (lz + 1) / hn
  const emK = Math.min(1, Math.max(0.25, 21 / R))
  const rimW = Math.max(1, R / 26)
  const reach = Math.ceil(R + 1)
  const rn = ring ? { y: -Math.sin(ring.spec.tilt), z: Math.cos(ring.spec.tilt) } : null
  const nDotL = rn ? rn.y * ly + rn.z * lz : 0
  void reach
  const G = geoOf(R), gain = b.gain ?? 1, rot = o.rot - Math.floor(o.rot), crot = (o.cloudRot ?? 0) - Math.floor(o.cloudRot ?? 0)
  for (let gi = 0; gi < G.n; gi++) {
    const x = cx + G.dx[gi], y = cy + G.dy[gi]
    if (x < 0 || y < 0 || x >= fw || y >= fb.height) continue
    const u = G.u[gi], v = G.v[gi], i = y * fw + x
    const by = BAYER4[((y & 3) << 2) | (x & 3)]
    if (G.z[gi] < 0) {
      if (atm) { const f = u * lx + v * ly; if (f > 0.1 || (f > -0.35 && by < (f + 0.35) / 0.45)) px[i] = atm.day; else px[i] = atm.night }
      continue
    }
    const z = G.z[gi], lit = u * lx + v * ly + z * lz
    const night = lit < -0.1
    const qy = G.qy[gi], qz = G.qz[gi]
    let lf = G.lf[gi] + rot
    if (lf >= 1) lf -= 1
    const tx = (lf * W) | 0, ty = (G.la[gi] * H) | 0, t = ty * W + tx, mt = mat[t]
    const ic = G.ic[gi], LE = night ? 0 : (-lx * qz + u * le0) * ic, LN = night ? 0 : (ln0 - qy * lit) * ic
    let shade = 0
    let cloudHere = 0
    if (cloud) {
      let cf = lf + crot
      if (cf >= 1) cf -= 1
      const kx = Math.min(cw - 1, (cf * cw) | 0), ky = (G.la[gi] * ch) | 0
      cloudHere = cloud[ky * cw + kx]
      if (cloudHere < 90 && lit > 0) {
        const s = 0.018 / Math.max(0.25, lit)
        const sx = (((kx + LE * s * cw / TAU * ic) | 0) + cw) % cw, sy = Math.min(ch - 1, Math.max(0, (ky - LN * s * ch / Math.PI) | 0))
        if (cloud[sy * cw + sx] > 128) shade = 0.16
      }
    }
    let e = glow ? glow[t] : 0
        if (cloudHere > 118 + 34 * (by - 0.5)) {
      /* a cloud: thick is white, thin is grey, its sunward edge bright and its far edge dark */
      let a = 0, c2 = 0
      { let cf = lf + (o.cloudRot ?? 0); cf -= Math.floor(cf); const kx = (cf * cw) | 0, ky = (G.la[gi] * ch) | 0; a = cloud![ky * cw + (((kx + (LE > 0 ? 3 : -3)) + cw) % cw)]; c2 = cloud![Math.min(ch - 1, Math.max(0, ky - (LN > 0 ? 2 : -2))) * cw + kx] }
      const edge = ((cloudHere - a) * Math.abs(LE) + (cloudHere - c2) * Math.abs(LN)) / 255
      const s = lit <= -0.08 ? 0 : (0.18 + 0.72 * Math.max(0, lit) + 0.9 * edge + (cloudHere - 150) / 700) * 5
      let q = Math.floor(s); if (s - q > by) q++
      px[i] = CLOUD[lit <= 0 && by > 1 + lit / 0.1 ? 0 : Math.min(5, Math.max(lit > 0 ? 1 : 0, q))]
    } else {
      let sl = lit - (dE[t] * LE + dN[t] * LN) * S * k * mRel[mt] - shade
      if (ring && rn && nDotL !== 0 && lit > 0) {
        const al = -(rn.y * v + rn.z * z) / nDotL
        if (al > 0) { const xr = u + al * lx, yr = v + al * ly, zr = z + al * lz; const rho = Math.sqrt(xr * xr + yr * yr + zr * zr), f = (rho - ring.spec.inner) / (ring.spec.outer - ring.spec.inner); if (f > 0 && f < 1) sl -= 0.75 * ring.density[(f * (RT - 1)) | 0] * lit }
      }
      /* the ground meets night over a wide band, and a slope turned to the star keeps its light a little past it */
      const fade = lit < 0.16 ? Math.max(0, (lit + 0.1) / 0.26) : 1
      let s = sl <= 0 ? 0 : POW[Math.min(512, (sl * 256) | 0)] * gain * fade
      if (mWater[mt] && lit > 0) { const g = u * hx + v * hy + z * hz; if (g > 0.975) s += (g - 0.975) * 110 }
      if (atm && z < 0.42) s += (0.42 - z) * atm.haze * Math.max(0, lit + 0.15)
      let q = Math.floor(s)
      if (s - q > by) q++
      if (q > 5) q = 5
      if (lit < 0.02 && (q <= 0 || by > (lit + 0.1) / 0.12)) px[i] = b.heat > 0.4 ? (b.giant ? ramps[mt * 6 + (b.heat > 0.9 ? 2 : 1)] : mNight[mt]) : mNight[mt]
      else px[i] = ramps[mt * 6 + q]
      if (atm && G.d[gi] < rimW && by < 0.8 * (1 - (G.d[gi]) / rimW)) px[i] = u * lx + v * ly > 0 ? atm.day : atm.night
      if (light && lit < 0.04 && light[t] > 0) { const ink = light[t]; px[i] = ink; const p = ink * 3; for (let c = 0; c < 3; c++) em[i * 3 + c] += (PALETTE_RGB[p + c] / 255) * 0.55 * emK }
    }
    if (e > 0) { const p = (b.giant ? C.starRed : C.lavaBright) * 3, g = (e / 255) * (lit > 0 ? 0.25 : 0.7) * emK; for (let c = 0; c < 3; c++) em[i * 3 + c] += (PALETTE_RGB[p + c] / 255) * g }
  }
  if (ring) ringHalf(fb, cx, cy, R, ring, true)
}

function ringHalf(fb: Framebuffer, cx: number, cy: number, R: number, ring: RingLook, front: boolean): void {
  const { spec } = ring, ct = Math.cos(spec.tilt), st = Math.sin(spec.tilt), span = spec.outer - spec.inner
  const rx = Math.ceil(spec.outer * R) + 1, ry = Math.ceil(spec.outer * R * ct) + 1
  for (let y = Math.max(0, cy - ry); y < Math.min(fb.height, cy + ry); y++) for (let x = Math.max(0, cx - rx); x < Math.min(fb.width, cx + rx); x++) {
    const u = (x + 0.5 - cx) / R, v = -(y + 0.5 - cy) / R, bb = v / ct, rho = Math.sqrt(u * u + bb * bb)
    const f = (rho - spec.inner) / span
    if (f <= 0 || f >= 1) continue
    const depth = bb * st
    if ((depth >= 0) !== front) continue
    const s2 = u * u + v * v
    if (front && s2 < 1 && depth <= Math.sqrt(1 - s2)) continue
    const q = (f * (RT - 1)) | 0, by = BAYER4[((y & 3) << 2) | (x & 3)]
    if (ring.density[q] <= by) continue
    const dot = u * L.x + v * L.y + depth * L.z, pp = s2 + depth * depth, dd = pp - dot * dot
    const sh = dot < 0 && dd < 1
    fb.pixels[y * fb.width + x] = sh ? C.navy : by * 0.6 + 0.2 < 0.5 + 0.35 * (dot / rho) ? ring.ink[q] : ring.dark[q]
  }
}
