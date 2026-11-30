import ScrollTrigger from 'gsap/ScrollTrigger'

import Gl from '../Gl'

import _Scene from './Instances/_Scene'
import SceneBoilerplate from './Instances/SceneBoilerplate'

interface SceneDom {
  id: string
  name: string | undefined
  dom: HTMLElement
  endDom: HTMLElement | null
}

export default class Manager {
  gl: Gl
  sceneInstances!: Record<string, _Scene>
  debugFolder: any

  sceneDoms: SceneDom[]

  constructor() {
    this.gl = new Gl()

    /* 
      Scenes
    */
    this.sceneDoms = []
    this.sceneInstances = {}

    // Get scene DOMs on first init
    this.getSceneDoms()
  }

  init() {
    // Debug (first to expose the folder)
    if (this.gl.isDebug) this.setDebug()

    // Add scenes
    this.add()
  }

  setDebug() {
    this.debugFolder = this.gl.renderer.inspector?.createParameters('Scenes').close()

    this.debugFolder.addButton({ add: () => this.add() }, 'add').name('Add All')
    this.debugFolder.addButton({ dispose: () => this.dispose() }, 'dispose').name('Dispose All')
  }

  add() {
    this.sceneDoms.forEach((_scene, _index) => {
      switch (_scene.name) {
        case 'boilerplate':
          this.sceneInstances[_scene.id] = new SceneBoilerplate({
            dom: _scene.dom,
            endDom: _scene.endDom,
            isFollowingDom: true,
            id: _scene.name,
            layer: 0,
          })

          break

        default:
          break
      }
    })

    for (const key in this.sceneInstances) {
      this.gl.scene.add(this.sceneInstances[key].renderPlane)
    }
  }

  getSceneDoms() {
    this.sceneDoms = Array.from(document.querySelectorAll<HTMLElement>('[data-gl-scene], [data-gl-scene-start]'))
      .map((_scene): SceneDom | null => {
        // If it comes from a start
        const hasStart = _scene.dataset.glSceneStart

        // Check if there is an end
        let end: HTMLElement | null = null

        if (hasStart) {
          end = document.querySelector<HTMLElement>(`[data-gl-scene-end="${_scene.dataset.glSceneStart}"]`)

          // If no end scene found, warn
          if (!end) {
            console.warn(`[WebGPU] [Scene: ${_scene.dataset.glSceneStart}] - No end scene found for start scene`)

            return null
          }
        }

        // Return the scene object
        return {
          id: `${hasStart ? _scene.dataset.glSceneStart : _scene.dataset.glScene}_${crypto.randomUUID()}`,
          name: hasStart ? _scene.dataset.glSceneStart : _scene.dataset.glScene,
          dom: _scene,
          endDom: end,
        }
      })
      // Filter out scenes with start but no end
      .filter((_scene) => _scene !== null)
  }

  async replace() {
    this.getSceneDoms()

    await this.gl.assets.checkSceneDependenciesLoaded([...new Set(this.sceneDoms.map((_scene) => _scene.name).filter((_name) => _name !== undefined))])

    this.dispose()
    this.add()

    this.gl.isCompiling = true

    await this.gl.renderer.compile()

    this.gl.isCompiling = false

    ScrollTrigger.refresh()
  }

  dispose() {
    for (const key in this.sceneInstances) {
      if (this.sceneInstances[key].params.lockDuringTransition) continue

      this.remove(key)
    }
  }

  destroy() {
    for (const key in this.sceneInstances) {
      this.remove(key)
    }
  }

  remove(_key: string) {
    this.gl.scene.remove(this.sceneInstances[_key].renderPlane)
    this.sceneInstances[_key].dispose()

    delete this.sceneInstances[_key]
  }

  resize() {
    for (const key in this.sceneInstances) {
      this.sceneInstances[key].resize()
    }
  }

  update() {
    for (const key in this.sceneInstances) {
      this.sceneInstances[key].update()
    }
  }
}
