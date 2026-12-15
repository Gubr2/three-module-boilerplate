import * as THREE from 'three/webgpu'

import Gl from '../../Worker/Gl'
import type { SceneBounds, SceneFrameState, SceneResizeState } from '../../Worker/Protocol'

export interface SceneParams {
  bounds?: SceneBounds
  isScrollBelow?: boolean
  isFollowingDom?: boolean
  id: string
  layer?: number
  lockDuringTransition?: boolean
  deferredCompile?: boolean
}

interface ScrollParams {
  uniformsRenderPlane: Record<string, any>
}

export default class _Scene {
  params: SceneParams
  state: {
    isRendering: boolean
    isResponsiveVisible: boolean
    isScrollBelow: boolean
  }
  gl: Gl
  bounds!: SceneBounds
  renderPlane: THREE.Mesh<THREE.PlaneGeometry, THREE.NodeMaterial>
  scrollCameraOffset: {
    default: number
    inverted: number
  }
  defaultScrollUniforms?: Record<string, any>

  constructor(_params: SceneParams) {
    /*
      Params
    */
    this.params = _params

    /*
      State
    */
    this.state = {
      isRendering: false,
      isResponsiveVisible: true,
      isScrollBelow: _params.isScrollBelow ?? false,
    }

    /*
      GL
    */
    this.gl = new Gl()

    /*
      Bounds
    */
    this.getBounds()

    /*
      Render Plane
    */
    this.renderPlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1))

    this.renderPlane.frustumCulled = false
    this.renderPlane.matrixAutoUpdate = false
    this.renderPlane.layers.set(this.params.layer ?? 0)

    /*
      Scroll Camera Offset
    */
    this.scrollCameraOffset = {
      default: 0,
      inverted: 0,
    }

    if (this.params.isFollowingDom) {
      this.updateIsRendering(false)
    }
  }

  getBounds() {
    if (this.params.isFollowingDom && this.params.bounds) {
      this.bounds = this.params.bounds
    } else {
      this.bounds = {
        width: this.gl.sizes.width,
        height: this.gl.sizes.height,
        aspect: this.gl.sizes.width / this.gl.sizes.height,
        viewWidth: this.gl.sizes.width,
        viewHeight: this.gl.sizes.height,
        viewAspect: this.gl.sizes.width / this.gl.sizes.height,
        left: 0,
        top: 0,
      }
    }
  }

  updateIsRendering(_isRendering?: boolean) {
    this.state.isRendering = this.state.isResponsiveVisible ? (_isRendering ?? false) : false
    this.renderPlane.visible = this.state.isResponsiveVisible ? (_isRendering ?? false) : false
  }

  setDefaultScroll(_params: ScrollParams) {
    this.defaultScrollUniforms = _params.uniformsRenderPlane

    if (!this.state.isRendering) {
      this.defaultScrollUniforms.uPosition.value.y = this.state.isScrollBelow ? -this.gl.sizes.height : this.gl.sizes.height
    }
  }

  syncFrame(_state: SceneFrameState) {
    if (!this.params.isFollowingDom) return

    this.updateIsRendering(_state.isRendering)
    this.scrollCameraOffset.default = _state.scrollCameraOffsetDefault
    this.scrollCameraOffset.inverted = _state.scrollCameraOffsetInverted

    if (this.defaultScrollUniforms) {
      this.defaultScrollUniforms.uPosition.value.y = _state.scrollY
    }
  }

  syncResize(_state: SceneResizeState) {
    if (!this.params.isFollowingDom) return

    this.params.bounds = _state.bounds
    this.bounds = _state.bounds
    this.state.isScrollBelow = _state.isScrollBelow
  }

  resize() {
    this.getBounds()
  }

  async compile() {}

  renderPipeline() {}

  update() {}

  dispose() {
    /*
      Remove Render Plane
    */
    this.renderPlane.geometry.dispose()
    this.renderPlane.material.dispose()
    this.gl.dispose.allTextures(this.renderPlane)
  }
}
