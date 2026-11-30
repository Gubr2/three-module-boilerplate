import * as THREE from 'three/webgpu'
import { uv, vec3 } from 'three/tsl'

import Gl from '../Gl'

export default class Materials {
  gl: Gl
  settings: Record<string, any>

  constructor() {
    this.gl = new Gl()

    /*
      Settings
    */
    this.settings = {}
  }

  /*
    Sample
  */
  setSampleMaterial(_mesh: THREE.Mesh) {
    const material = new THREE.MeshBasicNodeMaterial()

    material.colorNode = vec3(uv(), 0.0)

    _mesh.material = material
  }
}
