# Assets

`Scenes/Assets.ts` splits loading in two: `load()` is awaited before the first render, `loadAsync()` fires after shader compilation. The last argument of `customLoader(path, loader, onLoad, dependencies)` decides the bucket:

- `'all'`: always mandatory, blocks first paint;
- `['sceneName', …]`: mandatory only when one of those scenes is present in the DOM;
- `false`: always async;
- `'dynamic'`: used internally for assets read from the page, always mandatory.

Paths are built from `this.path`, which is the `assetsPath` passed to `Gl` (empty by default), so they resolve against the host project's public asset root: `static/` here, as in `this.path + 'textures/noise.webp'`.

`Assets` is built in `Gl.load()` after `renderer.init()`, so `KTX2Loader.detectSupport()` can read the backend. The image, GLTF, KTX2 and Draco loaders are ready to use:

- `imageBitmapLoader` (`Scenes/Assets/ImageBitmapLoader.ts`) wraps three's `ImageBitmapLoader` and returns a `THREE.Texture` holding the decoded `ImageBitmap`, keeping image decoding off the main thread. The bitmap is flipped at decode (`imageOrientation: 'flipY'`, `premultiplyAlpha: 'none'`) and the texture has `flipY = false`, so setting `flipY` or `premultiplyAlpha` on one of these textures has no effect on the WebGL fallback — author the file the way it should be sampled instead.
- `ktx2Loader` uses the Basis transcoder in `static/basis/`
- `dracoLoader` uses the WASM decoder in `static/draco/gltf/`, decoded in web workers
- `gltfLoader` has both attached, so compressed textures and Draco meshes in a `.glb` just work

HDR, EXR and Font loaders are commented out in the constructor; uncomment the one you need.

## Dynamic assets

`loadDynamic()` runs inside `load()` and `checkSceneDependenciesLoaded()`. It loads every `[data-gl-texture-src]` (KTX2 when the URL ends in `.ktx2`, a plain texture otherwise) and `[data-gl-video-src]` on the page into `this.textures[src]` and `this.videos[src]`. A texture object is reserved under the URL before it loads, so a scene can take the reference straight away and it fills in when the file arrives. A URL already loaded is skipped.

`deviceSpecificVariables.videos` holds `{ breakpoint, selector }` pairs: a `[data-gl-video-src]` element matching `selector` is skipped below that `Sizes.breakpoints` width.

## Page transitions

`checkSceneDependenciesLoaded(['sceneName'])` loads the new page's dynamic assets, then awaits the mandatory assets and the async assets of those scenes. `Manager.replace()` calls it before building the new scenes.

## Progress

`onProgress` is called with `loaded / total` for each mandatory asset on the first load only. `Gl` maps it onto the asset share of the loading progress.
