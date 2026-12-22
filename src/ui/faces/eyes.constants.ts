/* Eyes as stamps, rows split by spaces: k the lid's line, p the pupil, i and j the iris dark and light, h a highlight, w white and s its shade, l the lid, a dot nothing. */
export const EYES = {
  big: '..kkk.. .kpppk. khhpppk khpppik kppiijk .kijjk. ..kkk..',
  doe: '.kkkk. khhppk khpppk kpppik kpijjk .kkkk.',
  mid: '.kkk. khppk kppik kpijk .kkk.',
  small: 'kkkk khpk kpik .kk.',
  bead: '.pp. phpp pppp .pp.',
  dot: 'hp pp pp',
  human: '.kkkkk khppwk kippwk .ijss.',
  wise: 'kkkkkk wwhpiw .siis.',
  sleepy: '.kkkkk. klllllk kkkkkkk .hpijk. ..kkk..',
  slit: '.kkkk. khipjk kiipjk kjipjk .kkkk.',
  goat: '..kkk.. .khjjjk khjjjjk kjpppjk kjjjjjk .kkkkk.',
  owl: '..kkkk.. .kjjjjk. kjhhppjk kjhpppjk kjppppjk kjjppjjk .kjjjjk. ..kkkk..',
  round: '.kkkk. kwwwwk khppwk kpppwk ksppsk .kkkk.',
  lamp: '.iii. ijhji ihhhi ijhji .iii.',
  ember: '.jj. jhhj jhhj .jj.',
  deep: '.ppp. phhpp phppp ppppp pppip .pii. ..p..',
  one: '...kkkkk... .kkwwwwwkk. kwwwiiiwwwk kwwihhppiwk kwwihpppiwk kswjppppjsk kswwjppjwsk .kkssssskk. ...kkkkk...',
} as const

export type EyeKind = keyof typeof EYES

/* Eyes that already carry their lid. */
export const LIDDED: readonly EyeKind[] = ['human', 'wise', 'small', 'sleepy']
/* An eye turned this far from the viewer (the cosine) is drawn one pixel narrower. */
export const NARROW_FACING = 0.72
/* The row of a stamp the closed lid's line falls on, as a share of its height. */
export const SHUT_AT = 0.58
