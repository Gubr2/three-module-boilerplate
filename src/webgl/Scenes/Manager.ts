import Gl from '../Worker/Gl'
import type { DynamicTexture, SceneDomInit, SceneFrameState, SceneResizeState } from '../Worker/Protocol'

import _Scene from './Instances/_Scene'
import SceneBoilerplate from './Instances/SceneBoilerplate'

export default class Manager {
  gl: Gl
  sceneInstances: Record<string, _Scene>
  sceneDoms: SceneDomInit[]

  constructor(_sceneDoms: SceneDomInit[]) {
    this.gl = new Gl()
    this.sceneDoms = _sceneDoms
    this.sceneInstances = {}
  }

  init() {
    this.add()
  }

  add() {
    this.sceneDoms.forEach((_scene) => {
      switch (_scene.name) {
        case 'boilerplate':
          this.sceneInstances[_scene.id] = new SceneBoilerplate({
            bounds: _scene.bounds,
            isScrollBelow: _scene.isScrollBelow,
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

  async replace(_sceneDoms: SceneDomInit[], _dynamicTextures: DynamicTexture[]): Promise<string[]> {
    this.sceneDoms = _sceneDoms

    await this.gl.assets.checkSceneDependenciesLoaded(
      [...new Set(this.sceneDoms.map((_scene) => _scene.name).filter((_name): _name is string => _name !== undefined))],
      _dynamicTextures,
    )

    this.dispose()

    const lockedIds = Object.keys(this.sceneInstances)

    this.add()

    this.gl.isCompiling = true

    await this.gl.renderer.compile()

    this.gl.isCompiling = false

    return lockedIds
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

  syncFrame(_states: SceneFrameState[]) {
    _states.forEach((_state) => {
      this.sceneInstances[_state.id]?.syncFrame(_state)
    })
  }

  resize(_states: SceneResizeState[]) {
    _states.forEach((_state) => {
      this.sceneInstances[_state.id]?.syncResize(_state)
    })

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
