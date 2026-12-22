import { finish, newFb, Sheet, slotOf, DIM, GOLD, INK } from './lib'
import { drawSystem } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/planetSystem'
import { systemOfStar } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/systems'
import { disc, drawBands } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/planetPrimitives'
import { bayer } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/dither'
import { LOOK } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/planetGeometry'
import { closePair } from './closeup'
import { drawSystem2 } from './sys2'
import { today, next, type Ask } from './kit'
import { bake2, level } from './bake2'
import { thumbOf, drawTiny } from './tiny'
void slotOf
const s = new Sheet(5000); let y = 118
s.say('PLANETS IN THE SYSTEM VIEW', 24, 22, 5, INK); s.say('TODAY', 24, 76, 4, DIM); s.say('NEW', 564, 76, 4, GOLD)
const label = (t: string): void => { s.say(t, 24, y + 8, 3, DIM); y += 38 }
const pair = (id: number, m: number, z: number, grow: number, t = 40): void => { const sp = systemOfStar(5, id, m as never), A = newFb(180, 180), B = newFb(180, 180); drawSystem(A, 90, 90, z, sp, m, t, { emissive: true }); drawSystem2(B, 90, 90, z, sp, m, t, id, grow); s.put(finish(A, 3), 0, y); s.put(finish(B, 3), 540, y); y += 546 }
label('A SYSTEM AT REAL SIZE: SAME PLANET SIZES'); pair(202, 14, 105, 1)
closePair(82, 42, 48, 1).forEach((c, v) => s.put(c, v * 540, y)); s.say('THE SAME, X3 CLOSER', 24, y + 10, 2, DIM); y += 438
label('NEW SIDE DRAWN HALF AGAIN LARGER'); pair(202, 14, 105, 1.5); closePair(82, 42, 48, 1.5).forEach((c, v) => s.put(c, v * 540, y)); y += 438; pair(123, 14, 170, 1.5); pair(411, 18, 125, 1.5, 90)
/* the ladder: one world at 2 to 20 px, today by the game's own rule (disc to 6, mix to 10, globe after) */
label('ONE WORLD FROM FAR TO CLOSE, 2 TO 20 PIXELS')
const rs = [2, 3, 4.5, 6, 8, 11, 20], xs = [8, 19, 33, 50, 72, 100, 142]
const discToday = (fb: ReturnType<typeof newFb>, x: number, yy: number, r: number, cls: string): void => { const l = LOOK[cls as never] as { lit: number; shade: number }; if (cls === 'gas-giant') drawBands(fb, x, yy, r, l as never, 1); else disc(fb, x, yy, r, l.shade, l.lit, 0.5, 1) }
for (const [cls, seed] of [['temperate', 101], ['desert', 122], ['gas-giant', 225], ['frozen', 108], ['lava', 122], ['barren', 108]] as const) {
  const A = newFb(180, 46), B = newFb(180, 46), light = { x: -0.8, y: -0.6 }
  rs.forEach((r, k) => { const a: Ask = { cls: cls as never, seed, R: r, name: 'W' + seed, f: 0.6, light }
    if (r <= 6) discToday(A, xs[k], 23, r, cls)
    else if (r < 10) { const t1 = newFb(180, 46), t2 = newFb(180, 46); discToday(t1, xs[k], 23, r, cls); today(t2, xs[k], 23, a); const mix = (r - 6) / 4; for (let i = 0; i < t1.pixels.length; i++) { const p = mix > bayer(i % 180, (i / 180) | 0) ? t2.pixels[i] : t1.pixels[i]; if (p !== t1.pixels[0]) A.pixels[i] = p } }
    else today(A, xs[k], 23, a)
    if (r < 10) drawTiny(B, xs[k], 23, r, thumbOf(level(bake2(a), 20)), light.x, light.y, 0.6); else next(B, xs[k], 23, a) })
  s.put(finish(A, 3), 0, y); s.put(finish(B, 3), 540, y); y += 141 }
const t = new Sheet(y + 10); t.out.set(s.out.subarray(0, t.out.length)); await t.save('system.png')
