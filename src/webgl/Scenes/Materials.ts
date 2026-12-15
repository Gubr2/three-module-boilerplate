import * as THREE from 'three/webgpu'
import { uniform, uv, vec3 } from 'three/tsl'

import Gl from '../Worker/Gl'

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
    ↳ No uniform cloning supported
  */
  getSampleMaterial() {
    const uniforms = {
      uBlue: uniform(0),
    }

    const material = new THREE.MeshBasicNodeMaterial()

    material.colorNode = vec3(uv(), uniforms.uBlue)

    return Object.assign(material, { uniforms })
  }
}
