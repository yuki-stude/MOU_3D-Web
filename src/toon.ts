import * as THREE from "three";

export function toonMat(color: number, rough = 0.78, metal = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: rough,
    metalness: metal,
  });
}

export function noOutline<T extends THREE.Material>(mat: T): T {
  mat.userData.outlineParameters = { visible: false };
  return mat;
}
