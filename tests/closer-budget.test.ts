import { expect, test } from 'bun:test'
import { drawCloser, prepareCloser, resolveCloser } from '../src/render/closer/draw'
import { frameFor, type CloserView } from '../src/render/closer/frame'
import { sampleCity } from '../src/render/closer/sample'
import { CAUSE } from '../src/render/closer/types'
import { ERA, PURPOSE } from '../src/systems/world/config'

/* The Closer view's draw budget (design 9, W2): under 2 ms per frame in the common windows (the picture is as large as the window needs, closer/frame.ts), the hot path only (draw plus resolve with a day and night blend); the cold prepare (ground and plan, once per city) is reported but not held to it. A timing test: rerun it alone before calling a failure. */
const CASES: [number, number, number, number][] = [
  [0, ERA.villages, PURPOSE.capital, CAUSE.none],
  [0, ERA.industrial, PURPOSE.port, CAUSE.none],
  [0, ERA.mega, PURPOSE.capital, CAUSE.none],
  [1, ERA.interstellar, PURPOSE.spaceport, CAUSE.none],
  [2, ERA.space, PURPOSE.mining, CAUSE.none],
  [3, ERA.mega, PURPOSE.port, CAUSE.none],
  [4, ERA.mega, PURPOSE.capital, CAUSE.none],
  [0, ERA.interstellar, PURPOSE.capital, CAUSE.war],
  [0, ERA.interstellar, PURPOSE.capital, CAUSE.iced],
  [1, ERA.industrial, PURPOSE.port, CAUSE.dried],
  [0, ERA.industrial, PURPOSE.port, CAUSE.drowned],
]

const VIEWS: CloserView[] = [
  { w: 1280, h: 800, dpr: 1 },
  { w: 1440, h: 900, dpr: 1 },
  { w: 1920, h: 969, dpr: 1 },
  { w: 3440, h: 1300, dpr: 1 },
]

test.each(VIEWS)('closer draw under 2 ms at $w x $h', (view) => {
  const medians: number[] = []
  let worst = 0
  const lines: string[] = []
  for (const [f, e, p, c] of CASES) {
    const city = sampleCity(f, e, p, c === CAUSE.none ? {} : { cause: c, ruinAge: 1e7 })
    const t0 = performance.now()
    const scene = prepareCloser(city, (cx, cy) => frameFor(view, cx, cy).frame)
    const cold = performance.now() - t0
    const out = new Uint8Array(scene.frame.w * scene.frame.h * 4)
    for (let i = 0; i < 10; i++) {
      drawCloser(scene, city, i * 0.1)
      resolveCloser(scene, city, 0.5, out)
    }
    const times: number[] = []
    for (let i = 0; i < 40; i++) {
      const a = performance.now()
      drawCloser(scene, city, 1 + i * 0.05)
      resolveCloser(scene, city, (i % 5) / 4, out)
      times.push(performance.now() - a)
    }
    times.sort((x, y) => x - y)
    const med = times[20]
    medians.push(med)
    worst = Math.max(worst, times[36])
    lines.push(`f${f} E${e} p${p}${c ? ` ruin${c}` : ''}: median ${med.toFixed(3)} p90 ${times[36].toFixed(3)} max ${times[39].toFixed(3)} cold ${cold.toFixed(1)}`)
  }
  console.log(lines.join('\n'))
  expect(Math.max(...medians)).toBeLessThan(2)
  expect(worst).toBeLessThan(4)
})
