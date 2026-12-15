import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { ImageBitmapLoader } from './Assets/ImageBitmapLoader'

import Gl from '../Worker/Gl'
import type { DynamicTexture } from '../Worker/Protocol'

type Dependencies = 'all' | string[] | false | 'dynamic'

export default class Assets {
  gl: Gl
  imageBitmapLoader: ImageBitmapLoader
  ktx2Loader: KTX2Loader
  dracoLoader: DRACOLoader
  gltfLoader: GLTFLoader

  path: string

  models: Record<string, any>
  textures: Record<string, THREE.Texture>
  hdris: Record<string, THREE.Texture>
  fonts: Record<string, any>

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

    /*
      Assets
    */
    this.models = {}
    this.textures = {}
    this.hdris = {}
    this.fonts = {}

    /*
      Promises
    */
    this.promises = []
    this.promisesProgress = 0

    this.promisesAsync = []
    this.promisesAsyncProgress = 0

    this.sortedAsyncPromises = {}
  }

  load(_dynamicTextures: DynamicTexture[] = []) {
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
      this.loadDynamic(_dynamicTextures)

      /*
        Await
      */
      await Promise.all(this.promises)

      _resolve()

      if (this.gl.isDebug) console.log('[WebGPU] [ █ █ █ █     ] -', 'Assets loaded')
    })
  }

  loadAsync() {
    const promisesAsync = this.promisesAsync.map((_asyncAsset) => _asyncAsset.loader())

    this.sortedAsyncPromises = this.sortAsyncPromisesBasedOnDependencies(promisesAsync)

    Promise.all(promisesAsync).then(() => {
      if (this.gl.isDebug) console.log('[WebGPU] [  A S Y N C  ] -', 'Async assets loaded')
    })

    Promise.all([...this.promises, ...promisesAsync]).then(() => {
      if (this.gl.isDebug) console.log('[WebGPU] [    A L L    ] -', 'All assets loaded')
    })
  }

  /*
    Dynamic
  */
  loadDynamic(_dynamicTextures: DynamicTexture[]) {
    _dynamicTextures.forEach((_item) => {
      if (this.textures[_item.key]) return

      const isKtx2 = /\.ktx2(?:[?#]|$)/i.test(_item.url)

      this.textures[_item.key] = isKtx2 ? new THREE.CompressedTexture([], 0, 0) : new THREE.Texture()

      this.customLoader(
        _item.url,
        isKtx2 ? this.ktx2Loader : this.imageBitmapLoader,
        (_result: THREE.Texture) => {
          this.textures[_item.key].copy(_result)
          this.textures[_item.key].colorSpace = THREE.SRGBColorSpace
          this.textures[_item.key].anisotropy = this.gl.renderer.instance.getMaxAnisotropy()
        },
        'dynamic',
      )
    })
  }

  private checkIfMandatory(_sceneDependencies: Dependencies) {
    if (_sceneDependencies === 'all' || _sceneDependencies === 'dynamic') {
      return true
    } else if (Array.isArray(_sceneDependencies)) {
      return _sceneDependencies.some((_item) => this.gl.manager.sceneDoms.some((_scene) => _scene.name === _item))
    } else {
      return false
    }
  }

  async checkSceneDependenciesLoaded(_scenes: string[], _dynamicTextures: DynamicTexture[]) {
    this.loadDynamic(_dynamicTextures)

    await Promise.all([...this.promises, ..._scenes.flatMap((_scene) => this.sortedAsyncPromises[_scene] ?? [])])
  }

  private sortAsyncPromisesBasedOnDependencies(_promisesAsync: Promise<void>[]) {
    const sortedAsyncPromises: Record<string, Promise<void>[]> = {}

    _promisesAsync.forEach((_promise, _index) => {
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

  private customLoader(_path: string, _loader: any, _target: (_result: any, _isMandatory: boolean) => void, _sceneDependencies: Dependencies) {
    const isMandatory = this.checkIfMandatory(_sceneDependencies)

    const loader = () =>
      new Promise<void>((_resolve) => {
        _loader.load(
          _path,
          async (_result: any) => {
            _target(_result, isMandatory)

            if (isMandatory) {
              this.logProgress(_path)
            } else {
              this.logAsyncProgress(_path)
            }

            _resolve()
          },
          undefined,
          (_error: any) => {
            console.error(_error)
          },
        )
      })

    if (isMandatory) {
      const promise = loader()
      this.promises.push(promise)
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

  /*
    Dispose
  */
  dispose() {
    this.dracoLoader.dispose()
    this.ktx2Loader.dispose()
  }
}
