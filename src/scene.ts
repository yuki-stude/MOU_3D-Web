import * as THREE from "three";
import { OutlineEffect } from "three/examples/jsm/effects/OutlineEffect.js";

export interface SceneBundle {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  effect: OutlineEffect;
}

export function createScene(mount: HTMLElement): SceneBundle {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xd8e1e6);
  scene.fog = new THREE.Fog(0xd8e1e6, 28, 92);

  const camera = new THREE.PerspectiveCamera(
    62,
    window.innerWidth / window.innerHeight,
    0.05,
    200,
  );

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  mount.appendChild(renderer.domElement);

  const effect = new OutlineEffect(renderer, {
    defaultThickness: 0,
    defaultColor: [0.08, 0.08, 0.08],
    defaultAlpha: 0,
  });

  scene.add(new THREE.HemisphereLight(0xf2f6f8, 0x7d7467, 1.15));
  scene.add(new THREE.AmbientLight(0xffffff, 0.24));

  const sun = new THREE.DirectionalLight(0xfff2df, 2.25);
  sun.position.set(10, 18, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 60;
  sun.shadow.camera.left = -30;
  sun.shadow.camera.right = 30;
  sun.shadow.camera.top = 30;
  sun.shadow.camera.bottom = -30;
  scene.add(sun);

  const rim = new THREE.DirectionalLight(0xbfd7ff, 0.35);
  rim.position.set(-14, 10, -8);
  scene.add(rim);

  const fill = new THREE.PointLight(0xffe1c2, 0.35, 42);
  fill.position.set(-2, 6, 6);
  scene.add(fill);

  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  return { scene, camera, renderer, effect };
}
