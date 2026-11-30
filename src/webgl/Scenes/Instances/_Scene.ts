import * as THREE from 'three/webgpu'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

import Gl from '../../Gl'

export interface SceneParams {
  dom?: HTMLElement
  endDom?: HTMLElement | null
  isFollowingDom?: boolean
  id: string
  layer?: number
  lockDuringTransition?: boolean
  deferredCompile?: boolean
}

interface ScrollParams {
  renderPlane: THREE.Mesh<THREE.PlaneGeometry, THREE.NodeMaterial>
  uniformsRenderPlane: Record<string, any>
  trigger?: HTMLElement
  endTrigger?: HTMLElement | null
}

export default class _Scene {
  params: SceneParams
  state: {
    isRendering: boolean
    isResponsiveVisible: boolean
    isScrollBelow: boolean
  }
  gl: Gl
  bounds!: {
    left: number
    top: number
    width: number
    height: number
    aspect: number
    viewWidth: number
    viewHeight: number
    viewAspect: number
  }
  renderPlane: THREE.Mesh<THREE.PlaneGeometry, THREE.NodeMaterial>
  gsapResources: Array<any>
  disposableFunctions: Record<string, (...args: any[]) => void>
  debugFolder: any
  scrollCameraOffset: {
    default: number
    inverted: number
  }
  enterScroll?: gsap.core.Tween
  leaveScroll?: gsap.core.Tween
  renderingScroll?: ScrollTrigger
  defaultScrollParams?: ScrollParams
  cameraOffsetScroll?: gsap.core.Tween
  cameraOffsetInvertedScroll?: gsap.core.Tween
  defaultScrollResources: Array<gsap.core.Tween> = []

  constructor(_params: SceneParams) {
    gsap.registerPlugin(ScrollTrigger)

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
      isScrollBelow: false,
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
    this.renderPlane = new THREE.Mesh(
      //
      new THREE.PlaneGeometry(1, 1),
    )

    this.renderPlane.frustumCulled = false
    this.renderPlane.matrixAutoUpdate = false
    this.renderPlane.layers.set(this.params.layer ?? 0)

    /* 
      Scroll Camera Offset
      ↳ Helper variable in case the scroll container is taller than the screen height 
        to offset the camera position to simulate scroll-like movement
      ↳ Needs to be used manually in the child scene based on the current needs
    */
    this.scrollCameraOffset = {
      default: 0,
      inverted: 0,
    }

    /* 
      Disposable resources
    */
    this.gsapResources = []

    /* 
      Disposable functions
    */
    this.disposableFunctions = {}

    /* 
      Set is rendering
    */
    this.setRenderingOnScroll()
  }

  resize() {
    this.getBounds()

    // Only set when the scene opted into setDefaultScroll
    if (this.enterScroll?.scrollTrigger) this.enterScroll.scrollTrigger.vars.refreshPriority = this.state.isScrollBelow ? -99 : -100
    if (this.leaveScroll?.scrollTrigger) this.leaveScroll.scrollTrigger.vars.refreshPriority = this.state.isScrollBelow ? -100 : -99
  }

  updateIsRendering(_isRendering?: boolean) {
    this.state.isRendering = this.state.isResponsiveVisible ? (_isRendering ?? false) : false
    this.renderPlane.visible = this.state.isResponsiveVisible ? (_isRendering ?? false) : false
  }

  setRenderingOnScroll() {
    if (!this.params?.isFollowingDom) return

    // Turn of automtic rendering and let it be handled by the scroll trigger
    this.updateIsRendering(false)

    this.renderingScroll = ScrollTrigger.create({
      trigger: this.params.dom,
      endTrigger: this.params.endDom,
      start: () => `top bottom`,
      end: () => `bottom top`,
      invalidateOnRefresh: true,

      onEnter: () => {
        this.updateIsRendering(true)
      },
      onEnterBack: () => {
        this.updateIsRendering(true)
      },
      onLeave: () => {
        this.updateIsRendering(false)
      },
      onLeaveBack: () => {
        this.updateIsRendering(false)
      },
      onRefresh: (_self) => {
        const scrollState = _self.scroll()
        this.updateIsRendering(scrollState >= _self.start && scrollState < _self.end)
      },
    })

    this.gsapResources.push(this.renderingScroll)
  }

