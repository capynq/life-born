import { focusLineOf } from '../../ui/focusLine'
import { clockOf } from '../frameIntake'
import { worldSecondsOf } from '../visualClock'
import { YEARS_PER_GAME_SECOND } from '../../systems/star'
import { PausedReading } from '../pausedReading'
import { crumbSourceOf, updateHud } from '../hudWiring'
import { breadcrumbParts } from '../../ui/breadcrumb'
import type { GalaxyTracker } from '../../galaxies/tracker'
import type { HabitabilityCache, HabitableHold, OverlayPrefs } from '../../render/planetOverlay'
import type { Breadcrumb } from '../../ui/breadcrumb'
import type { Codex } from '../../ui/codex'
import type { CloseHintId, CloseHints } from '../../ui/closeHints'
import { selfKindOf, turnsOnDrag } from '../../render/selfKind'
import type { FrameData } from '../../worker/protocol'
import type { ControlBar } from '../../ui/controls'
import type { EventFeed } from '../../ui/eventFeed'
import type { FateDirector, FateEndLatch } from '../../ui/fate'
import type { FatePicker } from '../../ui/fatePanels'
import type { Hints } from '../../ui/hints'
import type { Hud } from '../../ui/hud'
import type { Opening } from '../opening'
import type { PaceControl } from '../paceControl'
import type { Milestones } from '../../ui/milestones'
import type { Onboarding } from '../../ui/onboarding'
import type { SpeedControl, SpeedLag } from '../../ui/speed'
import type { TitleCard } from '../../ui/titleCard'
import type { SimClient } from '../../worker/client'
import type { GalaxyWatch } from '../galaxies'
import type { LifeTally } from '../lifeBook'
import type { LifeWatch } from '../lifeWatch'
import type { CrumbPort } from '../ports'
import type { CloseUp } from '../closeUp'
import type { Input } from '../input'
import type { SelectionControl } from '../selectionControl'
import type { PageFlags } from '../pageFlags'
import type { TickContext } from '../tickContext'
import type { LateStory } from '../lateStory'
import type { CivLayer } from '../civLayer'
import type { CivPage } from '../civWiring'

export interface HudPhaseDeps {
  opening: Opening
  lateStory: LateStory
  client: SimClient
  hud: Hud
  hints: Hints
  controls: ControlBar
  codex: Codex
  feed: EventFeed
  fatePicker: FatePicker | null
  fateDirector: FateDirector
  fateEnd: FateEndLatch
  galaxies: GalaxyTracker
  galaxyWatch: GalaxyWatch
  lifeWatch: Pick<LifeWatch, 'book'>
  habitability: HabitabilityCache
  nextHold: HabitableHold
  overlayPrefs: OverlayPrefs
  milestones: Milestones
  onboarding: Onboarding
  titleCard: TitleCard
  breadcrumb: Breadcrumb
  closeHints: CloseHints
  speed: SpeedControl
  pace: Pick<PaceControl, 'rate'>
  lag: SpeedLag
  crumbPort: CrumbPort
  selector: SelectionControl
  closeUp: CloseUp
  input: Pick<Input, 'viewLocked'>
  flags: Pick<PageFlags, 'darkMatter' | 'quiet'>
  civs: Pick<CivLayer, 'tally'>
  civPage: Pick<CivPage, 'tick' | 'held' | 'watching' | 'hold'>
}

/* Below this many years a second the age reads in whole years (LB-128). */
const FINE_BELOW = 1_000
const FINE_JUMP = { years: 2, seconds: 5 } as const

export class HudPhase {
  private readonly d: HudPhaseDeps
  private readonly lifeScratch: LifeTally = { worlds: 0, ice: 0, minds: 0 }
  private readonly age = new PausedReading()
  private fine = Number.NaN

  constructor(deps: HudPhaseDeps) {
    this.d = deps
  }

