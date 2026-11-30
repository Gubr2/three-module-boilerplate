import * as THREE from 'three/webgpu'

import Gl from './Gl'
import type _Scene from './Scenes/Instances/_Scene'

type LayerCanvas = {
  layer: number
  element: HTMLCanvasElement
  target: THREE.CanvasTarget
  ctx: ImageBitmapRenderingContext | CanvasRenderingContext2D | null
  isCleared: boolean
}

type CompileCounter = {
  total: number
  counted: WeakSet<object>
}

type CompileProgress = {
  done: number
  total: number
  onProgress: (_progress: number) => void
}

export default class Renderer {
  gl: Gl
  instance: THREE.WebGPURenderer
  isMultiCanvas: boolean
  isCleared: boolean = false
  compileCamera: THREE.Camera

  offscreenCanvas: OffscreenCanvas | null = null
  offscreenTarget?: THREE.CanvasTarget
  canUseBitmapTransfer: boolean = false
  isWebGPU: boolean = false
  layerCanvases: LayerCanvas[] = []

  compilations = new WeakMap<object, Promise<void>>()
  compileCounter: CompileCounter | null = null
  compileProgress: CompileProgress | null = null
  deferredScenes: _Scene[] = []
  compileQueue: Promise<void> = Promise.resolve()

  constructor() {
    this.gl = new Gl()

    /*
      Canvas Mode
    */
    this.isMultiCanvas = this.gl.canvases.length > 1

    if (this.isMultiCanvas) this.setOffscreenCanvas()

    /*
      Instance
    */
    this.instance = new THREE.WebGPURenderer({
      canvas: this.isMultiCanvas ? ((this.offscreenCanvas ?? undefined) as HTMLCanvasElement | undefined) : this.gl.canvases[0],
      powerPreference: 'high-performance',
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
    })

    this.instance.debug.checkShaderErrors = !this.gl.isProd

    this.instance.setPixelRatio(this.gl.sizes.pixelRatio)
    this.instance.setSize(this.gl.sizes.width, this.gl.sizes.height, !this.isMultiCanvas)

    /*
      Compile Camera
    */
    this.compileCamera = this.gl.camera.clone()
    this.compileCamera.layers.enableAll()

    /*
      Layer Canvases
    */
    if (this.isMultiCanvas) {
      this.offscreenTarget = this.instance.getCanvasTarget()

      this.layerCanvases = this.gl.canvases.map((_element, _index) => ({ layer: _index, element: _element, target: new THREE.CanvasTarget(_element), ctx: null, isCleared: false }))

      this.layerCanvases.forEach((_canvas) => this.resizeLayerCanvas(_canvas))
    } else {
      this.gl.camera.layers.enableAll()
    }
  }

  /*
    Init
  */
  async init() {
    await this.instance.init()

    if (!this.isMultiCanvas) return

    this.isWebGPU = 'isWebGPUBackend' in this.instance.backend

    if (this.isWebGPU) return

    this.layerCanvases.forEach((_canvas) => (_canvas.ctx = this.getCopyCtx(_canvas.element)))
  }

  setOffscreenCanvas() {
    if (typeof OffscreenCanvas === 'undefined') return

    this.offscreenCanvas = new OffscreenCanvas(this.gl.sizes.width * this.gl.sizes.pixelRatio, this.gl.sizes.height * this.gl.sizes.pixelRatio)

    this.canUseBitmapTransfer = typeof this.offscreenCanvas.transferToImageBitmap === 'function' && typeof ImageBitmapRenderingContext !== 'undefined'
  }

  getCopyCtx(_canvas: HTMLCanvasElement) {
    if (this.canUseBitmapTransfer) {
      const ctx = _canvas.getContext('bitmaprenderer')

      if (ctx) return ctx

      this.canUseBitmapTransfer = false
    }

    return _canvas.getContext('2d')
  }

