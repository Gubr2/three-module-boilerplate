import * as THREE from 'three/webgpu'

export class ImageBitmapLoader extends THREE.Loader<THREE.Texture> {
  loader: THREE.ImageBitmapLoader

  constructor(_manager?: THREE.LoadingManager) {
    super(_manager)

    this.loader = new THREE.ImageBitmapLoader(_manager).setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none' })
  }

  load(_url: string, _onLoad: (_texture: THREE.Texture) => void, _onProgress?: (_event: ProgressEvent) => void, _onError?: (_error: unknown) => void) {
    this.loader.load(
      _url,
      (_bitmap) => {
        const texture = new THREE.Texture(_bitmap)
        texture.flipY = false
        texture.needsUpdate = true
        _onLoad(texture)
      },
      _onProgress,
      _onError,
    )
  }
}
