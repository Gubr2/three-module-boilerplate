# Port ob2026 WebGL architecture into the boilerplate

Source: `../ob2026/src/webgl` (main, last webgl commit `13ed050`, 26 Nov 2026).
Target: `src/webgl` on `ts-webgpu` (last commit `63cc3fe`, 3 Nov 2026).

## Status

Done on `port-ob2026-architecture`. Changes from the plan below, as decided:

- One canvas draws directly with no copy step. Two or more canvases switch on the ob2026 offscreen setup, with `scene.params.layer` as the canvas index.
- No post-processing: no `RenderPipeline`, FXAA or `postPlane`.
- Host modules replaced with gsap ticker, window resize, `onProgress` / `onReady` and `assetsPath`.
- ob2026's rendering margin (`top bottom` / `bottom top`).
- KawaseBlur left out. three 0.187.0 and detect-gpu added.
- `Scenes/Materials.ts` added with `setSampleMaterial()` on the boilerplate model.
- `updateDom('fixed')` calls `resize()`, so it goes full screen straight away.

Both use `three/webgpu` + TSL, so the core files port directly. The work is separating the generic architecture from ob2026's site-specific scenes, materials and host dependencies.

## What changed in ob2026 (generic, to port)

| Area | Boilerplate today | ob2026 |
| --- | --- | --- |
| Boot | WebGL2 check in constructor, `setup()` sync, `load()` called by `script.ts` | `async setup()` does the check, builds utils, then calls `load()` itself; `load()` awaits `renderer.init()` before constructing `Assets` (KTX2 `detectSupport` needs an initialised renderer) |
| Progress | none | `onProgress` 0 to 1, weighted `assets: 0.6, compile: 0.4` |
| Lifecycle flags | `isLoaded` | `isLoaded`, `isCompiling` (pauses `update()` during recompiles), `isDestroyed` |
| Teardown | none | `Gl.destroy()`, `Manager.destroy()`, unsubscribes tick and resize |
| GPU tier | none | `Utils/Performance.ts` (detect-gpu), `Sizes.getMaxPixelRatio()` caps DPR by tier (1.5 / 1.25 / 1) |
| Output | single canvas, `renderer.render(gl.scene, gl.camera)` | two layered canvases `[data-gl-canvas="0"]` / `="1"`, rendered from one `OffscreenCanvas` renderer via `CanvasTarget`s (WebGPU) or bitmap/2D copy (WebGL backend); canvas 0 goes through a `RenderPipeline` with `pass()` + FXAA, canvas 1 through `camera2` on layer 1; a layer with nothing rendering is cleared once |
| Compilation | loop over `scene.compile()` then `compileAsync(gl.scene)` | `Renderer.compile(onProgress)`: counting pass then real pass, `compileScene()` serialised through `compileQueue`, `compileOnce(key, fn)` cache, `deferredCompile` scenes compiled after first frame, hidden planes temporarily shown so their pipelines are built |
| Inspector | eager import | lazy `import()` only with `?debug`, plus an "Export changes" button that downloads changed parameters as Markdown |
| Manager | `add()`, `dispose()` | adds `replace()` (rescan DOM, await scene assets, dispose, add, recompile) for page transitions, `lockDuringTransition` scenes survive `dispose()`, adds `postPlane` to `gl.scene` when a scene has one, `delete`s disposed instances, `destroy()` |
| `_Scene` params | `dom` required | `layer` (required), `dom?`, `lockDuringTransition?`, `deferredCompile?`; `renderPlane.layers.set(layer)` |
| `_Scene` runtime | n/a | `updateDom(dom \| 'fixed', endDom)` swaps the followed element or detaches to full screen; `killResources()`; `renderingScroll`, `defaultScrollParams`, `defaultScrollResources` kept so scroll triggers can be rebuilt; optional `postPlane` |
| `_Scene.compile()` | `compileAsync` directly | must go through `gl.renderer.compileScene(scene, camera, target)` |
| Assets | GLTF/KTX2 loaders commented out | GLTF + KTX2 (`basis/`) + Draco (`draco/gltf/`) wired; `'dynamic'` dependency loads `[data-gl-texture-src]` / `[data-gl-video-src]` from the page with reserved textures; `deviceSpecificVariables` skips videos below a breakpoint; `onProgress`; `checkSceneDependenciesLoaded()` also reloads dynamic assets and awaits mandatory ones; video loader reuses a reserved `VideoTexture` (drops the duplicate `userData.mandatoryVideo`) |
| Sizes | `setResponsiveFov(..., _isClamped)` | `_clamp: boolean \| number` (a number caps the aspect) |
| SceneBoilerplate | `fragmentNode` | `colorNode`, `compileScene()` |
| Docs | | architecture.md gains Loading progress, Deferred compilation, Layers and the two canvases, Custom mouse library; assets.md documents KTX2/Draco paths; add-scene skill documents `layer` |

## Not porting (ob2026-specific)

Scenes (Hero, Footers, Studio, Methods, Works, WorkCase, Carousel, Preloader), `_SceneFooter`, `Materials.ts` (MRT surface data), `PostProcessing/Bubblegum`, `Scenes/Textures/Voronoi`, `Geometry/*`, `ShaderChunks` contents, `Manager.globalUniforms` / theme, next-case transition logic (`isNextCase`, `survivingWorkCase`, `braceSurvivingScene`), `Misc.getMonogramOffset`, `Gl.setDebug()` scroll folder, the inspector "Temp hidden" line, `blog.md`, `optimalisation-instructions.md`, `perf-test.js`, `three-mesh-bvh`.