  update(c: TickContext): void {
    const { client, hud, controls, pace, codex, feed, fateDirector, fateEnd, galaxies, galaxyWatch, habitability, nextHold, overlayPrefs, milestones, speed, lag, flags, selector, lateStory, opening } = this.d
    const { at, frame, epoch, census, starCount, cosmicOn, planetCount, moonCount, rogueCount, fps } = c
    const established = galaxies.list.filter((g) => g.established !== false).length
    const life = this.d.lifeWatch.book.tally(null, (id) => habitability.get(id)?.worlds, this.lifeScratch)
    const held = this.d.civPage.held
    const lagging = lag.update(frame && !speed.paused ? frame.speed : 0, frame ? frame.effectiveSpeed : 0, at, frame ? frame.paceScale : 1).lagging && !held
    const effective = frame ? frame.effectiveSpeed : 0
    const rate = lagging && frame ? effective : pace.rate
    const showDarkMatter = flags.darkMatter
    const quietOn = flags.quiet
    const askLine = this.d.civPage.tick(frame)
    const fineRate = pace.rate > 0 ? pace.rate : speed.effective
    updateHud({
      at,
      stats: {
        planetCount,
        moonCount,
        rogueCount,
        habitableCount: habitability.habitableTotal,
        lifeWorlds: life.worlds,
        lifeIce: life.ice,
        lifeMinds: life.minds,
        galaxyCount: established,
        galaxyForming: galaxies.list.length - established,
        time: this.age.read(speed.paused, frame ? worldSecondsOf(frame) : c.sceneState.time),
        fineYears: this.fineYears(frame !== null && fineRate * YEARS_PER_GAME_SECOND < FINE_BELOW ? c.worldYears : null, fineRate * YEARS_PER_GAME_SECOND),
        fineRate,
        epoch,
        count: frame ? frame.count : 0,
        dustCount: frame ? frame.dustCount : 0,
        dustCap: frame ? frame.dustCap : 0,
        starCount,
        remnantCount: census.remnants,
        speed: pace.rate,
        effectiveSpeed: effective,
        lagging,
        fps,
        stepMs: client.stats.stepMs,
        darkMatter: showDarkMatter,
        markedStars: overlayPrefs.enabled ? habitability.markedStars : undefined,
        scale: cosmicOn && frame ? frame.scale : undefined,
        scaleNote: cosmicOn && frame && !fateEnd.ended ? fateDirector.scaleNote(frame.epochTime, frame.hubble) : undefined,
        ended: fateEnd.ended,
        lateRank: lateStory.rank,
        fateStage: opening.finale.stage,
        focus: focusLineOf(askLine ?? c.focusFact, frame ? rate : 0, speed.paused),
      },
      hud,
      feed,
      quiet: quietOn,
      lagging,
      milestones,
      controls,
      codex,
      calendarClock: clockOf(frame),
      calendarName: (entry) => (entry.subject.kind === 'galaxy' && entry.subject.uid !== undefined ? galaxyWatch.chronicleView(entry.subject.uid)?.name : undefined),
      nextHold,
      habitableTotal: habitability.habitableTotal,
      controlsState: {
        dormant: !frame || frame.epoch === 'singularity',
        viewLocked: this.d.input.viewLocked,
        speed: speed.effective,
        rate: pace.rate,
        hold: opening.stage.hold.view ?? this.d.civPage.hold?.view ?? null,
        effective,
        paused: speed.paused,
        darkMatter: showDarkMatter,
        planetOverlay: overlayPrefs.enabled,
        canSlower: speed.canSlower,
        canFaster: speed.canFaster,
        canDive: selector.starIndex() >= 0 || selector.selfIndex() >= 0 || galaxyWatch.sel !== null,
        ended: fateEnd.ended,
        held,
        theirPace: this.d.civPage.watching?.paceStop ?? null,
      },
    })
  }

  /* The guess between two world years can overshoot the next one, most of all while the clock slows down; the readout stands still for that rather than run backwards, up to FINE_JUMP's years or its seconds at the clock's rate. A longer way back is another date, and is shown. */
  private fineYears(years: number | null, rate: number): number | undefined {
    if (years === null) {
      this.fine = Number.NaN
      return undefined
    }
    const held = Math.max(FINE_JUMP.years, FINE_JUMP.seconds * rate)
    this.fine = this.fine - years <= held ? Math.max(this.fine, years) : years
    return this.fine
  }

  private closeHintId(frame: FrameData | null): CloseHintId {
    const { closeUp, selector } = this.d
    const index = selector.selfIndex()
    if (!frame || index < 0 || selector.planet !== null) {
      return 'firstClose'
    }
    const kind = selfKindOf(frame.kind[index], frame.flags[index])
    const turns = kind === null || turnsOnDrag(kind)
    if (closeUp.leavesToMap()) {
      return turns ? 'firstCloseMap' : 'firstCloseStill'
    }
    return turns ? 'firstClose' : 'firstCloseStill'
  }

  after(c: TickContext): void {
    const { hints, feed, codex, fatePicker, milestones, onboarding, titleCard, breadcrumb, closeHints, crumbPort, flags, closeUp, opening } = this.d
    const { at, epoch, darkLine, frame } = c
    if (feed.isOpen || (codex.isOpen && codex.tab === 'story')) {
      milestones.markDone('log')
    }
    /* closeShown is false at a system stop, which for a tight system lies past Z0: no close-up to speak of there. */
    const closeShown = closeUp.closeShown()
    if (!closeUp.glide.active && closeUp.stop() === 'close') {
      if (closeShown && !closeUp.traveling) {
        closeHints.fire(this.closeHintId(frame))
      }
      milestones.notify('closeup', at)
    }
    if (!closeShown && !closeUp.traveling) {
      closeHints.leftCloseUp()
    }
    const begun = epoch !== 'singularity'
    if (begun) {
      onboarding.notify('tick', at)
    }
    milestones.notify('tick', at)
    titleCard.setCompact(closeUp.stop() !== 'system')
    titleCard.update(at)
    breadcrumb.update(breadcrumbParts(crumbSourceOf(crumbPort)))
    hints.show(begun ? milestones.line ?? darkLine ?? onboarding.lineAt(at) : null, flags.quiet)
    hints.begin(!begun && frame !== null && !opening.bang.pressed)
    fatePicker?.setVisible(!begun)
    opening.darkAgesStep(darkLine !== null, frame === null ? null : frame.epochTime)
  }
}
