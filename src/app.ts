// 3Dマップ本体。main.ts が商品データを読み込んだあとに読み込まれる。
import * as THREE from "three";
import { createScene } from "./scene";
import { buildWorld } from "./world";
import { createPlayer, WALK_SPEED } from "./player";
import { createCameraRig } from "./camera";
import { createUI } from "./ui";
import { createInput } from "./input";
import { createPicking } from "./picking";
import { createAudio } from "./audio";

const app = document.getElementById("app")!;
const audio = createAudio();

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

// スタート地点に置き、キャラとカメラを最初に向く地点（お店の入口）へ向ける。
{
  const { x, z, lookAtX, lookAtZ } = world.spawn;
  const fx = lookAtX - x;
  const fz = lookAtZ - z;
  player.placeAt(x, z, Math.atan2(fx, fz));
  input.yaw = Math.atan2(-fx, -fz); // カメラはキャラの真後ろから同じ方向を見る
}

createPicking({
  dom: renderer.domElement,
  lookpad: ui.lookpad,
  camera,
  targets: world.items.map((it) => it.mesh),
  onPick: (product) => ui.openDetail(product),
});

const isInside = (p: THREE.Vector3) => {
  const b = world.bounds;
  return p.x > b.minx && p.x < b.maxx && p.z > b.minz && p.z < b.maxz;
};

// ドア・店員のタップ判定。ドラッグ（カメラ回転）と区別するため、押下→離すの移動量が小さいときだけ反応する。
const tapRay = new THREE.Raycaster();
const tapNdc = new THREE.Vector2();
const tapTargets = [...world.entranceDoor.targets, world.staff];
let tapDownX = 0;
let tapDownY = 0;
let tapDownId = -1;
let doorOpen = false;
let doorProgress = 0;
let talkedToStaff = false;

const isTapSurface = (target: EventTarget | null) => target === renderer.domElement || target === ui.lookpad;
const isStaffObject = (o: THREE.Object3D | null) => {
  for (; o; o = o.parent) if (o.userData.staff) return true;
  return false;
};

window.addEventListener("pointerdown", (e) => {
  if (!isTapSurface(e.target)) return;
  tapDownX = e.clientX;
  tapDownY = e.clientY;
  tapDownId = e.pointerId;
});

window.addEventListener("pointerup", (e) => {
  if (e.pointerId !== tapDownId) return;
  tapDownId = -1;
  if (!isTapSurface(e.target)) return;
  if (Math.hypot(e.clientX - tapDownX, e.clientY - tapDownY) > 8) return;

  const rect = renderer.domElement.getBoundingClientRect();
  tapNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  tapNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  tapRay.setFromCamera(tapNdc, camera);
  const hit = tapRay.intersectObjects(tapTargets, true)[0];
  if (!hit) return;

  if (isStaffObject(hit.object)) {
    // 店の外から壁越しに話しかけられないよう、店内にいるときだけ反応する。
    if (!isInside(player.group.position)) return;
    talkedToStaff = true;
    ui.openMenu();
    return;
  }
  doorOpen = !doorOpen;
  audio.playDoorBell(doorOpen ? 1 : 0.55); // 開けるとき「カラン、コロン」、閉めるときは小さめ
});

ui.bindAudio({
  bgm: audio.bgmEnabled,
  sfx: audio.sfxEnabled,
  onBgmChange: (on) => audio.setBgmEnabled(on),
  onSfxChange: (on) => audio.setSfxEnabled(on),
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
  // メニュー・商品詳細を開いている間は移動入力を止める（閉じたら再開）。
  input.setEnabled(!ui.isModalOpen());
  player.update(input);
  cameraRig.update(camera, player, input);

  doorProgress += ((doorOpen ? 1 : 0) - doorProgress) * 0.16;
  world.entranceDoor.setOpenAmount(doorProgress);

  const pos = player.group.position;
  const { galleryBounds } = world;
  const inside = isInside(pos);
  const inGallery =
    pos.x > galleryBounds.minx &&
    pos.x < galleryBounds.maxx &&
    pos.z > galleryBounds.minz &&
    pos.z < galleryBounds.maxz;

  const whereTxt = inside ? "店内" : inGallery ? "商品ギャラリー" : "店外";
  if (whereTxt !== lastWhere) {
    lastWhere = whereTxt;
    ui.setWhere(whereTxt);
    audio.setInside(inside); // 店内では BGM を普通の音量、店外では小さめに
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

  const nearClosedDoor = !doorOpen && Math.hypot(pos.x, pos.z + 8.3) < 3.2;
  const hintTxt = !player.started
    ? "ドアをタップして開け、店内へ入ってみよう"
    : nearClosedDoor
      ? "ドアをタップすると開きます"
      : inside && !talkedToStaff
        ? "店員に話しかけてみよう（店員をタップ）"
        : inGallery && !best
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
