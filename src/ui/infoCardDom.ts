import { StarPortrait } from './starPortrait'
import { SMBH } from '../config'
import { PORTRAIT_ART, wholeAfter } from './artUnit'
import { glyphSvg, PENCIL } from './cardGlyphs'
import { HISTORY_ROWS } from './describe'
import { CLOSE_TIP } from './actions'
import { element, iconButton } from './dom'
import { NameEdit } from './nameEdit'
import { PlanetPortrait } from './portrait'
import { PlanetStrip } from './planetStrip'
import { buildMetalStrip, type MetalStripDom } from './infoCardMetals'
import { attachElementTip, type TipLayer } from './tooltip'
import type { InfoCardHandlers } from './infoCard'
import { CardFrame } from './cardFrame'
import type { CardTab } from './cardTabs'
import { ShareBar } from './shareBar'
import { GalaxyPortrait } from './galaxyPortrait'

export const RENAME_TIP = 'Click to rename'
export const ABSORBED_NAME_TIP = 'This star is gone, so its name stays as it was'
export const RELEASE_TIP = 'Unsave · this body leaves Saved · its earlier Story rows stay'

export const PORTRAIT_TIP = 'Frame this world (Enter)'
export const SAVE_TIP = 'Save (B)'
export const UNSAVE_TIP = 'Unsave (B)'

const PLANET_ROW_KEYS = ['cls', 'zone', 'mass', 'radius', 'orbit', 'year', 'temp', 'moons', 'host', 'impact', 'life', 'lifeStep', 'lifeSpan'] as const
export const PLANET_OPTIONAL_ROWS: readonly number[] = ['impact', 'life', 'lifeStep', 'lifeSpan'].map((key) => PLANET_ROW_KEYS.indexOf(key as (typeof PLANET_ROW_KEYS)[number]))
const GALAXY_ROW_KEYS = ['habitable', 'type', 'members', 'halo', 'mass', 'dark', 'hole', 'planets', 'age', 'stars', 'ice', 'minds'] as const
const HOLE_CAP_TITLE = `Stops growing by feeding at ${Math.round(SMBH.share * 100)}% of its stars' mass. Black holes that merge in can push it past that.`
const HALO_TITLE = 'Stars, dead stars and black holes that belong to this galaxy but sit outside its drawn edge. Hover or select it to see them tinted.'
const MASS_TIP = 'The mass of its stars, dead stars and black holes together, in Suns: each light stands for about 100 million stars'
const ORBIT_TIP = "How far it orbits from its star, as a multiple of the Earth's distance from the Sun (1 AU)"
export const GALAXY_TYPE_ROW = GALAXY_ROW_KEYS.indexOf('type')
const GALAXY_MASS_ROW = GALAXY_ROW_KEYS.indexOf('mass')
const GALAXY_HOLE_ROW = GALAXY_ROW_KEYS.indexOf('hole')
const YEAR_TIP = 'Orbits on screen are sped up · this is the real year'
const GALAXY_HALO_ROW = GALAXY_ROW_KEYS.indexOf('halo')
const GALAXY_STARS_ROW = GALAXY_ROW_KEYS.indexOf('stars')
const GALAXY_HABITABLE_ROW = GALAXY_ROW_KEYS.indexOf('habitable')
const GALAXY_ICE_ROW = GALAXY_ROW_KEYS.indexOf('ice')
const GALAXY_MINDS_ROW = GALAXY_ROW_KEYS.indexOf('minds')
const GALAXY_MORE_ROWS = ['members', 'mass', 'dark', 'hole', 'planets', 'age', 'halo'] as const
const PLANET_DEFAULT_ROWS = ['cls', 'life', 'impact'] as const
const PLANET_MORE_ROWS = ['zone', 'host', 'lifeStep', 'lifeSpan', 'mass', 'radius', 'orbit', 'year', 'temp', 'moons'] as const

const MOON_ROW_KEYS = ['type', 'parent', 'size', 'period'] as const
const NOTE_ROWS = 3
const HISTORY_LATEST = 3
const SPARK_TIP = 'Stars in this galaxy over its life, the newest on the right'

