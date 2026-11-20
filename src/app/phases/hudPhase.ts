import { breadcrumbParts } from '../../ui/breadcrumb'
import { clockOf } from '../frameIntake'
import { crumbSourceOf, updateHud } from '../hudWiring'
import type { LoopDeps } from '../loopDeps'
import type { TickContext } from '../tickContext'

type HudPhaseDeps = Pick<LoopDeps, 'client' | 'closeGlide' | 'hud' | 'hints' | 'controls' | 'calendar' | 'feed' | 'fatePicker' | 'fateDirector' | 'fateEnd' | 'galaxies' | 'galaxyWatch' | 'habitability' | 'nextHold' | 'overlayPrefs' | 'milestones' | 'onboarding' | 'titleCard' | 'breadcrumb' | 'closeHints' | 'speed' | 'lag' | 'crumbPort' | 'darkMatter' | 'quiet' | 'selectedStarIndex' | 'currentStop' | 'diveHint'>

export class HudPhase {
  private readonly d: HudPhaseDeps

  constructor(deps: HudPhaseDeps) {
    this.d = deps
  }

  update(c: TickContext): void {
    const { client, hud, controls, calendar, feed, fateDirector, fateEnd, galaxies, galaxyWatch, habitability, nextHold, overlayPrefs, milestones, speed, lag, darkMatter, quiet, selectedStarIndex } = this.d
    const { at, frame, epoch, census, starCount, cosmicOn, planetCount, moonCount, rogueCount, fps } = c
    const showDarkMatter = darkMatter()
    const quietOn = quiet()
    updateHud({
      at,
      stats: {
        planetCount,
        moonCount,
        rogueCount,
        habitableCount: habitability.habitableTotal,
        galaxyCount: galaxies.list.length,
        time: c.sceneState.time,
        epoch,
        count: frame ? frame.count : 0,
        dustCount: frame ? frame.dustCount : 0,
        dustCap: frame ? frame.dustCap : 0,
        starCount,
        remnantCount: census.remnants,
        speed: speed.speed,
        effectiveSpeed: frame ? frame.effectiveSpeed : 0,
        fps,
        stepMs: client.stats.stepMs,
        darkMatter: showDarkMatter,
        scale: cosmicOn && frame ? frame.scale : undefined,
        scaleNote: cosmicOn && frame ? fateDirector.scaleNote(frame.epochTime, frame.hubble) : undefined,
        ended: fateEnd.ended,
      },
      hud,
      feed,
      quiet: quietOn,
      lag,
      lagSpeed: frame && !speed.paused ? speed.speed : 0,
      lagEffective: frame ? frame.effectiveSpeed : 0,
      milestones,
      controls,
      calendar,
      calendarClock: clockOf(frame),
      calendarName: (entry) => (entry.subject.kind === 'galaxy' && entry.subject.uid !== undefined ? galaxyWatch.chronicleView(entry.subject.uid)?.name : undefined),
      nextHold,
      habitableTotal: habitability.habitableTotal,
      controlsState: {
        dormant: !frame || frame.epoch === 'singularity',
        speed: speed.effective,
        effective: frame ? frame.effectiveSpeed : 0,
        paused: speed.paused,
        darkMatter: showDarkMatter,
        planetOverlay: overlayPrefs.enabled,
        canSlower: speed.canSlower,
        canFaster: speed.canFaster,
        canDive: selectedStarIndex() >= 0 || galaxyWatch.sel !== null,
        ended: fateEnd.ended,
      },
    })
  }

  after(c: TickContext): void {
    const { closeGlide, hints, feed, fatePicker, milestones, onboarding, titleCard, breadcrumb, closeHints, crumbPort, quiet, currentStop, diveHint } = this.d
    const { at, epoch, darkLine } = c
    const quietOn = quiet()
    if (feed.isOpen) {
      milestones.markDone('log')
    }
    if (!closeGlide.active && currentStop() === 'close') {
      closeHints.fire('firstClose')
      milestones.notify('closeup', at)
    }
    if (!closeGlide.active && currentStop() === 'family') {
      diveHint()
    }
    onboarding.notify('tick', at)
    milestones.notify('tick', at)
    titleCard.setCompact(currentStop() !== 'system')
    titleCard.update(at)
    breadcrumb.update(breadcrumbParts(crumbSourceOf(crumbPort)))
    hints.show(quietOn ? null : (milestones.line ?? darkLine ?? onboarding.lineAt(at)))
    fatePicker?.setVisible(epoch === 'singularity')
  }
}
