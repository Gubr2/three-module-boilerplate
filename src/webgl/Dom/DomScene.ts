import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

import Gl from '../Gl'
import type { SceneBounds, SceneDomInit, SceneFrameState, SceneResizeState } from '../Worker/Protocol'

export interface DomSceneParams {
  id: string
  name: string | undefined
  dom: HTMLElement
  endDom: HTMLElement | null
}

export default class DomScene {
  gl: Gl
  id: string
  name: string | undefined
  dom: HTMLElement
  endDom: HTMLElement | null
  bounds!: SceneBounds
  isRendering: boolean
  isScrollBelow: boolean
  scrollPosition: { y: number }
  scrollCameraOffset: {
    default: number
    inverted: number
  }
  gsapResources: Array<{ kill: () => void }>
  enterScroll?: gsap.core.Tween
  leaveScroll?: gsap.core.Tween
  renderingScroll?: ScrollTrigger
  cameraOffsetScroll?: gsap.core.Tween
  cameraOffsetInvertedScroll?: gsap.core.Tween

  constructor(_params: DomSceneParams) {
    gsap.registerPlugin(ScrollTrigger)

    this.gl = new Gl()
    this.id = _params.id
    this.name = _params.name
    this.dom = _params.dom
    this.endDom = _params.endDom

    this.isRendering = false
    this.isScrollBelow = false
    this.scrollPosition = { y: 0 }
    this.scrollCameraOffset = {
      default: 0,
      inverted: 0,
    }
    this.gsapResources = []

    this.getBounds()
    this.setRenderingOnScroll()
    this.setDefaultScroll()
  }

  /*
    Bounds
  */
  getBounds(): void {
    const bounds = this.dom.getBoundingClientRect()

    this.bounds = {
      width: bounds.width,
      height: bounds.height,
      aspect: 0,
      viewWidth: bounds.width,
      viewHeight: Math.min(bounds.height, this.gl.sizes.height),
      viewAspect: 0,
      left: bounds.left,
      top: bounds.top,
    }

    if (this.endDom) {
      const endBounds = this.endDom.getBoundingClientRect()

      this.bounds.height = endBounds.bottom - bounds.top
      this.bounds.viewHeight = Math.min(this.bounds.height, this.gl.sizes.height)
    }

    this.bounds.aspect = this.bounds.width / this.bounds.height
    this.bounds.viewAspect = this.bounds.viewWidth / this.bounds.viewHeight
    this.isScrollBelow = this.bounds.top + this.bounds.height / 2 - this.gl.sizes.height / 2 < 0
  }

  /*
    Scroll Triggers
  */
  setRenderingOnScroll(): void {
    this.isRendering = false

    this.renderingScroll = ScrollTrigger.create({
      trigger: this.dom,
      endTrigger: this.endDom,
      start: () => 'top bottom',
      end: () => 'bottom top',
      invalidateOnRefresh: true,
      onEnter: () => {
        this.isRendering = true
      },
      onEnterBack: () => {
        this.isRendering = true
      },
      onLeave: () => {
        this.isRendering = false
      },
      onLeaveBack: () => {
        this.isRendering = false
      },
      onRefresh: (_self) => {
        const scrollState = _self.scroll()
        this.isRendering = scrollState >= _self.start && scrollState < _self.end
      },
    })

    this.gsapResources.push(this.renderingScroll)
  }

  setDefaultScroll(): void {
    this.enterScroll = gsap.fromTo(
      this.scrollPosition,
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
          trigger: this.dom,
          start: () => `top-=${this.gl.sizes.height} top+=${Math.max((this.gl.sizes.height - this.bounds.height) / 2, 0)}`,
          end: () => `top top+=${Math.max((this.gl.sizes.height - this.bounds.height) / 2, 0)}`,
          refreshPriority: this.isScrollBelow ? -99 : -100,
        },
      },
    )

    this.leaveScroll = gsap.fromTo(
      this.scrollPosition,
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
          trigger: this.endDom ? this.endDom : this.dom,
          start: () => `bottom top+=${this.gl.sizes.height - Math.max((this.gl.sizes.height - this.bounds.height) / 2, 0)}`,
          end: () => `bottom+=${this.gl.sizes.height} top+=${this.gl.sizes.height - Math.max((this.gl.sizes.height - this.bounds.height) / 2, 0)}`,
          refreshPriority: this.isScrollBelow ? -100 : -99,
        },
      },
    )

    if (!this.isRendering) {
      gsap.set(this.scrollPosition, {
        y: this.isScrollBelow ? -this.gl.sizes.height : this.gl.sizes.height,
      })
    }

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
          trigger: this.dom,
          start: () => 'top top',
          end: () => `top+=${Math.max(this.bounds.height - this.gl.sizes.height, 0)} top`,
        },
      },
    )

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
          trigger: this.dom,
          start: () => 'top top',
          end: () => `top+=${Math.max(this.bounds.height - this.gl.sizes.height, 0)} top`,
        },
      },
    )

    this.gsapResources.push(this.enterScroll, this.leaveScroll, this.cameraOffsetScroll, this.cameraOffsetInvertedScroll)
  }

  /*
    Snapshots
  */
  getInitState(): SceneDomInit {
    return {
      id: this.id,
      name: this.name,
      bounds: {
        left: this.bounds.left,
        top: this.bounds.top,
        width: this.bounds.width,
        height: this.bounds.height,
        aspect: this.bounds.aspect,
        viewWidth: this.bounds.viewWidth,
        viewHeight: this.bounds.viewHeight,
        viewAspect: this.bounds.viewAspect,
      },
      isScrollBelow: this.isScrollBelow,
    }
  }

  getFrameState(): SceneFrameState {
    return {
      id: this.id,
      isRendering: this.isRendering,
      scrollY: this.scrollPosition.y,
      scrollCameraOffsetDefault: this.scrollCameraOffset.default,
      scrollCameraOffsetInverted: this.scrollCameraOffset.inverted,
    }
  }

  getResizeState(): SceneResizeState {
    return {
      id: this.id,
      bounds: {
        left: this.bounds.left,
        top: this.bounds.top,
        width: this.bounds.width,
        height: this.bounds.height,
        aspect: this.bounds.aspect,
        viewWidth: this.bounds.viewWidth,
        viewHeight: this.bounds.viewHeight,
        viewAspect: this.bounds.viewAspect,
      },
      isScrollBelow: this.isScrollBelow,
    }
  }

  /*
    Resize
  */
  resize(): void {
    this.getBounds()

    if (this.enterScroll?.scrollTrigger) this.enterScroll.scrollTrigger.vars.refreshPriority = this.isScrollBelow ? -99 : -100
    if (this.leaveScroll?.scrollTrigger) this.leaveScroll.scrollTrigger.vars.refreshPriority = this.isScrollBelow ? -100 : -99
  }

  /*
    Dispose
  */
  dispose(): void {
    this.gsapResources.forEach((_item) => _item.kill())
    this.gsapResources = []
  }
}
