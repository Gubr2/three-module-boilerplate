import type { TierResult } from 'detect-gpu'

export interface SceneBounds {
  left: number
  top: number
  width: number
  height: number
  aspect: number
  viewWidth: number
  viewHeight: number
  viewAspect: number
}

export interface SizesSnapshot {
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
}

export interface MouseSnapshot {
  width: number
  height: number
  isMouseHolding: boolean
  isMouseMoved: boolean
  defaultX: number
  defaultY: number
  normalizedCurrentX: number
  normalizedCurrentY: number
  normalizedPreviousX: number
  normalizedPreviousY: number
  directionX: number
  directionY: number
  paceDefault: number
  paceSeparatedX: number
  paceSeparatedY: number
  dragStartX: number
  dragStartY: number
  dragDistanceDefault: number
  dragDistanceSeparatedX: number
  dragDistanceSeparatedY: number
  dragSide: 'left' | 'right' | 'top' | 'bottom'
  dragPaceDefault: number
  dragPaceSeparatedX: number
  dragPaceSeparatedY: number
}

export interface DynamicTexture {
  key: string
  url: string
}

export interface SceneDomInit {
  id: string
  name: string | undefined
  bounds: SceneBounds
  isScrollBelow: boolean
}

export interface SceneFrameState {
  id: string
  isRendering: boolean
  scrollY: number
  scrollCameraOffsetDefault: number
  scrollCameraOffsetInverted: number
}

export interface SceneResizeState {
  id: string
  bounds: SceneBounds
  isScrollBelow: boolean
}

export type MainToWorkerMessage =
  | {
      type: 'init'
      canvases: OffscreenCanvas[]
      assetsPath: string
      isDebug: boolean
      isProd: boolean
      sizes: SizesSnapshot
      tier: TierResult | null
      sceneDoms: SceneDomInit[]
      dynamicTextures: DynamicTexture[]
    }
  | {
      type: 'frame'
      elapsed: number
      delta: number
      mouse: MouseSnapshot
      scenes: SceneFrameState[]
    }
  | {
      type: 'resize'
      sizes: SizesSnapshot
      scenes: SceneResizeState[]
    }
  | {
      type: 'replace'
      sceneDoms: SceneDomInit[]
      dynamicTextures: DynamicTexture[]
    }
  | {
      type: 'destroy'
    }

export type WorkerToMainMessage =
  | { type: 'progress'; progress: number }
  | { type: 'ready' }
  | { type: 'frameDone' }
  | { type: 'replaced'; lockedIds: string[] }
