import { build, galaxy } from './civ'
for (const [n, name] of [['end', 'Casaelran'], ['late', 'Queneith'], ['res', 'Naheomran'], ['on1', 'Feneika'], ['res', 'Mireion'], ['late', 'Ashoarran']] as const) {
  const g = galaxy(n, name)
  for (const R of [55, 110, 220, 600]) {
    const zoom = R / g.radius, b = build({ rec: n, x: g.cx, y: g.cy, zoom, w: 480, h: 300, k: 1 }, true), L = b.scene!.lines, m = b.layer.map, S = b.layer.shapes
    const len: number[] = []; for (let o = 0; o < L.length; o += 7) len.push(Math.hypot(L[o + 2] - L[o], L[o + 3] - L[o + 1])); len.sort((x, y) => x - y)
    let all = 0; for (let k = 0; k < S.routeCount; k++) if (m.onScreen(b.input, S.routes[2 * k], 0) && m.onScreen(b.input, S.routes[2 * k + 1], 0)) all++
    const st = m.tradeFlow.stats()
    console.log(name, 'Rpx', R, 'zoom', zoom.toFixed(2), 'far', b.far.toFixed(2), 'peoples', m.inView.size, 'stamps', b.scene!.stamps.n, 'routes both ends in view', all, 'drawn', len.length, 'med px', len[len.length >> 1]?.toFixed(0), 'byLevel', st.byLevel.join('/'), 'heads', st.heads)
  }
}
