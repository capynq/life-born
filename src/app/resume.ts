import type { BootPlan } from '../save/boot'
import type { PageState } from '../save/format'
import type { Camera } from '../render/camera'
import { Z0 } from '../render/closeup'
import type { Milestones } from '../ui/milestones'
import type { Onboarding } from '../ui/onboarding'
import type { RogueCauses } from '../ui/rogueCauses'
import { resumeSpeed, type SpeedControl } from '../ui/speed'
import type { FeedWiring } from './feedWiring'
import type { GalaxyWatch } from './galaxies'

export interface ResumedPages {
  onboarding: Pick<Onboarding, 'skip'>
  galaxyWatch: Pick<GalaxyWatch, 'restore'>
  milestones: Pick<Milestones, 'importState'>
  toastPolicy: Pick<FeedWiring['policy'], 'importState'>
  rogueCauses: Pick<RogueCauses, 'importState'>
}

/* Puts back what the saved page kept, in three steps because the parts it fills are built at different points of the start. */
export function restoreParts(plan: BootPlan, p: ResumedPages): void {
  if (plan.kind !== 'resume') {
    return
  }
  const page = plan.record.page
  p.onboarding.skip()
  p.galaxyWatch.restore(page)
  if (page.milestones !== undefined) {
    p.milestones.importState(page.milestones)
  }
  if (page.toasts !== undefined) {
    p.toastPolicy.importState(page.toasts)
  }
  if (page.rogueCauses !== undefined) {
    p.rogueCauses.importState(page.rogueCauses)
  }
}

export function restoreView(plan: BootPlan, camera: Camera, speed: SpeedControl, syncSpeed: () => void): PageState['view'] | null {
  if (plan.kind !== 'resume') {
    return null
  }
  const view = plan.record.page.view
  camera.x = view.x
  camera.y = view.y
  /* Past Z0 only a locked body comes back deep (PlanetResume); a held body is not saved, so its view comes back at Z0. */
  camera.zoom = Math.min(view.zoom, Z0)
  const rate = resumeSpeed(view.speed)
  if (rate > 0) {
    speed.setRate(rate)
  } else {
    speed.togglePause()
  }
  syncSpeed()
  return view
}

export function restoreFeed(plan: BootPlan, feed: FeedWiring['feed']): void {
  if (plan.kind !== 'resume') {
    return
  }
  const page = plan.record.page
  if (page.feed !== undefined) {
    feed.log.importState(page.feed)
  }
  feed.pushRecords(page.pendingFeed ?? [])
}