  /*
    Compile
  */
  async compile(_onProgress?: (_progress: number) => void) {
    const start = performance.now()

    if (_onProgress) {
      this.compileProgress = { done: 0, total: await this.countCompilations(), onProgress: _onProgress }
    }

    await this.compileMandatory()

    this.compileProgress = null

    if (this.gl.isDebug) console.log('[WebGPU] [ C O M P I L E D ] -', 'Mandatory scenes and composite compiled', `(${(performance.now() - start).toFixed(1)}ms)`)

    void this.compileDeferred()
  }

  async compileMandatory() {
    const hiddenScenes = this.showHiddenScenes(Object.values(this.gl.manager.sceneInstances))

    this.deferredScenes = []

    for (const key in this.gl.manager.sceneInstances) {
      const scene = this.gl.manager.sceneInstances[key]

      if (scene.params.deferredCompile) {
        this.deferredScenes.push(scene)

        continue
      }

      await scene.compile()
    }

    await this.compileScene(this.gl.scene, this.compileCamera, null)

    this.restoreHiddenScenes(hiddenScenes)
  }

  showHiddenScenes(_scenes: _Scene[]) {
    const hiddenScenes = _scenes.filter((_scene) => _scene.state.isResponsiveVisible && !_scene.renderPlane.visible)

    hiddenScenes.forEach((_scene) => (_scene.renderPlane.visible = true))

    return hiddenScenes
  }

  restoreHiddenScenes(_scenes: _Scene[]) {
    const sceneInstances = Object.values(this.gl.manager.sceneInstances)

    _scenes.forEach((_scene) => {
      if (sceneInstances.includes(_scene)) _scene.updateIsRendering(_scene.state.isRendering)
    })
  }

  /*
    Compile Deferred
  */
  async compileDeferred() {
    const scenes = this.deferredScenes

    this.deferredScenes = []

    if (!scenes.length) return

    const start = performance.now()

    for (const scene of scenes) {
      if (!Object.values(this.gl.manager.sceneInstances).includes(scene)) continue

      await scene.compile()
    }

    if (this.gl.isDebug) console.log('[WebGPU] [ C O M P I L E D ] -', 'Deferred scenes compiled', `(${(performance.now() - start).toFixed(1)}ms)`)
  }

  /*
    Compile Count
  */
  async countCompilations() {
    this.compileCounter = { total: 0, counted: new WeakSet() }

    await this.compileMandatory()

    const total = this.compileCounter.total

    this.compileCounter = null

    return total
  }

  compileOnce(_key: object, _compile: () => Promise<void>) {
    if (this.compileCounter) {
      if (this.compilations.has(_key) || this.compileCounter.counted.has(_key)) return Promise.resolve()

      this.compileCounter.counted.add(_key)

      return _compile()
    }

    const compilation = this.compilations.get(_key) ?? _compile()

    this.compilations.set(_key, compilation)

    return compilation
  }

  compileScene(_scene: THREE.Object3D, _camera: THREE.Camera, _target: THREE.RenderTarget | null) {
    if (this.compileCounter) {
      this.compileCounter.total++

      return Promise.resolve()
    }

    const compilation = this.compileQueue.then(() => this.runCompileScene(_scene, _camera, _target))

    this.compileQueue = compilation.catch(() => undefined)

    return compilation
  }

  async runCompileScene(_scene: THREE.Object3D, _camera: THREE.Camera, _target: THREE.RenderTarget | null) {
    const start = performance.now()

    this.instance.setRenderTarget(_target)

    await this.instance.compileAsync(_scene, _camera)

    this.instance.setRenderTarget(null)

    if (this.compileProgress) {
      this.compileProgress.done++
      this.compileProgress.onProgress(Math.min(1, this.compileProgress.done / this.compileProgress.total))
    }

    if (this.gl.isDebug) console.info('[WebGPU] [ Compile ] -', _scene.name || _scene.type, _target ? 'render target' : 'canvas', `(${(performance.now() - start).toFixed(1)}ms)`)
  }

