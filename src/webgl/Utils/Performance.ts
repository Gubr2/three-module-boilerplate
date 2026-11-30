import { getGPUTier, type TierResult } from 'detect-gpu'

import Gl from '../Gl'

export default class Performance {
  gl: Gl
  tier: TierResult | null

  constructor() {
    this.gl = new Gl()

    this.tier = null
  }

  /*
    GPU Tier
  */
  async init(): Promise<TierResult> {
    this.tier = await getGPUTier({ benchmarksURL: this.gl.assetsPath + 'benchmarks' })

    return this.tier
  }
}
