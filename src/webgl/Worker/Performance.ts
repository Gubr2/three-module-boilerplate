import type { TierResult } from 'detect-gpu'

export default class WorkerPerformance {
  tier: TierResult | null

  constructor(_tier: TierResult | null) {
    this.tier = _tier
  }
}
