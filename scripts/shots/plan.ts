import { isAbsolute, resolve } from 'node:path'
import { FILM_MAX_FRAMES, FILM_MAX_SECONDS, LOCK_WAIT_MS, NEBULAE, RESERVED_NAMES, SUBJECT_KINDS, UI_SCALES, WINDOW, WORLD_VIEWS } from './shots.constants'

/* A number is art px per world unit; 'xK' is K times the zoom the game frames the subject at; 'max' is the deepest the selection allows. */
export type Zoom = number | string

export type Select =
  | { kind: string; nth: number; want: string | null }
  | { id: number }
  | { name: string }
  | { at: [number, number] }
  | { world: [number, number] }

export interface Span {
  from: Zoom
  to: Zoom
  t: number
}

export interface Film {
  seconds: number
  fps: number
  zoom: { from: Zoom; to: Zoom } | null
}

export interface Shot {
  name: string
  save: string
  window: [number, number]
  uiScale: number
  nebulae: string
  reducedMotion: boolean
  worldView: string
  civMap: boolean
  hud: boolean
  crop: number[] | null
  select: Select | null
  selected: boolean
  spans: Span[]
  clock: 'paused' | number
  wait: { years: number } | { year: number } | null
  film: Film | null
  settle: number | null
}

export interface Cell {
  shot: number
  k: number
  span: Span
  film: 'none' | 'frame' | 'live'
  file: string
}

type Raw = Record<string, unknown>

const SHARED = ['save', 'window', 'uiScale', 'nebulae', 'reducedMotion', 'worldView', 'civMap', 'hud', 'crop', 'select', 'selected', 'zoom', 'sweep', 'clock', 'wait', 'film', 'settle']

const fail = (where: string, what: string): never => {
  throw new Error(`plan: ${where}: ${what}`)
}

const isRaw = (value: unknown): value is Raw => typeof value === 'object' && value !== null && !Array.isArray(value)

function keys(raw: Raw, allowed: readonly string[], where: string): void {
  const unknown = Object.keys(raw).filter((key) => !allowed.includes(key))
  if (unknown.length > 0) {
    fail(where, `unknown ${unknown.join(', ')} (known: ${allowed.join(', ')})`)
  }
}

function num(value: unknown, where: string, min: number, max = Number.MAX_SAFE_INTEGER): number {
  return typeof value === 'number' && value >= min && value <= max ? value : fail(where, `needs a number from ${min} to ${max}`)
}

function whole(value: unknown, where: string, min: number, max: number): number {
  return Number.isInteger(value) && (value as number) >= min && (value as number) <= max ? (value as number) : fail(where, `needs a whole number from ${min} to ${max}`)
}

/* SHOTS_WAIT_MS, or the usual wait when it is not set. */
export function waitMsOf(text: string | undefined): number {
  if (text === undefined) {
    return LOCK_WAIT_MS
  }
  if (!/^[1-9]\d*$/.test(text) || !Number.isSafeInteger(Number(text))) {
    throw new Error(`SHOTS_WAIT_MS "${text}" is not a whole number of milliseconds above 0`)
  }
  return Number(text)
}

function flag(value: unknown, where: string): boolean {
  return typeof value === 'boolean' ? value : fail(where, 'needs true or false')
}

function oneOf<T>(value: unknown, allowed: readonly T[], where: string): T {
  return allowed.includes(value as T) ? (value as T) : fail(where, `needs one of ${allowed.join(', ')}`)
}

export function parseZoom(value: unknown, where: string): Zoom {
  if (typeof value === 'number' && value > 0) {
    return value
  }
  if (typeof value === 'string' && (value === 'max' || /^x(\d+(\.\d+)?|\.\d+)$/.test(value)) && value !== 'x0') {
    return value
  }
  return fail(where, `zoom ${JSON.stringify(value)} is not a positive number, "xK" or "max"`)
}

/* The zoom a span stands for, given the game's framing zoom and the deepest one: geometric between its ends. */
export function zoomAt(span: Span, base: number, max: number): number {
  const value = (zoom: Zoom): number => (typeof zoom === 'number' ? zoom : zoom === 'max' ? max : Number(zoom.slice(1)) * base)
  const from = value(span.from)
  return from * (value(span.to) / from) ** span.t
}