export interface CardDom {
  root: HTMLDivElement
  title: HTMLDivElement
  bookmark: HTMLButtonElement
  starPortrait: StarPortrait
  titleText: HTMLSpanElement
  nameHost: HTMLSpanElement
  nameButton: HTMLButtonElement
  nameText: HTMLSpanElement
  edit: NameEdit
  tagNode: HTMLSpanElement
  subtitle: HTMLDivElement
  beneathText: HTMLSpanElement
  noteRows: HTMLDivElement[]
  kind: HTMLDivElement
  mass: HTMLDivElement
  stage: HTMLDivElement
  age: HTMLDivElement
  life: HTMLDivElement
  feed: HTMLDivElement
  pair: HTMLDivElement
  metals: HTMLDivElement
  barren: HTMLDivElement
  remnant: HTMLDivElement
  summary: HTMLDivElement
  civ: HTMLDivElement
  galaxyCiv: HTMLDivElement
  planetRows: HTMLDivElement[]
  galaxyRows: HTMLDivElement[]
  metalStrip: MetalStripDom
  historyBox: HTMLDivElement
  historyMore: HTMLDivElement
  sparkCanvas: HTMLCanvasElement
  /* The galaxy card's portrait (LB-127), framed like the others; its star history is a row of the History box. */
  galaxyPortrait: GalaxyPortrait
  historyRows: HTMLDivElement[]
  moonRows: HTMLDivElement[]
  moonList: HTMLDivElement
  status: HTMLDivElement
  ended: HTMLDivElement
  followButton: HTMLButtonElement
  byButton: HTMLButtonElement
  releaseButton: HTMLButtonElement
  backLink: HTMLButtonElement
  starRows: HTMLDivElement[]
  spin: HTMLDivElement
  closeRow: HTMLDivElement
  moreToggle: HTMLButtonElement
  moreBox: HTMLDivElement
  cloudsButton: HTMLButtonElement
  portrait: PlanetPortrait
  strip: PlanetStrip
  frame: CardFrame
  share: ShareBar
}

