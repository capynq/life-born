import { CardLadder } from './cardLadder'
import { LIFE_PATH_LABEL } from './lifePathText'
import { CardActs } from './cardActs'
import { CardFrame } from './cardFrame'
import { glyphSvg, PENCIL } from './cardGlyphs'
import { CARD_TEXT, PORTRAIT_TIP, RELEASE_TIP, RENAME_TIP } from './cardText'
import type { CardTab } from './cardTabs'
import { CityRow } from './cityRow'
import { PORTRAIT_ART, wholeAfter } from './artUnit'
import { HISTORY_ROWS } from './describe'
import { element } from './dom'
import { FactChips } from './factChips'
import { GalaxyPortrait } from './galaxyPortrait'
import type { InfoCardHandlers } from './infoCard'
import { buildMetalStrip, type MetalStripDom } from './infoCardMetals'
import { MorePanel } from './morePanel'
import { NameEdit } from './nameEdit'
import { PlanetStrip } from './planetStrip'
import { PlanetPortrait } from './portrait'
import { ShareBar } from './shareBar'
import { StarPortrait } from './starPortrait'
import { SwarmRow } from './swarmRow'
import { SystemRow } from './systemRow'
import { attachElementTip, type TipLayer } from './tooltip'
import { TrafficRow } from './trafficRow'

export interface CardDom {
  root: HTMLDivElement
  title: HTMLDivElement
  titleText: HTMLSpanElement
  nameHost: HTMLSpanElement
  nameButton: HTMLButtonElement
  nameText: HTMLSpanElement
  edit: NameEdit
  tagNode: HTMLSpanElement
  subtitle: HTMLDivElement
  beneathText: HTMLSpanElement
  /* What kind of body it is, beside its name; `alert`, what impacts did to a world, and a change under way follow it where there is room. */
  word: HTMLSpanElement
  alert: HTMLSpanElement
  ended: HTMLSpanElement
  byButton: HTMLButtonElement
  acts: CardActs
  /* The end of the head: its keys, and those of the people watched. */
  ends: HTMLDivElement
  portrait: PlanetPortrait
  starPortrait: StarPortrait
  galaxyPortrait: GalaxyPortrait
  /* The column of words: what a body is doing, or a world's life. */
  tale: HTMLDivElement
  story: HTMLDivElement
  note: HTMLDivElement
  chips: FactChips
  tallies: FactChips
  share: ShareBar
  spark: HTMLCanvasElement
  swarm: SwarmRow
  /* The craft: under a world's pictures, at the end of the row round a star. */
  low: HTMLDivElement
  traffic: TrafficRow
  city: CityRow
  foot: HTMLDivElement
  row: SystemRow
  strip: PlanetStrip
  path: CardLadder
  metalStrip: MetalStripDom
  historyBox: HTMLDivElement
  historyRows: HTMLDivElement[]
  releaseButton: HTMLButtonElement
  more: MorePanel
  frame: CardFrame
}

/* The card's head: its name and what it is on the left (or its people's), its keys on the right. */
function buildHead(dom: CardDom, tips: TipLayer, handlers: InfoCardHandlers, beginRename: () => void): HTMLDivElement {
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
  dom.nameButton.addEventListener('click', beginRename)
  dom.edit = new NameEdit()
  dom.nameHost.append(dom.nameButton, dom.edit.node)
  dom.tagNode = element('span', 'name-tag')
  dom.subtitle = element('div', 'subtitle')
  dom.subtitle.hidden = true
  dom.beneathText = element('span', 'name-beneath')
  dom.title.append(dom.titleText)
  dom.word = element('span', 'card-word')
  attachElementTip(tips, dom.word)
  dom.alert = element('span', 'card-alert')
  dom.alert.hidden = true
  attachElementTip(tips, dom.alert)
  dom.ended = element('span', 'card-ended', CARD_TEXT.ended)
  dom.ended.hidden = true
  dom.byButton = element('button', 'btn-text card-ender')
  dom.byButton.type = 'button'
  dom.byButton.hidden = true
  dom.byButton.addEventListener('click', () => handlers.onFollowEnder())
  const own = element('div', 'card-own')
  const kind = element('div', 'card-kind')
  kind.append(dom.word, dom.portrait.note.node, dom.alert)
  own.append(dom.title, dom.subtitle, dom.frame.handMark, kind, dom.ended, dom.byButton)
  const head = element('div', 'card-head')
  dom.ends = element('div', 'card-ends')
  dom.ends.append(dom.acts.root)
  head.append(own, dom.frame.civ.head, dom.ends)
  return head
}

function buildSpark(tips: TipLayer): HTMLCanvasElement {
  const spark = element('canvas', 'card-spark')
  spark.hidden = true
  spark.tabIndex = 0
  spark.setAttribute('role', 'img')
  spark.setAttribute('aria-label', CARD_TEXT.galaxySpark)
  spark.dataset.tip = CARD_TEXT.galaxySpark
  attachElementTip(tips, spark)
  return spark
}