  /*
    Update
  */
  update() {
    const compileTarget = this.instance.getRenderTarget()

    this.instance.setRenderTarget(null)

    for (const key in this.gl.manager.sceneInstances) {
      this.gl.manager.sceneInstances[key].renderPipeline()
    }

    if (this.isMultiCanvas) {
      this.layerCanvases.forEach((_canvas) => this.updateLayerCanvas(_canvas))
    } else {
      this.updateCanvas()
    }

    this.instance.setRenderTarget(compileTarget)
  }

  updateCanvas() {
    const isRendering = this.hasActiveScene()

    if (!isRendering && this.isCleared) return

    this.instance.setRenderTarget(null)

    if (isRendering) this.instance.render(this.gl.scene, this.gl.camera)
    else this.instance.clear()

    this.isCleared = !isRendering
  }

  /*
    Layer Canvases
  */
  updateLayerCanvas(_canvas: LayerCanvas) {
    const isRendering = this.hasActiveScene(_canvas.layer)

    if (!isRendering && _canvas.isCleared) return

    this.instance.setRenderTarget(null)

    if (this.isWebGPU) this.drawWebGPU(_canvas, isRendering)
    else this.drawWebGL(_canvas, isRendering)

    _canvas.isCleared = !isRendering
  }

  drawWebGPU(_canvas: LayerCanvas, _isRendering: boolean) {
    this.instance.setCanvasTarget(_canvas.target)

    if (_isRendering) this.renderLayer(_canvas.layer)
    else this.instance.clear(true, false, false)

    if (this.offscreenTarget) this.instance.setCanvasTarget(this.offscreenTarget)
  }

  drawWebGL(_canvas: LayerCanvas, _isRendering: boolean) {
    if (_isRendering) {
      this.renderLayer(_canvas.layer)
      this.copyOffscreenTo(_canvas)
    } else {
      this.clearCopy(_canvas)
    }
  }

  copyOffscreenTo(_canvas: LayerCanvas) {
    if (_canvas.ctx instanceof ImageBitmapRenderingContext && this.offscreenCanvas) {
      _canvas.ctx.transferFromImageBitmap(this.offscreenCanvas.transferToImageBitmap())
    } else if (_canvas.ctx instanceof CanvasRenderingContext2D) {
      _canvas.ctx.globalCompositeOperation = 'copy'
      _canvas.ctx.drawImage(this.instance.domElement as unknown as CanvasImageSource, 0, 0, _canvas.element.width, _canvas.element.height)
    }
  }

  clearCopy(_canvas: LayerCanvas) {
    if (_canvas.ctx instanceof ImageBitmapRenderingContext) {
      _canvas.ctx.transferFromImageBitmap(null)
    } else if (_canvas.ctx instanceof CanvasRenderingContext2D) {
      _canvas.ctx.clearRect(0, 0, _canvas.element.width, _canvas.element.height)
    }
  }

  renderLayer(_layer: number) {
    this.gl.camera.layers.set(_layer)
    this.instance.render(this.gl.scene, this.gl.camera)
  }

  hasActiveScene(_layer?: number) {
    for (const key in this.gl.manager.sceneInstances) {
      const scene = this.gl.manager.sceneInstances[key]

      if ((_layer === undefined || (scene.params.layer ?? 0) === _layer) && scene.state.isRendering) return true
    }

    return false
  }

  resizeLayerCanvas(_canvas: LayerCanvas) {
    _canvas.target.setDrawingBufferSize(this.gl.sizes.width, this.gl.sizes.height, this.gl.sizes.pixelRatio)
    _canvas.element.style.width = `${this.gl.sizes.width}px`
    _canvas.element.style.height = `${this.gl.sizes.height}px`
    _canvas.isCleared = false
  }

  /*
    Resize
  */
  resize() {
    this.instance.setPixelRatio(this.gl.sizes.pixelRatio)
    this.instance.setSize(this.gl.sizes.width, this.gl.sizes.height, !this.isMultiCanvas)

    this.layerCanvases.forEach((_canvas) => this.resizeLayerCanvas(_canvas))

    this.isCleared = false
  }
}
