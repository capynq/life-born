import { $ } from 'bun'
const FW = 720, FH = 540, raw = async (a: string[]) => new Uint8Array(await $`/opt/homebrew/bin/ffmpeg -v error ${a} -f rawvideo -pix_fmt rgb24 -`.arrayBuffer())
for (const [d, n] of [['A', 'painted'], ['B', 'lit-dust'], ['C', 'star-points']]) {
  const g = await raw(['-i', `turn-${n}.gif`]), p = await raw(['-framerate', '15', '-i', `tmp/gif${d}/%03d.png`]), S = FW * FH * 3, N = p.length / S; let max = 0, off = 0
  for (let i = 0; i < p.length; i++) { const e = Math.abs(p[i] - g[i]); if (e > max) max = e; if (e > 8) off++ }
  const lum = (f: number, x: number, y: number) => { const i = f * S + ((y * 3 + 1) * FW + x * 3 + 1) * 3; return 0.2126 * p[i] + 0.7152 * p[i + 1] + 0.0722 * p[i + 2] }
  console.log(d, 'frames', g.length / S, N, 'worst channel error', max, 'channels off by >8', (off / p.length).toExponential(1))
  for (const [lab, a, b] of [['far hold', 0, 14], ['third of screen', 72, 100]] as const) { const c: number[] = []; for (let f = a; f < b; f++) { let l = 0, q = 0; for (let y = 28; y < 152; y++) for (let x = 58; x < 182; x++) { const u = lum(f, x, y), v = lum(f + 1, x, y); if (u > 28 || v > 28) { l++; if (Math.abs(u - v) > 14) q++ } } c.push(q / l) } c.sort((x, y) => x - y); console.log('   ', lab, 'share of lit pixels that change per frame: median', c[c.length >> 1].toFixed(3), 'max', c[c.length - 1].toFixed(3)) }
}
