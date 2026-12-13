import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createCockatoo } from './cockatoo.js';
import { createEnvironment } from './environment.js';
import { createParticleSystem } from './toysAndTreats.js';
import { createCockatooAudio } from './audio.js';
import { createInteractionController } from './interactions.js';

// --- RENDERER & SCENE SETUP ---
const wrap = document.getElementById('canvas-wrap');

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.outputColorSpace = THREE.SRGBColorSpace;
wrap.appendChild(renderer.domElement);

const scene = new THREE.Scene();

// Studio PBR IBL Environment for realistic eye catchlights, brass bell, steel bowl & velvety feathers
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.58;

// --- CAMERA & ORBIT CONTROLS ---
const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.1, 60);
camera.position.set(3.65, 2.08, 5.85);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0.0, 1.28, 0.12);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.minDistance = 1.9;
controls.maxDistance = 10.5;
controls.minPolarAngle = 0.25;
controls.maxPolarAngle = Math.PI * 0.58;
controls.update();

// --- WARM SUNLIT LIGHTING ---
const hemiLight = new THREE.HemisphereLight(0xfffaf0, 0x8ea398, 0.85);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff2d6, 1.75);
sunLight.position.set(4.6, 7.2, 5.4);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 1;
sunLight.shadow.camera.far = 22;
sunLight.shadow.camera.left = -4.5;
sunLight.shadow.camera.right = 4.5;
sunLight.shadow.camera.top = 5.0;
sunLight.shadow.camera.bottom = -3.2;
sunLight.shadow.bias = -0.0004;
sunLight.shadow.normalBias = 0.018;
scene.add(sunLight);

// Soft warm golden rim light to make the sulphur-yellow crest & snowy feathers glow!
const rimLight = new THREE.DirectionalLight(0xffefc2, 0.95);
rimLight.position.set(-4.5, 4.2, -3.8);
scene.add(rimLight);

// Gentle front fill so the charcoal beak & glossy eyes stay bright and expressive
const fillLight = new THREE.DirectionalLight(0xe6f2ff, 0.52);
fillLight.position.set(-2.2, 1.7, 4.8);
scene.add(fillLight);

// --- BUILD WORLD, RIGGED TRIPO+BLENDER COCKATOO, PARTICLES & AUDIO ---
const env = createEnvironment();
scene.add(env.group);

const particles = createParticleSystem(scene);
const audio = createCockatooAudio();

const loadingBadge = document.getElementById('loading-badge');
const cockatoo = createCockatoo(
  () => {
    if (loadingBadge) loadingBadge.classList.add('hidden');
  },
  {
    getPerchPoint: env.getPerchPointAtX,
    onPerchStep: () => audio.playPerchStep(),
  }
);
scene.add(cockatoo.root);

// --- SMOOTH CAMERA PRESETS (calibrated to Tripo+Blender cockatoo scale!) ---
const CAMERA_PRESETS = {
  front: { pos: new THREE.Vector3(3.65, 2.08, 5.85), target: new THREE.Vector3(0.0, 1.28, 0.12) },
  closeup: { pos: new THREE.Vector3(1.18, 2.12, 3.05), target: new THREE.Vector3(0.0, 1.88, 0.85) },
  side: { pos: new THREE.Vector3(5.35, 1.92, 1.25), target: new THREE.Vector3(0.0, 1.38, 0.08) },
};
let camAnim = null;

function focusCamera(presetKey) {
  const p = CAMERA_PRESETS[presetKey];
  if (!p) return;
  camAnim = {
    startPos: camera.position.clone(),
    endPos: p.pos.clone(),
    startTarget: controls.target.clone(),
    endTarget: p.target.clone(),
    t: 0,
  };
  document.querySelectorAll('[data-cam]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.cam === presetKey);
  });
}

controls.addEventListener('start', () => {
  camAnim = null;
});

// --- UI BINDINGS ---
const elMood = document.getElementById('mood-pill');
const elStatus = document.getElementById('status-pill');
const elValHappy = document.getElementById('val-happiness');
const elValFull = document.getElementById('val-fullness');
const elValPlay = document.getElementById('val-playfulness');
const elValBond = document.getElementById('val-bond');
const elBarHappy = document.getElementById('bar-happiness');
const elBarFull = document.getElementById('bar-fullness');
const elBarPlay = document.getElementById('bar-playfulness');
const elBarBond = document.getElementById('bar-bond');

const subPet = document.getElementById('subbar-pet');
const subFeed = document.getElementById('subbar-feed');
const subPlay = document.getElementById('subbar-play');
const btnDance = document.getElementById('btn-dance');

