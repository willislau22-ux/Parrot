import * as THREE from 'three';
import { createTreatMesh, createTossBall, createChewRing } from './toysAndTreats.js';

const TREAT_CRUMB_COLORS = {
  sunflower: 0xd8c89c,
  apple: 0xfef0be,
  almond: 0xc28a52,
  walnut: 0xa07042,
  mango: 0xffb32c,
  broccoli: 0x4caf50,
};

const TREAT_LABELS = {
  sunflower: 'sunflower seed',
  apple: 'crisp apple slice',
  almond: 'raw almond',
  walnut: 'walnut half',
  mango: 'juicy mango cube',
  broccoli: 'fresh broccoli floret',
};

const STORAGE_KEY = 'parrot_cockatoo_stats_v2';

export function createInteractionController({
  scene,
  camera,
  renderer,
  controls,
  cockatoo,
  env,
  particles,
  audio,
  onStateChange,
}) {
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const lastPointer = new THREE.Vector2();
  const hoverPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -1.05);
  const hoverWorld = new THREE.Vector3();

  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
  } catch {
    saved = null;
  }

  const stats = {
    happiness: saved?.happiness ?? 78,
    fullness: saved?.fullness ?? 66,
    playfulness: saved?.playfulness ?? 74,
    bond: saved?.bond ?? 40,
  };

  function saveStats() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
    } catch {
      // ignore storage errors
    }
  }

  const state = {
    mode: 'orbit', // 'orbit' | 'pet' | 'feed' | 'play'
    selectedTreat: 'sunflower',
    danceStyle: 'bitesTheDust', // 'bitesTheDust' | 'metal' | 'bounce' | 'samba'
    statusText: 'Content & perched — try Snowball Dance, Headbang, or Walk Perch!',
    moodTag: 'Crest Relaxed · Content',
    dancing: false,
    lastDanceMove: '',
    isPetting: false,
    petZone: null,
    petDuration: 0,
    petBlissTimer: 0,
    lastCooTime: 0,
    lastHeartTime: 0,
    lastDustTime: 0,
    lastPointerTime: 0,
    idleBehaviorTimer: 7.5,
    // Scripted sequences: 'none' | 'eating' | 'water' | 'bell' | 'ball' | 'chewRing' | 'peekaboo' | 'bigWings' | 'wave' | 'walkPerch' | 'headbang'
    activity: 'none',
    activityTimer: 0,
    activityStage: 0,
  };

  let previewTreat = null;
  let activeTreat = null;
  let activeTreatType = 'sunflower';
  let bowlTreats = [];

  let activeBall = null;
  const ballVel = new THREE.Vector3();
  let ballLife = 0;
  let ballBatted = false;

  let activeChewRing = null;

  function clampStat(v) {
    return Math.max(0, Math.min(100, v));
  }

  function computeMoodTag() {
    const a = cockatoo.animState;
    if (state.dancing) return `Snowball Groove · ${a.currentDanceMove}`;
    if (state.activity === 'headbang') return 'Metal Mohawk · Extreme Headbang!';
    if (state.activity === 'walkPerch' || a.isWalking) return 'Perch Stroll · Sidestepping';
    if (state.activity === 'peekaboo') return 'Crest Flare · Peek-a-Boo!';
    if (state.activity === 'bigWings') return 'Eagle Display · Big Wings!';
    if (a.happySquint > 0.45 && a.cheekFluff > 0.45) return 'Crest Sleek + Fluffenchops · Blissful';
    if (a.beakGrindTimer > 0.1) return 'Fluffenchops · Content Beak Grinding';
    if (a.footTuck > 0.35) return 'One-Foot Tuck · Cozy & Safe';
    if (a.stepBackTimer > 0.05) return 'Crest Raised · Boundary Warning';
    if (a.crestFlare > 0.80) return 'Full Sulphur Fan · Excited!';
    if (a.crestFlare > 0.54) return 'Crest Perked · Curious';
    if (stats.fullness < 28) return 'Crest Perked · Hungry for Treats';
    return 'Crest Soft · Content & Perched';
  }

  function emitUI() {
    state.moodTag = computeMoodTag();
    onStateChange({
      mode: state.mode,
      selectedTreat: state.selectedTreat,
      danceStyle: state.danceStyle,
      statusText: state.statusText,
      moodTag: state.moodTag,
      dancing: state.dancing,
      stats: { ...stats },
    });
  }

  function setStatus(text) {
    state.statusText = text;
    emitUI();
  }

  function rebuildPreviewTreat() {
    if (previewTreat) {
      scene.remove(previewTreat);
      previewTreat = null;
    }
    if (state.mode === 'feed') {
      previewTreat = createTreatMesh(state.selectedTreat);
      previewTreat.scale.setScalar(1.18);
      previewTreat.visible = false;
      scene.add(previewTreat);
    }
  }

  function setMode(newMode) {
    state.mode = newMode;
    state.isPetting = false;
    controls.enabled = true;
    cockatoo.animState.targetFootTuck = 0;
    rebuildPreviewTreat();

    if (newMode === 'pet') {
      setStatus('Stroke gently across the head, cheeks, or nape for blissful scritches!');
    } else if (newMode === 'feed') {
      setStatus(`Bring a ${TREAT_LABELS[state.selectedTreat]} near Sunny's beak, or tap the bowl/water cup!`);
    } else if (newMode === 'play') {
      setStatus('Play Peek-a-Boo, Big Wings, Wave, Dance, or ring the hanging brass bell!');
    } else {
      setStatus('Drag to orbit • Click Sunny, the brass bell, or switch modes below');
    }
    emitUI();
  }

  function setTreat(treatType) {
    state.selectedTreat = treatType;
    rebuildPreviewTreat();
    if (state.mode === 'feed') {
      setStatus(`Holding a ${TREAT_LABELS[treatType]} — bring it gently toward Sunny's beak!`);
    }
    emitUI();
  }

  const GROOVE_LABELS = {
    bitesTheDust: 'Another One Bites the Dust (Snowball!)',
    metal: 'Metal Headbang (Wide Wings!)',
    bounce: 'Pogo Bounce',
    samba: 'Tropical Samba',
  };

  function setDanceStyle(style) {
    state.danceStyle = style;
    cockatoo.animState.danceStyle = style;
    cockatoo.animState.danceBeatPhase = 0;
    state.lastDanceMove = '';
    if (state.dancing) {
      const bpm = audio.startDanceBeat(style);
      cockatoo.animState.danceBpm = bpm;
      setStatus(`Jamming to ${GROOVE_LABELS[style] || style} — watch Snowball's moves!`);
    }
    emitUI();
  }

  function stopDance() {
    if (!state.dancing) return;
    state.dancing = false;
    cockatoo.animState.dancing = false;
    audio.stopDanceBeat();
    cockatoo.walkTo(0.0, 0.52);
    cockatoo.animState.targetCrestFlare = 0.34;
    cockatoo.animState.targetTailFan = 0.0;
    cockatoo.animState.targetWingSpread = 0.0;
    setStatus('Taking a bow & catching a breath after jamming out!');
    emitUI();
  }

  function toggleDance() {
    if (state.dancing) {
      stopDance();
      return;
    }
    cancelActivity();
    state.dancing = true;
    state.lastDanceMove = '';
    cockatoo.animState.dancing = true;
    cockatoo.animState.danceStyle = state.danceStyle;
    cockatoo.animState.danceBeatPhase = 0;
    const bpm = audio.startDanceBeat(state.danceStyle);
    cockatoo.animState.danceBpm = bpm;
    cockatoo.animState.targetCrestFlare = 0.96;
    cockatoo.animState.targetTailFan = 0.55;
    audio.playHappyChirp();
    stats.happiness = clampStat(stats.happiness + 8);
    stats.playfulness = clampStat(stats.playfulness + 10);
    stats.bond = clampStat(stats.bond + 3);
    saveStats();
    setStatus(`Snowball Dance: ${GROOVE_LABELS[state.danceStyle] || state.danceStyle}!`);
    emitUI();
  }

  /**
   * Playful sidestepping walk across the eucalyptus perch stick!
   */
  function playWalkPerch() {
    stopDance();
    cancelActivity();
    state.activity = 'walkPerch';
    state.activityTimer = 0;
    state.activityStage = 0;
    cockatoo.animState.hasCustomLook = false;
    cockatoo.animState.targetCrestFlare = 0.62;
    const firstSide = cockatoo.animState.perchX >= 0 ? -0.66 : 0.66;
    cockatoo.walkTo(firstSide, 0.60);
    audio.playHappyChirp();
    stats.playfulness = clampStat(stats.playfulness + 6);
    stats.happiness = clampStat(stats.happiness + 5);
    saveStats();
    setStatus('Sidestepping playfully across the eucalyptus stick!');
    emitUI();
  }

  /**
   * Wild Buster-style wide-winged headbanging burst showing off glowing yellow underwings!
   */
  function playHeadbang() {
    stopDance();
    cancelActivity();
    state.activity = 'headbang';
    state.activityTimer = 0;
    cockatoo.animState.hasCustomLook = false;
    cockatoo.animState.targetCrestFlare = 1.05;
    cockatoo.animState.targetTailFan = 0.95;
    cockatoo.triggerHeadbang(2.6);
    cockatoo.triggerSquawk(0.45);
    audio.playWingFlap();
    audio.playWildScreech();

    const p = new THREE.Vector3();
    cockatoo.headPivot.getWorldPosition(p);
    particles.spawnPowderDown(p, 14);
    particles.spawnConfetti(p, 10);

    stats.happiness = clampStat(stats.happiness + 9);
    stats.playfulness = clampStat(stats.playfulness + 12);
    stats.bond = clampStat(stats.bond + 4);
    saveStats();
    setStatus('WIDE-WINGED HEADBANG!! Look at those glowing yellow underwings!');
    emitUI();
  }

  function cancelActivity() {
    if (activeTreat) {
      if (activeTreat.parent) activeTreat.parent.remove(activeTreat);
      activeTreat = null;
    }
    if (activeChewRing) {
      if (activeChewRing.parent) activeChewRing.parent.remove(activeChewRing);
      activeChewRing = null;
    }
    state.activity = 'none';
    state.activityTimer = 0;
    state.activityStage = 0;
    cockatoo.animState.targetLeftFootLift = 0;
    cockatoo.animState.targetFootTuck = 0;
    cockatoo.animState.targetBodyLeanZ = 0;
    cockatoo.animState.targetBodyLeanX = 0;
    cockatoo.animState.targetBodyYaw = 0;
    cockatoo.animState.targetCrouch = 0;
    cockatoo.animState.targetWingSpread = 0;
    cockatoo.animState.targetBeakOpen = 0;
    cockatoo.animState.headTargetPitch = 0;
    cockatoo.animState.headTargetYaw = 0;
    cockatoo.animState.headTargetRoll = 0;
  }

  /**
   * Hand-feed or bowl-feed a treat — grabs with beak, transfers to left foot, crunches!
   * Broccoli triggers an adorable skeptical cockatoo inspection before nibbling;
   * juicy mango/apple triggers a realistic post-meal perch beak-wipe!
   */
  function offerTreat(treatType = state.selectedTreat, fromBowl = false) {
    if (state.activity !== 'none') return;
    stopDance();
    cockatoo.animState.targetFootTuck = 0;

    if (stats.fullness >= 98) {
      cockatoo.triggerHeadShake(0.8);
      cockatoo.animState.targetCrestFlare = 0.48;
      audio.playHappyChirp();
      setStatus('Crop is full right now — try head scritches, Peek-a-Boo, or a water sip!');
      return;
    }

    activeTreatType = treatType;
    activeTreat = createTreatMesh(treatType);

    if (fromBowl) {
      env.bowlTreatAnchor.add(activeTreat);
      activeTreat.position.set(0, 0.04, 0);
    } else {
      cockatoo.beakTreatAnchor.add(activeTreat);
      activeTreat.position.set(0, 0, 0);
    }

    state.activity = 'eating';
    state.activityTimer = 0;
    // Stage -1 = skeptical broccoli inspection, 0 = lean to bowl, 1 = transfer to left foot, 2 = crunch x3
    if (!fromBowl && treatType === 'broccoli') {
      state.activityStage = -1;
      cockatoo.animState.headTargetRoll = 0.34;
      cockatoo.animState.targetCrestFlare = 0.72;
      cockatoo.triggerHeadShake(0.45);
      audio.playHappyChirp();
      setStatus('Inspecting the broccoli skeptically... "Hmm, healthy greens?!"');
    } else {
      state.activityStage = fromBowl ? 0 : 1;
      cockatoo.animState.targetCrestFlare = 0.62;
      audio.playHappyChirp();
      setStatus(
        fromBowl
          ? `Leaning over to scoop a ${TREAT_LABELS[treatType]} from the bowl...`
          : `Grabbed a ${TREAT_LABELS[treatType]}! Transferring to left foot...`
      );
    }
    cockatoo.animState.hasCustomLook = false;
  }

  function fillBowl(treatType = state.selectedTreat) {
    for (const m of bowlTreats) {
      if (m.parent) m.parent.remove(m);
    }
    bowlTreats = [];

    for (let i = 0; i < 4; i++) {
      const t = createTreatMesh(treatType);
      const a = (i / 4) * Math.PI * 2 + 0.4;
      t.position.set(Math.cos(a) * 0.13, -0.02 + (i % 2) * 0.03, Math.sin(a) * 0.12);
      t.rotation.set(Math.random(), Math.random() * 3, Math.random());
      env.bowlTreatAnchor.add(t);
      bowlTreats.push(t);
    }
    audio.playToyPop();

    if (state.activity === 'none') {
      offerTreat(treatType, true);
    } else {
      setStatus(`Filled the stainless bowl with ${TREAT_LABELS[treatType]}s!`);
    }
  }

  /**
   * Offer a refreshing water sip — leans down to water cup, sips, and tilts head back to swallow!
   */
  function offerWater() {
    if (state.activity !== 'none') return;
    stopDance();
    cockatoo.animState.targetFootTuck = 0;
    state.activity = 'water';
    state.activityTimer = 0;
    state.activityStage = 0;
    cockatoo.animState.hasCustomLook = false;
    cockatoo.animState.targetCrestFlare = 0.36;
    setStatus('Leaning down for a fresh sip of water...');
  }

  /**
   * Classic real-life cockatoo PEEK-A-BOO game!
   * Ducks low behind the perch, pauses playfully, then springs upright with full crest flare & wing flash!
   */
  function playPeekaboo() {
    stopDance();
    cancelActivity();
    state.activity = 'peekaboo';
    state.activityTimer = 0;
    state.activityStage = 0;
    cockatoo.animState.hasCustomLook = false;
    cockatoo.animState.targetCrouch = 1.0;
    cockatoo.animState.targetCrestFlare = 0.12;
    cockatoo.animState.headTargetPitch = 0.36;
    setStatus('Ducking down... wait for it...');
  }

  /**
   * Beloved real cockatoo trick: "BIG WINGS!" (Eagle display!)
   */
  function playBigWings() {
    stopDance();
    cancelActivity();
    state.activity = 'bigWings';
    state.activityTimer = 0;
    state.activityStage = 0;
    cockatoo.animState.hasCustomLook = false;
    cockatoo.animState.targetWingSpread = 1.0;
    cockatoo.animState.targetCrestFlare = 1.0;
    cockatoo.animState.targetTailFan = 0.85;
    cockatoo.animState.headTargetPitch = -0.14;
    cockatoo.triggerSquawk(0.45);
    audio.playWingFlap();
    audio.playCockatooPhrase('pretty');

    const p = new THREE.Vector3();
    cockatoo.headPivot.getWorldPosition(p);
    particles.spawnPowderDown(p, 12);

    stats.happiness = clampStat(stats.happiness + 8);
    stats.playfulness = clampStat(stats.playfulness + 10);
    stats.bond = clampStat(stats.bond + 4);
    saveStats();
    setStatus('"BIG WINGS!! Pretty bird!" — full eagle crest display!');
  }

  /**
   * Classic cockatoo trick: Wave "Hi!" / Step-Up foot wave!
   */
  function playWave() {
    stopDance();
    cancelActivity();
    state.activity = 'wave';
    state.activityTimer = 0;
    cockatoo.animState.hasCustomLook = false;
    cockatoo.animState.targetCrestFlare = 0.78;
    cockatoo.animState.headTargetRoll = -0.18;
    cockatoo.triggerFootWave(1.65);
    cockatoo.triggerSquawk(0.35);
    audio.playCockatooPhrase('hello');

    stats.happiness = clampStat(stats.happiness + 6);
    stats.bond = clampStat(stats.bond + 4);
    saveStats();
    setStatus('"Hel-lo!!" — waving its left foot to say hi!');
  }

  function playBell() {
    stopDance();
    env.bellPhysics.kick(3.4 + Math.random() * 1.2, (Math.random() - 0.5) * 1.4);
    audio.playBellChime();

    if (state.activity === 'none') {
      state.activity = 'bell';
      state.activityTimer = 0;
      state.activityStage = 0;
      cockatoo.animState.targetFootTuck = 0;
      cockatoo.animState.targetCrestFlare = 0.92;
      cockatoo.animState.targetTailFan = 0.5;
      setStatus('Leaning over to bonk the shiny brass bell!');
    }
  }

  function playTossBall() {
    stopDance();
    if (activeBall) {
      scene.remove(activeBall);
      activeBall = null;
    }

    activeBall = createTossBall();
    activeBall.position.set(0.15, 2.30, 2.75);
    scene.add(activeBall);

    ballVel.set(-0.16, 0.92, -2.55);
    ballLife = 5.2;
    ballBatted = false;

    if (state.activity === 'none') {
      state.activity = 'ball';
      state.activityTimer = 0;
    }
    cockatoo.animState.targetFootTuck = 0;
    cockatoo.animState.targetCrestFlare = 0.88;
    audio.playToyPop();
    setStatus('Incoming lattice ball — watch Sunny track & bat it!');
  }

  function playChewRing() {
    stopDance();
    cancelActivity();

    activeChewRing = createChewRing();
    cockatoo.beakTreatAnchor.add(activeChewRing);
    activeChewRing.position.set(0, -0.02, 0.04);

    state.activity = 'chewRing';
    state.activityTimer = 0;
    state.activityStage = 0;
    cockatoo.animState.targetCrestFlare = 0.92;
    cockatoo.animState.targetTailFan = 0.5;
    cockatoo.animState.targetBeakOpen = 0.30;
    audio.playSquawk(0.95);
    setStatus('Shredding the foraging chew ring — pure cockatoo chaos!');
  }

  function sayHello() {
    cockatoo.animState.targetCrestFlare = 0.98;
    cockatoo.animState.targetTailFan = 0.55;
    cockatoo.animState.targetFootTuck = 0;
    cockatoo.triggerSquawk(0.42);
    cockatoo.triggerFlap(0.55);
    audio.playWingFlap();
    if (Math.random() > 0.35) {
      audio.playCockatooPhrase(Math.random() > 0.45 ? 'hello' : 'pretty');
    } else {
      audio.playSquawk(1.0);
    }
    stats.happiness = clampStat(stats.happiness + 4);
    stats.bond = clampStat(stats.bond + 2);
    saveStats();
    setStatus('"Hel-lo!! Pretty bird!" (Watch the crest flare & eye-pinning!)');
    window.setTimeout(() => {
      if (!state.dancing && state.activity === 'none') {
        cockatoo.animState.targetCrestFlare = 0.36;
        cockatoo.animState.targetTailFan = 0.0;
        emitUI();
      }
    }, 1250);
  }

  function triggerFeatherRuffle() {
    cockatoo.triggerRuffle();
    cockatoo.animState.targetCrestFlare = 0.72;
    audio.playFeatherRuffle();
    audio.playCoo();
    const p = new THREE.Vector3();
    cockatoo.headPivot.getWorldPosition(p);
    particles.spawnPowderDown(p, 16);
    setStatus('Big powder-down feather ruffle & happy tail-wag!');
    window.setTimeout(() => {
      if (!state.dancing && state.activity === 'none') {
        cockatoo.animState.targetCrestFlare = 0.32;
        emitUI();
      }
    }, 900);
  }

  function updatePointer(ev) {
    const rect = renderer.domElement.getBoundingClientRect();
    lastPointer.copy(pointer);
    pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
  }

  function handlePetRaycast(worldHit, zone, nowSec, strokeSpeed = 0) {
    state.petZone = zone;
    state.petBlissTimer = 0.55;
    cockatoo.animState.targetFootTuck = 0;

    const isScritchSpot = zone === 'head' || zone === 'crest' || zone === 'cheek' || zone === 'neck';

    if (isScritchSpot) {
      // Real cockatoo sensitivity: frantic fast poking startles slightly; gentle strokes = pure bliss!
      if (strokeSpeed > 7.5 && stats.bond < 80) {
        cockatoo.animState.targetCrestFlare = 0.70;
        cockatoo.animState.targetHappySquint = 0.0;
        cockatoo.animState.headTargetPitch = -0.14;
        if (nowSec - state.lastCooTime > 0.75) {
          audio.playHappyChirp();
          state.lastCooTime = nowSec;
        }
        setStatus('Easy there! Slow, gentle strokes around the cheeks & head make Sunny melt.');
        return;
      }

      state.petDuration += 0.04;
      cockatoo.animState.targetCheekFluff = 1.0;
      cockatoo.animState.targetBodyFluff = 0.35;
      cockatoo.animState.targetHappySquint = 1.0;
      cockatoo.animState.targetCrestFlare = 0.06; // Sleek flattened crest = deeply relaxed & trusting!
      cockatoo.animState.targetTailFan = 0.05;
      cockatoo.animState.hasCustomLook = false;

      // Real cockatoo scritch bow: tilts head gently INTO your finger!
      const headW = new THREE.Vector3();
      cockatoo.headPivot.getWorldPosition(headW);
      const dx = THREE.MathUtils.clamp(worldHit.x - headW.x, -0.45, 0.45);
      cockatoo.animState.headTargetRoll = -dx * 0.85;
      cockatoo.animState.headTargetPitch = 0.28;
      cockatoo.animState.headTargetYaw = dx * 0.42;

      stats.happiness = clampStat(stats.happiness + 0.18);
      stats.bond = clampStat(stats.bond + 0.16);

      if (nowSec - state.lastHeartTime > 0.26) {
        particles.spawnHeart(worldHit);
        state.lastHeartTime = nowSec;
      }
      if (nowSec - state.lastDustTime > 0.55) {
        particles.spawnPowderDown(worldHit, 3);
        state.lastDustTime = nowSec;
      }
      if (nowSec - state.lastCooTime > 0.85) {
        audio.playCoo();
        state.lastCooTime = nowSec;
      }

      const zoneMsg =
        zone === 'cheek'
          ? 'Puffing out those fluffenchops for cheek scritches!'
          : zone === 'crest'
          ? 'Preens right at the yellow crest base — pure bliss!'
          : 'Bowing head & melting into gentle scritches...';
      if (state.statusText !== zoneMsg) {
        setStatus(zoneMsg);
      }
    } else if (zone === 'beak') {
      cockatoo.animState.targetBeakOpen = 0.24;
      cockatoo.animState.targetCrestFlare = 0.44;
      cockatoo.animState.targetHappySquint = 0.2;
      if (nowSec - state.lastCooTime > 0.72) {
        audio.playHappyChirp();
        state.lastCooTime = nowSec;
      }
      setStatus('Gentle playful beak nibbles & tongue wiggles!');
    } else if (zone === 'back' || zone === 'wing') {
      // REAL-LIFE COCKATOO BOUNDARY! Back/wing stroking overstimulates & stresses parrots!
      cockatoo.animState.targetCheekFluff = 0.0;
      cockatoo.animState.targetHappySquint = 0.0;
      cockatoo.animState.targetCrestFlare = 0.86;
      cockatoo.animState.targetTailFan = 0.45;
      if (nowSec - state.lastCooTime > 0.85) {
        cockatoo.triggerStepBack();
        cockatoo.triggerRuffle();
        audio.playWarningHiss();
        state.lastCooTime = nowSec;
      }
      setStatus('Real cockatoo boundary! Stick to head, cheek & neck scritches—wings/back feel stressful.');
    } else if (zone === 'tail') {
      cockatoo.animState.targetCrestFlare = 0.98;
      cockatoo.animState.targetTailFan = 0.80;
      cockatoo.animState.targetHappySquint = 0.0;
      if (nowSec - state.lastCooTime > 0.85) {
        cockatoo.triggerStepBack();
        cockatoo.triggerSquawk(0.28);
        audio.playWarningHiss();
        audio.playSquawk(0.85);
        state.lastCooTime = nowSec;
      }
      setStatus('Hey! Hands off the tail feathers — try gentle head or cheek scritches!');
    } else if (zone === 'foot') {
      cockatoo.animState.targetCrestFlare = 0.62;
      if (nowSec - state.lastCooTime > 0.85) {
        cockatoo.triggerFootWave(0.85);
        audio.playHappyChirp();
        state.lastCooTime = nowSec;
      }
      setStatus('Ticklish toes! Lifting a foot to say hi!');
    } else {
      // Chest: mildly tolerated, gently guides toward head scritches
      cockatoo.animState.targetCheekFluff = 0.35;
      cockatoo.animState.targetHappySquint = 0.25;
      cockatoo.animState.targetCrestFlare = 0.34;
      stats.happiness = clampStat(stats.happiness + 0.06);
      if (nowSec - state.lastCooTime > 1.0) {
        audio.playCoo();
        state.lastCooTime = nowSec;
      }
      setStatus('Soft chest strokes — try moving up to the cheeks or head for full bliss!');
    }
  }

  // --- POINTER EVENTS ---
  const dom = renderer.domElement;

  dom.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0) return;
    updatePointer(ev);
    state.lastPointerTime = performance.now() * 0.001;
    raycaster.setFromCamera(pointer, camera);

    // Direct hanging bell click works in ANY mode!
    const bellHits = raycaster.intersectObject(env.bellPivot, true);
    if (bellHits.length > 0) {
      playBell();
      return;
    }

    // Direct water cup click works in Feed or Orbit mode!
    if (env.waterCupGroup && (state.mode === 'feed' || state.mode === 'orbit')) {
      const waterHits = raycaster.intersectObject(env.waterCupGroup, true);
      if (waterHits.length > 0) {
        offerWater();
        return;
      }
    }

    // Feed mode clicks
    if (state.mode === 'feed') {
      const bowlHits = raycaster.intersectObject(env.bowlGroup, true);
      if (bowlHits.length > 0) {
        fillBowl(state.selectedTreat);
        return;
      }
      const birdHits = raycaster.intersectObject(cockatoo.root, true);
      if (birdHits.length > 0 || (previewTreat && previewTreat.visible)) {
        offerTreat(state.selectedTreat, false);
        return;
      }
    }

    // Cockatoo click/pet
    const birdHits = raycaster.intersectObject(cockatoo.root, true);
    if (birdHits.length > 0) {
      const hitPoint = birdHits[0].point;
      const zone = cockatoo.getHitZone(hitPoint);

      if (state.mode === 'pet') {
        state.isPetting = true;
        state.petDuration = 0;
        controls.enabled = false;
        handlePetRaycast(hitPoint, zone, performance.now() * 0.001, 0);
      } else if (state.mode === 'orbit') {
        if (zone === 'head' || zone === 'crest' || zone === 'cheek' || zone === 'neck') {
          cockatoo.animState.targetCrestFlare = 0.78;
          audio.playHappyChirp();
          particles.spawnHeart(hitPoint);
          stats.happiness = clampStat(stats.happiness + 2);
          stats.bond = clampStat(stats.bond + 1);
          saveStats();
          setStatus('Happy chirp! Switch to Pet (Scritch) mode for full fluffenchop scritches.');
        } else if (zone === 'tail' || zone === 'back' || zone === 'wing') {
          cockatoo.triggerStepBack();
          cockatoo.animState.targetCrestFlare = 0.88;
          audio.playWarningHiss();
          setStatus('Ooh, careful touching wings or tail! Cockatoos love head scritches.');
        } else if (zone === 'foot') {
          playWave();
        }
      }
    }
  });

  dom.addEventListener('pointermove', (ev) => {
    const nowSec = performance.now() * 0.001;
    const prevX = pointer.x;
    const prevY = pointer.y;
    updatePointer(ev);
    const dtMove = Math.max(0.008, nowSec - state.lastPointerTime);
    const strokeSpeed = Math.hypot(pointer.x - prevX, pointer.y - prevY) / dtMove;
    state.lastPointerTime = nowSec;

    raycaster.setFromCamera(pointer, camera);

    // Floating 3D treat in Feed mode
    if (state.mode === 'feed' && previewTreat) {
      const ok = raycaster.ray.intersectPlane(hoverPlane, hoverWorld);
      if (ok && state.activity === 'none') {
        previewTreat.visible = true;
        previewTreat.position.set(
          THREE.MathUtils.clamp(hoverWorld.x, -2.0, 2.0),
          THREE.MathUtils.clamp(hoverWorld.y, -0.4, 3.1),
          1.08
        );
        previewTreat.rotation.y += 0.04;
        cockatoo.animState.lookTargetWorld.copy(previewTreat.position);
        cockatoo.animState.hasCustomLook = true;
        cockatoo.animState.targetCrestFlare = 0.60;
        cockatoo.animState.targetBeakOpen = 0.18;

        const beakPos = new THREE.Vector3();
        cockatoo.beakTreatAnchor.getWorldPosition(beakPos);
        if (previewTreat.position.distanceTo(beakPos) < 0.50) {
          previewTreat.visible = false;
          offerTreat(state.selectedTreat, false);
        }
      } else {
        previewTreat.visible = false;
      }
      return;
    }

    // Active petting drag
    if (state.isPetting && state.mode === 'pet') {
      const birdHits = raycaster.intersectObject(cockatoo.root, true);
      if (birdHits.length > 0) {
        const hitPoint = birdHits[0].point;
        const zone = cockatoo.getHitZone(hitPoint);
        handlePetRaycast(hitPoint, zone, nowSec, strokeSpeed);
      }
      return;
    }

    // Curious eye/head tracking when hovering cursor!
    if (state.activity === 'none' && !state.dancing && state.petBlissTimer <= 0) {
      if (raycaster.ray.intersectPlane(hoverPlane, hoverWorld)) {
        cockatoo.animState.lookTargetWorld.set(
          THREE.MathUtils.clamp(hoverWorld.x, -2.8, 2.8),
          THREE.MathUtils.clamp(hoverWorld.y, 0.3, 3.2),
          2.4
        );
        cockatoo.animState.hasCustomLook = true;
      }
    }
  });

  const endPet = () => {
    if (state.isPetting) {
      state.isPetting = false;
      controls.enabled = true;
      // After a nice head-scritch session, real cockatoos settle into cozy BEAK GRINDING!
      if (state.petDuration > 0.6 && (state.petZone === 'head' || state.petZone === 'cheek' || state.petZone === 'crest')) {
        cockatoo.triggerBeakGrind(2.5);
        cockatoo.animState.targetFootTuck = 0.85;
        audio.playBeakGrind();
        setStatus('Content beak-grinding & one-foot tuck — pure cockatoo trust!');
      }
      state.petDuration = 0;
      saveStats();
      emitUI();
    }
  };
  window.addEventListener('pointerup', endPet);
  window.addEventListener('pointercancel', endPet);

  // --- PER-FRAME INTERACTION & AUTONOMOUS COCKATOO PERSONALITY LOOP ---
  let uiTick = 0;

  function update(dt) {
    const cdt = Math.min(dt, 0.05);
    uiTick += cdt;

    // Gentle natural stat decay
    stats.fullness = clampStat(stats.fullness - cdt * 0.12);
    stats.playfulness = clampStat(stats.playfulness - cdt * 0.09);

    // Relax petting posture smoothly after user lifts pointer
    if (state.petBlissTimer > 0 && !state.isPetting) {
      state.petBlissTimer = Math.max(0, state.petBlissTimer - cdt);
      if (state.petBlissTimer <= 0) {
        cockatoo.animState.targetCheekFluff = 0.0;
        cockatoo.animState.targetBodyFluff = 0.0;
        cockatoo.animState.targetHappySquint = 0.0;
        cockatoo.animState.targetBeakOpen = 0.0;
        cockatoo.animState.headTargetRoll = 0.0;
        cockatoo.animState.headTargetPitch = 0.0;
        cockatoo.animState.headTargetYaw = 0.0;
        if (!state.dancing && state.activity === 'none') {
          cockatoo.animState.targetCrestFlare = 0.34;
          cockatoo.animState.targetTailFan = 0.0;
        }
      }
    }

    // --- LIVE SNOWBALL DANCE MOVE ANNOUNCEMENTS & CHEERS ---
    if (state.dancing && cockatoo.animState.currentDanceMove !== state.lastDanceMove) {
      state.lastDanceMove = cockatoo.animState.currentDanceMove;
      if (state.danceStyle === 'bitesTheDust') {
        setStatus(`Snowball Move: ${state.lastDanceMove}!`);
        if (state.lastDanceMove.includes('Victory Bow') || state.lastDanceMove.includes('Headbang')) {
          audio.playHappyChirp();
          cockatoo.triggerSquawk(0.24);
        }
      } else {
        emitUI();
      }
    }

    // --- AUTONOMOUS REAL-LIFE IDLE BEHAVIORS (INCLUDING PERCH WALKING!) ---
    if (state.activity === 'none' && !state.dancing && !state.isPetting && state.petBlissTimer <= 0) {
      state.idleBehaviorTimer -= cdt;
      if (state.idleBehaviorTimer <= 0) {
        state.idleBehaviorTimer = 8.5 + Math.random() * 6.5;
        const r = Math.random();
        if (r < 0.30) {
          // Spontaneous curious sidestep stroll along the eucalyptus stick!
          const nextX = cockatoo.animState.perchX > 0.15
            ? -0.25 - Math.random() * 0.42
            : cockatoo.animState.perchX < -0.15
            ? 0.25 + Math.random() * 0.42
            : (Math.random() > 0.5 ? 1 : -1) * (0.35 + Math.random() * 0.32);
          cockatoo.walkTo(nextX, 0.48);
          cockatoo.animState.targetCrestFlare = 0.56;
          setStatus('Strolling curiously across the eucalyptus branch...');
        } else if (stats.fullness > 45 && stats.happiness > 62 && r < 0.54) {
          // Relaxed beak-grinding + one-foot tuck!
          cockatoo.triggerBeakGrind(2.2);
          cockatoo.animState.targetFootTuck = 0.9;
          cockatoo.animState.targetCrestFlare = 0.14;
          audio.playBeakGrind();
          setStatus('Tucking one foot & gently grinding beak — super cozy!');
        } else if (r < 0.76) {
          // Powder-down feather ruffle + happy tail wag!
          cockatoo.animState.targetFootTuck = 0;
          cockatoo.triggerRuffle();
          audio.playFeatherRuffle();
          const p = new THREE.Vector3();
          cockatoo.headPivot.getWorldPosition(p);
          particles.spawnPowderDown(p, 10);
        } else if (r < 0.90) {
          // Perch beak-wipe!
          cockatoo.animState.targetFootTuck = 0;
          cockatoo.triggerBeakWipe();
        } else {
          // Friendly contact chirp seeking attention!
          cockatoo.animState.targetFootTuck = 0;
          cockatoo.animState.targetCrestFlare = 0.68;
          cockatoo.triggerSquawk(0.24);
          audio.playHappyChirp();
          setStatus('Soft contact chirp — checking in on you!');
        }
      }
    }

    // --- SCRIPTED PERCH WALK SEQUENCE ---
    if (state.activity === 'walkPerch') {
      state.activityTimer += cdt;
      if (state.activityStage === 0 && !cockatoo.animState.isWalking && state.activityTimer > 0.5) {
        state.activityStage = 1;
        state.activityTimer = 0;
        // Curious peek over the edge, then strut to the opposite side!
        cockatoo.animState.headTargetRoll = 0.24;
        audio.playHappyChirp();
      } else if (state.activityStage === 1 && state.activityTimer > 0.65) {
        state.activityStage = 2;
        state.activityTimer = 0;
        cockatoo.animState.headTargetRoll = 0;
        const otherSide = cockatoo.animState.perchX < 0 ? 0.64 : -0.64;
        cockatoo.walkTo(otherSide, 0.62);
        setStatus('Strutting back across the branch with alternating parrot sidesteps!');
      } else if (state.activityStage === 2 && !cockatoo.animState.isWalking && state.activityTimer > 0.5) {
        state.activityStage = 3;
        state.activityTimer = 0;
        cockatoo.walkTo(0.0, 0.55);
      } else if (state.activityStage === 3 && !cockatoo.animState.isWalking && state.activityTimer > 0.35) {
        cockatoo.triggerTailWag(0.7);
        cockatoo.animState.targetCrestFlare = 0.38;
        state.activity = 'none';
        setStatus('Finished patrolling the perch — happy tail-wag!');
        emitUI();
      }
    }

    // --- SCRIPTED WIDE-WINGED HEADBANG BURST ---
    if (state.activity === 'headbang') {
      state.activityTimer += cdt;
      if (state.activityTimer > 2.65) {
        cockatoo.animState.targetCrestFlare = 0.44;
        cockatoo.animState.targetTailFan = 0.0;
        cockatoo.triggerTailWag(0.65);
        state.activity = 'none';
        setStatus('Rock on!! Try Dance Party -> Bites the Dust or Metal for continuous grooves!');
        emitUI();
      }
    }

    // --- SCRIPTED EATING SEQUENCE ---
    if (state.activity === 'eating') {
      state.activityTimer += cdt;

      if (state.activityStage === -1) {
        // Skeptical broccoli inspection!
        if (state.activityTimer > 0.85) {
          cockatoo.animState.headTargetRoll = 0.0;
          state.activityStage = 1;
          state.activityTimer = 0;
          setStatus('Okay, fine... trying the crisp broccoli in its left foot!');
        }
      } else if (state.activityStage === 0) {
        // Walk along the eucalyptus stick over toward the stainless-steel food bowl (+X)!
        cockatoo.walkTo(0.46, 0.72);
        cockatoo.animState.targetBodyYaw = 0.56;
        cockatoo.animState.targetBodyLeanZ = 0.44;
        cockatoo.animState.headTargetPitch = 0.36;
        cockatoo.animState.targetBeakOpen = 0.34;
        if (state.activityTimer > 0.75 && !cockatoo.animState.isWalking) {
          if (activeTreat) {
            cockatoo.beakTreatAnchor.add(activeTreat);
            activeTreat.position.set(0, 0, 0);
          }
          if (bowlTreats.length > 0) {
            const removed = bowlTreats.pop();
            if (removed.parent) removed.parent.remove(removed);
          }
          state.activityStage = 1;
          state.activityTimer = 0;
          cockatoo.animState.targetBodyYaw = 0.0;
          cockatoo.animState.targetBodyLeanZ = 0.0;
          setStatus(`Holding the ${TREAT_LABELS[activeTreatType]} in its left foot!`);
        }
      } else if (state.activityStage === 1) {
        // Lift left foot up to beak & transfer treat into curled zygodactyl toes!
        cockatoo.animState.targetLeftFootLift = 1.0;
        cockatoo.animState.headTargetPitch = 0.34;
        cockatoo.animState.headTargetYaw = 0.16;
        cockatoo.animState.targetBeakOpen = 0.24;

        if (state.activityTimer > 0.45) {
          if (activeTreat) {
            cockatoo.leftFootTreatAnchor.add(activeTreat);
            activeTreat.position.set(0, 0, 0);
          }
          state.activityStage = 2;
          state.activityTimer = 0;
          cockatoo.triggerChew(2.15);
          setStatus(`Crunching happily on the ${TREAT_LABELS[activeTreatType]}!`);
        }
      } else if (state.activityStage === 2) {
        cockatoo.animState.targetLeftFootLift = 1.0;
        cockatoo.animState.headTargetPitch = 0.36 + Math.sin(state.activityTimer * 10) * 0.06;
        cockatoo.animState.headTargetYaw = 0.15;

        const biteThresholds = [0.35, 1.0, 1.65];
        for (let b = 0; b < biteThresholds.length; b++) {
          const bt = biteThresholds[b];
          if (state.activityTimer - cdt < bt && state.activityTimer >= bt) {
            audio.playCrunch(activeTreatType);
            const beakW = new THREE.Vector3();
            cockatoo.beakTreatAnchor.getWorldPosition(beakW);
            particles.spawnCrumbs(beakW, TREAT_CRUMB_COLORS[activeTreatType] || 0xe8d09a, 7);
            if (activeTreat) {
              const s = Math.max(0.18, 1 - (b + 1) * 0.3);
              activeTreat.scale.setScalar(s);
            }
          }
        }

        if (state.activityTimer > 2.2) {
          if (activeTreat && activeTreat.parent) activeTreat.parent.remove(activeTreat);
          activeTreat = null;
          cockatoo.animState.targetLeftFootLift = 0.0;
          cockatoo.animState.headTargetPitch = 0.0;
          cockatoo.animState.headTargetYaw = 0.0;
          cockatoo.animState.targetCrestFlare = 0.64;
          cockatoo.triggerTailWag(0.8);
          audio.playHappyChirp();

          // Real cockatoo behavior: wipe beak on the wooden perch after juicy mango or apple!
          const isJuicy = activeTreatType === 'mango' || activeTreatType === 'apple';
          if (isJuicy) {
            cockatoo.triggerBeakWipe();
          } else {
            cockatoo.triggerRuffle();
          }

          const headW = new THREE.Vector3();
          cockatoo.headPivot.getWorldPosition(headW);
          particles.spawnHeart(headW);

          const isJackpot = activeTreatType === 'walnut' || activeTreatType === 'almond' || activeTreatType === 'sunflower';
          const isHealthy = activeTreatType === 'broccoli';
          stats.fullness = clampStat(stats.fullness + (isHealthy ? 24 : 18));
          stats.happiness = clampStat(stats.happiness + (isJackpot ? 13 : 9));
          stats.bond = clampStat(stats.bond + (isJackpot ? 6 : 4));
          saveStats();

          state.activity = 'none';
          state.activityTimer = 0;
          setStatus(
            isJuicy
              ? `Yum! Wiping juicy ${TREAT_LABELS[activeTreatType]} off its beak on the branch!`
              : isHealthy
              ? 'Turns out crunchy broccoli was delicious! Big health & fullness boost!'
              : `Loved that ${TREAT_LABELS[activeTreatType]}! Happy tail-wag!`
          );
          emitUI();
        }
      }
    }

    // --- SCRIPTED WATER SIP SEQUENCE ---
    if (state.activity === 'water') {
      state.activityTimer += cdt;
      if (state.activityStage === 0) {
        // Walk over toward the water cup (-X) before leaning down to sip!
        cockatoo.walkTo(-0.46, 0.72);
        cockatoo.animState.targetBodyYaw = -0.56;
        cockatoo.animState.targetBodyLeanZ = 0.44;
        cockatoo.animState.headTargetPitch = 0.36;
        cockatoo.animState.targetBeakOpen = 0.20;
        if (state.activityTimer > 0.70 && !cockatoo.animState.isWalking) {
          state.activityStage = 1;
          state.activityTimer = 0;
          audio.playWaterSip();
          const beakW = new THREE.Vector3();
          cockatoo.beakTreatAnchor.getWorldPosition(beakW);
          particles.spawnWaterDrops(beakW, 6);
          cockatoo.animState.targetBodyYaw = 0;
          cockatoo.animState.targetBodyLeanZ = 0;
          cockatoo.animState.headTargetPitch = 0;
          cockatoo.animState.targetBeakOpen = 0.08;
          cockatoo.triggerSip(); // Tilts head UP to swallow like a real bird!
          setStatus('Tilting head back to swallow fresh water!');
        }
      } else if (state.activityTimer > 1.45) {
        cockatoo.animState.targetBeakOpen = 0;
        cockatoo.triggerTailWag(0.6);
        audio.playHappyChirp();
        stats.happiness = clampStat(stats.happiness + 5);
        stats.fullness = clampStat(stats.fullness + 6);
        saveStats();
        state.activity = 'none';
        setStatus('Refreshed & hydrated!');
        emitUI();
      }
    }

    // --- SCRIPTED PEEK-A-BOO SEQUENCE ---
    if (state.activity === 'peekaboo') {
      state.activityTimer += cdt;
      if (state.activityStage === 0 && state.activityTimer > 0.85) {
        state.activityStage = 1;
        cockatoo.animState.targetCrouch = 0.0;
        cockatoo.animState.headTargetPitch = -0.14;
        cockatoo.animState.targetCrestFlare = 1.0;
        cockatoo.animState.targetWingSpread = 0.72;
        cockatoo.animState.targetTailFan = 0.65;
        cockatoo.triggerSquawk(0.45);
        cockatoo.triggerFlap(0.55);
        audio.playWingFlap();
        audio.playCockatooPhrase('peekaboo');

        const p = new THREE.Vector3();
        cockatoo.headPivot.getWorldPosition(p);
        particles.spawnHeart(p);
        particles.spawnConfetti(p, 8);

        stats.happiness = clampStat(stats.happiness + 10);
        stats.playfulness = clampStat(stats.playfulness + 13);
        stats.bond = clampStat(stats.bond + 5);
        saveStats();
        setStatus('"PEEK-A-BOO!!" — full sulphur crest pop-up!');
        emitUI();
      } else if (state.activityTimer > 2.05) {
        cockatoo.animState.targetWingSpread = 0;
        cockatoo.animState.targetTailFan = 0;
        cockatoo.animState.headTargetPitch = 0;
        cockatoo.animState.targetCrestFlare = 0.42;
        state.activity = 'none';
        emitUI();
      }
    }

    // --- SCRIPTED BIG WINGS DISPLAY ---
    if (state.activity === 'bigWings') {
      state.activityTimer += cdt;
      if (state.activityTimer > 1.75) {
        cockatoo.animState.targetWingSpread = 0;
        cockatoo.animState.targetTailFan = 0;
        cockatoo.animState.headTargetPitch = 0;
        cockatoo.animState.targetCrestFlare = 0.40;
        state.activity = 'none';
        setStatus('What a magnificent wingspan!');
        emitUI();
      }
    }

    // --- SCRIPTED FOOT WAVE ---
    if (state.activity === 'wave') {
      state.activityTimer += cdt;
      if (state.activityTimer > 1.75) {
        cockatoo.animState.headTargetRoll = 0;
        cockatoo.animState.targetCrestFlare = 0.38;
        state.activity = 'none';
        emitUI();
      }
    }

    // --- SCRIPTED BELL-BONK SEQUENCE ---
    if (state.activity === 'bell') {
      state.activityTimer += cdt;
      cockatoo.walkTo(-0.38, 0.76);
      cockatoo.animState.targetBodyYaw = -0.56;
      cockatoo.animState.targetBodyLeanX = -0.32;
      cockatoo.animState.headTargetYaw = -0.42;
      cockatoo.animState.headTargetPitch = -0.12;
      cockatoo.animState.targetBeakOpen = 0.26;

      if (state.activityStage === 0 && state.activityTimer > 0.38) {
        state.activityStage = 1;
        env.bellPhysics.kick(-4.2, 0.9);
        audio.playBellChime();
        audio.playSquawk(0.95);
        cockatoo.triggerSquawk(0.30);
        cockatoo.triggerFlap(0.55);
        stats.happiness = clampStat(stats.happiness + 8);
        stats.playfulness = clampStat(stats.playfulness + 12);
        stats.bond = clampStat(stats.bond + 3);
        saveStats();
        emitUI();
      }
      if (state.activityTimer > 1.35) {
        cockatoo.animState.targetBodyYaw = 0;
        cockatoo.animState.targetBodyLeanX = 0;
        cockatoo.animState.headTargetYaw = 0;
        cockatoo.animState.headTargetPitch = 0;
        cockatoo.animState.targetBeakOpen = 0;
        cockatoo.animState.targetCrestFlare = 0.34;
        cockatoo.animState.targetTailFan = 0;
        state.activity = 'none';
        setStatus('Ring-a-ding! That brass bell never gets old!');
      }
    }

    // --- SCRIPTED CHEW-RING SHREDDING SEQUENCE ---
    if (state.activity === 'chewRing') {
      state.activityTimer += cdt;
      if (state.activityStage === 0) {
        cockatoo.triggerHeadShake(1.65);
        state.activityStage = 1;
      }

      const bursts = [0.25, 0.7, 1.15, 1.6];
      for (const bt of bursts) {
        if (state.activityTimer - cdt < bt && state.activityTimer >= bt) {
          const p = new THREE.Vector3();
          cockatoo.beakTreatAnchor.getWorldPosition(p);
          particles.spawnConfetti(p, 10);
          audio.playCrunch('sunflower');
        }
      }

      if (state.activityTimer > 2.1) {
        if (activeChewRing && activeChewRing.parent) activeChewRing.parent.remove(activeChewRing);
        activeChewRing = null;
        cockatoo.animState.targetBeakOpen = 0;
        cockatoo.animState.targetCrestFlare = 0.48;
        cockatoo.animState.targetTailFan = 0;
        cockatoo.triggerFlap(0.65);
        audio.playWingFlap();
        audio.playHappyChirp();

        stats.happiness = clampStat(stats.happiness + 12);
        stats.playfulness = clampStat(stats.playfulness + 15);
        stats.bond = clampStat(stats.bond + 4);
        saveStats();

        state.activity = 'none';
        setStatus('Shredded to colorful confetti — peak cockatoo enrichment!');
        emitUI();
      }
    }

    // --- ACTIVE TOSS BALL PHYSICS + BEAK BAT ---
    if (activeBall) {
      ballLife -= cdt;
      ballVel.y -= 5.8 * cdt;
      activeBall.position.addScaledVector(ballVel, cdt);
      activeBall.rotation.x += ballVel.z * cdt * 2.5;
      activeBall.rotation.z -= ballVel.x * cdt * 2.5;

      cockatoo.animState.lookTargetWorld.copy(activeBall.position);
      cockatoo.animState.hasCustomLook = true;

      if (!ballBatted) {
        const beakPos = new THREE.Vector3();
        cockatoo.beakTreatAnchor.getWorldPosition(beakPos);
        if (activeBall.position.distanceTo(beakPos) < 0.76) {
          ballBatted = true;
          ballVel.set((Math.random() - 0.5) * 2.4, 2.2, 2.5);
          audio.playToyPop();
          audio.playHappyChirp();
          cockatoo.triggerFlap(0.72);
          cockatoo.triggerSquawk(0.28);
          cockatoo.animState.targetCrestFlare = 0.96;
          particles.spawnConfetti(beakPos, 6);

          stats.happiness = clampStat(stats.happiness + 9);
          stats.playfulness = clampStat(stats.playfulness + 14);
          stats.bond = clampStat(stats.bond + 4);
          saveStats();
          setStatus('Whack! Awesome beak catch & toss!');
          emitUI();
        }
      }

      if (activeBall.position.y < -1.50) {
        activeBall.position.y = -1.50;
        if (Math.abs(ballVel.y) > 0.45) {
          ballVel.y = -ballVel.y * 0.58;
          ballVel.x *= 0.82;
          ballVel.z *= 0.82;
          audio.playToyPop();
        } else {
          ballVel.y = 0;
          ballVel.x *= 0.92;
          ballVel.z *= 0.92;
        }
      }

      if (ballLife <= 0) {
        scene.remove(activeBall);
        activeBall = null;
        if (state.activity === 'ball') {
          state.activity = 'none';
          cockatoo.animState.targetCrestFlare = 0.34;
        }
      }
    }

    // Periodically refresh HUD mood tag & decaying bars (~3 Hz)
    if (uiTick > 0.35) {
      uiTick = 0;
      const nextMood = computeMoodTag();
      if (nextMood !== state.moodTag) {
        emitUI();
      }
    }
  }

  return {
    state,
    stats,
    setMode,
    setTreat,
    setDanceStyle,
    offerTreat,
    fillBowl,
    offerWater,
    playPeekaboo,
    playBigWings,
    playWave,
    playWalkPerch,
    playHeadbang,
    playBell,
    playTossBall,
    playChewRing,
    toggleDance,
    sayHello,
    triggerFeatherRuffle,
    update,
  };
}
