import { load, today, Sheet, find } from './base'
const s = new Sheet(1500, 1440)
const show = async (rec: string, zooms: number[], g: string, out: string) => { const r = load(rec); const c = find(r, g); const sh = new Sheet(460 * Math.ceil(zooms.length / 3), 1440); zooms.forEach((z, i) => { const p = today(r, { w: 158, h: 150, k: 3, zoom: z, x: c.cx, y: c.cy }); sh.put(p, (i % 3) * 480, Math.floor(i / 3) * 460); sh.say(`${z}`, (i % 3) * 480 + 6, Math.floor(i / 3) * 460 + 6, 2) }); await sh.save(out) }
await show('late-5853', [0.02, 0.05, 0.1, 0.2, 0.4, 0.8], 'Queneith', 't1-late.png')
await show('settled-war-2202', [0.02, 0.05, 0.1, 0.2, 0.4, 0.8], 'Fenaiel', 't1-war.png')
const r = load('settled-war-2202'); const w = new Sheet(900, 1440); const { Camera } = await import('./src/render/camera'); const cam = new Camera(); cam.setView(480, 300); console.log('min', cam.minZoom, 'period', r.period, 'late', load('late-5853').period)
w.put(today(r, { w: 480, h: 300, k: 3, zoom: 0.03, x: 12000, y: 11000 }), 0, 0); await w.save('t1-wide.png')
