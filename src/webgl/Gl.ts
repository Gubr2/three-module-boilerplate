import WebGL from 'three/addons/capabilities/WebGL.js'
import * as THREE from 'three'
import gsap from 'gsap'
import ScrollTrigger from 'gsap/ScrollTrigger'

import Renderer from './Renderer'

import Time from './Utils/Time'
import Sizes from './Utils/Sizes'
import Mouse from './Utils/Mouse'
import ShaderChunks from './Utils/ShaderChunks'
import Dispose from './Utils/Dispose'
import Misc from './Utils/Misc'
import Performance from './Utils/Performance'
import Debug from './Utils/Debug'

import Assets from './Scenes/Assets'
import Manager from './Scenes/Manager'
import Materials from './Scenes/Materials'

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
  isCompiling: boolean = false
  didResizedBeforeWebglLoaded: boolean = false
  canvases!: HTMLCanvasElement[]
  assetsPath!: string
  time!: Time
  sizes!: Sizes
  mouse!: Mouse
  shaderChunks!: ShaderChunks
  dispose!: Dispose
  renderer!: Renderer
  scene!: THREE.Scene
  camera!: THREE.Camera
  manager!: Manager
  assets!: Assets
  misc!: Misc
  performance!: Performance
  debug?: Debug
  materials!: Materials
  events!: Record<string, () => void>
  progress: number = 0
  progressWeights = { assets: 0.6, compile: 0.4 }
  onProgress?: (_progress: number) => void
  onReady?: () => void

  // Change before production to remove debug and all its dependencies from being imported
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
      WebGL 2.0 Check
    */
    if (!WebGL.isWebGL2Available()) {
      console.warn('[WebGL] [   (╯︵╰,)   ] -', 'WebGL 2.0 is not available - initializing fallback.')

      document.documentElement.classList.add('webgl-not-available')

      this.setProgress(1)

      return
    }

    this.setProgress(0)

    /*
      Get Debug
    */
    this.urlParams = new URLSearchParams(window.location.search)
    this.isDebug = this.urlParams.has('debug') && !this.isProd

    /*
      Flags
    */
    this.isLoaded = false
    this.didResizedBeforeWebglLoaded = false

    /*
      Canvases
    */
    this.canvases = this.params?.canvases ?? []
    this.assetsPath = this.params?.assetsPath ?? ''

    /*
      Performance
    */
    this.performance = new Performance()
    await this.performance.init()

    /*
      Utils
    */
    this.time = new Time()
    this.sizes = new Sizes()
    this.mouse = new Mouse()
    this.shaderChunks = new ShaderChunks()
    this.dispose = new Dispose()
    this.misc = new Misc()

    /*
      Scene & Camera
    */
    this.scene = new THREE.Scene()
    this.scene.name = 'Main Scenes Composer (this.gl.scene)'
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

    /*
      Renderer
    */
    this.renderer = new Renderer()

    /*
      Debug
    */
    if (this.isDebug) this.debug = new Debug()

    /*
      Scene Manager
    */
    this.manager = new Manager()

    /*
      Materials
    */
    this.materials = new Materials()

    /*
      Functions
    */
    this.events = {
      resize: () => {
        this.resize()

        if (!this.isLoaded) {
          this.didResizedBeforeWebglLoaded = true
        }
      },
      update: () => this.update(),
    }

    window.addEventListener('resize', this.events.resize)

    /*
      Load
    */
    void this.load()
  }

  async load(): Promise<void> {
    await this.debug?.ready

    /*
      Assets
    */
    this.assets = new Assets()
    this.assets.onProgress = (_progress) => this.setProgress(_progress * this.progressWeights.assets)

    await this.assets.load()

    this.setProgress(this.progressWeights.assets)

    await this.init()

    this.isLoaded = true

    this.onReady?.()

    /*
      Fix accidental rescale before webgl is loaded
    */
    if (this.didResizedBeforeWebglLoaded) {
      this.resize()
    } else {
      ScrollTrigger.refresh()
    }
  }

  async init(): Promise<void> {
    /*
      Add scenes
    */
    this.manager.init()

    /*
      Precompile active scenes
    */
    await this.renderer.compile((_progress) => this.setProgress(this.progressWeights.assets + _progress * this.progressWeights.compile))

    this.setProgress(1)

    if (this.isDebug) console.log('[WebGL] [  W O R L D  ] -', 'Compiled')

    /*
      Load async assets after compilation
    */
    this.assets.loadAsync()

    /*
      Start tick
    */
    gsap.ticker.add(this.events.update)

    if (this.isDebug) console.log('[WebGL] [ █ █ █ █ █ █ ] -', 'Initialized')
  }

  /*
    Progress
  */
  setProgress(_progress: number): void {
    this.progress = _progress

    this.onProgress?.(this.progress)
  }

  update(): void {
    if (this.isLoaded && !this.isCompiling) {
      this.debug?.stats.begin()

      this.time.update()
      this.manager.update()
      this.renderer.update()
      this.mouse.update()

      this.debug?.stats.end()
    }
  }

  destroy(): void {
    this.isLoaded = false

    if (this.events) {
      gsap.ticker.remove(this.events.update)
      window.removeEventListener('resize', this.events.resize)
    }

    this.manager?.destroy()
    this.mouse?.dispose()
    this.renderer?.instance.dispose()

    instance = null
  }

  resize(): void {
    this.sizes.resize()

    if (this.isLoaded) {
      this.renderer.resize()
      this.manager.resize()
    }

    this.mouse.resize()

    ScrollTrigger.refresh()
  }
}