Also not porting: ob2026 loosened `_Scene.state` to `Record<string, any>`. Keep the boilerplate's typed `state`.

## Decisions needed before starting

1. **Host coupling.** ob2026's core imports host modules: `hey` (progress, ready, transition events), `@lib/subs` (`Raf.add(fn, 9)`, `Resize.add`), `@lib/scroll`, `@lib/gsap`, `@utils/public-asset`. Recommendation: keep the boilerplate standalone. Use `gsap.ticker` and a `window` resize listener with stored unsubscribe functions, expose `onProgress` / `onReady` callbacks on `Gl` instead of `hey`, and keep `Assets.path` as a plain string the host sets. A host like ob2026 wires its own `hey`/`Raf` around those callbacks.
2. **Rendering trigger margin.** Boilerplate starts rendering half a screen early (`top-=h/2 bottom`); ob2026 tightened it to `top bottom` / `bottom top`. Recommendation: keep the boilerplate's margin, since it gives scenes a frame of warm-up before they enter.
3. **Optional extras.** `KawaseBlur` is generic (dual Kawase, singleton with `destroy()`), and a `globalUniforms` slot on `Manager` is a useful pattern. Recommendation: leave both out of this pass and add later if a project needs them.
4. **Dependency bumps.** ob2026 pins `three` / `@types/three` 0.187.0 (boilerplate 0.185). The `CanvasTarget` and `RenderPipeline` code was written against 0.187. Recommendation: bump to 0.187.0 and add `detect-gpu` 5.0.70.

## Phases

Each phase is one commit on a new branch off `ts-webgpu` (e.g. `port-ob2026-architecture`) and leaves the app booting.

### Phase 0: dependencies
- `three` and `@types/three` to 0.187.0, add `detect-gpu` 5.0.70.
- Copy `../ob2026/public/benchmarks/` to `static/benchmarks/` (detect-gpu otherwise fetches from unpkg).
- Check: `npm run typecheck`, `npm run build`.

### Phase 1: utils
- Add `Utils/Performance.ts` (path from `Assets`-style base, not `publicAssetUrl`).
- `Sizes`: `getMaxPixelRatio()` and the new `setResponsiveFov` clamp signature.
- `Misc`: export `CustomAnimationMixer`. `Mouse`: drop dead comments only.

### Phase 2: Gl boot and Renderer
- `Gl`: async `setup()` with the WebGL2 check, `Performance` first, `Assets` built in `load()` after `renderer.init()`, progress weights, `isCompiling`, `isDestroyed`, `destroy()`, ticker + resize unsubscribe. `script.ts` calls `gl.setup()` instead of `gl.load()`.
- `Renderer`: port whole, minus "Temp hidden". Offscreen canvas, two `CanvasTarget`s, WebGL copy fallback, `RenderPipeline` + FXAA, `camera2`, lazy inspector + export, the full compile system, `update()` that starts on `null` target and restores it.
- `index.html`: replace the single canvas with `data-gl-canvas="0"` and `="1"`, stacked; styles in `index.scss`.
- `_Scene`: `layer` param, `renderPlane.layers.set()`, `compile()` default `async compile() {}`.
- `SceneBoilerplate`: `layer: 0`, `colorNode`, `compileScene()`.
- Manager boilerplate case passes `layer: 0`.

### Phase 3: Manager and scene lifecycle
- `Manager`: `replace()`, `lockDuringTransition`, `postPlane` add/remove, `delete` in `dispose()`, `destroy()`.
- `_Scene`: optional `dom`, `lockDuringTransition`, `deferredCompile`, `updateDom()`, `killResources()`, `renderingScroll`, `defaultScrollParams`, `defaultScrollResources`, `postPlane`. Keep typed `state`. Debug folder `.close()`.
- Expose transitions on `Gl` as a generic `replaceScenes()` (ob2026's `transitionRevealOut()` minus `hey`).

### Phase 4: Assets
- Enable GLTF, KTX2 (`basis/`) and Draco (`draco/gltf/`); both folders already exist in `static/`.
- `'dynamic'` dependency, `loadDynamic()`, reserved textures, `deviceSpecificVariables` (empty array by default), `onProgress`, new `checkSceneDependenciesLoaded()`, reserved-texture video loader.
- Keep `noise.webp` as the only default texture.

### Phase 5: docs, skill, lint
- `Docs/architecture.md`: port the four new sections with ob2026 scene names replaced by generic wording; update the boot sequence and lifecycle table.
- `Docs/assets.md`: KTX2/Draco paths and the `'dynamic'` dependency.
- add-scene skill: `layer` param and the layers paragraph, keep `npm` commands. Fix the skill path: it lives at `src/.claude/add-scene/SKILL.md` but `src/webgl/AGENTS.md` links `../../.claude/skills/add-scene/SKILL.md`, which does not exist. Move it to `src/webgl/.claude/skills/add-scene/` to match ob2026 and fix the link.
- `lint/rules.js`: description now says `this.state.isRendering`.

## Verification (each phase, and in full at the end)
1. `npm run lint` and `npm run typecheck` pass with no suppressions.
2. `npm run build` succeeds.
3. `npm run dev`, open with `?debug`: assets, compiled and initialised logs appear; progress reaches 1; inspector loads lazily and Export changes downloads a file.
4. Repeat with `forceWebGL: true` to exercise the offscreen copy path.
5. Resize the window: both canvases match size, no stretched frame.
6. Temporarily give the boilerplate scene `layer: 1` and `deferredCompile: true` to confirm canvas 1 renders, canvas 0 clears, and deferred compile logs after first frame.
7. Call `gl.manager.replace()` from the console to confirm scenes rebuild and recompile without errors.
