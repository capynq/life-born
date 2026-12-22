import { Sheet } from './lib'
import { sky } from './today'
import { blit, dwarfStamp, newGiant, newStar, neutronStamp, pairStamp, rogueStamp, youngStamp } from './nstar'
const s = new Sheet(1500); let y = 0
const ms = [1.5, 2.5, 4, 6, 10.5, 13.5, 16.5, 20, 60]
for (const [k, hh] of [[3, 40], [8, 30]] as const) { s.put(sky(Math.floor(1080 / k), hh, k, (fb) => ms.forEach((m, i) => newStar(fb, (i + 0.5) * 1080 / k / 9, hh / 2, 99, m, 3, 1201 + i, m < 5 ? 0.15 : m < 8 ? 0.02 : 0))), 0, y); y += hh * k + 4 }
for (const [k, hh] of [[3, 40], [8, 36]] as const) { s.put(sky(Math.floor(1080 / k), hh, k, (fb) => [[9, 0.91], [9, 0.95], [9, 0.99], [25, 0.99]].forEach(([m, l], i) => newGiant(fb, (i + 0.5) * 1080 / k / 4, hh / 2, 99, m, l, 5, 40 + i))), 0, y); y += hh * k + 4 }
const d = [youngStamp(9, 1), youngStamp(14, 4), pairStamp(13, 5, 0.6, false), pairStamp(8, 4, 3.8, true), dwarfStamp(10), dwarfStamp(800), dwarfStamp(3000), neutronStamp(true, 0.8), neutronStamp(false, 0), rogueStamp('rock'), rogueStamp('ice'), rogueStamp('gas')]
for (const [k, hh] of [[3, 34], [7, 28]] as const) { s.put(sky(Math.floor(1080 / k), hh, k, (fb) => d.forEach((q, i) => blit(fb, (i + 0.5) * 1080 / k / 12, hh / 2, q))), 0, y); y += hh * k + 4 }
await s.save('t-a.png')
