import { CIV_ICONS } from './civIcons.constants'

/* A home world's pictures, 10 x 10 art pixels, one letter a pixel (iconTones.constants.ts), '.' clear: its eight eras, camps to megastructures, and the moments of its own chronicle. */
export const ERA_ICONS = [
  ['...C..C...', '....CC....', '....aD....', '...aaDD...', '...aaDO...', '..aaaDDO..', '..aaCkDO.r', '.aaaCkDOoy', '.aaCkkkDyp', 'fggfffgfCC'],
  CIV_ICONS.farms,
  ['.rr....rr.', '.D.....D..', 'w.m.w..w.h', 'wmhwm.hwmh', 'wnhwmmhwnh', 'wmhmOOhwmh', 'wmhOCCOwmh', 'wmhOCCOwmh', 'wmhOCCOwmh', 'gfgDDDDfgf'],
  ['....O.rr..', '..w.Oww...', '.wwmOwwm..', '.wwmOwwmm.', 'wwmhOwwmmh', 'wmhhOmmhhh', 'D...O....D', 'aDDDDDDDDO', '.DOOOOOOC.', 'isbisbisbb'],
  ['..mmh..m..', '.mhhS.mhh.', '..hS...hS.', '..rR..rR..', '..rR..rR..', '.orRrorR..', 'orrrrrrrrR', 'oyyryyrkkR', 'orrrrrrkkR', 'dSSSSSSSSd'],
  CIV_ICONS.space,
  ['p......www', '.....wwwmm', '....wwBbmm', '..rwwBbmmh', '.rrwwmmmhS', '.rRwmmmhh.', '..cimmhRR.', '.ciiihRrR.', '.ciiB.RR..', '..bc.....p'],
  ['..ic.ct...', '..cc.tt.y.', 'ic..pp...o', 'cc.pyyy...', '..pywyyo.o', '..pyyyoo..', 'ic.yyoo..o', 'cc..oo..o.', '..ic.ct...', '..cc.tt...'],
] as const

export const WORLD_EVENT_ICONS = {
  peace: ['...ww.....', '...wwm....', '....wwm...', 'w...wwmmw.', 'wwm.wwwwnw', '.wwwwwwwwo', '..mwwwwmg.', '...hmmh.gg', '..hh....f.', '.S........'],
  union: ['.ppyy.....', 'py..yo....', 'y....o....', 'y..iiyc...', 'y.iy.o.c..', 'yoi.oo.cs.', '.oioo...s.', '..i.....s.', '..cc...ss.', '...ccsss..'],
  collapse: ['......yo..', 'p...y..pyo', 'yp.pyo.yyo', 'yypyo.yyoo', 'yyyyo.yrRo', 'yrryyo.yyo', 'yyyyo..yoO', 'oooO..oOO.', '......O...', '.dSSSSSSd.'],
  conquest: ['.....r....', '..r.ro.r..', '..rooyor..', '.royppyor.', 'z.oywpyo.x', 'zhzoypozxx', 'hhzzxxzzxx', 'hzzkCCkzxx', 'hzxkCCkzxx', 'xxxkCCkxxd'],
  firstCity: ['....hyy...', '....hyyo..', '...wwmh...', '...wymh...', '.r.wwmh.r.', 'rrRwymhrrR', 'wmhwwmhwmh', 'wyhwOOhwkh', 'wmhwCChwmh', 'gggDDOfffj'],
  capital: ['....pp....', 'y..pyyo..y', 'yypyyyoyyo', 'yrryysyrRo', 'oooooooooO', '......w...', '......ww..', 'wwwwwwwww.', 'mmmmmmmmmh', '......hh..'],
  worldGov: ['...y.y.y..', '...yyyyo..', '...ooooO..', '..issggb..', '.isggggfb.', '.sggglgfbu', 'isgggfgbbu', 'ssbggfbbbu', '.sbbbbgfu.', '..sbbbuu..'],
  land: ['gllggaaBs.', 'glgggaaBss', 'lggfgaBsBs', 'ggggaassbs', 'gfggaBsBsb', 'gggaaBssbb', 'fgggaBsbsb', 'gggaasBsbb', 'fgfaaBsbbb', '.ffaBsbbu.'],
  countryFell: ['..OwmhS...', '..OmmhhSSS', '..OmhhhSS.', '..OmhS....', '..O.......', 'aaaaDkDDDD', 'DDDDk.kDOO', '.DOO...OO.', '..O..D..O.', '....DO....'],
  before: ['.lg...lg..', '.lgg.lgf..', '...ggff...', '....gf....', 'gggggfgfff', 'aDDDDDDDOO', 'DwwmDODDOC', 'OwmhOODwmC', 'OwmhwmOwhC', 'CwhhwhhwhS'],
} as const
