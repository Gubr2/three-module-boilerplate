# Materials

Import three as `three/webgpu` and nodes from `three/tsl`. Use new `Node` materials. Uniforms are TSL `uniform(...)` objects named with a `u` prefix (`uScale`) and held in a plain record (`uniformsRenderPlane`, or the `uniforms` record a material from `Materials` carries); animate them by writing `u.value` (gsap tweens `u.value` directly).

There are no `.glsl` files and no shader-string materials anywhere in the module. Write node graphs, not GLSL.

If you ever write a new shaderchunk (`Fn`), always check if there is not a native TSL node available before writing your own one.

## Materials class

`Scenes/Materials.ts` holds the materials scenes apply to their meshes. `Gl.setup()` creates one instance, reached everywhere as `this.gl.materials`. Its `settings` record holds values shared by every scene and starts empty.

- A `get<Name>Material()` method builds a node material and returns it. Each call returns a new material, so scenes never share one.
- The method creates the material's uniforms in a `const uniforms` record and attaches it with `return Object.assign(material, { uniforms })`, so the returned material stays typed with its uniforms.
- The scene types the mesh with the material, `THREE.Mesh<THREE.PlaneGeometry, ReturnType<typeof this.gl.materials.get<Name>Material>>`, and changes a uniform by writing `this.model.material.uniforms.uName.value` (in `update()`, a tween or `setDebug()`).
- It reads assets from `this.gl.assets`. Assets are available because scenes call it after the mandatory assets have loaded.

`getSampleMaterial()` is the reference: a `MeshBasicNodeMaterial` that outputs the mesh UVs as red and green and `uBlue` as blue. `SceneBoilerplate` builds its model in `setModels()` with `new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.gl.materials.getSampleMaterial())` and animates `this.model.material.uniforms.uBlue.value` in `update()`.

Add a new material as another `get<Name>Material()` method. Materials are disposed with the scene's meshes in the scene's `dispose()` traversal.
