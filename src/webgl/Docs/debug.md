# Debug

Append `?debug` to the URL in a dev build: it sets `gl.isDebug`, imports three's `Inspector` lazily and attaches it to the renderer, and enables the `[WebGPU]` logs (GPU tier, asset progress, each compile with its time). `Gl.load()` awaits `renderer.inspectorReady` before anything else, so the panel exists before scenes add their folders. Without `?debug` the Inspector is never imported.

Scene panels hang off `gl.manager.debugFolder` (created in `Manager.setDebug()`) via `_Scene.setDebug()`, closed by default. The Inspector has no destroy API yet, so `dispose()` only hides a scene's folder.

The Parameters tab has an **Export changes** button. It downloads `debug-changes.md` listing every parameter that differs from its value when it was added (old and new value), followed by every current setting grouped by folder, ready to paste back into the code.
