# Assets

`Scenes/Assets.ts` runs inside the render worker and splits loading in two: `load()` is awaited before the first render, `loadAsync()` fires after shader compilation. The last argument of `customLoader(path, loader, onLoad, dependencies)` decides the bucket:

- `'all'`: always mandatory, blocks first paint;
- `['sceneName', …]`: mandatory only when one of those scenes is present in the DOM;
- `false`: always async;
- `'dynamic'`: used internally for assets read from the page, always mandatory.

Paths are built from `this.path`, which main-thread `Gl` resolves to an absolute URL (`new URL(assetsPath, window.location.href).href`) before passing it to the worker so relative paths (`textures/noise.webp`, `basis/`, `draco/gltf/`) resolve identically in dev and production worker bundles.

`Assets` is built inside the worker after `renderer.init()`, so `KTX2Loader.detectSupport()` can read the backend. The image, GLTF, KTX2 and Draco loaders are ready to use:

- `imageBitmapLoader` (`Scenes/Assets/ImageBitmapLoader.ts`) wraps three's `ImageBitmapLoader` and returns a `THREE.Texture` holding the decoded `ImageBitmap`, keeping image decoding off the main thread. The bitmap is flipped at decode (`imageOrientation: 'flipY'`, `premultiplyAlpha: 'none'`) and the texture has `flipY = false`, so setting `flipY` or `premultiplyAlpha` on one of these textures has no effect on the WebGL fallback — author the file the way it should be sampled instead.
- `ktx2Loader` uses the Basis transcoder in `static/basis/`
- `dracoLoader` uses the WASM decoder in `static/draco/gltf/`
- `gltfLoader` has both attached, so compressed textures and Draco meshes in a `.glb` just work

`Assets.dispose()` terminates the `dracoLoader` and `ktx2Loader` worker pools on `gl.destroy()`.

## Dynamic assets

The main thread (`DomManager.collectDynamicTextures()`) scans `[data-gl-texture-src]` elements and sends their raw key and resolved absolute URL to the worker on `init` and `replace`. `Assets.loadDynamic()` reserves a `Texture` (or `CompressedTexture` for `.ktx2`) under `this.textures[key]` and loads the URL with `ktx2Loader` or `imageBitmapLoader`. Already loaded keys are skipped.

Video textures (`[data-gl-video-src]` / `VideoTexture`) are omitted in the worker-only branch because `HTMLVideoElement` is not available inside workers.

## Page transitions

`checkSceneDependenciesLoaded(['sceneName'], dynamicTextures)` loads the new page's dynamic textures, then awaits the mandatory assets and the async assets of those scenes. `Manager.replace()` calls it before building the new scenes.

## Progress

`onProgress` is called with `loaded / total` for each mandatory asset on the first load only. `WorkerGl` maps it onto the asset share of the loading progress and posts `{ type: 'progress', progress }` to the main thread.