function parseSelect(value: unknown, where: string): Select | null {
  if (value === undefined || value === null) {
    return null
  }
  if (!isRaw(value)) {
    return fail(where, 'select needs an object')
  }
  if ('id' in value) {
    keys(value, ['id'], where)
    return { id: num(value.id, `${where}.id`, 0) }
  }
  if ('name' in value) {
    keys(value, ['name'], where)
    return typeof value.name === 'string' && value.name !== '' ? { name: value.name } : fail(where, 'name needs text')
  }
  if ('at' in value) {
    keys(value, ['at'], where)
    const at = value.at
    return Array.isArray(at) && at.length === 2 && at.every((n) => typeof n === 'number') ? { at: [at[0], at[1]] as [number, number] } : fail(where, 'at needs [x, y]')
  }
  if ('world' in value) {
    keys(value, ['world'], where)
    const { world } = value
    return Array.isArray(world) && world.length === 2 && world.every((n) => Number.isInteger(n)) ? { world: [world[0], world[1]] as [number, number] } : fail(where, 'world needs [star id, slot]')
  }
  keys(value, ['kind', 'nth', 'want'], where)
  const kind = oneOf(value.kind, SUBJECT_KINDS, `${where}.kind`)
  const planet = kind === 'planet' || kind === 'moon'
  if (planet && value.nth !== undefined) {
    fail(where, `nth does not work for a ${kind}: the game picks the one nearest the view`)
  }
  if (!planet && value.want !== undefined) {
    fail(where, 'want works for a planet or moon only')
  }
  const want = value.want === undefined ? null : typeof value.want === 'string' ? value.want : fail(where, 'want needs text')
  return { kind, nth: value.nth === undefined ? 0 : num(value.nth, `${where}.nth`, 0), want }
}

function parseSpans(zoom: unknown, sweep: unknown, where: string): Span[] {
  const still = (z: Zoom): Span => ({ from: z, to: z, t: 0 })
  if (sweep === undefined) {
    const list = zoom === undefined ? ['x1'] : Array.isArray(zoom) ? zoom : [zoom]
    return list.length === 0 ? fail(where, 'zoom is empty') : list.map((z) => still(parseZoom(z, where)))
  }
  if (!isRaw(sweep)) {
    return fail(where, 'sweep needs { from, to, steps }')
  }
  keys(sweep, ['from', 'to', 'steps'], `${where}.sweep`)
  const from = parseZoom(sweep.from, `${where}.sweep.from`)
  const to = parseZoom(sweep.to, `${where}.sweep.to`)
  const steps = whole(sweep.steps, `${where}.sweep.steps`, 2, 60)
  return Array.from({ length: steps }, (_, k) => ({ from, to, t: k / (steps - 1) }))
}

function parseFilm(value: unknown, where: string): Film | null {
  if (value === undefined || value === null) {
    return null
  }
  if (!isRaw(value)) {
    return fail(where, 'film needs { seconds, fps, zoom? }')
  }
  keys(value, ['seconds', 'fps', 'zoom'], where)
  const seconds = num(value.seconds, `${where}.seconds`, 0.5, FILM_MAX_SECONDS)
  const fps = num(value.fps, `${where}.fps`, 1, 30)
  if (Math.round(seconds * fps) < 2 || seconds * fps > FILM_MAX_FRAMES) {
    fail(where, `seconds x fps must give 2 to ${FILM_MAX_FRAMES} frames`)
  }
  let zoom: Film['zoom'] = null
  if (value.zoom !== undefined) {
    const ends = isRaw(value.zoom) ? value.zoom : fail(`${where}.zoom`, 'needs { from, to }')
    keys(ends, ['from', 'to'], `${where}.zoom`)
    zoom = { from: parseZoom(ends.from, `${where}.zoom.from`), to: parseZoom(ends.to, `${where}.zoom.to`) }
  }
  return { seconds, fps, zoom }
}

function parseWait(value: unknown, where: string): Shot['wait'] {
  if (value === undefined || value === null) {
    return null
  }
  if (!isRaw(value) || Object.keys(value).length !== 1) {
    return fail(where, 'wait needs { years } or { year }')
  }
  keys(value, ['years', 'year'], where)
  return 'years' in value ? { years: num(value.years, `${where}.years`, 1) } : { year: num(value.year, `${where}.year`, 1) }
}

