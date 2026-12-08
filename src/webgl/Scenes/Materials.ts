import * as THREE from 'three/webgpu'
import { uv, vec3 } from 'three/tsl'

/*
  Sample
*/
export function getSampleMaterial() {
  const material = new THREE.MeshBasicNodeMaterial()

  material.colorNode = vec3(uv(), 0.0)

  return material
}
