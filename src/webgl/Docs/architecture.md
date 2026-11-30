# Architecture

`src/script.ts` constructs one `Gl` with the page's canvases and calls `gl.setup()`. Every other module reaches it with `new Gl()`: `Gl` is a singleton whose constructor returns the existing instance, so `this.gl = new Gl()` means "get the app", never "make one".

```ts
const gl = new Gl({
  canvases: Array.from(document.querySelectorAll<HTMLCanvasElement>('[data-gl-canvas]')),
  assetsPath: '', // optional, prefixes every asset and the GPU benchmarks
})

gl.onProgress = (_progress) => {}
gl.onReady = () => {}

gl.setup()
```

## Boot sequence

`setup()` checks for WebGL 2 (otherwise it adds `webgl-not-available` to `<html>`, reports progress `1` and stops), detects the GPU tier with `Performance`, builds the utils, the composite scene and camera, `Renderer`, `Debug` (only with `?debug`), `Manager` and `Materials`, binds resize, then starts `load()` without awaiting it.

`load()` awaits `renderer.init()` (the backend is only known after it, and `KTX2Loader.detectSupport()` needs it), builds `Assets`, awaits the mandatory assets, then `init()`: `manager.init()` adds the scenes, `renderer.compile()` compiles them, async assets start and `update` is added to the gsap ticker. `isLoaded` is set and `onReady` fires last.

Per frame: `time` → `manager.update()` (scene logic) → `renderer.update()` (all rendering) → `mouse.update()`. Nothing runs while `isCompiling` is true.

`gl.destroy()` removes the ticker and resize listener, disposes every scene (locked ones included), the mouse and the renderer, and clears the singleton.

## Loading progress

`Gl` reports first-load progress from 0 to 1 through `onProgress`. `progressWeights` splits the range: mandatory assets fill `0` to `assets` (one step per `Assets.promises` entry), shader compilation fills the rest (one step per `Renderer.compileScene()` call). `Manager.replace()` does not report progress.

Compilation steps are counted before compiling: `Renderer.compile(onProgress)` runs every scene's `compile()` once in counting mode, where `compileScene()` only increments a total, then runs it again for real. So a scene's `compile()` must:

- reach the GPU only through `gl.renderer.compileScene(scene, camera, target)`, never `renderer.instance.compileAsync()` directly, or the step is not counted
- be safe to run twice: restore any visibility or material it toggles
- cache work shared between scenes with `gl.renderer.compileOnce(key, () => ...)`, not a `??=` field, so the counting pass and the real pass see the same cache

## Compilation

`Renderer.compile()` awaits `compileMandatory()`: every scene's `compile()`, then the composite `gl.scene` through `compileCamera` (a copy of `gl.camera` with every layer enabled). Render planes that are responsive-visible but hidden are shown around it, so their pipelines are built too, then put back with `updateIsRendering()`.

Scenes created with `deferredCompile: true` are skipped there and compiled one after another by `compileDeferred()`, which is not awaited. `Gl.init()` and `Manager.replace()` return once the mandatory set is ready and frames are drawn meanwhile. Use it for scenes below the fold; if one scrolls in first, three compiles it on that frame. Deferred scenes are not part of the progress total, and one disposed before its turn is skipped.

`compileAsync()` reads the bound render target while it builds nodes, after yielding to the main thread. Two guards keep frames and compiles from fighting over it: `Renderer.update()` starts every frame on `null` and restores the bound target when it ends, and `compileScene()` runs through `compileQueue`, so only one compile has a target bound at a time.

## Two-stage render

Nothing draws to the screen directly. `Renderer.update()`:

1. walks `manager.sceneInstances` and calls each `renderPipeline()`, which renders that scene into its own render target;
2. renders `gl.scene`, a flat composite scene holding one `renderPlane` per scene instance, through a fixed orthographic camera.

A `renderPlane` is a unit plane whose `vertexNode` maps it into clip space from its DOM element's bounds (`uScale`, `uPosition`), which is what puts the scene exactly where its element sits on the page. `frustumCulled` and `matrixAutoUpdate` are off; those uniforms are the only thing positioning it.

A canvas keeps its last frame, so when no scene is rendering the canvas is cleared once and then left alone.

## One canvas or several

The mode is picked from the number of canvases passed to `Gl`:

- **One canvas**: the renderer draws straight into it. `gl.camera` has every layer enabled, so `scene.params.layer` is ignored.
- **Two or more**: the renderer draws into an `OffscreenCanvas`, and each canvas is a layer. `scene.params.layer` (default `0`) is the index of the canvas the scene is composited onto, in the order passed to `Gl`. Each frame `gl.camera.layers` is set to one layer at a time and `gl.scene` is rendered once per canvas that has a scene rendering. On WebGPU each canvas has its own `CanvasTarget`. On the WebGL backend the offscreen frame is copied into each canvas with `transferToImageBitmap()` into a `bitmaprenderer` context, or `drawImage()` into a 2D context where that is unavailable.

In multi-canvas mode the renderer does not style the canvases beyond their width and height. Stack them in CSS (`position: fixed` on each, later canvases above earlier ones).

## Scenes are bound to DOM elements

`Manager.getSceneDoms()` collects `[data-gl-scene="name"]` (single element) and `[data-gl-scene-start="name"]` + matching `[data-gl-scene-end="name"]` (a range whose bounds span both elements). A start with no matching end is dropped with a console warning. `Manager.add()` then maps `name` → class through a `switch`; a name with no `case` produces no scene and no warning.

Follow the [add-scene skill](../.claude/skills/add-scene/SKILL.md) when adding, duplicating or removing a scene.