function parseShot(raw: Raw, name: string, planDir: string): Shot {
  const where = `shot "${name}"`
  const save = typeof raw.save === 'string' && raw.save !== '' ? raw.save : fail(where, 'needs a save file')
  const window = raw.window ?? WINDOW
  if (!Array.isArray(window) || window.length !== 2) {
    fail(where, 'window needs [width, height]')
  }
  const [w, h] = window as unknown[]
  const size: [number, number] = [num(w, `${where}.window`, 320, 3840), num(h, `${where}.window`, 240, 2400)]
  let crop: number[] | null = null
  if (raw.crop !== undefined && raw.crop !== null) {
    const list = Array.isArray(raw.crop) && (raw.crop.length === 2 || raw.crop.length === 4) ? raw.crop : fail(where, 'crop needs [w, h] or [x, y, w, h]')
    const full = list.length === 4 ? list.map((n) => num(n, `${where}.crop`, 0)) : [0, 0, ...list.map((n) => num(n, `${where}.crop`, 1))]
    crop = list.length === 4 ? full : [Math.round((size[0] - full[2]) / 2), Math.round((size[1] - full[3]) / 2), full[2], full[3]]
    if (crop[0] < 0 || crop[1] < 0 || crop[2] < 1 || crop[3] < 1 || crop[0] + crop[2] > size[0] || crop[1] + crop[3] > size[1]) {
      fail(where, 'crop falls outside the window')
    }
  }
  const select = parseSelect(raw.select, `${where}.select`)
  const selected = raw.selected === undefined ? true : flag(raw.selected, `${where}.selected`)
  const unselectable = select === null || 'at' in select || ('kind' in select && select.kind === 'galaxy')
  if (!selected && !unselectable) {
    fail(where, 'selected: false works for a galaxy or "at" only: a followed body needs its selection')
  }
  const clock = raw.clock === undefined || raw.clock === 'paused' ? 'paused' : num(raw.clock, `${where}.clock`, 1e-6)
  const wait = parseWait(raw.wait, `${where}.wait`)
  const film = parseFilm(raw.film, `${where}.film`)
  if (wait !== null && clock === 'paused') {
    fail(where, 'wait needs a clock (years per second)')
  }
  if (film !== null && clock === 'paused' && film.zoom === null) {
    fail(where, 'a paused film needs film.zoom, or give it a clock')
  }
  if (film !== null && (raw.zoom !== undefined && film.zoom !== null)) {
    fail(where, 'give zoom or film.zoom, not both')
  }
  const spans = parseSpans(raw.zoom, raw.sweep, where)
  if (film !== null && spans.length > 1) {
    fail(where, 'a film takes one zoom (or film.zoom), not a list')
  }
  return {
    name,
    save: isAbsolute(save) ? save : resolve(planDir, save),
    window: size,
    uiScale: raw.uiScale === undefined ? 1 : oneOf(raw.uiScale, UI_SCALES, `${where}.uiScale`),
    nebulae: raw.nebulae === undefined ? 'normal' : oneOf(raw.nebulae, NEBULAE, `${where}.nebulae`),
    /* Reduced motion holds pictures still and also stops the ships, so a film of a running clock has it off unless asked. */
    reducedMotion: raw.reducedMotion === undefined ? film === null || clock === 'paused' : flag(raw.reducedMotion, `${where}.reducedMotion`),
    worldView: raw.worldView === undefined ? 'natural' : oneOf(raw.worldView, WORLD_VIEWS, `${where}.worldView`),
    civMap: raw.civMap === undefined ? false : flag(raw.civMap, `${where}.civMap`),
    hud: raw.hud === undefined ? true : flag(raw.hud, `${where}.hud`),
    crop,
    select,
    selected,
    spans,
    clock,
    wait,
    film,
    settle: raw.settle === undefined ? null : num(raw.settle, `${where}.settle`, 0, 20000),
  }
}

/* The top level of a plan holds the defaults of its shots. */
export function parsePlan(json: unknown, planDir: string): Shot[] {
  const top = isRaw(json) ? json : fail('top', 'needs an object with "shots"')
  keys(top, [...SHARED, 'shots'], 'top')
  const list = Array.isArray(top.shots) && top.shots.length > 0 ? top.shots : fail('shots', 'needs a list with at least one shot')
  const { shots: _, ...defaults } = top
  const names = new Set<string>()
  return list.map((entry, i) => {
    const raw = isRaw(entry) ? entry : fail(`shots[${i}]`, 'needs an object')
    keys(raw, [...SHARED, 'name'], `shots[${i}]`)
    const name = typeof raw.name === 'string' && /^[a-z0-9][a-z0-9_-]*$/i.test(raw.name) ? raw.name : fail(`shots[${i}]`, 'needs a name of letters, digits, - and _')
    if (RESERVED_NAMES.includes(name.toLowerCase())) {
      fail(`shots[${i}]`, `the name "${name}" is taken by the tool's own file`)
    }
    if (names.has(name.toLowerCase())) {
      fail(`shots[${i}]`, `the name "${name}" is used twice`)
    }
    names.add(name.toLowerCase())
    const own = 'zoom' in raw || 'sweep' in raw ? { ...defaults, zoom: undefined, sweep: undefined } : defaults
    return parseShot({ ...own, ...raw }, name, planDir)
  })
}

/* Shots that can share one loaded page. */
export function pageKey(shot: Shot): string {
  return JSON.stringify([shot.save, shot.window, shot.uiScale, shot.nebulae, shot.reducedMotion])
}

export function expand(shots: readonly Shot[]): Cell[] {
  const order = [...new Set(shots.map(pageKey))]
  const indices = shots.map((_, i) => i).sort((a, b) => order.indexOf(pageKey(shots[a])) - order.indexOf(pageKey(shots[b])) || a - b)
  return indices.flatMap((i): Cell[] => {
    const shot = shots[i]
    const film = shot.film
    if (film === null) {
      return shot.spans.map((span, k) => ({ shot: i, k, span, film: 'none', file: shot.spans.length > 1 ? `${shot.name}.${k + 1}` : shot.name }))
    }
    const ends = film.zoom ?? { from: shot.spans[0].from, to: shot.spans[0].from }
    if (shot.clock !== 'paused') {
      return [{ shot: i, k: 0, span: { ...ends, t: 0 }, film: 'live', file: shot.name }]
    }
    const frames = Math.round(film.seconds * film.fps)
    return Array.from({ length: frames }, (_, k) => ({ shot: i, k, span: { ...ends, t: k / (frames - 1) }, film: 'frame', file: shot.name }))
  })
}
