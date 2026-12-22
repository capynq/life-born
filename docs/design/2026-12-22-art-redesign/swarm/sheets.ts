import { encodePNG } from '/Users/capynq/github/life-born/src/render/png'
import { text, textW } from './font'
import { closePanel, DWARF, galaxyPanel, SUN, systemPanel, type Dot, type Panel, type Which } from './scenes'

const W = 1080
const BG = [11, 14, 26] as const, INK = [244, 246, 255] as const, DIM = [139, 155, 180] as const, GOLD = [255, 210, 122] as const
class Sheet {
  out: Uint8Array
  constructor(readonly h: number) { this.out = new Uint8Array(W * h * 4); for (let i = 0; i < W * h; i++) this.out.set([...BG, 255], i * 4) }
  put(p: Panel, x: number, y: number): void {
    for (let r = 0; r < p.h; r++) this.out.set(p.rgba.subarray(r * p.w * 4, (r + 1) * p.w * 4), ((y + r) * W + x) * 4)
    for (const l of p.labels ?? []) if (l.x + textW(l.text, 2) < p.w) { for (const [a, b] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) text(this.out, W, this.h, l.text, x + l.x + a, y + l.y + b, 2, [5, 6, 11]); text(this.out, W, this.h, l.text, x + l.x, y + l.y, 2, [192, 203, 220]) }
  }
  say(s: string, x: number, y: number, k: number, rgb: readonly [number, number, number] = INK): void { text(this.out, W, this.h, s, x, y, k, rgb) }
  mid(s: string, x: number, w: number, y: number, k: number, rgb: readonly [number, number, number] = INK): void { this.say(s, x + (w - textW(s, k)) / 2, y, k, rgb) }
  async save(name: string): Promise<void> { await Bun.write(name, encodePNG(W, this.h, this.out)); console.log(name, W, this.h) }
}
const NAMES: Record<string, [string, string]> = {
  plates: ['A. PLATES', 'HEXAGON PLATES CLOSE ROUND THE STAR'],
  rings: ['B. GREAT RINGS', 'GIANT HOOPS, ONE OUTSIDE THE NEXT'],
  petals: ['C. FLOWER', 'SAIL PETALS RISE AND CLOSE LIKE A BUD'],
}
const dotsRow = (w: number, h: number): Dot[] => {
  const y = Math.round(h / 2)
  const at = (f: number): number => Math.round(w * f)
  return [
    { x: at(0.07), y: y - 8, mass: 14, swarm: 0, hue: 0, marked: false },
    { x: at(0.2), y, mass: 14, swarm: 0, hue: SUN.hue, marked: true },
    { x: at(0.35), y, mass: 14, swarm: 0.4, hue: SUN.hue, marked: true },
    { x: at(0.5), y, mass: 14, swarm: 1, hue: SUN.hue, marked: true },
    { x: at(0.65), y, mass: 3, swarm: 0.4, hue: DWARF.hue, marked: true },
    { x: at(0.8), y, mass: 3, swarm: 1, hue: DWARF.hue, marked: true },
    { x: at(0.93), y: y + 6, mass: 5, swarm: 0, hue: 0, marked: false },
  ]
}
const G = 6
async function direction(which: 'plates' | 'rings' | 'petals'): Promise<void> {
  const s = new Sheet(2376)
  const [name, line] = NAMES[which]
  s.say(name, 20, 20, 7, GOLD)
  s.say(line, 20, 84, 4, DIM)
  let y = 128
  s.put(systemPanel({ which, swarm: 1, p: DWARF, w: 360, h: 190, k: 3, zoom: 262, craft: true, ring: true, labels: true, time: 130 }), 0, y)
  s.say('FINISHED, IN ITS SYSTEM', 20, y + 14, 4)
  y += 570 + G
  const cell = (c: number, o: { swarm: number; derelict?: boolean; dwarf?: boolean }, cap: string): void => {
    const p = o.dwarf ? DWARF : SUN
    const x = c * (356 + G)
    s.put(systemPanel({ which, swarm: o.swarm, derelict: o.derelict, p, w: 89, h: 89, k: 4, zoom: o.dwarf ? 334 : 274 }), x, y)
    s.mid(cap, x, 356, y + 364, 4)
  }
  cell(0, { swarm: 0.15 }, '15%'); cell(1, { swarm: 0.4 }, '40%'); cell(2, { swarm: 0.75 }, '75%')
  y += 404
  cell(0, { swarm: 1 }, '100%'); cell(1, { swarm: 0.6, derelict: true }, 'DERELICT'); cell(2, { swarm: 0.6, dwarf: true }, 'RED STAR 60%')
  y += 404
  s.put(closePanel(which, 0.4, SUN, 268, 2), 0, y); s.put(closePanel(which, 1, SUN, 268, 2), 544, y)
  s.mid('CLOSE UP 40%', 0, 536, y + 546, 4); s.mid('CLOSE UP 100%', 544, 536, y + 546, 4)
  y += 588
  s.put(galaxyPanel(which, dotsRow(270, 50), 270, 50, 4), 0, y)
  const caps = ['STAR', 'OWNED', '40%', '100%', '40%', '100%', 'STAR'], fx = [0.07, 0.2, 0.35, 0.5, 0.65, 0.8, 0.93]
  caps.forEach((c, i) => s.mid(c, W * fx[i] - 100, 200, y + 208, 3))
  s.mid('GALAXY VIEW', 0, W, y + 240, 4, DIM)
  await s.save(`sheet-${which}.png`)
}
async function comparison(): Promise<void> {
  const looks: [Which, string][] = [['today', 'TODAY'], ['plates', 'A. PLATES'], ['rings', 'B. RINGS'], ['petals', 'C. FLOWER']]
  const rowH = 116 * 3
  const s = new Sheet(60 + 4 * (rowH + G) + 48 + 2 * (264 + G) + 48 + 160 + G)
  s.mid('40%', 0, 537, 14, 5, GOLD); s.mid('100%', 543, 537, 14, 5, GOLD)
  let y = 60
  for (const [which, name] of looks) {
    for (const [c, swarm] of [[0, 0.4], [1, 1]] as const) s.put(systemPanel({ which, swarm, p: SUN, w: 179, h: 116, k: 3, zoom: 215, ring: true, time: 130 }), c * 543, y)
    s.say(name, 16, y + 14, 5)
    y += rowH + G
  }
  s.mid('CLOSE UP: TODAY, A, B, C', 0, W, y + 6, 4, DIM)
  y += 48
  for (const swarm of [0.4, 1]) {
    looks.forEach(([which], c) => s.put(closePanel(which, swarm, SUN, 132, 2), c * 272, y))
    y += 264 + G
  }
  s.mid('GALAXY VIEW: TODAY, A, B, C', 0, W, y + 6, 4, DIM)
  y += 48
  looks.forEach(([which], c) => s.put(galaxyPanel(which, [{ x: 17, y: 20, mass: 14, swarm: 0.4, hue: SUN.hue, marked: true }, { x: 49, y: 20, mass: 14, swarm: 1, hue: SUN.hue, marked: true }], 66, 40, 4), c * 272, y))
  await s.save('sheet-compare.png')
}
for (const w of ['plates', 'rings', 'petals'] as const) await direction(w)
await comparison()
