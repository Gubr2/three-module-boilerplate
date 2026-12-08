import * as THREE from 'three/webgpu'
import { uniform, uv, vec3 } from 'three/tsl'

/*
  Sample
  ↳ No uniform cloning supported
*/
export function getSampleMaterial() {
  const uniforms = {
    uBlue: uniform(0),
  }

  const material = new THREE.MeshBasicNodeMaterial()

  material.colorNode = vec3(uv(), uniforms.uBlue)

  return Object.assign(material, { uniforms })
}
