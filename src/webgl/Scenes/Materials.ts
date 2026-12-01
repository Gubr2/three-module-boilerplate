import * as THREE from 'three'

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
    _mesh.material = new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `
        varying vec2 vUv;

        void main() {
          vUv = uv;

          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;

        void main() {
          gl_FragColor = vec4(vUv, 0.0, 1.0);
        }
      `,
    })
  }
}
