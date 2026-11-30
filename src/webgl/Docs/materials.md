# Materials

Import three as `three/webgpu` and nodes from `three/tsl`. Use new `Node` materials. Uniforms are TSL `uniform(...)` objects named with a `u` prefix (`uScale`) and held in a plain record (`uniformsRenderPlane`, `materials.settings`), not in `material.uniforms`; animate them by writing `u.value` (gsap tweens `u.value` directly).

There are no `.glsl` files and no shader-string materials anywhere in the module. Write node graphs, not GLSL.

If you ever write a new shaderchunk (`Fn`), always check if there is not a native TSL node available before writing your own one.

## Materials class

`Scenes/Materials.ts` holds the materials a scene applies to its meshes. A scene creates its own instance in the constructor, `this.materials = new Materials()`, so each scene can tune its settings without affecting others.

- `settings` groups the uniforms of each material under its name (`settings.sample.uColorA`).
- A `set<Name>Material(_mesh)` method builds a node material and assigns it to the mesh. It reads assets from `this.gl.assets` and uniforms from `this.settings`.
- `setDebug(_folder)` adds the settings to the scene's Inspector folder.

`setSampleMaterial()` is the reference: a two-colour gradient over the mesh UVs, distorted by the scrolling `noise` texture. `SceneBoilerplate` applies it to its model in `setModels()` and calls `this.materials.setDebug(this.debugFolder)` from its `setDebug()`.

Add a new material as another `settings` entry and `set<Name>Material()` method. Materials are disposed with the scene's meshes in the scene's `dispose()` traversal.
