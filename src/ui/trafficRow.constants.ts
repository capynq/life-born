import { CIV_ICONS } from './civIcons.constants'

/* The Traffic row's pictures (LB-133 step 6), 10 x 10 art pixels, one letter a pixel (iconTones.constants.ts), '.' clear: a hop between two worlds, a lander for the shuttles, the plates of a swarm being joined, a star ship. The probe and the dark age are the people's own pictures. */
export type TrafficGlyph = 'hop' | 'shuttle' | 'builder' | 'ship' | 'probe' | 'dark'

export const TRAFFIC_GLYPHS: Readonly<Record<TrafficGlyph, readonly string[]>> = {
  hop: ['..pyyyyo..', '.py....oo.', '.y....oooR', '.......oR.', '.wm.......', 'wwmh..iss.', 'wmmh.isggb', 'mhhS.sggfb', '.hS..bgfbu', '......bbu.'],
  shuttle: ['....mh....', '...wwmm...', '..wwmmmh..', '..wBbmmh..', '..wwmmmh..', '.pyyooooO.', '.yyoorOOO.', '.w..py..h.', 'w...yo...h', 'mm...o..hh'],
  builder: ['.S......S.', '..SooooS..', '..oissbo..', '.oisssbbo.', 'oisssbbbbo', 'oissbbbbbo', '.oisbbbbo.', '..osbbwo..', '..Sooowpy.', '.S.....w..'],
  ship: ['..........', '.wm.......', '.hwwm.....', 'i.hwwwwm..', 'Bioommmmwr', 'Bioohhhhmr', 'b.SmmhhS..', '.Smh......', '.SS.......', '..........'],
  probe: CIV_ICONS.probe,
  dark: CIV_ICONS.dark,
}
