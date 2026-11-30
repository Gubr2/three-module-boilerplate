import * as THREE from 'three/webgpu'
import { float, mix, texture, time, uniform, uv } from 'three/tsl'

import Gl from '../Gl'

export default class Materials {
  gl: Gl
  settings: Record<string, any>

  constructor() {
    this.gl = new Gl()

    /*
      Settings
    */
    this.settings = {
      sample: {
        uColorA: uniform(new THREE.Color(0x2b3a67)),
        uColorB: uniform(new THREE.Color(0xff8a5b)),
        uNoiseScale: uniform(float(0.5)),
        uNoiseStrength: uniform(float(0.4)),
        uSpeed: uniform(float(0.05)),
      },
    }
  }

  /*
    Sample
  */
  setSampleMaterial(_mesh: THREE.Mesh) {
    const material = new THREE.MeshBasicNodeMaterial()

    const noise = texture(this.gl.assets.textures.noise, uv().mul(this.settings.sample.uNoiseScale).add(time.mul(this.settings.sample.uSpeed))).r

    material.colorNode = mix(this.settings.sample.uColorA, this.settings.sample.uColorB, uv().y.add(noise.sub(0.5).mul(this.settings.sample.uNoiseStrength)).saturate())

    _mesh.material = material
  }

  /*
    Debug
  */
  setDebug(_folder: any) {
    const folder = _folder.addFolder('Sample Material').close()

    folder.addColor(this.settings.sample.uColorA, 'value').name('Color A')
    folder.addColor(this.settings.sample.uColorB, 'value').name('Color B')
    folder.add(this.settings.sample.uNoiseScale, 'value', 0, 4, 0.01).name('Noise Scale')
    folder.add(this.settings.sample.uNoiseStrength, 'value', 0, 1, 0.01).name('Noise Strength')
    folder.add(this.settings.sample.uSpeed, 'value', 0, 1, 0.01).name('Speed')
  }
}
