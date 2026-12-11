import { WORLD } from './config'

/* How long a ruin of an ended world is shown (LB-132 slice B, owner: realistic): a ruin is shown while it is younger than WORLD.ruinFadeYears. The one rule the sim (when an ended record may be cut down) and the page (what an ended world's map draws) share. Both years are civ years (world years since the bang); a living world keeps its ruinsKept cap and does not use this. */
export const ruinShown = (diedAt: number, year: number): boolean => year - diedAt < WORLD.ruinFadeYears
