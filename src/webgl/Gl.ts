import WebGL from 'three/addons/capabilities/WebGL.js'
import gsap from 'gsap'
import ScrollTrigger from 'gsap/ScrollTrigger'

import Time from './Utils/Time'
import Sizes from './Utils/Sizes'
import Mouse from './Utils/Mouse'
import Performance from './Utils/Performance'
import DomManager from './Dom/DomManager'
import type { MainToWorkerMessage, WorkerToMainMessage } from './Worker/Protocol'

interface Params {
  canvases: HTMLCanvasElement[]
  assetsPath?: string
}

let instance: Gl | null = null

export default class Gl {
  urlParams!: URLSearchParams
  isDebug: boolean = false
  params?: Params
  isLoaded: boolean = false
  isWorkerBusy: boolean = false
  didResizedBeforeWebglLoaded: boolean = false
  canvases!: HTMLCanvasElement[]
  assetsPath!: string
  time!: Time
  sizes!: Sizes
  mouse!: Mouse
  performance!: Performance
  manager!: DomManager
  worker: Worker | null = null
  events!: {
    resize: () => void
    update: () => void
    workerMessage: (_event: MessageEvent<WorkerToMainMessage>) => void
  }
  progress: number = 0
  onProgress?: (_progress: number) => void
  onReady?: () => void
  isProd: boolean = false

  constructor(_params?: Params) {
    /*
      Singleton
    */
    if (instance) {
      return instance
    }

    instance = this

    /*
      Params
    */
    this.params = _params
  }

  async setup(): Promise<void> {
    /*
      Capability Check
    */
    if (!WebGL.isWebGL2Available() || typeof Worker === 'undefined' || typeof HTMLCanvasElement.prototype.transferControlToOffscreen !== 'function') {
      console.warn('[WebGPU] [   (╯︵╰,)   ] -', 'WebGL 2.0 or OffscreenCanvas Worker is not available - initializing fallback.')

      document.documentElement.classList.add('webgl-not-available')

      this.setProgress(1)

      return
    }

    this.setProgress(0)

    /*
      Debug
    */
    this.urlParams = new URLSearchParams(window.location.search)
    this.isDebug = this.urlParams.has('debug') && !this.isProd

    /*
      Flags
    */
    this.isLoaded = false
    this.isWorkerBusy = false
    this.didResizedBeforeWebglLoaded = false

    /*
      Canvases & Paths
    */
    this.canvases = this.params?.canvases ?? []
    this.assetsPath = new URL(this.params?.assetsPath ?? '', new URL('./', window.location.origin + window.location.pathname)).href

    /*
      Performance
    */
    this.performance = new Performance()
    await this.performance.init()

    if (this.isDebug) {
      console.log('[WebGPU] [  G P U  ] -', `Tier ${this.performance.tier?.tier} (${this.performance.tier?.type})`, this.performance.tier?.gpu ?? 'unknown GPU', this.performance.tier)
    }

    /*
      Utils
    */
    this.time = new Time()
    this.sizes = new Sizes()
    this.mouse = new Mouse()

    /*
      DOM Manager
    */
    this.manager = new DomManager()

    /*
      Canvas CSS Sizes
    */
    this.resizeCanvases()

    /*
      Events
    */
    this.events = {
      resize: () => {
        this.resize()

        if (!this.isLoaded) {
          this.didResizedBeforeWebglLoaded = true
        }
      },
      update: () => this.update(),
      workerMessage: (_event: MessageEvent<WorkerToMainMessage>) => this.onWorkerMessage(_event.data),
    }

    window.addEventListener('resize', this.events.resize)

    /*
      Worker
    */
    const offscreenCanvases = this.canvases.map((_canvas) => _canvas.transferControlToOffscreen())

    this.worker = new Worker(new URL('./Worker/Entry.ts', import.meta.url), { type: 'module' })
    this.worker.addEventListener('message', this.events.workerMessage)

    this.postToWorker(
      {
        type: 'init',
        canvases: offscreenCanvases,
        assetsPath: this.assetsPath,
        isDebug: this.isDebug,
        isProd: this.isProd,
        sizes: this.sizes.getSnapshot(),
        tier: this.performance.tier,
        sceneDoms: this.manager.getInitStates(),
        dynamicTextures: this.manager.collectDynamicTextures(),
      },
      offscreenCanvases,
    )
  }

  /*
    Worker Messaging
  */
  postToWorker(_message: MainToWorkerMessage, _transfer?: Transferable[]): void {
    if (!this.worker) return

    if (_transfer) this.worker.postMessage(_message, _transfer)
    else this.worker.postMessage(_message)
  }

  onWorkerMessage(_message: WorkerToMainMessage): void {
    if (_message.type === 'progress') {
      this.setProgress(_message.progress)
    } else if (_message.type === 'ready') {
      this.isLoaded = true

      gsap.ticker.add(this.events.update)

      this.onReady?.()

      if (this.didResizedBeforeWebglLoaded) {
        this.resize()
      } else {
        ScrollTrigger.refresh()
      }
    } else if (_message.type === 'frameDone') {
      this.isWorkerBusy = false
    } else if (_message.type === 'replaced') {
      this.manager.resolveReplace(_message.lockedIds)
    }
  }

  /*
    Progress
  */
  setProgress(_progress: number): void {
    this.progress = _progress

    this.onProgress?.(this.progress)
  }

  /*
    Update
  */
  update(): void {
    if (!this.isLoaded) return

    this.time.update()
    this.mouse.update()

    if (this.isWorkerBusy) return

    this.isWorkerBusy = true

    this.postToWorker({
      type: 'frame',
      elapsed: this.time.elapsed,
      delta: this.time.delta,
      mouse: this.mouse.getSnapshot(),
      scenes: this.manager.getFrameStates(),
    })
  }

  /*
    Resize
  */
  resizeCanvases(): void {
    this.canvases.forEach((_canvas) => {
      _canvas.style.width = `${this.sizes.width}px`
      _canvas.style.height = `${this.sizes.height}px`
    })
  }

  resize(): void {
    this.sizes.resize()
    this.resizeCanvases()

    if (this.isLoaded) {
      this.manager.resize()
    }

    this.mouse.resize()

    ScrollTrigger.refresh()

    if (this.isLoaded) {
      this.postToWorker({
        type: 'resize',
        sizes: this.sizes.getSnapshot(),
        scenes: this.manager.getResizeStates(),
      })
    }
  }

  /*
    Destroy
  */
  destroy(): void {
    this.isLoaded = false
    this.isWorkerBusy = false

    if (this.events) {
      gsap.ticker.remove(this.events.update)
      window.removeEventListener('resize', this.events.resize)
      this.worker?.removeEventListener('message', this.events.workerMessage)
    }

    this.manager?.destroy()
    this.mouse?.dispose()

    if (this.worker) {
      this.postToWorker({ type: 'destroy' })
      this.worker.terminate()
      this.worker = null
    }

    instance = null
  }
}
