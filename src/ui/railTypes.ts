/* What the civilisations rail is told to show (LB-135); src/app/civRosterUi.ts makes it. */

export interface RailWorldView {
  eraIcon: string
  countries: number
  cities: number
  tip: string
}

export interface RailRowView {
  civ: number
  name: string
  hue: string
  emblem: string
  stageIcon: string
  stageText: string
  /* Stars held now; at their height for an ended people. */
  stars: number
  badge: string
  badgeIcon: string
  tone: string
  trouble: boolean
  /* The row wears the badge; the plate says it either way. */
  sign: boolean
  ended: boolean
  /* The question they wait on, or none. */
  ask?: string
  /* Their home world (LB-124 W4b): era, countries and cities; null when it has no world record. */
  world?: RailWorldView | null
  /* Their rung on the energy ladder (civRung RUNG), or none for an ended civ. */
  rung?: number
}

export interface RailNewsView {
  key: string
  civ: number
  hue: string
  emblem: string
  title: string
  text: string
}

export interface RailView {
  rows: readonly RailRowView[]
  count: number
  countTip: string
  news: RailNewsView | null
  /* The map is coloured by civilisation. */
  view: boolean
  selected: number
  /* The civ watched now (LB-124 watch), -1 for none. */
  watching?: number
}

export interface RailHandlers {
  pick(civ: number): void
  next(): void
  watch?(civ: number): void
  toggleView(): void
  collapsed(open: boolean): void
}