  /*
    Update DOM
  */
  updateDom(_dom: HTMLElement | 'fixed', _endDom: HTMLElement | null = null) {
    if (this.renderingScroll) this.killResources([this.renderingScroll])
    this.renderingScroll = undefined

    this.killResources(this.defaultScrollResources)
    this.defaultScrollResources = []
    this.enterScroll = undefined
    this.leaveScroll = undefined
    this.cameraOffsetScroll = undefined
    this.cameraOffsetInvertedScroll = undefined

    if (_dom === 'fixed') {
      this.params.dom = undefined
      this.params.endDom = null
      this.params.isFollowingDom = false

      this.getBounds()

      this.scrollCameraOffset.default = 0
      this.scrollCameraOffset.inverted = 0
      this.defaultScrollParams?.uniformsRenderPlane.uPosition.value.set(0, 0)

      this.resize()

      return
    }

    this.params.dom = _dom
    this.params.endDom = _endDom
    this.params.isFollowingDom = true

    this.getBounds()
    this.setRenderingOnScroll()

    if (this.defaultScrollParams) {
      this.setDefaultScroll({ ...this.defaultScrollParams, trigger: _dom, endTrigger: _endDom })
    }

    this.resize()

    ScrollTrigger.refresh()
  }

  killResources(_resources: Array<{ kill: () => void }>) {
    _resources.forEach((_item) => _item.kill())
    this.gsapResources = this.gsapResources.filter((_item) => !_resources.includes(_item))
  }

