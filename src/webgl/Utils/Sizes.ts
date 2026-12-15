import Gl from '../Gl'
import type { SizesSnapshot } from '../Worker/Protocol'

export default class Sizes {
  gl: Gl
  breakpoints: {
    tablet: number
    mobile: number
  }
  width!: number
  height!: number
  pixelRatio!: number
  aspect!: number

  isTouchDevice!: boolean
  isDesktop!: boolean
  isTablet!: boolean
  isMobile!: boolean

  constructor() {
    this.gl = new Gl()

    // Breakpoints
    this.breakpoints = {
      tablet: 992,
      mobile: 768,
    }

    // Setup
    this.set()
  }

  set() {
    this.width = window.innerWidth
    this.height = window.innerHeight
    this.pixelRatio = Math.min(window.devicePixelRatio, this.getMaxPixelRatio())
    this.aspect = this.width / this.height

    this.isDesktop = this.width >= this.breakpoints.tablet
    this.isTablet = this.width >= this.breakpoints.mobile && this.width < this.breakpoints.tablet
    this.isMobile = this.width < this.breakpoints.mobile

    // Detect if the device is a touch device
    this.isTouchDevice = window.matchMedia('(hover: none)').matches
  }

  /*
    Pixel Ratio
  */
  getMaxPixelRatio() {
    switch (this.gl.performance.tier?.tier) {
      case 3:
        return 1.5
      case 2:
        return 1.25
      default:
        return 1
    }
  }

  /*
    Responsive FOV
  */
  setResponsiveFov(_fov: number, _referenceAspect: number, _zoom = 1, _aspect = this.aspect, _clamp: boolean | number = true) {
    const fovInRadians = (_fov * Math.PI) / 180
    const clampAspect = _clamp === true ? Infinity : _clamp === false ? _referenceAspect : _clamp
    const tanHalf = (Math.tan(fovInRadians / 2) / _zoom) * (Math.min(Math.max(_aspect, _referenceAspect), clampAspect) / _aspect)

    return 2 * Math.atan(tanHalf) * (180 / Math.PI)
  }

  resize() {
    this.set()
  }

  getSnapshot(): SizesSnapshot {
    return {
      breakpoints: {
        tablet: this.breakpoints.tablet,
        mobile: this.breakpoints.mobile,
      },
      width: this.width,
      height: this.height,
      pixelRatio: this.pixelRatio,
      aspect: this.aspect,
      isTouchDevice: this.isTouchDevice,
      isDesktop: this.isDesktop,
      isTablet: this.isTablet,
      isMobile: this.isMobile,
    }
  }
}
