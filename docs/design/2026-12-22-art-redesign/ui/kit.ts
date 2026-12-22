import { Img, type RGB } from './img'
export { Img }
export const BG: RGB = [11, 14, 26], INK: RGB = [244, 246, 255], DIM: RGB = [139, 155, 180], GOLD: RGB = [255, 210, 122], LINE: RGB = [58, 68, 102], VOID: RGB = [5, 6, 11]
export const W = 1080
export function head(o: Img, title: string, sub: string): number { o.say(title, 20, 20, 7, GOLD); o.say(sub, 20, 84, 4, DIM); return 128 }
export function twins(o: Img, y: number): number { o.rect(0, y, W, 52, [20, 26, 46]); o.mid('TODAY', 0, 537, y + 10, 5, DIM); o.mid('NEW', 543, 537, y + 10, 5, INK); return y + 58 }
export function cap(o: Img, s: string, y: number): number { o.mid(s, 0, W, y + 6, 4, DIM); return y + 46 }
export function trim(o: Img, h: number): Img { const r = new Img(o.w, h); r.d.set(o.d.subarray(0, o.w * h * 4)); return r }
export async function done(o: Img, y: number, name: string): Promise<Img> { const r = trim(o, y); r.save(`${name}.png`); r.resize(390).save(`phone-${name}.png`); return r }
