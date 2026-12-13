import * as THREE from 'three';
import { createBarkTextures, createWoodBaseTexture } from './textures.js';

/**
 * Builds the natural Australian eucalyptus/manzanita tabletop playstand,
 * stainless-steel treat bowl, hanging brass bell & chew-block toy, and sunlit room backdrop.
 */
export function createEnvironment() {
  const group = new THREE.Group();
  group.name = 'PlaystandEnvironment';

  const barkTex = createBarkTextures();
  const baseWoodTex = createWoodBaseTexture();

  const barkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: barkTex.map,
    bumpMap: barkTex.bumpMap,
    bumpScale: 0.045,
    roughness: 0.88,
    metalness: 0.02,
  });

  const baseWoodMat = new THREE.MeshStandardMaterial({
    color: 0xffe6c8,
    map: baseWoodTex,
    roughness: 0.58,
    metalness: 0.04,
  });

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xe6eaef,
    roughness: 0.22,
    metalness: 0.88,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xe7bc48,
    roughness: 0.26,
    metalness: 0.86,
  });

  // --- WARM SUNLIT TABLETOP SURFACE ---
  const tableGeom = new THREE.CylinderGeometry(8.5, 8.8, 0.25, 48);
  const tableMat = new THREE.MeshStandardMaterial({
    color: 0xe9d8c2,
    roughness: 0.78,
    metalness: 0.02,
  });
  const table = new THREE.Mesh(tableGeom, tableMat);
  table.position.set(0, -2.05, 0);
  table.receiveShadow = true;
  group.add(table);

  // --- PLAYSTAND WOODEN BASE TRAY ---
  const basePlate = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 0.24, 2.7),
    baseWoodMat
  );
  basePlate.position.set(0, -1.80, -0.05);
  basePlate.castShadow = true;
  basePlate.receiveShadow = true;
  group.add(basePlate);

  // Raised wooden trim border around base tray
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x9b6e42, roughness: 0.62 });
  const rimFront = new THREE.Mesh(new THREE.BoxGeometry(4.46, 0.14, 0.10), rimMat);
  rimFront.position.set(0, -1.66, 1.30);
  const rimBack = rimFront.clone();
  rimBack.position.z = -1.40;
  const rimLeft = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.14, 2.80), rimMat);
  rimLeft.position.set(2.20, -1.66, -0.05);
  const rimRight = rimLeft.clone();
  rimRight.position.x = -2.20;
  for (const r of [rimFront, rimBack, rimLeft, rimRight]) {
    r.castShadow = true;
    r.receiveShadow = true;
    group.add(r);
  }

  // --- ORGANIC NATURAL MANZANITA / EUCALYPTUS BRANCH PERCH ---
  // Main horizontal perch where cockatoo feet grip at y = 0, z = 0, radius = 0.145
  const mainBranchCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.75, -0.06, -0.04),
    new THREE.Vector3(-0.95, 0.01, 0.02),
    new THREE.Vector3(0.0, 0.0, 0.0),
    new THREE.Vector3(0.95, -0.01, -0.01),
    new THREE.Vector3(1.65, 0.06, 0.05),
  ]);
  const mainPerch = new THREE.Mesh(
    new THREE.TubeGeometry(mainBranchCurve, 36, 0.142, 16, false),
    barkMat
  );
  mainPerch.castShadow = true;
  mainPerch.receiveShadow = true;
  group.add(mainPerch);

  // Branch end caps (cut wood heartwood rings)
  const cutWoodMat = new THREE.MeshStandardMaterial({ color: 0xd9b892, roughness: 0.78 });
  const capL = new THREE.Mesh(new THREE.CircleGeometry(0.14, 14), cutWoodMat);
  capL.position.set(1.65, 0.06, 0.05);
  capL.rotation.y = Math.PI * 0.5;
  group.add(capL);

  const capR = new THREE.Mesh(new THREE.CircleGeometry(0.14, 14), cutWoodMat);
  capR.position.set(-1.75, -0.06, -0.04);
  capR.rotation.y = -Math.PI * 0.5;
  group.add(capR);

  // Natural Y-shaped vertical trunk posts supporting the main branch
  const leftPostCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.15, -1.68, -0.10),
    new THREE.Vector3(1.18, -0.95, -0.05),
    new THREE.Vector3(1.05, -0.02, -0.01),
  ]);
  const leftPost = new THREE.Mesh(new THREE.TubeGeometry(leftPostCurve, 20, 0.165, 14, false), barkMat);
  leftPost.castShadow = true;
  leftPost.receiveShadow = true;
  group.add(leftPost);

  const rightPostCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.20, -1.68, -0.08),
    new THREE.Vector3(-1.26, -0.88, -0.04),
    new THREE.Vector3(-1.12, -0.01, 0.0),
    new THREE.Vector3(-1.45, 1.25, -0.06),
    new THREE.Vector3(-1.55, 2.38, 0.12),
    new THREE.Vector3(-1.05, 2.52, 0.24),
  ]);
  const rightPost = new THREE.Mesh(new THREE.TubeGeometry(rightPostCurve, 36, 0.135, 14, false), barkMat);
  rightPost.castShadow = true;
  rightPost.receiveShadow = true;
  group.add(rightPost);

  // --- STAINLESS STEEL FOOD & TREAT BOWL (on bird's left / viewer's right) ---
  const bowlGroup = new THREE.Group();
  bowlGroup.position.set(1.38, -0.30, 0.30);
  group.add(bowlGroup);

  // Metal bracket ring holding the bowl to the post
  const bracketArm = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.42, 10), steelMat);
  bracketArm.rotation.z = Math.PI * 0.5;
  bracketArm.rotation.y = -0.55;
  bracketArm.position.set(-0.20, 0.04, -0.18);
  bowlGroup.add(bracketArm);

  const bowlOuter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.28, 0.26, 28, 1, true),
    steelMat
  );
  bowlOuter.castShadow = true;
  bowlOuter.receiveShadow = true;
  bowlGroup.add(bowlOuter);

  const bowlRim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.025, 10, 28), steelMat);
  bowlRim.rotation.x = Math.PI * 0.5;
  bowlRim.position.y = 0.13;
  bowlGroup.add(bowlRim);

  const bowlBottom = new THREE.Mesh(new THREE.CircleGeometry(0.28, 24), steelMat);
  bowlBottom.rotation.x = -Math.PI * 0.5;
  bowlBottom.position.y = -0.12;
  bowlGroup.add(bowlBottom);

  // Inside darker steel wall so bowl has depth
  const bowlInner = new THREE.Mesh(
    new THREE.CylinderGeometry(0.345, 0.265, 0.24, 24, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xbac2cc, roughness: 0.35, metalness: 0.78, side: THREE.BackSide })
  );
  bowlGroup.add(bowlInner);

  const bowlTreatAnchor = new THREE.Group();
  bowlTreatAnchor.position.set(0, -0.02, 0);
  bowlGroup.add(bowlTreatAnchor);

  // --- FRESH WATER CUP (for realistic parrot sipping & dipping!) ---
  const waterCupGroup = new THREE.Group();
  waterCupGroup.name = 'WaterCup';
  waterCupGroup.position.set(-1.34, -0.26, 0.28);
  group.add(waterCupGroup);

  const waterBracket = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.34, 10), steelMat);
  waterBracket.rotation.z = Math.PI * 0.5;
  waterBracket.rotation.y = 0.85;
  waterBracket.position.set(0.10, 0.04, -0.18);
  waterCupGroup.add(waterBracket);

  const cupOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.24, 24, 1, true), steelMat);
  cupOuter.castShadow = true;
  waterCupGroup.add(cupOuter);

  const cupRim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.02, 10, 24), steelMat);
  cupRim.rotation.x = Math.PI * 0.5;
  cupRim.position.y = 0.12;
  waterCupGroup.add(cupRim);

  const cupWater = new THREE.Mesh(
    new THREE.CircleGeometry(0.26, 22),
    new THREE.MeshPhysicalMaterial({
      color: 0xa8e0ff,
      roughness: 0.08,
      metalness: 0.05,
      transmission: 0.35,
      transparent: true,
      opacity: 0.82,
    })
  );
  cupWater.rotation.x = -Math.PI * 0.5;
  cupWater.position.y = 0.06;
  waterCupGroup.add(cupWater);

  // --- HANGING BRASS BELL & COLORFUL CHEW-BLOCK TOY (Interactive Pendulum!) ---
  const bellPivot = new THREE.Group();
  bellPivot.name = 'HangingBellToy';
  bellPivot.position.set(-1.10, 2.48, 0.24);
  group.add(bellPivot);

  // Brass hook ring
  const hookRing = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.015, 8, 16), brassMat);
  bellPivot.add(hookRing);

  // Braided natural sisal rope
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xd9c298, roughness: 0.95 });
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.78, 10), ropeMat);
  rope.position.y = -0.40;
  rope.castShadow = true;
  bellPivot.add(rope);

  // Chewable bright safe-dyed wooden blocks & beads stacked on the rope
  const blockColors = [0xe85d5d, 0x4db6ac, 0xf6c945];
  blockColors.forEach((col, idx) => {
    const bMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.65 });
    const block = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.16), bMat);
    block.position.y = -0.22 - idx * 0.16;
    block.rotation.y = idx * 0.55;
    block.castShadow = true;
    block.userData.interactiveToy = 'bell';
    bellPivot.add(block);
  });

  // Classic shiny brass parrot bell at the bottom!
  const bellBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.135, 0.22, 22, 1, false),
    brassMat
  );
  bellBody.position.y = -0.82;
  bellBody.castShadow = true;
  bellBody.userData.interactiveToy = 'bell';
  bellPivot.add(bellBody);

  const bellLip = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.018, 10, 24), brassMat);
  bellLip.rotation.x = Math.PI * 0.5;
  bellLip.position.y = -0.92;
  bellLip.userData.interactiveToy = 'bell';
  bellPivot.add(bellLip);

  const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), brassMat);
  clapper.position.y = -0.95;
  clapper.userData.interactiveToy = 'bell';
  bellPivot.add(clapper);

  // Pendulum physics state for the hanging bell toy
  const bellPhysics = {
    angleZ: 0.0,
    angleX: 0.0,
    velZ: 0.0,
    velX: 0.0,
    kick(impulseZ = 3.2, impulseX = 0.8) {
      this.velZ += impulseZ;
      this.velX += impulseX;
    },
    update(dt) {
      const cdt = Math.min(dt, 0.05);
      const gravity = 16.5;
      const damping = 1.65;
      this.velZ += (-gravity * Math.sin(this.angleZ) - damping * this.velZ) * cdt;
      this.velX += (-gravity * Math.sin(this.angleX) - damping * this.velX) * cdt;
      this.angleZ += this.velZ * cdt;
      this.angleX += this.velX * cdt;
      bellPivot.rotation.z = THREE.MathUtils.clamp(this.angleZ, -0.85, 0.85);
      bellPivot.rotation.x = THREE.MathUtils.clamp(this.angleX, -0.65, 0.65);
    },
  };

  // --- SUBTLE SUNLIT EUCALYPTUS DECOR PLANTER IN BACKGROUND ---
  const decorGroup = new THREE.Group();
  decorGroup.position.set(-2.9, -1.92, -2.2);
  group.add(decorGroup);

  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.32, 0.68, 22),
    new THREE.MeshStandardMaterial({ color: 0xeae4d9, roughness: 0.72 })
  );
  pot.position.y = 0.34;
  pot.castShadow = true;
  pot.receiveShadow = true;
  decorGroup.add(pot);

  const leafMat = new THREE.MeshStandardMaterial({
    color: 0x6f9678,
    roughness: 0.68,
    side: THREE.DoubleSide,
  });
  for (let s = 0; s < 3; s++) {
    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3((s - 1) * 0.08, 0.62, 0),
      new THREE.Vector3((s - 1) * 0.28, 1.55 + s * 0.15, (s - 1) * 0.1),
      new THREE.Vector3((s - 1) * 0.48, 2.45 + s * 0.22, -0.15),
    ]);
    const stem = new THREE.Mesh(
      new THREE.TubeGeometry(stemCurve, 12, 0.02, 6, false),
      new THREE.MeshStandardMaterial({ color: 0x5c6e58, roughness: 0.85 })
    );
    decorGroup.add(stem);

    for (let l = 1; l <= 6; l++) {
      const p = stemCurve.getPoint(l / 6.5);
      const leaf = new THREE.Mesh(new THREE.CircleGeometry(0.16, 10), leafMat);
      leaf.scale.set(0.62, 1.45, 1);
      leaf.position.copy(p);
      leaf.position.x += (l % 2 === 0 ? 1 : -1) * 0.14;
      leaf.rotation.set(0.3, (l % 2 === 0 ? 0.5 : -0.5), (l % 2 === 0 ? -0.6 : 0.6));
      decorGroup.add(leaf);
    }
  }

  // Sample exact organic eucalyptus branch position at any horizontal perchX in [-0.82, +0.82]
  // so Sunny's feet stay glued to the curved bark while sidestepping across the stick!
  function getPerchPointAtX(targetX) {
    const clampedX = THREE.MathUtils.clamp(targetX, -0.82, 0.82);
    // Binary search u in [0, 1] for mainBranchCurve.getPoint(u).x === clampedX
    let lo = 0.0;
    let hi = 1.0;
    const pt = new THREE.Vector3();
    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) * 0.5;
      mainBranchCurve.getPoint(mid, pt);
      if (pt.x < clampedX) lo = mid;
      else hi = mid;
    }
    mainBranchCurve.getPoint((lo + hi) * 0.5, pt);
    return pt;
  }

  return {
    group,
    bowlGroup,
    bowlTreatAnchor,
    waterCupGroup,
    bellPivot,
    bellPhysics,
    getPerchPointAtX,
  };
}