With `isFollowingDom: true` a scene renders only while its element is in the viewport: a ScrollTrigger in `_Scene.setRenderingOnScroll()` (`top bottom` to `bottom top`) toggles `state.isRendering` and `renderPlane.visible`, while `setDefaultScroll()` scrubs `uPosition.value.y` so the plane slides through the viewport. Hence every `update()` and `renderPipeline()` opens with `if (!this.state.isRendering) return`. `scrollCameraOffset.default` / `.inverted` are scrubbed 0 → overflow height for scenes taller than the screen; a scene uses them manually to fake scroll inside its own camera.

`scene.updateDom(dom, endDom)` moves a scene to another element at runtime and rebuilds its scroll triggers. `scene.updateDom('fixed')` detaches it from scroll and renders it full screen. Going back to an element only works for scenes created with `isFollowingDom: true`, since the vertex shader is built once.

## Page transitions

`await gl.manager.replace()` rescans the DOM, awaits the mandatory and scene-specific assets of the new scenes (`Assets.checkSceneDependenciesLoaded()`), disposes the old scenes, adds the new ones, compiles them with `gl.isCompiling` set, then refreshes ScrollTrigger. Scenes created with `lockDuringTransition: true` survive `replace()`.

## Scene params

| Param                  | Default    | Effect                                                                     |
| ---------------------- | ---------- | -------------------------------------------------------------------------- |
| `id`                   | required   | Scene name, used for the Inspector folder                                  |
| `dom`, `endDom`        |            | Element (and range end) the scene follows                                  |
| `isFollowingDom`       | `false`    | Follow `dom` and render only while it is in view                           |
| `layer`                | `0`        | Canvas index in multi-canvas mode, ignored with one canvas                 |
| `deferredCompile`      | `false`    | Compile after the first frame instead of before it                         |
| `lockDuringTransition` | `false`    | Keep the scene through `Manager.replace()`                                 |

## Scene lifecycle

`src/webgl/Scenes/Instances/_Scene.ts` is the base class. Subclasses override these, calling `super` where noted:

| Method             | Called                       | Contract                                                                                                     |
| ------------------ | ---------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `constructor`      | from `Manager.add()`         | `super(_params)` first, it fills `this.bounds` and creates `renderPlane`                                     |
| `compile()`        | before the first frame       | `await gl.renderer.compileScene(scene, camera, target)`; awaited by `Gl.init()` unless `deferredCompile`     |
| `update()`         | each frame, before rendering | animation and uniform writes only                                                                            |
| `renderPipeline()` | each frame                   | `setRenderTarget(rt)` + `render(scene, camera)`                                                              |
| `resize()`         | on window resize             | `super.resize()`, then render target, uniforms, camera aspect                                                |
| `dispose()`        | from `Manager.dispose()`     | `super.dispose()`, then traverse the scene disposing geometry/material/textures and the render target        |

Anything gsap creates (tweens, ScrollTriggers) belongs in `this.gsapResources`; `_Scene.dispose()` kills that array. A tween left out of it survives disposal and keeps writing into dead uniforms. `killResources([...])` kills some of them early and drops them from the array.

Event handlers go in `this.disposableFunctions` (initialised to `{}` by `_Scene`), keyed by name. Register the stored reference, then remove that same reference in the scene's `dispose()`. An inline arrow can't be removed, and a listener that outlives the scene keeps calling into it. `_Scene.dispose()` does not iterate this map for you.

```ts
this.disposableFunctions.move = (_event: MouseEvent) => { ... }
document.addEventListener('mousemove', this.disposableFunctions.move)

// dispose()
document.removeEventListener('mousemove', this.disposableFunctions.move)
```

## Interface

When setting variables that are used by the scene, always use `this.interface` variable in the constructor. Avoid creating variables outside the class or private variables.

## State

`_Scene` keeps its flags in `this.state`, set in its constructor:

- `this.state.isRendering`: toggled by the scroll trigger through `updateIsRendering()`, read by the guard at the top of `update()` and `renderPipeline()`
- `this.state.isResponsiveVisible`: set it to `false` to stop the scene rendering and hide its render plane
- `this.state.isScrollBelow`: written by `getBounds()`, sets the refresh priority of the default scroll tweens

## Performance

`Utils/Performance.ts` runs detect-gpu once at boot, with its benchmarks served from `static/benchmarks/`. `gl.performance.tier` holds the result, and `Sizes.getMaxPixelRatio()` caps the pixel ratio by it: 1.5 on tier 3, 1.25 on tier 2, 1 otherwise.

## Custom mouse library

`src/webgl/Utils/Mouse.ts`, reachable everywhere as `this.gl.mouse`. It binds its own document listeners and is ticked by `Gl.update()` after `manager.update()`.

Raw per-frame values: `default` (pixels), `normalized.current` (`-1 … 1`, y up), `direction`, `pace`, `drag`, `isMouseHolding`, `isMouseMoved`.

For anything visual use a damped follower instead: `createEasedMovement` / `createEasedNormalized` / `createEasedDirection` / `createEasedPace` / `createEasedDrag`. Each takes a damp rate and returns `{ value, update(delta), setAmount() }`; create it in the constructor, call `update(this.gl.time.delta)` each frame, read `value` (mutated in place, so it can go straight into a uniform).

## Gotchas

- Main `resize()` method calls `ScrollTrigger.refresh()`. Scroll values must therefore be written in function form (`start: () => …`) with `invalidateOnRefresh: true` to survive a refresh.
- `state.isRendering` starts `false` and is only ever set by the scroll trigger, so a scene created with `isFollowingDom: false` must call `updateIsRendering(true)` itself or it renders nothing.
- `compile()` only builds pipelines for objects that are visible and on the camera's layers when it runs, so every hidden mesh a scene can show later has to be shown around it.
