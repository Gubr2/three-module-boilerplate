# Architecture

The system is split across two threads:

- **Main thread (`Gl.ts`, `Dom/`, `Utils/Performance.ts`, `Utils/Sizes.ts`, `Utils/Mouse.ts`, `Utils/Time.ts`)**: owns DOM discovery (`[data-gl-scene]`, `[data-gl-texture-src]`), GSAP `ScrollTrigger` bounds/scroll tracking (`DomManager` / `DomScene`), pointer listeners, GPU tier detection, and canvas CSS sizing.
- **Render Worker (`Worker/Entry.ts`, `Worker/Gl.ts`, `Renderer.ts`, `Scenes/`)**: owns `WebGPURenderer` on transferred `OffscreenCanvas` instances, `Assets`, `Materials`, `Manager`, and all scene instances. Every worker module reaches the worker app singleton via `new Gl()` from `Worker/Gl.ts`.

`src/script.ts` keeps the same entry point:

```ts
const gl = new Gl({
  canvases: Array.from(document.querySelectorAll<HTMLCanvasElement>('[data-gl-canvas]')),
  assetsPath: '', // optional, resolved to an absolute URL before sending to the worker
})

gl.onProgress = (_progress) => {}
gl.onReady = () => {}

gl.setup()
```

## Boot sequence

On the main thread, `Gl.setup()` checks for WebGL 2, `Worker`, and `transferControlToOffscreen` (otherwise it adds `webgl-not-available` to `<html>`, reports progress `1` and stops), detects the GPU tier with `Performance`, builds `Time`, `Sizes`, `Mouse`, and `DomManager`, transfers every canvas via `transferControlToOffscreen()`, spawns `Worker/Entry.ts`, and sends `init` with the transferred `OffscreenCanvas` list, resolved `assetsPath`, sizes, GPU tier, scene DOM bounds, and dynamic texture URLs.

Inside the worker, `WorkerGl.setup()` builds the composite scene/camera, `Renderer`, `Manager`, and `Materials`, awaits `renderer.init()`, loads mandatory `Assets`, adds scenes, awaits `renderer.compile()`, starts `assets.loadAsync()`, and posts `{ type: 'ready' }` back to the main thread.

On `ready`, the main thread starts the `gsap.ticker` loop, fires `onReady`, and refreshes ScrollTrigger.

## Message-driven frame loop

The worker does **not** run its own `requestAnimationFrame` loop. On each `gsap.ticker` tick, the main thread:

1. updates `time` and `mouse`;
2. skips posting if the previous frame has not acknowledged (`isWorkerBusy`) so slow frames never pile up in the worker queue;
3. posts `{ type: 'frame', elapsed, delta, mouse, scenes }` to the worker immediately.

Inside the worker, `onFrame()` syncs `time`, `mouse`, and each scene's scroll state (`isRendering`, `scrollY`, `scrollCameraOffset`), runs `manager.update()` → `renderer.update()`, and replies with `{ type: 'frameDone' }`.

`gl.destroy()` removes the ticker and listeners, disposes `DomManager` and `Mouse`, posts `{ type: 'destroy' }` (which disposes scenes, loader worker pools, and the renderer), terminates the worker, and clears the singleton.

## Loading progress

The worker reports first-load progress from `0` to `1` via `{ type: 'progress', progress }`, forwarded by main-thread `Gl` to `onProgress`. `progressWeights` splits the range: mandatory assets fill `0` to `assets`, shader compilation fills the rest. `Manager.replace()` does not report progress.

Compilation steps are counted before compiling: `Renderer.compile(onProgress)` runs every scene's `compile()` once in counting mode, where `compileScene()` only increments a total, then runs it again for real. So a scene's `compile()` must:

- reach the GPU only through `gl.renderer.compileScene(scene, camera, target)`, never `renderer.instance.compileAsync()` directly
- be safe to run twice: restore any visibility or material it toggles
- cache work shared between scenes with `gl.renderer.compileOnce(key, () => ...)`

## Compilation

`Renderer.compile()` awaits `compileMandatory()`: every scene's `compile()`, then the composite `gl.scene` through `compileCamera` (a copy of `gl.camera` with every layer enabled). Hidden responsive-visible render planes are temporarily shown so their pipelines compile, then restored with `updateIsRendering()`.

Scenes created with `deferredCompile: true` are compiled afterwards by `compileDeferred()`, which is not awaited.

## Two-stage render

Nothing draws to the screen directly. `Renderer.update()`:

