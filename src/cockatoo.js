import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * Loads the Tripo + Blender 5.3 rigged Sulphur-Crested Cockatoo (Cacatua galerita) GLB
 * with 21 anatomical bones, 5 real-cockatoo morph targets, sculpted periophthalmic eye-rings,
 * layered mahogany-obsidian eyes, anatomical zygodactyl feet & talons, and silky white +
 * luminous pale sulphur-yellow underwing/tail plumage.
 *
 * Includes:
 *   - Authentic parrot lateral sidestepping ("crab-walk") across the eucalyptus perch stick
 *   - Snowball's documented 14-move dance repertoire synchronized to "Another One Bites the Dust"
 *   - Buster-style wide-winged Metal Headbanging & quick headbang bursts
 *   - Full real-cockatoo petting, feeding, grooming & trick animations
 */
export function createCockatoo(onLoaded = null, options = {}) {
  const getPerchPoint = typeof options.getPerchPoint === 'function' ? options.getPerchPoint : null;
  const onPerchStep = typeof options.onPerchStep === 'function' ? options.onPerchStep : null;

  const root = new THREE.Group();
  root.name = 'SulphurCrestedCockatoo';

  // Fallback anchors until GLB finishes loading
  const fallbackHeadAnchor = new THREE.Object3D();
  fallbackHeadAnchor.position.set(0, 1.90, 0.89);
  root.add(fallbackHeadAnchor);

  const fallbackBeakAnchor = new THREE.Object3D();
  fallbackBeakAnchor.position.set(0, 1.72, 1.18);
  root.add(fallbackBeakAnchor);

  const fallbackLeftFootAnchor = new THREE.Object3D();
  fallbackLeftFootAnchor.position.set(0.18, 0.25, 0.14);
  root.add(fallbackLeftFootAnchor);

  let modelRoot = null;
  let bodyMesh = null;
  let bones = {};
  let restQuats = {};
  let restWorldQuats = {};
  let restWorldInv = {};
  let restPositions = {};
  let morphIdx = {};
  let isLoaded = false;

  let headPivot = fallbackHeadAnchor;
  let beakTreatAnchor = fallbackBeakAnchor;
  let leftFootTreatAnchor = fallbackLeftFootAnchor;

  // Reusable math objects (zero per-frame GC allocations)
  const _qModel = new THREE.Quaternion();
  const _qLocal = new THREE.Quaternion();
  const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const _tmpV = new THREE.Vector3();
  const _headW = new THREE.Vector3();
  const _beakW = new THREE.Vector3();
  const _crestW = new THREE.Vector3();
  const _neckW = new THREE.Vector3();
  const _wingLW = new THREE.Vector3();
  const _wingRW = new THREE.Vector3();
  const _tailW = new THREE.Vector3();
  const _footLW = new THREE.Vector3();
  const _footRW = new THREE.Vector3();

  function setBoneModelRotation(boneName, pitchX = 0, yawY = 0, rollZ = 0, order = 'YXZ') {
    const b = bones[boneName];
    if (!b) return;
    _euler.set(pitchX, yawY, rollZ, order);
    _qModel.setFromEuler(_euler);
    _qLocal.copy(restWorldInv[boneName]).multiply(_qModel).multiply(restWorldQuats[boneName]);
    b.quaternion.copy(restQuats[boneName]).multiply(_qLocal);
  }

  function setMorph(name, value) {
    if (!bodyMesh || !bodyMesh.morphTargetInfluences) return;
    const idx = morphIdx[name];
    if (idx !== undefined) {
      bodyMesh.morphTargetInfluences[idx] = THREE.MathUtils.clamp(value, 0, 1.2);
    }
  }

  const SNOWBALL_MOVES = [
    'Deep Crest Headbang',
    'Left-Foot Lift + Head-Foot Sync',
    'The "Vogue" (Foot Up & Head Shift)',
    'Perch Sidestep Shuffle',
    'Counter-Clockwise Head Circle',
    'Low & High Semi-Circle Sweeps',
    'Down-Shake & Body Roll',
    'Crest Pose & Victory Bow',
  ];

  // --- REAL-LIFE COCKATOO EXPRESSIVE ANIMATION STATE ---
  const animState = {
    time: 0,
    // Crest language: 0 = sleek/relaxed, 0.35 = comfortable, 0.65 = curious, 1.0 = full display
    crestFlare: 0.42,
    targetCrestFlare: 0.42,
    // Beak & tongue
    beakOpen: 0.0,
    targetBeakOpen: 0.0,
    beakGrindTimer: 0.0,
    // Cheek feathers ("fluffenchops") & body fluff
    cheekFluff: 0.0,
    targetCheekFluff: 0.0,
    bodyFluff: 0.0,
    targetBodyFluff: 0.0,
    // Eyes: natural blinking + blissful scritch squinting + eye-pinning
    happySquint: 0.0,
    targetHappySquint: 0.0,
    blinkTimer: 2.2,
    blinkAmount: 0.0,
    eyePinTimer: 0.0,
    // Wings ("Big Wings!", flaps, yellow underwing display, metal headbang)
    wingSpread: 0.0,
    targetWingSpread: 0.0,
    wingFlapPhase: 0.0,
    wingFlapAmp: 0.0,
    // Tail fan & happy tail-wag
    tailFan: 0.0,
    targetTailFan: 0.0,
    tailWagTimer: 0.0,
    // Feet: left foot lift, right foot lift (for walking!), wave & relaxed tuck
    leftFootLift: 0.0,
    targetLeftFootLift: 0.0,
    footWavePhase: 0.0,
    footWaveTimer: 0.0,
    footTuck: 0.0,
    targetFootTuck: 0.0,
    // Perch lateral sidestepping ("walking across the eucalyptus stick"!)
    perchX: 0.0,
    targetPerchX: 0.0,
    walkSpeed: 0.56,
    walkPhase: 0.0,
    walkBlend: 0.0,
    lastStepHalf: -1,
    isWalking: false,
    // Head & Neck posture
    headTargetYaw: 0.0,
    headTargetPitch: 0.0,
    headTargetRoll: 0.0,
    headYaw: 0.0,
    headPitch: 0.0,
    headRoll: 0.0,
    // Body posture
    bodyLeanZ: 0.0,
    targetBodyLeanZ: 0.0,
    bodyLeanX: 0.0,
    targetBodyLeanX: 0.0,
    bodyYaw: 0.0,
    targetBodyYaw: 0.0,
    crouchAmount: 0.0,
    targetCrouch: 0.0,
    // Triggered micro-behaviors
    ruffleAmount: 0.0,
    chewTimer: 0.0,
    squawkTimer: 0.0,
    headShakeTimer: 0.0,
    beakWipeTimer: 0.0,
    sipTimer: 0.0,
    stepBackTimer: 0.0,
    headbangTimer: 0.0,
    headbangPhase: 0.0,
    // Dance Party (Snowball's 14 moves + "Another One Bites the Dust" + Metal Headbang!)
    dancing: false,
    danceStyle: 'bitesTheDust', // 'bitesTheDust' | 'metal' | 'bounce' | 'samba'
    danceBpm: 110,
    danceBeatPhase: 0.0,
    danceBeatCount: 0,
    currentDanceMove: SNOWBALL_MOVES[0],
    // Look tracking
    lookTargetWorld: new THREE.Vector3(0, 2.0, 4.0),
    hasCustomLook: false,
  };

  function applyMatSetting(mat, fn) {
    if (!mat) return;
    if (Array.isArray(mat)) {
      mat.forEach(fn);
    } else {
      fn(mat);
    }
  }

  // Load the Tripo + Blender GLB
  const loader = new GLTFLoader();
  const ready = new Promise((resolve, reject) => {
    loader.load(
      `${import.meta.env.BASE_URL}models/cockatoo.glb?v=5`,
      (gltf) => {
        modelRoot = gltf.scene;
        modelRoot.name = 'CockatooGLBRoot';
        root.add(modelRoot);

        modelRoot.traverse((obj) => {
          if (obj.isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
            obj.frustumCulled = false;

            if (obj.name === 'CockatooBody' || obj.morphTargetDictionary) {
              bodyMesh = obj;
              morphIdx = obj.morphTargetDictionary ? { ...obj.morphTargetDictionary } : {};
              applyMatSetting(obj.material, (m) => {
                m.envMapIntensity = 0.56;
                m.needsUpdate = true;
              });
            } else if (
              obj.name.startsWith('WingFeathers_') ||
              obj.name === 'TailFeathers' ||
              obj.name.startsWith('ThighCuff_') ||
              obj.name.startsWith('EyeRing_')
            ) {
              applyMatSetting(obj.material, (m) => {
                m.envMapIntensity = 0.56;
                m.needsUpdate = true;
              });
            } else if (obj.name.startsWith('CockatooFoot_')) {
              applyMatSetting(obj.material, (m) => {
                m.envMapIntensity = 0.42;
                m.needsUpdate = true;
              });
            } else if (obj.name.startsWith('CockatooClaws_')) {
              applyMatSetting(obj.material, (m) => {
                m.envMapIntensity = 1.15;
                m.needsUpdate = true;
              });
            } else if (obj.name.startsWith('Eyeball_')) {
              applyMatSetting(obj.material, (m) => {
                m.roughness = 0.018;
                m.metalness = 0.02;
                m.envMapIntensity = 1.85;
                m.needsUpdate = true;
              });
            }

            if (obj.isSkinnedMesh && obj.skeleton && Object.keys(bones).length === 0) {
              modelRoot.updateMatrixWorld(true);
              for (const b of obj.skeleton.bones) {
                bones[b.name] = b;
                restQuats[b.name] = b.quaternion.clone();
                restPositions[b.name] = b.position.clone();
                const wq = new THREE.Quaternion();
                b.getWorldQuaternion(wq);
                restWorldQuats[b.name] = wq;
                restWorldInv[b.name] = wq.clone().invert();
              }
            }
          }
        });

        modelRoot.updateMatrixWorld(true);
        if (bones.Head) {
          headPivot = bones.Head;
          const beakAnchor = new THREE.Object3D();
          beakAnchor.name = 'BeakTreatAnchor';
          const beakWorldRest = new THREE.Vector3(0.0, 1.68, 1.18);
          bones.Head.worldToLocal(beakWorldRest);
          beakAnchor.position.copy(beakWorldRest);
          bones.Head.add(beakAnchor);
          beakTreatAnchor = beakAnchor;
        }

        if (bones.Foot_L) {
          const footAnchor = new THREE.Object3D();
          footAnchor.name = 'LeftFootTreatAnchor';
          const footWorldRest = new THREE.Vector3(0.18, 0.14, 0.22);
          bones.Foot_L.worldToLocal(footWorldRest);
          footAnchor.position.copy(footWorldRest);
          bones.Foot_L.add(footAnchor);
          leftFootTreatAnchor = footAnchor;
        }

        isLoaded = true;
        if (typeof onLoaded === 'function') onLoaded(api);
        resolve(api);
      },
      undefined,
      (err) => {
        console.error('Failed to load cockatoo.glb:', err);
        reject(err);
      }
    );
  });

  function getHitZone(worldPoint) {
    if (!isLoaded || !bones.Head) return 'head';

    bones.Head.getWorldPosition(_headW);
    beakTreatAnchor.getWorldPosition(_beakW);
    bones.CrestBase.getWorldPosition(_crestW);
    bones.Neck.getWorldPosition(_neckW);
    bones.Wing_L.getWorldPosition(_wingLW);
    bones.Wing_R.getWorldPosition(_wingRW);
    bones.Tail.getWorldPosition(_tailW);
    bones.Foot_L.getWorldPosition(_footLW);
    bones.Foot_R.getWorldPosition(_footRW);

    if (worldPoint.distanceTo(_beakW) < 0.25) return 'beak';
    if (worldPoint.y > _crestW.y - 0.04 && worldPoint.distanceTo(_crestW) < 0.72) return 'crest';

    const distHead = worldPoint.distanceTo(_headW);
    if (distHead < 0.44 || (worldPoint.y > _headW.y - 0.20 && worldPoint.y <= _crestW.y + 0.02)) {
      const dx = Math.abs(worldPoint.x - _headW.x);
      if (dx > 0.12 && worldPoint.y < _headW.y + 0.10) return 'cheek';
      return 'head';
    }
    if (worldPoint.distanceTo(_neckW) < 0.36 && worldPoint.y > _neckW.y - 0.15) return 'neck';
    if (worldPoint.y < 0.48 || worldPoint.distanceTo(_footLW) < 0.34 || worldPoint.distanceTo(_footRW) < 0.34) {
      return 'foot';
    }
    if (worldPoint.z < -0.45 || worldPoint.distanceTo(_tailW) < 0.42) return 'tail';
    if (worldPoint.z < -0.10) return 'back';
    if (
      Math.abs(worldPoint.x - root.position.x) > 0.28 &&
      (worldPoint.distanceTo(_wingLW) < 0.52 || worldPoint.distanceTo(_wingRW) < 0.52)
    ) {
      return 'wing';
    }
    return 'chest';
  }

  function walkTo(targetX, speed = 0.56) {
    animState.targetPerchX = THREE.MathUtils.clamp(targetX, -0.76, 0.76);
    animState.walkSpeed = speed;
    animState.targetFootTuck = 0;
  }

  function update(dt) {
    const cdt = Math.min(dt, 0.05);
    animState.time += cdt;
    const t = animState.time;

    if (!isLoaded) return;

    const damp = (cur, tgt, speed) => THREE.MathUtils.lerp(cur, tgt, 1 - Math.exp(-speed * cdt));

    animState.crestFlare = damp(animState.crestFlare, animState.targetCrestFlare, 6.8);
    animState.cheekFluff = damp(animState.cheekFluff, animState.targetCheekFluff, 5.2);
    animState.bodyFluff = damp(animState.bodyFluff, animState.targetBodyFluff, 4.5);
    animState.happySquint = damp(animState.happySquint, animState.targetHappySquint, 6.8);
    animState.wingSpread = damp(animState.wingSpread, animState.targetWingSpread, 7.6);
    animState.tailFan = damp(animState.tailFan, animState.targetTailFan, 6.4);
    animState.leftFootLift = damp(animState.leftFootLift, animState.targetLeftFootLift, 7.5);
    animState.footTuck = damp(animState.footTuck, animState.targetFootTuck, 4.0);
    animState.bodyLeanZ = damp(animState.bodyLeanZ, animState.targetBodyLeanZ, 6.0);
    animState.bodyLeanX = damp(animState.bodyLeanX, animState.targetBodyLeanX, 6.0);
    animState.bodyYaw = damp(animState.bodyYaw, animState.targetBodyYaw, 5.5);
    animState.crouchAmount = damp(animState.crouchAmount, animState.targetCrouch, 7.5);
    animState.wingFlapAmp = damp(animState.wingFlapAmp, 0, 3.0);
    animState.ruffleAmount = damp(animState.ruffleAmount, 0, 3.4);

    // --- 0. AUTHENTIC PARROT LATERAL SIDESTEPPING (WALKING ACROSS THE PERCH STICK!) ---
    const dxWalk = animState.targetPerchX - animState.perchX;
    const distWalk = Math.abs(dxWalk);
    const walkDir = dxWalk >= 0 ? 1 : -1;

    let walkLeftLift = 0;
    let walkRightLift = 0;
    let walkLeftStraddle = 0;
    let walkRightStraddle = 0;
    let walkBodyRoll = 0;
    let walkBodyBob = 0;
    let walkHeadYaw = 0;
    let walkTailSway = 0;

    if (distWalk > 0.012) {
      animState.isWalking = true;
      animState.walkBlend = damp(animState.walkBlend, 1.0, 10.0);
      const stepFreq = 5.4 + animState.walkSpeed * 4.2; // crisp alternating parrot sidesteps!
      animState.walkPhase += cdt * stepFreq;

      // Advance smoothly along perch stick, pulsing slightly with each foot placement!
      const stridePulse = 0.65 + 0.35 * Math.abs(Math.sin(animState.walkPhase));
      const move = Math.min(distWalk, animState.walkSpeed * stridePulse * cdt);
      animState.perchX += walkDir * move;

      // Trigger subtle wooden claw-tap foley on each footfall!
      const curHalf = Math.floor(animState.walkPhase / Math.PI);
      if (curHalf !== animState.lastStepHalf) {
        animState.lastStepHalf = curHalf;
        if (onPerchStep && !animState.dancing) onPerchStep();
      }
    } else {
      animState.perchX = animState.targetPerchX;
      animState.isWalking = false;
      animState.walkBlend = damp(animState.walkBlend, 0.0, 9.0);
    }

    if (animState.walkBlend > 0.01) {
      const s = Math.sin(animState.walkPhase);
      const wb = animState.walkBlend;
      // Alternating foot lifts: positive half lifts Left foot, negative half lifts Right foot!
      walkLeftLift = Math.max(0, s) * 0.42 * wb;
      walkRightLift = Math.max(0, -s) * 0.42 * wb;
      // Reaching sideways along the stick in direction of travel!
      walkLeftStraddle = Math.max(0, s) * 0.24 * walkDir * wb;
      walkRightStraddle = Math.max(0, -s) * 0.24 * walkDir * wb;
      // Weight shifts smoothly onto the planted foot!
      walkBodyRoll = -s * 0.13 * wb;
      walkBodyBob = Math.abs(s) * 0.045 * wb;
      walkHeadYaw = walkDir * 0.22 * wb;
      walkTailSway = s * 0.16 * wb;
    }

    // Glue cockatoo feet smoothly onto the organic curved eucalyptus branch!
    if (getPerchPoint) {
      const pPt = getPerchPoint(animState.perchX);
      root.position.set(pPt.x, pPt.y, pPt.z);
    } else {
      root.position.x = animState.perchX;
    }

    // --- 1. NATURAL BLINKING & EYE-PINNING ---
    animState.blinkTimer -= cdt;
    if (animState.blinkTimer <= 0) {
      animState.blinkTimer = 2.4 + Math.random() * 3.6;
    }
    const blinkWindow = 0.15;
    animState.blinkAmount =
      animState.blinkTimer < blinkWindow ? Math.sin((animState.blinkTimer / blinkWindow) * Math.PI) : 0;

    let pinPulse = 0;
    if (animState.eyePinTimer > 0) {
      animState.eyePinTimer = Math.max(0, animState.eyePinTimer - cdt);
      pinPulse = Math.abs(Math.sin(t * 16.0)) * Math.min(1, animState.eyePinTimer * 2.0);
    }

    // --- 2. BEAK, CHEWING, SQUAWKING & CONTENT BEAK-GRINDING ---
    let desiredBeak = animState.targetBeakOpen;
    let beakGrindWave = 0;
    if (animState.chewTimer > 0) {
      animState.chewTimer = Math.max(0, animState.chewTimer - cdt);
      desiredBeak = Math.max(desiredBeak, 0.18 + 0.36 * Math.abs(Math.sin(t * 13.5)));
    }
    if (animState.squawkTimer > 0) {
      animState.squawkTimer = Math.max(0, animState.squawkTimer - cdt);
      desiredBeak = Math.max(desiredBeak, 0.58 + 0.28 * Math.sin(t * 22.0));
    }
    if (animState.beakGrindTimer > 0) {
      animState.beakGrindTimer = Math.max(0, animState.beakGrindTimer - cdt);
      beakGrindWave = Math.sin(t * 19.0) * 0.14;
      desiredBeak = Math.max(desiredBeak, 0.08 + Math.abs(beakGrindWave) * 0.8);
    }
    animState.beakOpen = damp(animState.beakOpen, desiredBeak, 15.0);

    setMorph('beak_open', animState.beakOpen);
    setBoneModelRotation('BeakLower', animState.beakOpen * 0.44, beakGrindWave * 0.5, 0);
    if (bones.Tongue) {
      setBoneModelRotation(
        'Tongue',
        -animState.beakOpen * 0.12 + Math.sin(t * 17) * 0.10 * animState.beakOpen,
        Math.sin(t * 12) * 0.08 * animState.beakOpen,
        0
      );
    }

    // --- 3. BREATHING, SNOWBALL'S 14-MOVE DANCE REPERTOIRE, METAL HEADBANGING & MICRO-BEHAVIORS ---
    const breath = Math.sin(t * 2.2) * 0.015;
    let danceBobY = 0;
    let danceSwayX = 0;
    let danceBodyPitch = 0;
    let danceBodyYaw = 0;
    let danceHeadPitch = 0;
    let danceHeadRoll = 0;
    let danceHeadYaw = 0;
    let danceWingBoost = 0;
    let danceTailFanBoost = 0;
    let danceFootLift = 0;
    let danceFootPump = 0;
    let danceCrestBoost = 0;

    if (animState.dancing) {
      const beatsPerSec = animState.danceBpm / 60;
      const beatRadPerSec = beatsPerSec * Math.PI * 2;
      animState.danceBeatPhase += cdt * beatRadPerSec;
      const b = animState.danceBeatPhase;
      const beatNum = Math.floor(b / (Math.PI * 2));
      animState.danceBeatCount = beatNum;

      if (animState.danceStyle === 'bitesTheDust') {
        // =========================================================================
        // SNOWBALL THE COCKATOO — "ANOTHER ONE BITES THE DUST" (110 BPM)
        // Cycles smoothly every 8 beats through Snowball's real documented moves!
        // =========================================================================
        const moveIdx = Math.floor(beatNum / 8) % SNOWBALL_MOVES.length;
        animState.currentDanceMove = SNOWBALL_MOVES[moveIdx];
        const beatFrac = (b % (Math.PI * 2)) / (Math.PI * 2); // 0..1 within beat
        // Sharp rhythmic downward plunge on beat impact ("BUM!"), snapping back upright!
        const hitDown = Math.pow(Math.max(0, Math.sin(b)), 1.5);
        const snapWave = Math.sin(b);
        const halfWave = Math.sin(b * 0.5);
        const quarterWave = Math.sin(b * 0.25);

        danceCrestBoost = 0.52 + 0.14 * hitDown;

        if (moveIdx === 0) {
          // 1. DEEP CREST-FLARED HEADBANG (iconic Snowball chair headbang!)
          danceBodyPitch = 0.42 * hitDown + 0.08;
          danceBobY = -0.14 * hitDown + 0.05;
          danceHeadPitch = 0.62 * hitDown - 0.14;
          danceHeadRoll = halfWave * 0.16;
          danceSwayX = halfWave * 0.09;
          danceWingBoost = 0.14 + 0.14 * hitDown;
        } else if (moveIdx === 1) {
          // 2. LEFT-FOOT LIFT + HEAD-FOOT SYNC (Snowball's #1 viral signature!)
          danceFootLift = 0.88 + 0.14 * hitDown;
          danceFootPump = snapWave * 0.34;
          danceBodyPitch = 0.26 * hitDown;
          danceBobY = 0.06 - 0.08 * hitDown;
          danceHeadPitch = 0.48 * hitDown - 0.08;
          danceHeadRoll = -0.14 + halfWave * 0.14;
          danceSwayX = -0.10 + halfWave * 0.08;
          danceWingBoost = 0.12 + 0.12 * hitDown;
        } else if (moveIdx === 2) {
          // 3. THE "VOGUE" (lifted left foot held high while shifting head dramatically side-to-side!)
          danceFootLift = 0.94;
          danceFootPump = Math.sin(b) * 0.18;
          danceHeadYaw = halfWave * 0.62;
          danceHeadRoll = -halfWave * 0.38;
          danceHeadPitch = 0.16 + 0.18 * hitDown;
          danceSwayX = halfWave * 0.22;
          danceBodyYaw = halfWave * 0.18;
          danceWingBoost = 0.18;
        } else if (moveIdx === 3) {
          // 4. PERCH SIDESTEP SHUFFLE (literally walking left & right across the stick on the beat!)
          const shuffleTarget = Math.sin(b * 0.125) >= 0 ? 0.56 : -0.56;
          if (Math.abs(animState.targetPerchX - shuffleTarget) > 0.1) {
            animState.targetPerchX = shuffleTarget;
            animState.walkSpeed = 0.68;
          }
          danceBodyPitch = 0.20 * hitDown;
          danceHeadPitch = 0.36 * hitDown;
          danceHeadRoll = halfWave * 0.24;
          danceWingBoost = 0.18 + 0.12 * hitDown;
        } else if (moveIdx === 4) {
          // 5. COUNTER-CLOCKWISE HEAD CIRCLE (return near center while doing big circular head sweeps!)
          animState.targetPerchX = 0.0;
          animState.walkSpeed = 0.56;
          danceHeadYaw = Math.cos(b * 0.5) * 0.52;
          danceHeadPitch = Math.sin(b * 0.5) * 0.46 + 0.14;
          danceHeadRoll = Math.cos(b * 0.5) * 0.32;
          danceBodyPitch = Math.max(0, Math.sin(b * 0.5)) * 0.28;
          danceSwayX = Math.cos(b * 0.5) * 0.16;
          danceWingBoost = 0.22 + 0.16 * Math.abs(Math.sin(b * 0.5));
        } else if (moveIdx === 5) {
          // 6. LOW & HIGH SEMI-CIRCLE HEAD SWEEPS (big sweeping low arc then high crest flare!)
          const isLow = beatNum % 8 < 4;
          danceHeadYaw = Math.sin(b * 0.5) * 0.65;
          danceHeadPitch = (isLow ? 0.48 : -0.22) + 0.20 * Math.cos(b);
          danceBodyPitch = isLow ? 0.40 : -0.05;
          danceBobY = isLow ? -0.12 : 0.08;
          danceHeadRoll = -Math.sin(b * 0.5) * 0.28;
          danceWingBoost = isLow ? 0.14 : 0.38;
        } else if (moveIdx === 6) {
          // 7. DOWN-SHAKE & BODY ROLL (low groovy bounce + shoulder roll + foot stomp!)
          danceBodyPitch = 0.36 + 0.16 * hitDown;
          danceBobY = -0.14 + Math.abs(snapWave) * 0.10;
          danceSwayX = halfWave * 0.26;
          danceBodyYaw = quarterWave * 0.28;
          danceHeadPitch = 0.32 * hitDown;
          danceHeadYaw = Math.sin(b * 2.0) * 0.22; // rapid playful head shake on the downbeat!
          danceHeadRoll = halfWave * 0.30;
          danceFootLift = Math.max(0, halfWave) * 0.55;
          danceWingBoost = 0.24 + 0.18 * hitDown;
        } else {
          // 8. CREST POSE & DRAMATIC VICTORY BOW!
          const subBeat = beatNum % 8;
          if (subBeat < 4) {
            // Proud tall crest-flared eagle pose with celebratory wing flash!
            danceBodyPitch = -0.08;
            danceBobY = 0.07;
            danceWingBoost = 0.72 + 0.18 * Math.sin(b * 2.0);
            danceTailFanBoost = 0.75;
            danceHeadPitch = -0.14;
            danceHeadYaw = halfWave * 0.25;
            danceFootLift = 0.65;
          } else {
            // Big gracious Snowball bow! ("Take a bow, good birdie!")
            const bowEnv = Math.sin(((subBeat - 4 + beatFrac) / 4) * Math.PI);
            danceBodyPitch = 0.62 * bowEnv;
            danceBobY = -0.18 * bowEnv;
            danceHeadPitch = 0.55 * bowEnv;
            danceWingBoost = 0.25 * bowEnv;
            danceTailFanBoost = 0.5;
          }
        }
      } else if (animState.danceStyle === 'metal') {
        // =========================================================================
        // BUSTER-STYLE WIDE-WINGED EXTREME METAL HEADBANGING (144 BPM!)
        // Wings spread wide showing luminous yellow underwings, tail fanned, massive headbang!
        // =========================================================================
        animState.currentDanceMove = 'Wide-Winged Metal Headbang!';
        const thrash = Math.pow(Math.max(0, Math.sin(b)), 1.3);
        const wildSweep = Math.sin(b * 0.5);
        danceWingBoost = 0.92 + 0.16 * Math.sin(b * 2.0); // FULL yellow underwing spread!
        danceTailFanBoost = 0.90;
        danceCrestBoost = 0.65;
        danceBodyPitch = 0.54 * thrash + 0.12;
        danceBobY = -0.18 * thrash + 0.06;
        danceHeadPitch = 0.72 * thrash - 0.18;
        danceHeadRoll = wildSweep * 0.34;
        danceHeadYaw = Math.cos(b * 0.5) * 0.32;
        danceSwayX = wildSweep * 0.16;
      } else if (animState.danceStyle === 'samba') {
        animState.currentDanceMove = 'Tropical Samba Shuffle';
        danceBobY = Math.abs(Math.sin(b)) * 0.11;
        danceSwayX = Math.sin(b * 0.5) * 0.26;
        danceHeadPitch = Math.sin(b) * 0.22;
        danceHeadYaw = Math.sin(b * 0.5) * 0.38;
        danceHeadRoll = Math.cos(b * 0.5) * 0.28;
        danceWingBoost = 0.22 + Math.abs(Math.cos(b * 0.5)) * 0.26;
        danceFootLift = Math.max(0, Math.sin(b * 0.5)) * 0.52;
        danceCrestBoost = 0.36;
      } else {
        // Upbeat chair-pogo excited cockatoo bounce!
        animState.currentDanceMove = 'Excited Pogo Bounce';
        danceBobY = Math.abs(Math.sin(b * 0.5)) * 0.15;
        danceSwayX = Math.sin(b * 0.25) * 0.18;
        danceBodyPitch = Math.max(0, Math.sin(b)) * 0.28;
        danceHeadPitch = Math.sin(b) * 0.38 + 0.10;
        danceHeadRoll = Math.sin(b * 0.5) * 0.24;
        danceWingBoost = 0.20 + Math.abs(Math.sin(b * 0.5)) * 0.22;
        danceCrestBoost = 0.42;
      }
    }

    // Standalone quick "Headbang!" trick burst (extreme wide-winged cockatoo headbang!)
    let burstPitch = 0;
    let burstBodyPitch = 0;
    let burstBob = 0;
    let burstWing = 0;
    let burstRoll = 0;
    if (animState.headbangTimer > 0) {
      animState.headbangTimer = Math.max(0, animState.headbangTimer - cdt);
      animState.headbangPhase += cdt * 14.5;
      const env = Math.min(1.0, animState.headbangTimer * 2.2);
      const plunge = Math.pow(Math.max(0, Math.sin(animState.headbangPhase)), 1.3);
      burstBodyPitch = 0.52 * plunge * env;
      burstPitch = (0.68 * plunge - 0.14) * env;
      burstBob = -0.16 * plunge * env;
      burstWing = (0.86 + 0.16 * Math.sin(animState.headbangPhase * 2.0)) * env;
      burstRoll = Math.sin(animState.headbangPhase * 0.5) * 0.28 * env;
    }

    // Rapid playful head shake
    let shakeYaw = 0;
    if (animState.headShakeTimer > 0) {
      animState.headShakeTimer = Math.max(0, animState.headShakeTimer - cdt);
      shakeYaw = Math.sin(t * 28.0) * 0.36 * Math.min(1, animState.headShakeTimer * 2.5);
    }

    // Authentic post-meal perch beak-wipe
    let wipePitch = 0;
    let wipeYaw = 0;
    let wipeLean = 0;
    if (animState.beakWipeTimer > 0) {
      animState.beakWipeTimer = Math.max(0, animState.beakWipeTimer - cdt);
      const env = Math.sin(Math.min(1, animState.beakWipeTimer / 1.1) * Math.PI);
      wipeLean = 0.42 * env;
      wipePitch = 0.45 * env;
      wipeYaw = Math.sin(t * 16.0) * 0.42 * env;
    }

    // Water sipping tilt-back
    let sipPitch = 0;
    if (animState.sipTimer > 0) {
      animState.sipTimer = Math.max(0, animState.sipTimer - cdt);
      const p = 1.0 - animState.sipTimer / 1.4;
      sipPitch =
        p < 0.45
          ? 0.42 * Math.sin((p / 0.45) * Math.PI)
          : -0.34 * Math.sin(((p - 0.45) / 0.55) * Math.PI);
    }

    // Defensive step-back
    let stepBackLean = 0;
    if (animState.stepBackTimer > 0) {
      animState.stepBackTimer = Math.max(0, animState.stepBackTimer - cdt);
      stepBackLean = -0.22 * Math.sin(Math.min(1, animState.stepBackTimer / 0.7) * Math.PI);
    }

    const ruffleShimmy = animState.ruffleAmount * Math.sin(t * 40.0);

    // --- 4. PELVIS & SPINE POSTURE ---
    const totalLeanZ =
      animState.bodyLeanZ + wipeLean + stepBackLean + animState.crouchAmount * 0.42 + danceBodyPitch + burstBodyPitch;
    const totalLeanX = animState.bodyLeanX + danceSwayX * 0.65;
    const totalBodyYaw = animState.bodyYaw + danceBodyYaw + Math.sin(t * 0.65) * 0.025;

    if (bones.Pelvis) {
      const rp = restPositions.Pelvis;
      bones.Pelvis.position.set(
        rp.x + danceSwayX * 0.08,
        rp.y + breath * 0.35 + danceBobY * 0.48 + burstBob * 0.48 + walkBodyBob - animState.crouchAmount * 0.24 - wipeLean * 0.14,
        rp.z + totalLeanZ * 0.07
      );
      setBoneModelRotation(
        'Pelvis',
        totalLeanZ * 0.56 + Math.sin(t * 1.1) * 0.015,
        totalBodyYaw * 0.65,
        -totalLeanX * 0.38 + walkBodyRoll + ruffleShimmy * 0.08
      );
    }

    setBoneModelRotation(
      'Spine',
      totalLeanZ * 0.44 + breath * 0.55,
      totalBodyYaw * 0.35,
      -totalLeanX * 0.25 + walkBodyRoll * 0.5 - ruffleShimmy * 0.09
    );

    // --- 5. HEAD & NECK TRACKING ---
    let desiredYaw = animState.headTargetYaw;
    let desiredPitch = animState.headTargetPitch;
    let desiredRoll = animState.headTargetRoll;

    if (animState.hasCustomLook && !animState.dancing && animState.headbangTimer <= 0) {
      bones.Head.getWorldPosition(_headW);
      _tmpV.copy(animState.lookTargetWorld).sub(_headW);
      desiredYaw = THREE.MathUtils.clamp(Math.atan2(_tmpV.x, Math.max(0.35, _tmpV.z)) * 0.78, -0.78, 0.78);
      const horiz = Math.sqrt(_tmpV.x * _tmpV.x + _tmpV.z * _tmpV.z);
      desiredPitch = THREE.MathUtils.clamp(-Math.atan2(_tmpV.y, Math.max(0.35, horiz)) * 0.65, -0.40, 0.48);
      desiredRoll = THREE.MathUtils.clamp(-desiredYaw * 0.22, -0.20, 0.20);
    } else if (!animState.dancing && animState.happySquint < 0.25 && animState.beakWipeTimer <= 0 && animState.headbangTimer <= 0) {
      desiredYaw += Math.sin(t * 0.52) * 0.13 + Math.sin(t * 1.37) * 0.05 + walkHeadYaw;
      desiredPitch += Math.sin(t * 0.41 + 1.2) * 0.05;
      desiredRoll += Math.sin(t * 0.36 + 0.5) * 0.08;
    }

    animState.headYaw = damp(animState.headYaw, desiredYaw, 6.2);
    animState.headPitch = damp(animState.headPitch, desiredPitch, 6.2);
    animState.headRoll = damp(animState.headRoll, desiredRoll, 5.5);

    const netHeadPitch = animState.headPitch + danceHeadPitch + burstPitch + wipePitch + sipPitch;
    const netHeadYaw = animState.headYaw + danceHeadYaw + shakeYaw + wipeYaw;
    const netHeadRoll = animState.headRoll + danceHeadRoll + burstRoll + ruffleShimmy * 0.08;

    setBoneModelRotation('Neck', netHeadPitch * 0.38, netHeadYaw * 0.35, netHeadRoll * 0.30);
    setBoneModelRotation('Head', netHeadPitch * 0.62, netHeadYaw * 0.65, netHeadRoll * 0.70);

    // --- 6. CHEEK FLUFF ("FLUFFENCHOPS") & BODY RUFFLE ---
    const grindFluff = animState.beakGrindTimer > 0 ? 0.55 : 0;
    const totalCheekFluff = Math.max(animState.cheekFluff, grindFluff, animState.ruffleAmount * 0.65);
    setMorph('cheek_fluff', totalCheekFluff);
    setMorph('feather_ruffle', Math.max(animState.bodyFluff, animState.ruffleAmount * 0.95, grindFluff * 0.45));

    // --- 7. EXPRESSIVE SULPHUR-YELLOW CREST LANGUAGE ---
    const flare = THREE.MathUtils.clamp(
      animState.crestFlare + danceCrestBoost + (animState.headbangTimer > 0 ? 0.65 : 0),
      0,
      1.12
    );
    const sleekVal = THREE.MathUtils.clamp((0.55 - flare) / 0.55, 0, 1);
    const fanVal = THREE.MathUtils.clamp((flare - 0.55) / 0.48, 0, 1.15);
    setMorph('crest_sleek', sleekVal);
    setMorph('crest_fan_wide', fanVal);

    const crestFlutter = Math.sin(t * 3.1) * (0.015 + flare * 0.028) + ruffleShimmy * 0.08;
    const crestBasePitch = THREE.MathUtils.lerp(-0.22, 0.22, flare) + crestFlutter;
    setBoneModelRotation('CrestBase', crestBasePitch, 0, (danceHeadRoll + burstRoll) * 0.25);
    setBoneModelRotation('CrestMid', crestBasePitch * 0.58 + Math.sin(t * 4.2 + 0.8) * 0.025, 0, (danceHeadRoll + burstRoll) * 0.18);

    // --- 8. EYELIDS & EYE TRACKING ---
    const closeAmt = THREE.MathUtils.clamp(Math.max(animState.blinkAmount, animState.happySquint * 0.88), 0, 1);
    for (const [side, s] of [
      [1, 'L'],
      [-1, 'R'],
    ]) {
      const upBone = bones[`EyelidUp_${s}`];
      const loBone = bones[`EyelidLo_${s}`];
      if (upBone && loBone) {
        const lidScale = THREE.MathUtils.lerp(1.0, 1.24, THREE.MathUtils.smoothstep(closeAmt, 0.04, 0.35));
        upBone.scale.setScalar(lidScale);
        loBone.scale.setScalar(lidScale);

        const upTilt = THREE.MathUtils.lerp(0.65, -0.06, closeAmt);
        const loTilt = THREE.MathUtils.lerp(-0.65, 0.06, closeAmt);
        setBoneModelRotation(`EyelidUp_${s}`, 0, 0, -side * upTilt);
        setBoneModelRotation(`EyelidLo_${s}`, 0, 0, -side * loTilt);
      }

      const eyeBone = bones[`Eye_${s}`];
      if (eyeBone) {
        const es = 1.0 - pinPulse * 0.045;
        eyeBone.scale.setScalar(es);
        setBoneModelRotation(
          `Eye_${s}`,
          THREE.MathUtils.clamp(animState.headPitch * 0.15, -0.12, 0.12),
          THREE.MathUtils.clamp(animState.headYaw * 0.18, -0.15, 0.15),
          0
        );
      }
    }

    // --- 9. WINGS ("BIG WINGS!", METAL HEADBANG WIDE YELLOW-UNDERWING SPREAD, FLAPPING) ---
    animState.wingFlapPhase += cdt * 17.5;
    const flap = Math.sin(animState.wingFlapPhase) * animState.wingFlapAmp;
    const wSpread = THREE.MathUtils.clamp(
      Math.max(animState.wingSpread, burstWing) + danceWingBoost + Math.max(0, flap),
      0,
      1.18
    );

    // Wide open eagle lift exposing the luminous pale sulphur-yellow underwings!
    setBoneModelRotation(
      'Wing_L',
      -wSpread * 0.24,
      -wSpread * 0.42,
      -wSpread * 0.76 - ruffleShimmy * 0.14
    );
    setBoneModelRotation(
      'Wing_R',
      -wSpread * 0.24,
      wSpread * 0.42,
      wSpread * 0.76 + ruffleShimmy * 0.14
    );

    // --- 10. TAIL BALANCE, FANNING & HAPPY TAIL-WAG ---
    let tailWagYaw = 0;
    if (animState.tailWagTimer > 0) {
      animState.tailWagTimer = Math.max(0, animState.tailWagTimer - cdt);
      tailWagYaw = Math.sin(t * 24.0) * 0.28 * Math.min(1, animState.tailWagTimer * 2.0);
    }
    const netTailFan = THREE.MathUtils.clamp(Math.max(animState.tailFan, danceTailFanBoost, burstWing * 0.85), 0, 1.15);
    setBoneModelRotation(
      'Tail',
      -breath * 1.4 - danceBobY * 0.45 - totalLeanZ * 0.35 + netTailFan * 0.18,
      tailWagYaw + walkTailSway,
      0
    );
    if (bones.Tail) {
      const fanS = 1.0 + netTailFan * 0.30;
      bones.Tail.scale.set(fanS, 1.0, 1.0);
    }

    // --- 11. BOTH FEET: SNOWBALL FOOT-LIFT, WAVE, TUCK & ALTERNATING PERCH WALKING! ---
    let waveOffset = 0;
    if (animState.footWaveTimer > 0) {
      animState.footWaveTimer = Math.max(0, animState.footWaveTimer - cdt);
      animState.footWavePhase += cdt * 10.5;
      waveOffset = 0.72 + Math.sin(animState.footWavePhase) * 0.16;
    }
    const leftLift = THREE.MathUtils.clamp(
      Math.max(animState.leftFootLift, waveOffset, danceFootLift, animState.footTuck * 0.62, walkLeftLift),
      0,
      1.12
    );

    setBoneModelRotation(
      'Leg_L',
      -leftLift * 1.18,
      leftLift * 0.18,
      leftLift * 0.16 + walkLeftStraddle
    );
    setBoneModelRotation(
      'Foot_L',
      leftLift * 0.56 + danceFootPump + (animState.footWaveTimer > 0 ? Math.sin(animState.footWavePhase) * 0.35 : 0),
      0,
      0
    );

    // Right foot lifts alternately while sidestepping across the eucalyptus perch!
    setBoneModelRotation(
      'Leg_R',
      -walkRightLift * 1.10,
      -walkRightLift * 0.14,
      -walkRightLift * 0.14 + walkRightStraddle
    );
    setBoneModelRotation('Foot_R', walkRightLift * 0.54, 0, 0);
  }

  const api = {
    root,
    ready,
    get isLoaded() {
      return isLoaded;
    },
    get headPivot() {
      return headPivot;
    },
    get beakTreatAnchor() {
      return beakTreatAnchor;
    },
    get leftFootTreatAnchor() {
      return leftFootTreatAnchor;
    },
    get bones() {
      return bones;
    },
    animState,
    getHitZone,
    walkTo,
    update,
    triggerFlap(strength = 0.65) {
      animState.wingFlapAmp = Math.max(animState.wingFlapAmp, strength);
    },
    triggerRuffle() {
      animState.ruffleAmount = 1.0;
      animState.tailWagTimer = Math.max(animState.tailWagTimer, 0.75);
    },
    triggerChew(duration = 1.8) {
      animState.chewTimer = Math.max(animState.chewTimer, duration);
    },
    triggerSquawk(duration = 0.35) {
      animState.squawkTimer = Math.max(animState.squawkTimer, duration);
      animState.eyePinTimer = Math.max(animState.eyePinTimer, 0.9);
    },
    triggerHeadShake(duration = 0.85) {
      animState.headShakeTimer = Math.max(animState.headShakeTimer, duration);
    },
    triggerBeakGrind(duration = 2.4) {
      animState.beakGrindTimer = Math.max(animState.beakGrindTimer, duration);
    },
    triggerBeakWipe() {
      animState.beakWipeTimer = 1.1;
    },
    triggerSip() {
      animState.sipTimer = 1.4;
    },
    triggerFootWave(duration = 1.6) {
      animState.footWaveTimer = Math.max(animState.footWaveTimer, duration);
    },
    triggerTailWag(duration = 0.85) {
      animState.tailWagTimer = Math.max(animState.tailWagTimer, duration);
    },
    triggerStepBack() {
      animState.stepBackTimer = 0.7;
      animState.eyePinTimer = Math.max(animState.eyePinTimer, 0.8);
    },
    triggerHeadbang(duration = 2.4) {
      animState.headbangTimer = Math.max(animState.headbangTimer, duration);
      animState.eyePinTimer = Math.max(animState.eyePinTimer, duration);
    },
  };

  return api;
}
