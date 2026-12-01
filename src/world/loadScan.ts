import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

export interface LoadScanOptions {
  url: string;
  groundY?: number;
  recenterXZ?: boolean;
  scale?: number;
  shadows?: boolean;
  onProgress?: (event: ProgressEvent) => void;
}

let dracoLoader: DRACOLoader | null = null;

function makeLoader(): GLTFLoader {
  const loader = new GLTFLoader();

  if (!dracoLoader) {
    dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath("https://www.gstatic.com/draco/v1/decoders/");
  }
  loader.setDRACOLoader(dracoLoader);
  loader.setMeshoptDecoder(MeshoptDecoder);

  return loader;
}

export async function loadScan(opts: LoadScanOptions): Promise<THREE.Group> {
  const {
    url,
    groundY = 0,
    recenterXZ = true,
    scale = 1,
    shadows = true,
    onProgress,
  } = opts;

  const loader = makeLoader();
  const gltf = await loader.loadAsync(url, onProgress);
  const model = gltf.scene;

  if (scale !== 1) model.scale.setScalar(scale);

  if (shadows) {
    model.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });
  }

  const box = new THREE.Box3().setFromObject(model);
  const center = box.getCenter(new THREE.Vector3());
  if (recenterXZ) {
    model.position.x -= center.x;
    model.position.z -= center.z;
  }
  model.position.y -= box.min.y - groundY;

  return model;
}

export function getScanSize(model: THREE.Object3D): THREE.Vector3 {
  return new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
}
