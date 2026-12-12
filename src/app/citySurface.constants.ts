/* The surface level (LB-133 step 5, docs/design/2026-12-11-traffic-and-zoom-levels.md section 4): one city of the watched home world drawn by the Closer renderer, entered by the wheel past the globe's closest stop. */

/* How much more wheel past the globe's closest stop takes the city from its mark on the globe to the whole view (a zoom factor, read on a log scale like the camera's). */
export const SURFACE_SPAN = 8
/* The wheel goes on into a city once the camera is this close to the globe's closest stop. */
export const SURFACE_ENTER_AT = 0.97
/* How far from a town's mark on the globe (art pixels) the pointer still picks it. */
export const TOWN_PICK_ART = 7
/* The depth from which the ladder reads the view as the surface level. */
export const SURFACE_FROM = 0.5
/* A click on a town, Esc and Backspace glide the depth over this many ms. */
export const SURFACE_GLIDE_MS = 650
/* The city picture comes in over the first part of the depth, and the globe behind it is veiled from BACKDROP_FROM up to BACKDROP_MAX. */
export const IMAGE_FADE_UNTIL = 0.3
export const BACKDROP_FROM = 0.2
export const BACKDROP_MAX = 0.92
/* At the city's first notch its picture is this many art pixels wide, about the town's mark on the globe. */
export const START_ART_PX = 6
/* The sun is down at the city when the light on its site falls below NIGHT_FROM, and full night from NIGHT_FULL; the view eases toward it over NIGHT_EASE_MS. */
export const NIGHT_FROM = 0.12
export const NIGHT_FULL = -0.12
export const NIGHT_EASE_MS = 600
/* With no lit globe to read (its picture not built yet), a slow day and night of this many running seconds. */
export const FALLBACK_CYCLE_S = 40
/* The record is read again at most this often while the clock runs (ms), and at once when the world's detail changes. */
export const RECORD_EVERY_MS = 250
/* Prepared cities kept (ground and lot plan, about 1 to 3 ms each to make). */
export const SCENES_KEPT = 4

export const CITY_COPY = {
  ruinsOf: (name: string): string => `Ruins of ${name}`,
  capitalOf: (country: string): string => `capital of ${country}`,
  people: 'people',
  founded: 'founded',
  fell: 'fell',
  ago: 'ago',
  rowTip: 'The city you are looking at: its people, when it was founded and who holds it. Scroll out or press Esc to go back to the globe',
} as const

/* The strip's war mark turns the globe to the fought region: eased by this many ms, done within FACE_NEAR of a turn, given up after FACE_GIVE_UP_MS. */
export const FACE_EASE_MS = 180
export const FACE_NEAR = 0.004
export const FACE_GIVE_UP_MS = 2500