function syncUI(uiState) {
  if (elMood && uiState.moodTag) elMood.textContent = uiState.moodTag;
  elStatus.textContent = uiState.statusText;

  const h = Math.round(uiState.stats.happiness);
  const f = Math.round(uiState.stats.fullness);
  const p = Math.round(uiState.stats.playfulness);
  const b = Math.round(uiState.stats.bond);

  elValHappy.textContent = `${h}%`;
  elValFull.textContent = `${f}%`;
  elValPlay.textContent = `${p}%`;
  elValBond.textContent = `${b}%`;

  elBarHappy.style.width = `${h}%`;
  elBarFull.style.width = `${f}%`;
  elBarPlay.style.width = `${p}%`;
  elBarBond.style.width = `${b}%`;

  wrap.classList.remove('mode-pet', 'mode-feed');
  if (uiState.mode === 'pet') wrap.classList.add('mode-pet');
  if (uiState.mode === 'feed') wrap.classList.add('mode-feed');

  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === uiState.mode);
  });

  subPet.classList.toggle('hidden', uiState.mode !== 'pet');
  subFeed.classList.toggle('hidden', uiState.mode !== 'feed');
  subPlay.classList.toggle('hidden', uiState.mode !== 'play');

  document.querySelectorAll('.treat-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.treat === uiState.selectedTreat);
  });

  document.querySelectorAll('.groove-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.groove === uiState.danceStyle);
  });

  btnDance.classList.toggle('dancing', uiState.dancing);
  btnDance.textContent = uiState.dancing ? 'Stop Dance' : 'Dance Party';
}

const controller = createInteractionController({
  scene,
  camera,
  renderer,
  controls,
  cockatoo,
  env,
  particles,
  audio,
  onStateChange: syncUI,
});

syncUI({
  mode: controller.state.mode,
  selectedTreat: controller.state.selectedTreat,
  danceStyle: controller.state.danceStyle,
  statusText: controller.state.statusText,
  moodTag: controller.state.moodTag,
  dancing: controller.state.dancing,
  stats: controller.stats,
});

// Mode buttons
document.querySelectorAll('.mode-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    controller.setMode(btn.dataset.mode);
    if (btn.dataset.mode === 'pet') {
      focusCamera('closeup');
    } else if (btn.dataset.mode === 'orbit' || btn.dataset.mode === 'play') {
      focusCamera('front');
    }
  });
});

document.querySelectorAll('[data-cam]').forEach((btn) => {
  btn.addEventListener('click', () => focusCamera(btn.dataset.cam));
});

document.querySelectorAll('.treat-btn').forEach((btn) => {
  btn.addEventListener('click', () => controller.setTreat(btn.dataset.treat));
});

document.querySelectorAll('.groove-btn').forEach((btn) => {
  btn.addEventListener('click', () => controller.setDanceStyle(btn.dataset.groove));
});

// Action buttons
document.getElementById('btn-hello').addEventListener('click', () => controller.sayHello());
document.getElementById('btn-ruffle').addEventListener('click', () => controller.triggerFeatherRuffle());
document.getElementById('btn-beak-grind').addEventListener('click', () => {
  cockatoo.triggerBeakGrind(2.6);
  cockatoo.animState.targetFootTuck = 0.9;
  cockatoo.animState.targetCrestFlare = 0.10;
  cockatoo.animState.targetCheekFluff = 0.85;
  cockatoo.animState.targetHappySquint = 0.72;
  audio.playBeakGrind();
  controller.state.petBlissTimer = 2.6;
  controller.state.statusText = 'Soft content beak-grinding & fluffenchops — Sunny feels completely safe!';
});

document.getElementById('btn-hand-feed').addEventListener('click', () => controller.offerTreat());
document.getElementById('btn-fill-bowl').addEventListener('click', () => controller.fillBowl());
document.getElementById('btn-water').addEventListener('click', () => controller.offerWater());

document.getElementById('btn-peekaboo').addEventListener('click', () => controller.playPeekaboo());
document.getElementById('btn-bigwings').addEventListener('click', () => controller.playBigWings());
document.getElementById('btn-headbang').addEventListener('click', () => controller.playHeadbang());
document.getElementById('btn-walk').addEventListener('click', () => controller.playWalkPerch());
document.getElementById('btn-wave').addEventListener('click', () => controller.playWave());
document.getElementById('btn-bell').addEventListener('click', () => controller.playBell());
document.getElementById('btn-ball').addEventListener('click', () => controller.playTossBall());
document.getElementById('btn-chew').addEventListener('click', () => controller.playChewRing());
btnDance.addEventListener('click', () => controller.toggleDance());

const btnMute = document.getElementById('btn-mute');
btnMute.addEventListener('click', () => {
  const next = !audio.isMuted();
  audio.setMuted(next);
  btnMute.textContent = next ? 'Sound: Off' : 'Sound: On';
});

// --- RESIZE HANDLER ---
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// --- MAIN ANIMATION LOOP ---
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = clock.getDelta();

  if (camAnim) {
    camAnim.t = Math.min(1, camAnim.t + dt * 2.1);
    const ease = 1 - Math.pow(1 - camAnim.t, 3);
    camera.position.lerpVectors(camAnim.startPos, camAnim.endPos, ease);
    controls.target.lerpVectors(camAnim.startTarget, camAnim.endTarget, ease);
    if (camAnim.t >= 1) camAnim = null;
  }

  controls.update();
  controller.update(dt);
  cockatoo.update(dt);
  env.bellPhysics.update(dt);
  particles.update(dt);

  renderer.render(scene, camera);
}

animate();
