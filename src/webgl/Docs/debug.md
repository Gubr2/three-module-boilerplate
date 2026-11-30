# Debug

Append `?debug` to the URL in a dev build: it sets `gl.isDebug` and enables the `[WebGPU]` logs (GPU tier, asset progress, each compile with its time). `Gl.setup()` then creates `gl.debug` (`Utils/Debug.ts`), which imports three's `Inspector` lazily, attaches it to the renderer and adds the Export changes button. `Gl.load()` awaits `gl.debug.ready` before anything else, so the panel exists before scenes add their folders. Without `?debug`, `gl.debug` is undefined and the Inspector is never imported.

Everything debug-only lives in `Debug.ts`; reach the panel through `this.gl.debug?.inspector`.

Scene panels hang off `gl.manager.debugFolder` (created in `Manager.setDebug()`) via `_Scene.setDebug()`, closed by default. The Inspector has no destroy API yet, so `dispose()` only hides a scene's folder.

The Parameters tab has an **Export changes** button. It downloads `debug-changes.md` listing every parameter that differs from its value when it was added (old and new value), followed by every current setting grouped by folder, ready to paste back into the code.