/* The low card (LB-135): a picture at the left; beside it one line of heading, one band of pictures and short facts, and one row of what is around it. */
export function buildCardDom(handlers: InfoCardHandlers, tips: TipLayer, beginRename: () => void, onTab: (tab: CardTab) => void): CardDom {
  const dom = {} as CardDom
  dom.root = element('div', 'panel card')
  dom.frame = new CardFrame(tips, { pickCiv: (civ) => handlers.onPickCiv(civ), watch: handlers.onWatchCiv === undefined ? undefined : (civ) => handlers.onWatchCiv?.(civ) }, onTab, (action) => handlers.onHand?.(action))
  dom.acts = new CardActs(tips, handlers)
  dom.portrait = new PlanetPortrait()
  dom.portrait.canvas.hidden = true
  dom.portrait.canvas.classList.add('card-frame')
  dom.portrait.canvas.dataset.tip = PORTRAIT_TIP
  attachElementTip(tips, dom.portrait.canvas)
  dom.portrait.canvas.addEventListener('click', () => handlers.onFrame())
  dom.starPortrait = new StarPortrait()
  dom.starPortrait.canvas.hidden = true
  dom.starPortrait.canvas.classList.add('card-frame')
  dom.galaxyPortrait = new GalaxyPortrait(PORTRAIT_ART, 'galaxy-portrait', CARD_TEXT.galaxyPortrait)
  dom.galaxyPortrait.canvas.hidden = true
  dom.galaxyPortrait.canvas.classList.add('card-frame')
  const view = element('div', 'card-view')
  view.append(dom.portrait.canvas, dom.starPortrait.canvas, dom.galaxyPortrait.canvas, dom.frame.civ.face)

  const head = buildHead(dom, tips, handlers, beginRename)

  dom.share = new ShareBar('share-card', tips, (civ) => handlers.onPickCiv(civ))
  dom.tallies = new FactChips(tips)
  dom.tallies.root.classList.add('is-tally')
  dom.story = element('div', 'card-story')
  dom.note = element('div', 'line card-note')
  dom.note.hidden = true
  attachElementTip(tips, dom.note)
  dom.path = new CardLadder(tips, 'card-path', LIFE_PATH_LABEL)
  dom.path.root.hidden = true
  dom.swarm = new SwarmRow(tips)
  dom.traffic = new TrafficRow(tips)
  dom.city = new CityRow(tips)
  dom.chips = new FactChips(tips)
  dom.spark = buildSpark(tips)
  dom.tale = element('div', 'card-tale')
  dom.low = element('div', 'card-low')
  dom.low.append(dom.traffic.root, dom.frame.hand.chips)
  dom.tale.append(dom.frame.world.life, dom.share.root, dom.tallies.root, dom.path.root, dom.story, dom.note, dom.low)
  dom.frame.tabs.mainPane.append(dom.tale, dom.city.root, dom.frame.world.root, dom.swarm.root, dom.chips.root, dom.spark, dom.frame.hand.root)

  dom.strip = new PlanetStrip(tips, (index) => handlers.onSelectPlanet(index))
  dom.row = new SystemRow(tips, dom.strip, { star: () => handlers.onBack(), sun: (sun) => handlers.onSelectSun?.(sun), parent: () => handlers.onBackToPlanet(), moon: (index) => handlers.onSelectMoon(index), open: (tab) => dom.frame.tabs.open(tab) })
  dom.metalStrip = buildMetalStrip(tips)
  dom.foot = element('div', 'card-foot')
  dom.foot.append(dom.row.root, dom.metalStrip.strip, dom.metalStrip.band, dom.frame.civ.neighbours)

  dom.historyRows = Array.from({ length: HISTORY_ROWS }, () => element('div', 'line card-history-row'))
  dom.historyBox = element('div', 'card-history')
  dom.historyBox.hidden = true
  dom.historyBox.append(element('div', 'line card-history-title', CARD_TEXT.history), ...dom.historyRows)
  dom.releaseButton = element('button', 'btn-text release-button', CARD_TEXT.release)
  dom.releaseButton.type = 'button'
  dom.releaseButton.hidden = true
  dom.releaseButton.dataset.tip = RELEASE_TIP
  attachElementTip(tips, dom.releaseButton)
  dom.releaseButton.addEventListener('click', () => handlers.onRelease())
  dom.more = new MorePanel(tips, dom.acts.more, dom.frame.civ.more, [dom.strip.history, dom.historyBox, dom.releaseButton])

  const body = element('div', 'card-body')
  body.append(head, dom.frame.tabs.mainPane, dom.frame.tabs.civPane, dom.foot)
  dom.root.append(view, body, dom.frame.guide)
  return dom
}
