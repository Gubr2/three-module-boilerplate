# Materials

Import three as `three/webgpu` and nodes from `three/tsl`. Use new `Node` materials. Uniforms are TSL `uniform(...)` objects named with a `u` prefix (`uScale`) and held in a plain record (`uniformsRenderPlane`, or the `uniforms` record a material from `Scenes/Materials.ts` carries); animate them by writing `u.value` (gsap tweens `u.value` directly).

There are no `.glsl` files and no shader-string materials anywhere in the module. Write node graphs, not GLSL.

If you ever write a new shaderchunk (`Fn`), always check if there is not a native TSL node available before writing your own one.

## Materials module

`Scenes/Materials.ts` exports one function per material. Scenes import the ones they need and apply them to their meshes.

- A `get<Name>Material()` function builds a node material and returns it. Each call returns a new material, so scenes never share one.
- The function creates the material's uniforms in a `const uniforms` record and attaches it with `return Object.assign(material, { uniforms })`, so the returned material stays typed with its uniforms.
- The scene keeps the material as `this.material<Name>` (typed `ReturnType<typeof get<Name>Material>`) and changes a uniform by writing `this.material<Name>.uniforms.uName.value` (in `update()`, a tween or `setDebug()`).
- It reads assets through the singleton, `new Gl().assets`. Assets are available because scenes call it after the mandatory assets have loaded.

`getSampleMaterial()` is the reference: a `MeshBasicNodeMaterial` that outputs the mesh UVs as red and green and `uBlue` as blue. `SceneBoilerplate` stores it as `this.materialSample` in `setModels()`, passes it with `new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.materialSample)`, and animates `this.materialSample.uniforms.uBlue.value` in `update()`.

Add a new material as another exported `get<Name>Material()` function. Materials are disposed with the scene's meshes in the scene's `dispose()` traversal.
