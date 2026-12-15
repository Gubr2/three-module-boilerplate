import * as THREE from 'three/webgpu'
import type { TierResult } from 'detect-gpu'

import Renderer from '../Renderer'
import ShaderChunks from '../Utils/ShaderChunks'
import Dispose from '../Utils/Dispose'
import Misc from '../Utils/Misc'
import Assets from '../Scenes/Assets'
import Manager from '../Scenes/Manager'
import Materials from '../Scenes/Materials'

import WorkerSizes from './Sizes'
import WorkerMouse from './Mouse'
import WorkerPerformance from './Performance'
import WorkerTime from './Time'
import type { DynamicTexture, MouseSnapshot, SceneDomInit, SceneFrameState, SceneResizeState, SizesSnapshot, WorkerToMainMessage } from './Protocol'

interface WorkerGlParams {
  canvases: OffscreenCanvas[]
  assetsPath: string
  isDebug: boolean
  isProd: boolean
  sizes: SizesSnapshot
  tier: TierResult | null
  sceneDoms: SceneDomInit[]
  dynamicTextures: DynamicTexture[]
  postMessage: (_message: WorkerToMainMessage) => void
}

let instance: WorkerGl | null = null

export default class WorkerGl {
  isDebug: boolean = false
  isProd: boolean = false
  isLoaded: boolean = false
  isCompiling: boolean = false
  canvases!: OffscreenCanvas[]
  assetsPath!: string
  time!: WorkerTime
  sizes!: WorkerSizes
  mouse!: WorkerMouse
  performance!: WorkerPerformance
  shaderChunks!: ShaderChunks
  dispose!: Dispose
  misc!: Misc
  renderer!: Renderer
  scene!: THREE.Scene
  camera!: THREE.Camera
  manager!: Manager
  assets!: Assets
  materials!: Materials
  progress: number = 0
  progressWeights = { assets: 0.6, compile: 0.4 }
  postMessage!: (_message: WorkerToMainMessage) => void
  initialSceneDoms: SceneDomInit[] = []
  initialDynamicTextures: DynamicTexture[] = []

  constructor(_params?: WorkerGlParams) {
    /*
      Singleton
    */
    if (instance) {
      return instance
    }

    instance = this

    if (!_params) return

    this.canvases = _params.canvases
    this.assetsPath = _params.assetsPath
    this.isDebug = _params.isDebug
    this.isProd = _params.isProd
    this.postMessage = _params.postMessage
    this.initialSceneDoms = _params.sceneDoms
    this.initialDynamicTextures = _params.dynamicTextures

    this.performance = new WorkerPerformance(_params.tier)
    this.sizes = new WorkerSizes(_params.sizes)
    this.mouse = new WorkerMouse(_params.sizes.width, _params.sizes.height)
    this.time = new WorkerTime()
    this.shaderChunks = new ShaderChunks()
    this.dispose = new Dispose()
    this.misc = new Misc()
  }

  /*
    Setup
  */
  async setup(): Promise<void> {
    this.setProgress(0)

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
      Scene Manager
    */
    this.manager = new Manager(this.initialSceneDoms)

    /*
      Materials
    */
    this.materials = new Materials()

    await this.load()
  }

  async load(): Promise<void> {
    await this.renderer.init()

    /*
      Assets
    */
    this.assets = new Assets()
    this.assets.onProgress = (_progress) => this.setProgress(_progress * this.progressWeights.assets)

    await this.assets.load(this.initialDynamicTextures)

    this.setProgress(this.progressWeights.assets)

    await this.init()

    this.isLoaded = true

    this.postMessage({ type: 'ready' })
  }

  async init(): Promise<void> {
    /*
      Add Scenes
    */
    this.manager.init()

    /*
      Precompile Active Scenes
    */
    await this.renderer.compile((_progress) => this.setProgress(this.progressWeights.assets + _progress * this.progressWeights.compile))

    this.setProgress(1)

    if (this.isDebug) console.log('[WebGPU] [  W O R L D  ] -', 'Compiled')

    /*
      Load Async Assets
    */
    this.assets.loadAsync()

    if (this.isDebug) console.log('[WebGPU] [ █ █ █ █ █ █ ] -', 'Initialized (Worker)')
  }

  /*
    Progress
  */
  setProgress(_progress: number): void {
    this.progress = _progress

    this.postMessage({ type: 'progress', progress: this.progress })
  }

  /*
    Frame
  */
  onFrame(_elapsed: number, _delta: number, _mouse: MouseSnapshot, _scenes: SceneFrameState[]): void {
    if (this.isLoaded && !this.isCompiling) {
      this.time.sync(_elapsed, _delta)
      this.mouse.sync(_mouse)
      this.manager.syncFrame(_scenes)
      this.manager.update()
      this.renderer.update()
    }

    this.postMessage({ type: 'frameDone' })
  }

  /*
    Resize
  */
  onResize(_sizes: SizesSnapshot, _scenes: SceneResizeState[]): void {
    this.sizes.sync(_sizes)

    if (this.isLoaded) {
      this.renderer.resize()
      this.manager.resize(_scenes)
    }
  }

  /*
    Replace
  */
  async onReplace(_sceneDoms: SceneDomInit[], _dynamicTextures: DynamicTexture[]): Promise<void> {
    const lockedIds = await this.manager.replace(_sceneDoms, _dynamicTextures)

    this.postMessage({ type: 'replaced', lockedIds })
  }

  /*
    Destroy
  */
  destroy(): void {
    this.isLoaded = false

    this.manager?.destroy()
    this.assets?.dispose()
    this.renderer?.instance.dispose()

    instance = null
  }
}
