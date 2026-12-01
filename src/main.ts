import "./style.css";
import * as THREE from "three";
import { createScene } from "./scene";
import { buildWorld } from "./world";
import { createPlayer, WALK_SPEED } from "./player";
import { createCameraRig } from "./camera";
import { createUI } from "./ui";
import { createInput } from "./input";
import { createPicking } from "./picking";

const app = document.getElementById("app")!;

const { scene, camera, renderer, effect } = createScene(app);
const world = buildWorld(scene);

const player = createPlayer(scene, world.colliders);
const cameraRig = createCameraRig(world.solids);
const ui = createUI(document.body);

const input = createInput({
  dom: renderer.domElement,
  lookpad: ui.lookpad,
  sticks: [
    { stick: ui.stick, knob: ui.knob },
    { stick: ui.stickR, knob: ui.knobR },
  ],
});

createPicking({
  dom: renderer.domElement,
  lookpad: ui.lookpad,
  camera,
  targets: world.items.map((it) => it.mesh),
  onPick: (product) => ui.openDetail(product),
});

const doorRay = new THREE.Raycaster();
const doorNdc = new THREE.Vector2();
let doorDownX = 0;
let doorDownY = 0;
let doorDownId = -1;
let doorOpen = false;
let doorProgress = 0;

const isDoorPickSurface = (target: EventTarget | null) => target === renderer.domElement || target === ui.lookpad;

window.addEventListener("pointerdown", (e) => {
  if (!isDoorPickSurface(e.target)) return;
  doorDownX = e.clientX;
  doorDownY = e.clientY;
  doorDownId = e.pointerId;
});

window.addEventListener("pointerup", (e) => {
  if (e.pointerId !== doorDownId) return;
  doorDownId = -1;
  if (!isDoorPickSurface(e.target)) return;
  if (Math.hypot(e.clientX - doorDownX, e.clientY - doorDownY) > 8) return;

  const rect = renderer.domElement.getBoundingClientRect();
  doorNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  doorNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  doorRay.setFromCamera(doorNdc, camera);
  const hits = doorRay.intersectObjects(world.entranceDoor.targets, true);
  if (hits.length) doorOpen = !doorOpen;
});

ui.bindSpeed({
  min: 0.04,
  max: 0.3,
  step: 0.01,
  value: player.getWalkSpeed(),
  format: (v) => "x" + (v / WALK_SPEED).toFixed(1),
  onChange: (v) => player.setWalkSpeed(v),
});

let lastWhere = "";
let lastHint = "";
let lastShowHint = true;
let lastId = "";

function tick() {
  player.update(input);
  cameraRig.update(camera, player, input);

  doorProgress += ((doorOpen ? 1 : 0) - doorProgress) * 0.16;
  world.entranceDoor.panel.rotation.y = doorProgress * Math.PI * 0.46;

  const pos = player.group.position;
  const { bounds, galleryBounds } = world;
  const inside =
    pos.x > bounds.minx && pos.x < bounds.maxx && pos.z > bounds.minz && pos.z < bounds.maxz;
  const inGallery =
    pos.x > galleryBounds.minx &&
    pos.x < galleryBounds.maxx &&
    pos.z > galleryBounds.minz &&
    pos.z < galleryBounds.maxz;

  const whereTxt = inside ? "店内" : inGallery ? "商品ギャラリー" : "店外";
  if (whereTxt !== lastWhere) {
    lastWhere = whereTxt;
    ui.setWhere(whereTxt);
  }

  const cfX = Math.sin(player.angle);
  const cfZ = Math.cos(player.angle);
  let best: (typeof world.items)[number] | null = null;
  let bd = 2.9;
  for (const it of world.items) {
    const dx = it.x - pos.x;
    const dz = it.z - pos.z;
    const d = Math.hypot(dx, dz);
    if (d < bd) {
      const dot = (dx / d) * cfX + (dz / d) * cfZ;
      if (dot > 0.3) {
        best = it;
        bd = d;
      }
    }
  }

  const bestId = best ? best.product.id : "";
  if (bestId !== lastId) {
    lastId = bestId;
    ui.setProduct(best ? best.product : null);
  }

  const hintTxt = !player.started
    ? "ドアから店内へ入ってみよう"
    : inside && !best
      ? "ショーケースに近づいて、商品をタップ"
      : "";
  const showHint = hintTxt !== "";
  if (hintTxt !== lastHint || showHint !== lastShowHint) {
    lastHint = hintTxt;
    lastShowHint = showHint;
    ui.setHint(hintTxt, showHint);
  }

  effect.render(scene, camera);
  requestAnimationFrame(tick);
}

tick();
