import { Img, type RGB as R } from './img'
import { CIV_ICONS, CARD_ICONS, ERA_ICONS, rows, emblemLarge, emblemSmall, HUE, pic, setPx, hx, type Pic } from './today'
import { iconPath, type IconName } from '../../fastage/tree/src/ui/icons'
import * as WI from '../../fastage/tree/src/ui/worldIcons'
import { renderStar, starLook, type StarLook } from '../../fastage/tree/src/ui/starPortrait'
import { renderGalaxy } from '../../fastage/tree/src/ui/galaxyPortrait'
import { Kind, Flag } from '../../fastage/tree/src/sim/bodies'
const DIM: R = [139, 155, 180], GOLD: R = [255, 210, 122]
export const dock = (n: IconName, c = '#c0cbdc'): Pic => { const p = pic(8); for (const m of iconPath(n).matchAll(/M(\d+) (\d+)h(\d+)/g)) for (let k = 0; k < +m[3]; k++) setPx(p, +m[1] + k, +m[2], hx(c)); return p }
const NAMES: IconName[] = ['play','pause','slower','faster','resetSpeed','darkMatter','planets','zoomOut','zoomIn','dive','nextWorld','reset','gear','help','close','log','star','calendar','codex','flag','bookmark','bolt','hourglass','hold','eye','lag','edit','follow']
function grid(o: Img, y: number, title: string, items: [string, Pic][], cols: number, big: number, small: number): number {
  o.say(title, 16, y, 4, GOLD); y += 40
  const cw = Math.floor(1064 / cols), rh = items[0][1].h * big + 44
  items.forEach(([n, p], i) => { const x = 8 + (i % cols) * cw, yy = y + Math.floor(i / cols) * rh; o.put(p, x + 6, yy, big); o.put(p, x + 12 + p.w * big, yy, small); o.say(n.slice(0, 10), x + 4, yy + p.h * big + 8, 2, DIM) })
  return y + Math.ceil(items.length / cols) * rh + 14
}
if (import.meta.main) {
  const a = new Img(1080, 1770, [11, 14, 26]); let y = 14
  a.say('TODAY: ICONS (REAL SIZE BESIDE EACH)', 16, y, 4); y += 48
  y = grid(a, y, 'DOCK AND BUTTON GLYPHS 8X8', NAMES.map((n) => [n, dock(n)]), 8, 8, 2)
  y = grid(a, y, 'CIV STAGES, PATTERNS, EVENTS 9X9', Object.entries(CIV_ICONS).map(([n, r]) => [n, rows(r)]), 8, 8, 2)
  y = grid(a, y, 'CARD: LIFE, KINDS, HAND 9X9', Object.entries(CARD_ICONS).map(([n, r]) => [n, rows(r)]), 8, 8, 2)
  y = grid(a, y, 'HOME WORLD ERAS 9X9', ERA_ICONS.map((r, i) => [WI.ERA_NAMES[i], rows(r)]), 8, 8, 2)
  a.save('inventory-icons.png')
  const b = new Img(1080, 1735, [11, 14, 26]); y = 14
  b.say('TODAY: EMBLEMS AND PORTRAITS', 16, y, 4); y += 48
  b.say('48 PEOPLES, CARD SIZE 14X16', 16, y, 3, GOLD); y += 32
  for (let c = 0; c < 48; c++) b.put(emblemLarge(2, c, HUE[(c * 3) % 8], c % 4), 16 + (c % 12) * 88, y + Math.floor(c / 12) * 88, 5)
  y += 4 * 88 + 8
  b.say('REAL SIZE: CARD AND RAIL, THEN MAP TAG', 16, y, 3, GOLD); y += 32
  for (let c = 0; c < 24; c++) { b.put(emblemLarge(2, c, HUE[(c * 3) % 8], c % 4), 16 + c * 42, y, 2); b.put(emblemSmall(2, c, HUE[(c * 3) % 8], c % 4), 22 + c * 42, y + 42, 2) }
  y += 80
  const star = (l: StarLook, art: number): Pic => { const p = pic(art); renderStar(l, p.d, art); return p }
  const S = Kind.Star
  const looks: [string, StarLook][] = [['RED DWARF', starLook(S, 0, 4)], ['ORANGE', starLook(S, 0, 9)], ['YELLOW', starLook(S, 0, 13)], ['WHITE', starLook(S, 0, 20)], ['BLUE', starLook(S, 0, 38)], ['RED GIANT', starLook(S, Flag.Giant, 14)], ['DWARF YOUNG', starLook(Kind.WhiteDwarf, 0, 8, 5)], ['DWARF OLD', starLook(Kind.WhiteDwarf, 0, 8, 4000)], ['NEUTRON STAR', starLook(Kind.NeutronStar, 0, 20, 5)], ['ROGUE', starLook(Kind.Planet, 0, 1)], ['HOLE QUIET', starLook(Kind.BlackHole, 0, 70)], ['HOLE FEEDING', starLook(Kind.BlackHole, 0, 70, 0, 0.3)], ['DARK MATTER (DEV)', starLook(Kind.DarkMatter, 0, 30)], ['PAIR', { ...starLook(S, 0, 13), pair: { look: starLook(S, 0, 4), close: false } }]]
  for (const [n, l] of looks) console.log(n, l.kind, l.tempK, l.radius)
  b.say('CARD PORTRAITS 72X72 AND SAVED LIST 21X21', 16, y, 3, GOLD); y += 32
  looks.forEach(([n, l], i) => { const x = 8 + (i % 5) * 214, yy = y + Math.floor(i / 5) * 300; b.rect(x, yy, 148, 148, [5, 6, 11]); b.frame(x, yy, 148, 148, [58, 68, 102], 2); b.put(star(l, 72), x + 2, yy + 2, 2); b.rect(x + 156, yy, 46, 46, [5, 6, 11]); b.put(star(l, 21), x + 158, yy + 2, 2); b.say(n, x, yy + 156, 2, DIM); b.put(star(l, 21), x + 40, yy + 180, 4) })
  y += 900
  b.say('GALAXY PORTRAITS (SYNTHETIC MEMBERS)', 16, y, 3, GOLD); y += 32
  ;['ELLIPTICAL', 'DISC', 'SPIRAL', 'BARRED SPIRAL', 'IRREGULAR'].forEach((m, i) => { const pts = new Float64Array(400); let s = i + 3; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let k = 0; k < 200; k++) { const d = -Math.log(1 - r() * 0.98) * 0.5, t = r() * 6.283; pts[2 * k] = d * Math.cos(t); pts[2 * k + 1] = d * Math.sin(t) * 0.6 } const p = pic(72); renderGalaxy({ key: '', seed: 5 + i, morph: m as never, axisRatio: 0.6, points: () => pts }, pts, p.d, 72); const x = 8 + i * 214; b.rect(x, y, 148, 148, [5, 6, 11]); b.frame(x, y, 148, 148, [58, 68, 102], 2); b.put(p, x + 2, y + 2, 2); b.say(m, x, y + 156, 2, DIM) })
  b.save('inventory-portraits.png')
}
