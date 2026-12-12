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
/* The globe radius (pixels) from which the fought region's hatch and the war mark show, and the smaller quiet mark of the Natural view. */
export const HATCH_R = 14
export const CROSS_R = 16
export const QUIET_R = 20
/* The crossed mark stands this many pixels below the site, clear of a town's glyph and a capital's crown. */
export const CROSS_BELOW = 6
