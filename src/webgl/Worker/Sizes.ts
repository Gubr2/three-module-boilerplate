import type { SizesSnapshot } from './Protocol'

export default class WorkerSizes {
  breakpoints: {
    tablet: number
    mobile: number
  }
  width: number
  height: number
  pixelRatio: number
  aspect: number
  isTouchDevice: boolean
  isDesktop: boolean
  isTablet: boolean
  isMobile: boolean

  constructor(_snapshot: SizesSnapshot) {
    this.breakpoints = _snapshot.breakpoints
    this.width = _snapshot.width
    this.height = _snapshot.height
    this.pixelRatio = _snapshot.pixelRatio
    this.aspect = _snapshot.aspect
    this.isTouchDevice = _snapshot.isTouchDevice
    this.isDesktop = _snapshot.isDesktop
    this.isTablet = _snapshot.isTablet
    this.isMobile = _snapshot.isMobile
  }

  /*
    Sync
  */
  sync(_snapshot: SizesSnapshot): void {
    this.breakpoints = _snapshot.breakpoints
    this.width = _snapshot.width
    this.height = _snapshot.height
    this.pixelRatio = _snapshot.pixelRatio
    this.aspect = _snapshot.aspect
    this.isTouchDevice = _snapshot.isTouchDevice
    this.isDesktop = _snapshot.isDesktop
    this.isTablet = _snapshot.isTablet
    this.isMobile = _snapshot.isMobile
  }

  /*
    Responsive FOV
  */
  setResponsiveFov(_fov: number, _referenceAspect: number, _zoom = 1, _aspect = this.aspect, _clamp: boolean | number = true): number {
    const fovInRadians = (_fov * Math.PI) / 180
    const clampAspect = _clamp === true ? Infinity : _clamp === false ? _referenceAspect : _clamp
    const tanHalf = (Math.tan(fovInRadians / 2) / _zoom) * (Math.min(Math.max(_aspect, _referenceAspect), clampAspect) / _aspect)

    return 2 * Math.atan(tanHalf) * (180 / Math.PI)
  }
}
