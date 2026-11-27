import { pixelUrl } from './civIcons'

/* The card's pixel pictures (LB-124 card): one per life rung, per cause of a fall, per element a world holds and per kind of body, in the civ icons' palette and drawn once each. */
export const CARD_ICONS = {
  microbes: ['uuuuuuuuu', 'uulUuuuuu', 'uuuuuluuu', 'uluuuuuUu', 'uuuuluuuu', 'uUuuuuulu', 'uuuluuuuu', 'uuuuuuluu', 'UUUUUUUUU'],
  sunMicrobes: ['yy.......', 'yyy......', 'yy.......', '.........', '.........', '..l...l..', '.lgl.lgl.', 'lgggggggl', 'GGGGGGGGG'],
  oxygen: ['uuuuuuuuu', 'ucuuuuscu', 'uuuucuuuu', 'usuuuuucu', 'uuucuuuuu', 'ggggggggg', 'GgGgGgGgG', 'CCCCCCCCC', 'CCCCCCCCC'],
  cells: ['...ggg...', '..glllg..', '.glllllg.', 'gllPPPllg', 'gllPpPllg', 'gllPPPllg', '.glllllg.', '..glllg..', '...ggg...'],
  manyCells: ['...ppp...', '..ppppp..', '.ppsppsp.', '.ppppppp.', '..p.p.p..', '..p.p.p..', '.p..p..p.', '.p..p..p.', '.........'],
  land: ['...ggg...', '..ggggg..', '.gglgggg.', '.ggggglg.', '..ggggg..', '....b....', '....b....', '.l..b..l.', 'GGGGGGGGG'],
  minds: ['....y....', '...sss...', '...sss...', '....s....', '..sssss..', '.s.sss.s.', '...s.s...', '...s.s...', '..ss.ss..'],
  impact: ['s........', '.ss......', '.sss.....', '..yyyy...', '...yooo..', '...yooor.', '....oorr.', '.....rr..', '.........'],
  star: ['....y....', '.y..y..y.', '..yyyyy..', '..yysyy..', 'yyysssyyy', '..yysyy..', '..yyyyy..', '.y..y..y.', '....y....'],
  merger: ['.........', '.yy...oo.', 'yyyy.oooo', 'yyyyyoooo', 'yyyyyoooo', '.yy...oo.', '.........', '.........', '.........'],
  hand: ['..t.t.t..', '..t.t.t..', '.tt.t.t..', '.tttttt..', '.tttttt.t', '.ttttttt.', '..ttttt..', '..ttttt..', '.........'],
  water: ['....u....', '....u....', '...uuu...', '...uuu...', '..uuuuu..', '..ucuuu..', '..uccuu..', '...uuu...', '.........'],
  air: ['.........', '.ccccc...', '......c..', '.cccccc..', '.........', '..ccccccc', '........c', '..cccccc.', '.........'],
  ice: ['....c....', '..c.c.c..', '...ccc...', '.cccsccc.', '...ccc...', '..c.c.c..', '....c....', '.........', '.........'],
  world: ['..uuuuu..', '.uugguuu.', 'uugggguuu', 'uggwgguuu', 'uugwwgguu', 'uuugggguu', 'uuuuugguu', '.uuuuuuu.', '..uuuuu..'],
  moon: ['...WWW...', '..WWWw...', '.WWWw....', '.WWW.....', '.WWW.....', '.WWWw....', '..WWWw...', '...WWW...', '.........'],
  galaxy: ['...ccc...', '.cc...c..', 'c..sss.c.', 'c.s.y.s.c', '.c.sss..c', '..c...cc.', '...ccc...', '.........', '.........'],
  hole: ['..ooooo..', '.o.....o.', 'o..KKK..o', 'o.KnnnK.o', 'o.KnnnK.o', 'o..KKK..o', '.o.....o.', '..ooooo..', '.........'],
  dwarf: ['.........', '.........', '...ccc...', '..csssc..', '..csssc..', '..csssc..', '...ccc...', '.........', '.........'],
  neutron: ['....c....', '....c....', '....c....', '...csc...', '...sss...', '...csc...', '....c....', '....c....', '....c....'],
  rogue: ['...kkk...', '..kKKKk..', '.kKKKKKk.', '.kKKKKKk.', '.kKKKKKk.', '..kKKKk..', '...kkk...', '.........', '.........'],
  cloud: ['.........', '..ppp....', '.ppPpp.p.', 'pPPPPppPp', '.pPPPPPp.', '..ppPpp..', '....p....', '.........', '.........'],
  spark: ['.........', '....y....', '....y....', '...ysy...', '.yysssyy.', '...ysy...', '....y....', '....y....', '.........'],
  comet: ['c........', '.c.......', '..cc.....', '...cc....', '....ccs..', '.....sss.', '....ssss.', '.....ss..', '.........'],
  shield: ['..ccccc..', '.c.....c.', 'c..uuu..c', 'c.uuuuu.c', 'c.uuuuu.c', 'c..uuu..c', '.c.....c.', '..ccccc..', '.........'],
  warmer: ['....r....', '...rrr...', '..rrrrr..', '.rr.r.rr.', '....r....', '....r....', '....r....', '....r....', '.........'],
  cooler: ['....u....', '....u....', '....u....', '....u....', '.uu.u.uu.', '..uuuuu..', '...uuu...', '....u....', '.........'],
  arrow: ['.........', '.........', '.....w...', '......w..', '.wwwwwww.', '......w..', '.....w...', '.........', '.........'],
  binary: ['.........', '.yy......', 'yyyy.....', 'yyyy.....', '.yy...oo.', '.....oooo', '.....oooo', '......oo.', '.........'],
  countries: ['..rrrgg..', '.rrrrsgg.', 'rrryrsggg', 'rrrrsgggg', 'sssssssgg', 'pppppsggg', 'ppppppsgg', '.pppppsg.', '..pppps..'],
  cities: ['....s....', '...sss...', '...sys..s', '.s.sss.ss', 'sss.s.sss', 'sys.s.sys', 'sss.s.sss', 'sssssssss', 'kkkkkkkkk'],
  ruins: ['.........', '.........', '.k.....k.', '.kk...kk.', '.kk.k.kk.', '.kkkk.kk.', '.kkkkkkk.', 'KKKKKKKKK', '.........'],
  war: ['s.......s', '.s.....s.', '..s...s..', '...s.s...', '....s....', '...s.s...', '.bb...bb.', 'bb.....bb', 'b.......b'],
} as const

export type CardIcon = keyof typeof CARD_ICONS

export function cardIconUrl(name: CardIcon, dim = false): string {
  return pixelUrl(`card-${name}`, CARD_ICONS[name], dim)
}

/* The surface ladder's pictures by rung; the under-ice ladder (1, 4, 5, 7) uses the same ones. */
export const RUNG_ICON: Readonly<Record<number, CardIcon>> = { 1: 'microbes', 2: 'sunMicrobes', 3: 'oxygen', 4: 'cells', 5: 'manyCells', 6: 'land', 7: 'minds' }
