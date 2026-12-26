import { BODY } from '../../land/pilot/pilot.constants'

const HEAD = BODY.side.slice(0, 7)

/* The pilot seen from the side with no weight under him; all look to the right. */
export const FLOAT = {
  /* Gone from the ground: the arms ahead, the legs trailing. */
  leap: ['...wwwww......', '..wwwwwww.....', '..wwwwgggg....', '..wwwggglg....', '..wwwggggg....', '..swwwGGg.....', '...ssssss.....', '.prrrrrr..wbb.', 'ppPwwwwwwwwbb.', 'pppwwwwssss...', 'pPpwwsws......', 'pppwwsws......', '.ppwwwss......', '..wwwsss......', '..wwssss......', '.www.sss......', '.ww..ssb......', 'bbb..sbb......', 'bb............'],
  /* Both hands before him, knees up: he will land. */
  land: [...HEAD, '.prrrrrr..wbb.', 'ppPwwwwwwwwbb.', 'pppwwwwssss...', 'pPpwwsws......', 'pppwwsws......', '.ppwwwwwss....', '...wwwwwsss...', '....sss.sss...', '....ss..bbb...', '....bbb.......'].map((r) => r.padEnd(14, '.')),
  /* On his line, both hands over his head on it, the legs trailing. */
  hang: ['......bb......', '......bbw.....', '.......www....', '...wwwww.ww...', '..wwwwwww.ww..', '..wwwwgggg.w..', '..wwwggglg.w..', '..wwwggggg.w..', '..swwwGGg.ww..', '...ssssss.ww..', '.prrrrrrwww...', 'ppPwwwwwww....', 'pppwwwws......', 'pPpwwsws......', 'pppwwsws......', '.ppwwwss......', '..wwwsss......', '..wwssss......', '.www.sss......', '.ww..ssb......', 'bbb..sbb......', 'bb............'],
} as const

export interface SmallFigure { from: number; stand: readonly string[]; stride: readonly string[]; float: readonly string[] }

/* He as he is seen when all is half as large, or a third; `from` is the least size each serves. Helmet, visor, collar and pack are what he is known by. An odd number of rows and columns, or `paintFigure` meets the cut corners of each. */
export const SMALL: Record<'half' | 'third', SmallFigure> = {
  half: {
    from: 0.42,
    stand: ['..www..', '.wwwgl.', '.wwggg.', '..ssG..', 'pprrr..', 'pPwws..', 'pPwwb..', '..ws...', '..bbb..'],
    stride: ['..www..', '.wwwgl.', '.wwggg.', '..ssG..', 'pprrr..', 'pPwws..', 'pPwwb..', '.ww.s..', '.b...b.'],
    float: ['...www.', '..wwwgl', '..wwggg', '...ssG.', '.pprrwb', '.pPwws.', '.pPws..', '.ww.s..', 'bb.bb..'],
  },
  third: {
    from: 0.26,
    stand: ['.www.', 'wwgl.', '.wgg.', 'prrr.', 'Pwws.', '.ws..', '.bb..'],
    stride: ['.www.', 'wwgl.', '.wgg.', 'prrr.', 'Pwws.', '.w.s.', '.b.b.'],
    float: ['..www', '.wwgl', '..wgg', '.prrb', '.Pws.', '.ws..', 'bb...'],
  },
}
