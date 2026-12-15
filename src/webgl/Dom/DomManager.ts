import ScrollTrigger from 'gsap/ScrollTrigger'

import Gl from '../Gl'
import DomScene from './DomScene'
import type { DynamicTexture, SceneDomInit, SceneFrameState, SceneResizeState } from '../Worker/Protocol'

export default class DomManager {
  gl: Gl
  scenes: Record<string, DomScene>
  pendingScenes: Record<string, DomScene> | null
  replaceResolver: ((_lockedIds: string[]) => void) | null

  constructor() {
    this.gl = new Gl()
    this.scenes = {}
    this.pendingScenes = null
    this.replaceResolver = null

    this.scenes = this.collectScenes()
  }

  /*
    DOM Discovery
  */
  collectScenes(): Record<string, DomScene> {
    const collected: Record<string, DomScene> = {}

    Array.from(document.querySelectorAll<HTMLElement>('[data-gl-scene], [data-gl-scene-start]')).forEach((_element) => {
      const hasStart = _element.dataset.glSceneStart
      let end: HTMLElement | null = null

      if (hasStart) {
        end = document.querySelector<HTMLElement>(`[data-gl-scene-end="${_element.dataset.glSceneStart}"]`)

        if (!end) {
          console.warn(`[WebGPU] [Scene: ${_element.dataset.glSceneStart}] - No end scene found for start scene`)
          return
        }
      }

      const name = hasStart ? _element.dataset.glSceneStart : _element.dataset.glScene
      const id = `${name}_${crypto.randomUUID()}`

      collected[id] = new DomScene({
        id,
        name,
        dom: _element,
        endDom: end,
      })
    })

    return collected
  }

  collectDynamicTextures(): DynamicTexture[] {
    const seen = new Set<string>()
    const textures: DynamicTexture[] = []

    document.querySelectorAll('[data-gl-texture-src]').forEach((_element) => {
      const src = _element.getAttribute('data-gl-texture-src')

      if (!src || seen.has(src)) return

      seen.add(src)
      textures.push({
        key: src,
        url: new URL(src, window.location.href).href,
      })
    })

    return textures
  }

  /*
    Snapshots
  */
  getInitStates(_scenes: Record<string, DomScene> = this.scenes): SceneDomInit[] {
    return Object.values(_scenes).map((_scene) => _scene.getInitState())
  }

  getFrameStates(): SceneFrameState[] {
    return Object.values(this.scenes).map((_scene) => _scene.getFrameState())
  }

  getResizeStates(): SceneResizeState[] {
    return Object.values(this.scenes).map((_scene) => _scene.getResizeState())
  }

  /*
    Page Transitions
  */
  async replace(): Promise<void> {
    const nextScenes = this.collectScenes()
    this.pendingScenes = nextScenes

    const lockedIds = await new Promise<string[]>((_resolve) => {
      this.replaceResolver = _resolve

      this.gl.postToWorker({
        type: 'replace',
        sceneDoms: this.getInitStates(nextScenes),
        dynamicTextures: this.collectDynamicTextures(),
      })
    })

    const nextActive: Record<string, DomScene> = {}

    for (const key in this.scenes) {
      if (lockedIds.includes(key)) {
        nextActive[key] = this.scenes[key]
      } else {
        this.scenes[key].dispose()
      }
    }

    for (const key in nextScenes) {
      nextActive[key] = nextScenes[key]
    }

    this.scenes = nextActive
    this.pendingScenes = null

    ScrollTrigger.refresh()
  }

  resolveReplace(_lockedIds: string[]): void {
    const resolver = this.replaceResolver
    this.replaceResolver = null
    resolver?.(_lockedIds)
  }

  /*
    Resize
  */
  resize(): void {
    for (const key in this.scenes) {
      this.scenes[key].resize()
    }
  }

  /*
    Destroy
  */
  destroy(): void {
    for (const key in this.scenes) {
      this.scenes[key].dispose()
    }

    if (this.pendingScenes) {
      for (const key in this.pendingScenes) {
        this.pendingScenes[key].dispose()
      }
      this.pendingScenes = null
    }

    this.scenes = {}
  }
}
