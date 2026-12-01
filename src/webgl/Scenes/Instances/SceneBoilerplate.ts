import * as THREE from 'three'

import _Scene, { SceneParams } from './_Scene'

export default class extends _Scene {
  scene: THREE.Scene
  renderTarget: THREE.WebGLRenderTarget
  camera: THREE.PerspectiveCamera
  model?: THREE.Mesh
  interface: Record<string, any>
  uniformsRenderPlane: Record<string, any>

  constructor(_params: SceneParams) {
    super(_params)

    /* 
      Interface
    */
    this.interface = {
      //
    }

    /* 
      Scene
    */
    this.scene = new THREE.Scene()
    this.scene.name = 'Scene: ' + this.params.id.charAt(0).toUpperCase() + this.params.id.slice(1)
    // this.scene.matrixAutoUpdate = false

    /* 
      Render Target
    */
    this.renderTarget = new THREE.WebGLRenderTarget(this.bounds.viewWidth * this.gl.sizes.pixelRatio, this.bounds.viewHeight * this.gl.sizes.pixelRatio, {
      // depthBuffer: false,
      // stencilBuffer: false,
    })

    /* 
      Render Plane
    */
    this.uniformsRenderPlane = {
      uScale: new THREE.Uniform(new THREE.Vector2(this.bounds.viewWidth / this.gl.sizes.width, this.bounds.viewHeight / this.gl.sizes.height)),
      uPosition: new THREE.Uniform(new THREE.Vector2(this.bounds.left / this.gl.sizes.width, this.bounds.top / this.gl.sizes.height)),
      uTexture: new THREE.Uniform(this.renderTarget.texture),
    }

    this.renderPlane.material = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: this.uniformsRenderPlane,
      defines: this.params?.isFollowingDom ? { IS_FOLLOWING_DOM: '' } : {},
      vertexShader: /* glsl */ `
        uniform vec2 uScale;
        uniform vec2 uPosition;

        varying vec2 vUv;

        void main() {
          vec2 pos = position.xy * 2.0;

          #ifdef IS_FOLLOWING_DOM
            pos *= uScale;

            pos.x += -1.0 + uPosition.x * 2.0 + uScale.x;
            pos.y -= uPosition.y * 2.0;
          #endif

          vUv = uv;

          gl_Position = vec4(pos, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTexture;

        varying vec2 vUv;

        void main() {
          gl_FragColor = texture2D(uTexture, vUv);

          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    })

    /* 
      Camera
    */
    this.camera = new THREE.PerspectiveCamera(32, this.bounds.viewWidth / this.bounds.viewHeight, 0.1, 100)
    this.camera.position.z = 5

    /* 
      Models
    */
    this.setModels()

    /* 
      Init scroll functions
    */
    if (this.params?.isFollowingDom) {
      this.setDefaultScroll({
        renderPlane: this.renderPlane,
        uniformsRenderPlane: this.uniformsRenderPlane,
        trigger: this.params.dom,
        endTrigger: this.params.endDom,
      })
    }

    /* 
      Debug
    */
    if (this.gl.isDebug) this.setDebug()
  }

  setModels() {
    this.model = new THREE.Mesh(new THREE.PlaneGeometry(1, 1))

    this.gl.materials.setSampleMaterial(this.model)

    this.scene.add(this.model)
  }

  resize() {
    super.resize()

    /* 
      Render Target
    */
    this.renderTarget.setSize(this.bounds.viewWidth * this.gl.sizes.pixelRatio, this.bounds.viewHeight * this.gl.sizes.pixelRatio)

    /* 
      Render Plane
    */
    this.uniformsRenderPlane.uPosition.value.x = this.bounds.left / this.gl.sizes.width
    this.uniformsRenderPlane.uScale.value.set(this.bounds.viewWidth / this.gl.sizes.width, this.bounds.viewHeight / this.gl.sizes.height)

    /* 
      Camera
    */
    this.camera.aspect = this.bounds.viewWidth / this.bounds.viewHeight
    this.camera.updateProjectionMatrix()
  }

  async compile() {
    await this.gl.renderer.compileScene(this.scene, this.camera, this.renderTarget)
  }

  renderPipeline() {
    if (!this.state.isRendering) return

    this.gl.renderer.instance.setRenderTarget(this.renderTarget)
    this.gl.renderer.instance.render(this.scene, this.camera)
  }

  update() {
    if (!this.state.isRendering) return

    if (this.model) this.model.position.y = Math.sin(this.gl.time.elapsed)
  }

  dispose() {
    super.dispose()

    /* 
      Clear scene
    */
    this.scene.traverse((_child) => {
      if (_child instanceof THREE.Mesh) {
        this.gl.dispose.allTextures(_child)

        _child.material.dispose()
        _child.geometry.dispose()
      }
    })

    /* 
      Remove RTs
    */
    this.renderTarget.dispose()
  }
}
