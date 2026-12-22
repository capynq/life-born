/* A war on the watched home world (LB-133, "see a war happen"): the wall-clock timings and limits of its marks. The model moves a front only at its ticks (50 civ years in the settled ages, 2 in the city age), so nothing here moves between two true states but the sweep of a region from its old owner to its new one. */

/* A taken region fills with its new owner's colour over this many wall ms, from the border it was taken across. */
export const SWEEP_MS = 600
/* A taken or sacked town blinks for this long, the blink this long a half. */
export const FLASH_MS = 900
export const FLASH_HALF_MS = 150
/* A war's mark stays at least this long once seen (a settled-age war lasts 0.4 to 1 wall s), then fades over FADE_MS once its row is gone. */
export const MIN_SHOWN_MS = 1500
export const FADE_MS = 1200
/* The newest BRIGHT_WARS wars are drawn bright; older ones dim. */
export const BRIGHT_WARS = 2
/* More regions than this changing hands in one detail (an annexation, a gap in the details) swap at once, with no sweep. */
export const SWEEP_MAX = 6
/* The animation's steps a second: the globe's sprite is redrawn at most this often while a mark moves. */
export const STEP_HZ = 15
/* The red stripes run in both sides' land within this angle (radians) of the edge the war is fought on: about 11 pixels either way at the globe's closest stop. */
export const BAND_ANGLE = 0.09
/* The globe radius (pixels) from which the stripes show in the Cities view, the battle mark shows, and the smaller quiet mark of the Natural view. */
export const STRIPES_R = 14
export const BATTLE_R = 8
export const QUIET_R = 20
/* The battle mark's size by the globe's radius: the tiniest up to SMALL_BATTLE_R (a planet framed with its far moons is 10 pixels in radius), the largest from BIG_BATTLE_R. */
export const SMALL_BATTLE_R = 14
export const MID_BATTLE_R = 28
export const BIG_BATTLE_R = 64
/* A battle mark near the limb is moved in until this many pixels lie between it and the rim. */
export const BATTLE_INSET = 2
/* The glow of the newest war's mark and of a taken town's blink. */
export const BATTLE_GLOW = 0.35
export const BLINK_GLOW = 0.8
