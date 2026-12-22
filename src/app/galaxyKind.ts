import type { Morphology } from '../galaxies/morphology'
import type { Galaxy } from '../galaxies/trackerTypes'
import type { GalaxyHistory } from '../ui/describeGalaxy'
import type { GalaxyForms } from '../render/galaxyFormDraw'
import type { GalaxyKind } from '../render/galaxyShape'

/* A bar is a galaxy's own look, not read from its stars, so no word claims it. */
const MORPH_OF: Record<GalaxyKind, Morphology> = { spiral: 'SPIRAL', barred: 'SPIRAL', elliptical: 'ELLIPTICAL', irregular: 'IRREGULAR' }

/* The type the card and the finder name: what the map paints, so that words and picture agree; the tracker's own until it is painted. */
export function shownMorph(forms: Pick<GalaxyForms, 'formOf'>, galaxy: Galaxy): Morphology {
  const form = forms.formOf(galaxy.uid)
  return form === undefined ? galaxy.morph : MORPH_OF[form.spec.kind]
}

/* The history the card shows: it knows since when a galaxy has been the tracker's type, which says nothing of another one that is painted. */
export function shownHistory(history: GalaxyHistory | undefined, shown: Morphology, galaxy: Pick<Galaxy, 'morph'>): GalaxyHistory | undefined {
  return history === undefined || shown === galaxy.morph ? history : { ...history, since: undefined, sinceAge: undefined }
}
