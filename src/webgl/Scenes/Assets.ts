import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { ImageBitmapLoader } from './Assets/ImageBitmapLoader'
// import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js'
// import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js'
// import { FontLoader } from 'three/examples/jsm/loaders/FontLoader.js'

import Gl from '../Gl'
import type Sizes from '../Utils/Sizes'

type Dependencies = 'all' | string[] | false | 'dynamic'

export default class Assets {
  gl: Gl
  imageBitmapLoader: ImageBitmapLoader
  ktx2Loader: KTX2Loader
  dracoLoader: DRACOLoader
  gltfLoader: GLTFLoader
  // hdrLoader: HDRLoader
  // exrLoader: EXRLoader
  // fontLoader: FontLoader

  path: string

  models: Record<string, any>
  textures: Record<string, THREE.Texture>
  hdris: Record<string, THREE.Texture>
  fonts: Record<string, any>
  videos: Record<string, any>

  deviceSpecificVariables: {
    videos: {
      breakpoint: keyof Sizes['breakpoints']
      selector: string
    }[]
  }

  promises: Promise<void>[]
  promisesProgress: number
  promisesAsync: {
    dependencies: Dependencies
    loader: () => Promise<void>
  }[]
  promisesAsyncProgress: number
  sortedAsyncPromises: Record<string, Promise<void>[]>
  onProgress?: (_progress: number) => void

  constructor() {
    this.gl = new Gl()

    /* 
      Path
    */
    this.path = this.gl.assetsPath

    /* 
      Loaders
    */
    this.imageBitmapLoader = new ImageBitmapLoader()
    this.ktx2Loader = new KTX2Loader().setTranscoderPath(this.path + 'basis/').detectSupport(this.gl.renderer.instance)
    this.dracoLoader = new DRACOLoader().setDecoderPath(this.path + 'draco/gltf/')
    this.gltfLoader = new GLTFLoader().setKTX2Loader(this.ktx2Loader).setDRACOLoader(this.dracoLoader)
    // this.hdrLoader = new HDRLoader()
    // this.exrLoader = new EXRLoader()
    // this.fontLoader = new FontLoader()

    /* 
      Assets
    */
    this.models = {}
    this.textures = {}
    this.videos = {}
    this.hdris = {}
    this.fonts = {}

    /*
      Device Specific Variables
    */
    this.deviceSpecificVariables = {
      videos: [],
    }

    /* 
      Promises
    */
    this.promises = []
    this.promisesProgress = 0

    this.promisesAsync = []
    this.promisesAsyncProgress = 0

    this.sortedAsyncPromises = {}
  }

  load() {
    return new Promise<void>(async (_resolve) => {
      /* 
        Textures
      */
      this.customLoader(
        this.path + 'textures/noise.webp',
        this.imageBitmapLoader,
        (_result: THREE.Texture) => {
          this.textures.noise = _result
          this.textures.noise.wrapS = THREE.RepeatWrapping
          this.textures.noise.wrapT = THREE.RepeatWrapping
        },
        'all',
      )

      /* 
        Load Dynamic
      */
      this.loadDynamic()

      /* 
        Await
      */
      await Promise.all(this.promises)

      _resolve()

      if (this.gl.isDebug) console.log('[WebGPU] [ █ █ █ █     ] -', 'Assets loaded')
    })
  }

  loadAsync() {
    const promisesAsync = this.promisesAsync.map((_asyncAsset) => _asyncAsset.loader()) // Async promises needs to be called manually, thats why they are placed in arrow functions

    // Sort async promises based on dependencies
    this.sortedAsyncPromises = this.sortAsyncPromisesBasedOnDependencies(promisesAsync)

    // Listen to all async promises
    Promise.all(promisesAsync).then(() => {
      if (this.gl.isDebug) console.log('[WebGPU] [  A S Y N C  ] -', 'Async assets loaded')
    })

    // Listen to all promises together
    // ↳ For preloader hiding and transition – to make sure, everything is loaded
    Promise.all([...this.promises, ...promisesAsync]).then(() => {
      if (this.gl.isDebug) console.log('[WebGPU] [    A L L    ] -', 'All assets loaded')
    })
  }