  getBounds() {
    if (this.params?.isFollowingDom) {
      const bounds = this.params.dom!.getBoundingClientRect()

      this.bounds = {
        width: bounds.width,
        height: bounds.height,
        aspect: 0,
        viewWidth: bounds.width,
        viewHeight: Math.min(bounds.height, this.gl.sizes.height), // Clamp the scene height to the screen height if the bounds are bigger to prevent rendering content outside the screen
        viewAspect: 0,
        left: bounds.left,
        top: bounds.top,
      }

      // Handle end bounds if exits
      // ↳ Spans from the top of the start element to the bottom of the end one, including anything between them
      if (this.params.endDom) {
        const endBounds = this.params.endDom.getBoundingClientRect()

        this.bounds.height = endBounds.bottom - bounds.top
        this.bounds.viewHeight = Math.min(this.bounds.height, this.gl.sizes.height)
      }

      this.bounds.aspect = this.bounds.width / this.bounds.height
      this.bounds.viewAspect = this.bounds.viewWidth / this.bounds.viewHeight

      /* 
        Check if the scroll is below the scene
      */
      this.state.isScrollBelow = this.bounds.top + this.bounds.height / 2 - this.gl.sizes.height / 2 < 0 ? true : false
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

  /* 
    By default, the scroll is sticky.
    This can be changed to regular by using the this.scrollCameraOffset variable manually
  */
  setDefaultScroll(_params: ScrollParams) {
    this.defaultScrollParams = _params
    this.defaultScrollResources = []

    // Enter
    // ↳ Move in
    // ↳ Compensate for tall devices, where the screen height gets greater than the sticky container height
    this.enterScroll = gsap.fromTo(
      _params.uniformsRenderPlane.uPosition.value,
      {
        y: () => 1,
      },
      {
        y: 0,
        ease: 'none',
        immediateRender: false,
        scrollTrigger: {
          invalidateOnRefresh: true,
          scrub: true,
          trigger: _params.trigger,
          start: () => `top-=${this.gl.sizes.height} top+=${Math.max((this.gl.sizes.height - this.bounds.height) / 2, 0)}`,
          end: () => `top top+=${Math.max((this.gl.sizes.height - this.bounds.height) / 2, 0)}`,
          refreshPriority: this.state.isScrollBelow ? -99 : -100,
          // markers: true,
        },
      },
    )

    this.defaultScrollResources.push(this.enterScroll)

    // Leave
    // ↳ Move out
    // ↳ Compensate for tall devices, where the screen height gets greater than the sticky container height
    this.leaveScroll = gsap.fromTo(
      _params.uniformsRenderPlane.uPosition.value,
      {
        y: 0,
      },
      {
        y: () => -1,
        ease: 'none',
        immediateRender: false,
        scrollTrigger: {
          invalidateOnRefresh: true,
          scrub: true,
          trigger: _params.endTrigger ? _params.endTrigger : _params.trigger,
          start: () => `bottom top+=${this.gl.sizes.height - Math.max((this.gl.sizes.height - this.bounds.height) / 2, 0)}`,
          end: () => `bottom+=${this.gl.sizes.height} top+=${this.gl.sizes.height - Math.max((this.gl.sizes.height - this.bounds.height) / 2, 0)}`,
          refreshPriority: this.state.isScrollBelow ? -100 : -99,
          // markers: true,
        },
      },
    )

    this.defaultScrollResources.push(this.leaveScroll)

    // Set default value
    if (!this.state.isRendering) {
      gsap.set(_params.uniformsRenderPlane.uPosition.value, {
        y: this.state.isScrollBelow ? -this.gl.sizes.height : this.gl.sizes.height,
      })
    }
    // Set manual offset outside the screen to prevent gsap rendering to take pla
    // this.renderPlane.material.uniforms.uPosition.value.y = -999999

    // Scroll Camera Offset
    this.cameraOffsetScroll = gsap.fromTo(
      this.scrollCameraOffset,
      {
        default: 0,
      },
      {
        default: () => Math.max(this.bounds.height - this.gl.sizes.height, 0),
        ease: 'none',
        immediateRender: false,
        scrollTrigger: {
          invalidateOnRefresh: true,
          scrub: true,
          trigger: _params.trigger,
          start: () => 'top top',
          end: () => `top+=${Math.max(this.bounds.height - this.gl.sizes.height, 0)} top`,
        },
      },
    )

    this.defaultScrollResources.push(this.cameraOffsetScroll)

    this.cameraOffsetInvertedScroll = gsap.fromTo(
      this.scrollCameraOffset,
      {
        inverted: () => Math.max(this.bounds.height - this.gl.sizes.height, 0),
      },
      {
        inverted: 0,
        ease: 'none',
        immediateRender: false,
        scrollTrigger: {
          invalidateOnRefresh: true,
          scrub: true,
          trigger: _params.trigger,
          start: () => 'top top',
          end: () => `top+=${Math.max(this.bounds.height - this.gl.sizes.height, 0)} top`,
        },
      },
    )

    this.defaultScrollResources.push(this.cameraOffsetInvertedScroll)
    this.gsapResources.push(this.enterScroll, this.leaveScroll, this.cameraOffsetScroll, this.cameraOffsetInvertedScroll)
  }

  setDebug() {
    this.debugFolder = this.gl.manager.debugFolder.addFolder('Scene: ' + this.params.id.charAt(0).toUpperCase() + this.params.id.slice(1)).close()
  }

  async compile() {}

  renderPipeline() {}

  update() {}

  dispose() {
    /* 
      Remove render plane
    */
    this.renderPlane.geometry.dispose()
    this.renderPlane.material.dispose()
    this.gl.dispose.allTextures(this.renderPlane)

    /* 
      Kill ScrollTriggers
    */
    this.gsapResources.forEach((_item) => _item.kill())
    this.gsapResources = []

    /* 
      Remove debug folder
    */
    if (this.debugFolder) {
      this.debugFolder.hide() // TODO: Remove, when destroy API will be added to inspector
    }
  }
}
