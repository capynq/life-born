import { systemOfStar, planetStateFor, starLight } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/systems'
import { ringSpecFor } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/surface/rings'
const out: [number, string][] = []
for (let id = 1; id < 900; id++) for (const m of [9, 14, 18]) { const s = systemOfStar(5, id, m as never), l = starLight(m as never); const c = s.planets.map((p) => { const k = planetStateFor(p, l).cls; return k + (ringSpecFor(p, k) ? '*' : '') }); const v = new Set(c).size; const far = Math.max(...s.planets.map((p) => p.x), 0); if (v >= 6) out.push([v, id + ' ' + m + ' far ' + far.toFixed(1) + ' ' + c.join(' ')]) }
out.sort((a, b) => b[0] - a[0]); console.log(out.slice(0, 25).map((o) => o.join(' ')).join('\n'))
