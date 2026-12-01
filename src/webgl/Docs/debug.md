# Debug

Append `?debug` to the URL in a dev build: it sets `gl.isDebug` and enables the `[WebGL]` logs (GPU tier, asset progress, each compile with its time). `Gl.setup()` then creates `gl.debug` (`Utils/Debug.ts`), which lazily imports the lil-gui and Stats builds shipped with three (`three/addons/libs/lil-gui.module.min.js` and `three/addons/libs/stats.module.js`), creates the panel and the stats meter, and adds the Export changes button. `Gl.load()` awaits `gl.debug.ready` before anything else, so the panel exists before scenes add their folders. Without `?debug`, `gl.debug` is undefined and neither library is imported.

Everything debug-only lives in `Debug.ts`; reach the panel through `this.gl.debug?.gui` and the meter through `this.gl.debug?.stats`.

`Gl.update()` wraps each frame in `stats.begin()` and `stats.end()`, so the meter shows FPS and the time spent in scene logic and rendering. Click it to switch panels.

Scene panels hang off `gl.manager.debugFolder` (created in `Manager.setDebug()`) via `_Scene.setDebug()`, closed by default. A scene's `dispose()` destroys its folder.

The panel has an **Export changes** button. It downloads `debug-changes.md` listing every controller whose value differs from the one it had when it was added (old and new value), followed by every current setting grouped by folder, ready to paste back into the code.
