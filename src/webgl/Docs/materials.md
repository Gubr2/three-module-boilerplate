# Materials

Import three as `three`. The renderer is `WebGLRenderer`, so materials are the standard three materials or `THREE.ShaderMaterial` with GLSL written as template strings next to the material. Node materials and TSL (`three/webgpu`, `three/tsl`) do not work with it.

Uniforms are `THREE.Uniform` objects named with a `u` prefix (`uScale`) and held in a plain record (`uniformsRenderPlane`, `materials.settings`) that is passed as the material's `uniforms`, so the record and the material share the same objects. Animate them by writing `u.value` (gsap tweens `u.value` directly).

A `ShaderMaterial` that draws to the canvas ends its fragment shader with `#include <tonemapping_fragment>` and `#include <colorspace_fragment>`. One that draws into a scene's render target leaves them out: the render plane converts the result when it composites it.

A GLSL snippet shared by several shaders goes in `Utils/ShaderChunks.ts`. Check three's own `#include <…>` chunks before writing one.

## Materials class

`Scenes/Materials.ts` holds the materials scenes apply to their meshes. `Gl.setup()` creates one instance, reached everywhere as `this.gl.materials`, so its settings are shared by every scene that uses it.

- `settings` groups the uniforms of each material under its name (`settings.<name>.uColor`). It starts empty.
- A `set<Name>Material(_mesh)` method builds a material and assigns it to the mesh. It reads assets from `this.gl.assets` and uniforms from `this.settings`. Assets are available because scenes call it after the mandatory assets have loaded.

`setSampleMaterial()` is the reference: a `ShaderMaterial` that outputs the mesh UVs as colour. `SceneBoilerplate` applies it to its model in `setModels()` with `this.gl.materials.setSampleMaterial(this.model)`.

Add a new material as another `settings` entry and `set<Name>Material()` method. Materials are disposed with the scene's meshes in the scene's `dispose()` traversal.