1. walks `manager.sceneInstances` and calls each `renderPipeline()`, which renders that scene into its own render target;
2. renders `gl.scene`, a flat composite scene holding one `renderPlane` per scene instance, through a fixed orthographic camera.

A `renderPlane` is a unit plane whose `vertexNode` maps it into clip space from its DOM element's bounds (`uScale`, `uPosition`).

## One canvas or several

The mode is picked from the number of canvases passed to `Gl`:

- **One canvas**: transferred via `transferControlToOffscreen()`; the worker renderer draws straight into it. `scene.params.layer` is ignored.
- **Two or more**: each canvas is transferred via `transferControlToOffscreen()`. The worker renderer draws into an internal `OffscreenCanvas`, and each transferred canvas is a layer (`scene.params.layer`, default `0`). On WebGPU each layer canvas has its own `CanvasTarget`; on the WebGL backend the offscreen frame is transferred via `transferToImageBitmap()` into a `bitmaprenderer` context (or `drawImage()` into a 2D `OffscreenCanvasRenderingContext2D`).

Main-thread `Gl` sets the CSS `width` and `height` of every canvas on setup and resize. Stack multi-canvas elements in CSS (`position: fixed` on each, later canvases above earlier ones).

## Scenes are bound to DOM elements

Main-thread `DomManager` collects `[data-gl-scene="name"]` and `[data-gl-scene-start="name"]` + matching `[data-gl-scene-end="name"]`, creating one `DomScene` per match. Each `DomScene` measures `bounds` and manages GSAP `ScrollTrigger`s (`isRendering`, `scrollPosition.y`, `scrollCameraOffset.default` / `.inverted`).

In the worker, `Manager.add()` maps `name` → class through a `switch`. With `isFollowingDom: true`, `_Scene.syncFrame()` receives `isRendering`, `scrollCameraOffset`, and `uPosition.value.y` (when registered via `setDefaultScroll({ uniformsRenderPlane })`) on every frame message.

## Page transitions

`await gl.manager.replace()` rescans the DOM on the main thread, sends new scene DOMs and dynamic texture URLs to the worker, awaits scene asset dependencies and compilation in the worker, disposes unlocked scenes on both threads (keeping `lockDuringTransition: true` scenes), and refreshes ScrollTrigger.

## Scene params

| Param                  | Default  | Effect                                                     |
| ---------------------- | -------- | ---------------------------------------------------------- |
| `id`                   | required | Scene name                                                 |
| `bounds`               |          | Initial DOM bounds synced from main thread                 |
| `isScrollBelow`        | `false`  | Whether initial scroll sits below the element              |
| `isFollowingDom`       | `false`  | Sync visibility and scroll uniforms from the DOM element   |
| `layer`                | `0`      | Canvas index in multi-canvas mode, ignored with one canvas |
| `deferredCompile`      | `false`  | Compile after the first frame instead of before it         |
| `lockDuringTransition` | `false`  | Keep the scene through `Manager.replace()`                 |

## Scene lifecycle

`src/webgl/Scenes/Instances/_Scene.ts` is the worker base class. Subclasses override these, calling `super` where noted:

| Method             | Called                       | Contract                                                                                               |
| ------------------ | ---------------------------- | ------------------------------------------------------------------------------------------------------ |
| `constructor`      | from `Manager.add()`         | `super(_params)` first; fills `this.bounds` and creates `renderPlane`                                  |
| `compile()`        | before the first frame       | `await gl.renderer.compileScene(scene, camera, target)`                                                |
| `update()`         | each frame, before rendering | animation and uniform writes only; opens with `if (!this.state.isRendering) return`                    |
| `renderPipeline()` | each frame                   | `if (!this.state.isRendering) return`, then `setRenderTarget(rt)` + `render(scene, camera)`            |
| `resize()`         | on window resize             | `super.resize()`, then render target, uniforms, camera aspect                                          |
| `dispose()`        | from `Manager.dispose()`     | `super.dispose()`, then traverse the scene disposing geometry/material/textures and the render target  |

## Performance & Mouse

- `Utils/Performance.ts` runs `detect-gpu` once on the main thread at boot and sends `tier` to the worker (`this.gl.performance.tier`). `Sizes.getMaxPixelRatio()` caps pixel ratio by tier (1.5 / 1.25 / 1).
- `Utils/Mouse.ts` binds DOM listeners on the main thread and sends a per-frame `MouseSnapshot` to `Worker/Mouse.ts` (`this.gl.mouse`), which exposes the same raw values and `createEased*` damped followers inside the worker.