export function buildCardDom(handlers: InfoCardHandlers, tips: TipLayer, beginRename: () => void, readBackTarget: () => 'star' | 'planet', onTab: (tab: CardTab) => void): CardDom {
  const dom = {} as CardDom
  dom.root = element('div', 'panel card')
  dom.frame = new CardFrame(tips, { pickCiv: (civ) => handlers.onPickCiv(civ), pickAsk: (key) => handlers.onPickAsk(key), watch: handlers.onWatchCiv === undefined ? undefined : (civ) => handlers.onWatchCiv?.(civ) }, onTab, (action) => handlers.onHand?.(action))
  dom.share = new ShareBar('share-card', tips, (civ) => handlers.onPickCiv(civ))
  dom.portrait = new PlanetPortrait()
  dom.portrait.canvas.hidden = true
  dom.portrait.canvas.classList.add('card-frame')
  dom.portrait.canvas.dataset.tip = PORTRAIT_TIP
  attachElementTip(tips, dom.portrait.canvas)
  dom.portrait.canvas.addEventListener('click', () => {
    handlers.onFrame()
  })
  dom.strip = new PlanetStrip(
    tips,
    (index) => {
      handlers.onSelectPlanet(index)
    },
    (index) => {
      handlers.onSelectMoon(index)
    },
  )

  const head = element('div', 'card-head')
  dom.title = element('div', 'title')
  dom.titleText = element('span', 'title-text')
  dom.nameHost = element('span', 'name-host')
  dom.nameButton = element('button', 'name-button')
  dom.nameButton.type = 'button'
  dom.nameButton.dataset.tip = RENAME_TIP
  attachElementTip(tips, dom.nameButton)
  dom.nameText = element('span', 'name-text')
  const pencil = element('span', 'name-pencil')
  pencil.innerHTML = glyphSvg(PENCIL)
  dom.nameButton.append(dom.nameText, pencil)
  wholeAfter(dom.nameText, pencil)
  dom.nameButton.addEventListener('click', () => {
    beginRename()
  })
  dom.edit = new NameEdit()
  dom.nameHost.append(dom.nameButton, dom.edit.node)
  dom.tagNode = element('span', 'name-tag')
  dom.subtitle = element('div', 'line subtitle')
  dom.subtitle.hidden = true
  dom.beneathText = element('span', 'name-beneath')
  dom.noteRows = Array.from({ length: NOTE_ROWS }, () => {
    const row = element('div', 'line note')
    row.hidden = true
    return row
  })
  dom.title.append(dom.titleText)
  const close = iconButton('close', CLOSE_TIP)
  close.dataset.tip = CLOSE_TIP
  attachElementTip(tips, close)
  close.addEventListener('click', () => {
    handlers.onClose()
  })
  dom.starPortrait = new StarPortrait()
  dom.starPortrait.canvas.hidden = true
  dom.starPortrait.canvas.classList.add('card-frame')
  dom.bookmark = iconButton('star', 'Save', 'btn card-bookmark')
  dom.bookmark.setAttribute('aria-pressed', 'false')
  dom.bookmark.dataset.tip = SAVE_TIP
  attachElementTip(tips, dom.bookmark)
  dom.bookmark.addEventListener('click', () => {
    handlers.onBookmark()
  })
  head.append(dom.frame.kindIcon, dom.title, dom.frame.handMark, dom.frame.guideSlot, dom.bookmark, close)

  dom.backLink = element('button', 'btn-text back-link')
  dom.backLink.type = 'button'
  dom.backLink.hidden = true
  dom.backLink.addEventListener('click', () => {
    if (readBackTarget() === 'planet') {
      handlers.onBackToPlanet()
    } else {
      handlers.onBack()
    }
  })

  dom.kind = element('div', 'line')
  dom.mass = element('div', 'line')
  dom.stage = element('div', 'line')
  dom.age = element('div', 'line')
  dom.life = element('div', 'line')
  dom.feed = element('div', 'line')
  dom.pair = element('div', 'line')
  dom.metals = element('div', 'line card-star-metals')
  attachElementTip(tips, dom.metals)
  dom.barren = element('div', 'line card-barren')
  dom.remnant = element('div', 'line')
  dom.summary = element('div', 'line')
  dom.civ = element('div', 'line card-civ')
  dom.civ.hidden = true
  dom.galaxyCiv = element('div', 'line card-civ')
  dom.galaxyCiv.hidden = true
  dom.spin = element('div', 'line')
  dom.planetRows = PLANET_ROW_KEYS.map(() => element('div', 'line'))
  const yearRow = dom.planetRows[PLANET_ROW_KEYS.indexOf('year')]
  yearRow.dataset.tip = YEAR_TIP
  attachElementTip(tips, yearRow)
  const orbitRow = dom.planetRows[PLANET_ROW_KEYS.indexOf('orbit')]
  orbitRow.dataset.tip = ORBIT_TIP
  attachElementTip(tips, orbitRow)
  dom.galaxyRows = GALAXY_ROW_KEYS.map(() => element('div', 'line'))
  dom.galaxyRows[GALAXY_HABITABLE_ROW].classList.add('balanced')
  dom.galaxyRows[GALAXY_HOLE_ROW].dataset.tip = HOLE_CAP_TITLE
  attachElementTip(tips, dom.galaxyRows[GALAXY_HOLE_ROW])
  dom.galaxyRows[GALAXY_HALO_ROW].dataset.tip = HALO_TITLE
  attachElementTip(tips, dom.galaxyRows[GALAXY_HALO_ROW])
  dom.galaxyRows[GALAXY_MASS_ROW].dataset.tip = MASS_TIP
  attachElementTip(tips, dom.galaxyRows[GALAXY_MASS_ROW])
  attachElementTip(tips, dom.galaxyRows[GALAXY_TYPE_ROW])
  dom.metalStrip = buildMetalStrip(tips)
  dom.sparkCanvas = element('canvas', 'card-spark')
  dom.sparkCanvas.tabIndex = 0
  dom.sparkCanvas.setAttribute('role', 'img')
  dom.sparkCanvas.setAttribute('aria-label', SPARK_TIP)
  dom.sparkCanvas.dataset.tip = SPARK_TIP
  attachElementTip(tips, dom.sparkCanvas)
  dom.galaxyPortrait = new GalaxyPortrait(PORTRAIT_ART, 'galaxy-portrait', 'Galaxy portrait')
  dom.galaxyPortrait.canvas.hidden = true
  dom.galaxyPortrait.canvas.classList.add('card-frame')
  dom.historyRows = Array.from({ length: HISTORY_ROWS }, () => element('div', 'line card-history-row'))
  dom.historyBox = element('div', 'card-history')
  dom.historyBox.hidden = true
  dom.historyBox.append(element('div', 'line card-history-title', 'History'), dom.sparkCanvas, ...dom.historyRows.slice(0, HISTORY_LATEST))
  dom.historyMore = element('div', 'card-history-more')
  dom.historyMore.hidden = true
  dom.historyMore.append(...dom.historyRows.slice(HISTORY_LATEST))
  dom.moonRows = MOON_ROW_KEYS.map(() => element('div', 'line'))
  dom.moonList = element('div', 'card-moons')
  dom.moonList.hidden = true
  dom.status = element('div', 'line flash')
  dom.ended = element('div', 'line card-ended', 'The universe has ended')
  dom.ended.hidden = true
  dom.status.hidden = true
  dom.starRows = [dom.kind, dom.mass, dom.stage, dom.age, dom.life, dom.feed, dom.pair, dom.remnant, dom.summary, dom.metals, dom.barren]

  dom.followButton = element('button', 'btn-text', 'Follow (F)')
  dom.followButton.type = 'button'
  dom.followButton.setAttribute('aria-pressed', 'false')
  dom.followButton.addEventListener('click', () => {
    handlers.onFollow()
  })

  dom.byButton = element('button', 'btn-text', '')
  dom.byButton.type = 'button'
  dom.byButton.hidden = true
  dom.byButton.addEventListener('click', () => {
    handlers.onFollowEnder()
  })

  dom.releaseButton = element('button', 'btn-text release-button', 'Unsave')
  dom.releaseButton.type = 'button'
  dom.releaseButton.hidden = true
  dom.releaseButton.dataset.tip = RELEASE_TIP
  attachElementTip(tips, dom.releaseButton)
  dom.releaseButton.addEventListener('click', () => {
    handlers.onRelease()
  })

  dom.cloudsButton = element('button', 'btn-text clouds-button', 'Clouds')
  dom.cloudsButton.type = 'button'
  dom.cloudsButton.addEventListener('click', () => {
    handlers.onToggleClouds()
  })
  dom.closeRow = element('div', 'card-close')
  dom.closeRow.hidden = true
  dom.closeRow.append(dom.cloudsButton)

  const actions = element('div', 'card-actions')
  actions.append(dom.followButton, dom.byButton, dom.releaseButton)
  dom.moreToggle = element('button', 'btn-text card-more-toggle', 'More ▾')
  dom.moreToggle.type = 'button'
  dom.moreToggle.hidden = true
  dom.moreBox = element('div', 'card-more')
  const planetAt = (key: (typeof PLANET_DEFAULT_ROWS)[number] | (typeof PLANET_MORE_ROWS)[number]): HTMLDivElement => dom.planetRows[PLANET_ROW_KEYS.indexOf(key)]
  const galaxyAt = (key: (typeof GALAXY_MORE_ROWS)[number]): HTMLDivElement => dom.galaxyRows[GALAXY_ROW_KEYS.indexOf(key)]
  dom.frame.tabs.mainPane.append(
    dom.portrait.canvas,
    dom.portrait.note.node,
    dom.starPortrait.canvas,
    dom.galaxyPortrait.canvas,
    dom.frame.world.root,
    dom.share.root,
    dom.kind,
    dom.stage,
    dom.life,
    dom.feed,
    dom.remnant,
    dom.summary,
    ...dom.noteRows,
    ...PLANET_DEFAULT_ROWS.map(planetAt),
    dom.civ,
    dom.moonList,
    dom.strip.node,
    dom.galaxyRows[GALAXY_TYPE_ROW],
    dom.galaxyRows[GALAXY_STARS_ROW],
    dom.galaxyRows[GALAXY_HABITABLE_ROW],
    dom.galaxyRows[GALAXY_ICE_ROW],
    dom.galaxyRows[GALAXY_MINDS_ROW],
    dom.galaxyCiv,
    dom.metalStrip.band,
    dom.historyBox,
    dom.moonRows[0],
    dom.moonRows[1],
  )
  dom.root.append(head, dom.ended, dom.subtitle, dom.backLink, dom.frame.tabs.row, dom.frame.tabs.mainPane, dom.frame.tabs.civPane, dom.status, dom.closeRow, actions, dom.moreToggle)
  dom.moreBox.append(
    dom.mass,
    dom.age,
    dom.metals,
    dom.barren,
    dom.spin,
    dom.pair,
    ...PLANET_MORE_ROWS.map(planetAt),
    dom.moonRows[2],
    dom.moonRows[3],
    ...GALAXY_MORE_ROWS.map(galaxyAt),
    dom.metalStrip.strip,
    dom.strip.history,
    dom.historyMore,
  )
  return dom
}