  /*
    Dynamic
  */
  loadDynamic() {
    document.querySelectorAll('[data-gl-texture-src]').forEach((_element) => {
      const src = _element.getAttribute('data-gl-texture-src')

      if (!src) return
      if (this.textures[src]) return

      const isKtx2 = /\.ktx2(?:[?#]|$)/i.test(src)

      this.textures[src] = isKtx2 ? new THREE.CompressedTexture([], 0, 0) : new THREE.Texture()

      this.customLoader(
        src,
        isKtx2 ? this.ktx2Loader : this.imageBitmapLoader,
        (_result: THREE.Texture) => {
          this.textures[src].copy(_result)
          this.textures[src].colorSpace = THREE.SRGBColorSpace
          this.textures[src].anisotropy = this.gl.renderer.instance.getMaxAnisotropy()
        },
        'dynamic',
      )
    })

    document.querySelectorAll('[data-gl-video-src]').forEach((_element) => {
      const src = _element.getAttribute('data-gl-video-src')

      if (!src) return
      if (this.videos[src]) return
      if (this.deviceSpecificVariables.videos.some((_video) => this.gl.sizes.width < this.gl.sizes.breakpoints[_video.breakpoint] && _element.matches(_video.selector))) return

      this.videos[src] = new THREE.VideoTexture(document.createElement('video'))

      this.customVideoLoader(
        src,
        undefined,
        (_result: THREE.VideoTexture) => {
          _result.generateMipmaps = false
          _result.colorSpace = THREE.SRGBColorSpace
          _result.anisotropy = this.gl.renderer.instance.getMaxAnisotropy()
          _result.image.loop = true
        },
        'dynamic',
        this.videos[src],
      )
    })
  }

  private checkIfMandatory(_sceneDependencies: Dependencies) {
    if (_sceneDependencies === 'all' || _sceneDependencies === 'dynamic') {
      return true
      // Scene dependency must be placed in an array
    } else if (Array.isArray(_sceneDependencies)) {
      return _sceneDependencies.some((_item) => this.gl.manager.sceneDoms.some((_scene) => _scene.name === _item))
    } else {
      // By default, every asset is loaded async
      // ↳ This forces me to set assets dependency for each scene
      return false
    }
  }

  /* 
    Can be used to check if all async dependencies are loaded
    ↳ For example during page transitions
  */
  async checkSceneDependenciesLoaded(_scenes: string[]) {
    this.loadDynamic()

    await Promise.all([...this.promises, ..._scenes.flatMap((_scene) => this.sortedAsyncPromises[_scene] ?? [])])
  }

  /* 
    Sorts async promises 
    ↳ Runs automatically in the load method    
  */
  private sortAsyncPromisesBasedOnDependencies(_promisesAsync: Promise<void>[]) {
    const sortedAsyncPromises: Record<string, Promise<void>[]> = {}

    _promisesAsync.forEach((_promise, _index) => {
      // Check if
      if (!Array.isArray(this.promisesAsync[_index].dependencies)) return

      this.promisesAsync[_index].dependencies.forEach((_dependency) => {
        if (!sortedAsyncPromises[_dependency]) {
          sortedAsyncPromises[_dependency] = []
        }
        sortedAsyncPromises[_dependency].push(_promise)
      })
    })

    return sortedAsyncPromises
  }

  /* 
    Adjustable custom loader that works with most of threejs loaders
    ↳ Logs progress
    ↳ Sorts mandatory assets for first load vs async assets based on scene dependencies
  */
  private customLoader(_path: string, _loader: any, _target: (result: any, isMandatory: boolean) => void, _sceneDependencies: Dependencies) {
    /* 
      Check if mandatory
    */
    const isMandatory = this.checkIfMandatory(_sceneDependencies)

    /* 
      Load
    */
    const loader = () =>
      new Promise<void>((_resolve) => {
        _loader.load(
          _path,
          async (_result: any) => {
            // Target
            _target(_result, isMandatory)

            // Log progress
            if (isMandatory) {
              this.logProgress(_path)
            } else {
              this.logAsyncProgress(_path)
            }

            // Resolve promise
            _resolve()
          },
          undefined,
          (_error: any) => {
            console.error(_error)
          },
        )
      })

    /* 
      Resolve
    */
    if (isMandatory) {
      const promise = loader()
      this.promises.push(promise)
      // return promise
    } else {
      this.promisesAsync.push({
        dependencies: _sceneDependencies,
        loader: loader,
      })
    }
  }

  customVideoLoader(_mandatoryPath: string, _asyncHighQualityPath: string | undefined, _target: (result: THREE.VideoTexture, isMandatory: boolean) => void, _sceneDependencies: Dependencies, _reservedTexture?: THREE.VideoTexture) {
    const isMandatory = this.checkIfMandatory(_sceneDependencies)

    const loader = () =>
      new Promise<void>(async (_resolve, _reject) => {
        const video: HTMLVideoElement = _reservedTexture?.image ?? document.createElement('video')
        video.preload = 'auto'
        video.muted = true
        video.playsInline = true

        try {
          const responseMandatory = await fetch(_mandatoryPath)
          const blobMandatory = await responseMandatory.blob()

          video.src = URL.createObjectURL(blobMandatory)

          if (video.readyState < 1) {
            await new Promise((_loaded) => {
              video.addEventListener('loadedmetadata', _loaded, { once: true })
              video.addEventListener('error', _loaded, { once: true })
            })
          }

          const texture = _reservedTexture ?? new THREE.VideoTexture(video)
          texture.needsUpdate = true

          _target(texture, isMandatory)

          if (isMandatory) {
            this.logProgress(_mandatoryPath)
          } else {
            this.logAsyncProgress(_mandatoryPath)
          }

          _resolve()

          /*
            Load Async HQ
          */
          if (_asyncHighQualityPath) {
            const responseHQ = await fetch(_asyncHighQualityPath)
            const blobHQ = await responseHQ.blob()

            const savedTime = video.currentTime

            video.src = URL.createObjectURL(blobHQ)

            video.currentTime = savedTime
          }
        } catch (_error) {
          console.error(_error)
          _reject(_error)
          return
        }
      })

    if (isMandatory) {
      this.promises.push(loader())
    } else {
      this.promisesAsync.push({
        dependencies: _sceneDependencies,
        loader: loader,
      })
    }
  }

  private logProgress(_path: string) {
    this.promisesProgress++

    if (!this.gl.isLoaded) this.onProgress?.(this.promisesProgress / this.promises.length)

    if (this.gl.isDebug) console.info(`[WebGPU] [ ${this.promisesProgress}/${this.promises.length} asset loaded ] -`, _path)
  }

  private logAsyncProgress(_path: string) {
    this.promisesAsyncProgress++

    if (this.gl.isDebug) console.info(`[WebGPU] [ ${this.promisesAsyncProgress}/${this.promisesAsync.length} async asset loaded ] -`, _path)
  }
}
