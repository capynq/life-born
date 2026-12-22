import { load, today, Sheet } from './base'
import { looksOf } from './look'
import { scene } from './comp'
import { PAINT } from './painters'
import { nearImage } from './src/render/period'
const A = PAINT[process.argv[2]]
const cast: [string, string][] = [['settled-war-2202', 'Zoraka'], ['late-5853', 'Queneith'], ['resettled-4480', 'Naheomran'], ['settled-war-2202', 'Fenaiel'], ['s1-848', 'Mireitar'], ['s2-1568', 'Ashiislor']]
const s = new Sheet(6 * 306, 1500)
let y = 0
for (const [rec, name] of cast) { const r = load(rec), L = looksOf(r).find((l) => l.name === name)!; let x = 0
  for (const px of (process.argv[3] ?? '0,22,50,85').split(',').map(Number)) { const z = px === 0 ? 480 / r.period : px / L.R; const o = { w: 100, h: 100, k: 3, zoom: z, x: L.cx, y: L.cy }; s.put(scene(r, o, A), x, y); x += 303 }
  s.put(today(r, { w: 60, h: 100, k: 3, zoom: 55 / L.R, x: L.cx, y: L.cy }), x, y); s.say(name, 4, y + 4, 2); y += 306 }
await s.save(`t${process.argv[2]}.png`)
