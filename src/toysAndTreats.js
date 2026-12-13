import * as THREE from 'three';

/**
 * Creates realistic 3D treat meshes that Sunny can grab, transfer to its left foot, and crunch!
 * Supports: sunflower, almond, walnut, apple, mango, broccoli
 */
export function createTreatMesh(type = 'sunflower') {
  const g = new THREE.Group();
  g.name = `Treat_${type}`;
  g.userData.treatType = type;

  if (type === 'sunflower') {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#242529';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#ece9e0';
    for (let x = 4; x < 64; x += 12) {
      ctx.fillRect(x, 0, 4, 64);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;

    const geom = new THREE.SphereGeometry(0.095, 14, 12);
    geom.scale(0.62, 1.38, 0.42);
    const mesh = new THREE.Mesh(geom, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.52 }));
    mesh.castShadow = true;
    g.add(mesh);
  } else if (type === 'apple') {
    const flesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 0.08, 16, 1, false, 0, Math.PI * 0.65),
      new THREE.MeshStandardMaterial({ color: 0xfef5d4, roughness: 0.42 })
    );
    flesh.rotation.x = Math.PI * 0.5;
    flesh.castShadow = true;
    g.add(flesh);

    const skin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.164, 0.164, 0.082, 16, 1, true, 0, Math.PI * 0.65),
      new THREE.MeshStandardMaterial({ color: 0xd63638, roughness: 0.28, side: THREE.DoubleSide })
    );
    skin.rotation.x = Math.PI * 0.5;
    g.add(skin);
  } else if (type === 'almond') {
    const geom = new THREE.SphereGeometry(0.11, 14, 12);
    geom.scale(0.74, 1.48, 0.54);
    const mesh = new THREE.Mesh(
      geom,
      new THREE.MeshStandardMaterial({ color: 0xa66e3d, roughness: 0.76 })
    );
    mesh.castShadow = true;
    g.add(mesh);
  } else if (type === 'walnut') {
    const walnutMat = new THREE.MeshStandardMaterial({ color: 0x9b6b3e, roughness: 0.82 });
    const lobeL = new THREE.Mesh(new THREE.DodecahedronGeometry(0.085, 1), walnutMat);
    lobeL.scale.set(0.78, 1.12, 0.72);
    lobeL.position.x = -0.048;
    const lobeR = lobeL.clone();
    lobeR.position.x = 0.048;
    lobeL.castShadow = true;
    lobeR.castShadow = true;
    g.add(lobeL, lobeR);
  } else if (type === 'mango') {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.17, 0.15, 0.16),
      new THREE.MeshPhysicalMaterial({
        color: 0xffa61a,
        roughness: 0.22,
        clearcoat: 0.65,
        clearcoatRoughness: 0.2,
      })
    );
    mesh.castShadow = true;
    g.add(mesh);
  } else if (type === 'broccoli') {
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.055, 0.15, 10),
      new THREE.MeshStandardMaterial({ color: 0x7cb342, roughness: 0.74 })
    );
    stem.position.y = -0.05;
    stem.castShadow = true;
    g.add(stem);

    const crownMat = new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 0.88 });
    const offsets = [
      [0, 0.06, 0, 0.085],
      [-0.06, 0.03, 0.03, 0.065],
      [0.06, 0.03, -0.02, 0.065],
      [0.01, 0.03, 0.06, 0.06],
    ];
    for (const [ox, oy, oz, rad] of offsets) {
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(rad, 1), crownMat);
      puff.position.set(ox, oy, oz);
      puff.castShadow = true;
      g.add(puff);
    }
  }

  return g;
}

/**
 * Colorful parrot wiffle/lattice toss ball with inner brass rattle.
 */
export function createTossBall() {
  const group = new THREE.Group();
  group.name = 'TossBall';

  const mat = new THREE.MeshStandardMaterial({ color: 0x2ec4b6, roughness: 0.35, metalness: 0.05 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xff6b6b, roughness: 0.35 });

  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.024, 10, 24), i === 0 ? accentMat : mat);
    if (i === 1) ring.rotation.x = Math.PI * 0.5;
    if (i === 2) ring.rotation.y = Math.PI * 0.5;
    ring.castShadow = true;
    group.add(ring);
  }
  const innerBell = new THREE.Mesh(
    new THREE.SphereGeometry(0.06, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xffd166, metalness: 0.78, roughness: 0.24 })
  );
  group.add(innerBell);

  return group;
}

/**
 * Woven shredding chew ring toy with colorful paper shred strips.
 */
export function createChewRing() {
  const group = new THREE.Group();
  group.name = 'ChewRing';

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.15, 0.042, 12, 24),
    new THREE.MeshStandardMaterial({ color: 0xdfb97a, roughness: 0.92 })
  );
  ring.castShadow = true;
  group.add(ring);

  const stripCols = [0xff6b6b, 0x4ecdc4, 0xffe66d, 0x9b5de5];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(0.032, 0.14, 0.014),
      new THREE.MeshStandardMaterial({ color: stripCols[i % stripCols.length], roughness: 0.85 })
    );
    strip.position.set(Math.cos(a) * 0.17, Math.sin(a) * 0.17, 0);
    strip.rotation.z = a + Math.PI * 0.5;
    group.add(strip);
  }

  return group;
}

/**
 * 3D particle system for warm scritch hearts, realistic white cockatoo powder-down dust,
 * treat crumbs, water droplets, toy confetti, and dance music sparkles!
 */
export function createParticleSystem(scene) {
  const particles = [];

  const heartShape = new THREE.Shape();
  heartShape.moveTo(0, 0.025);
  heartShape.bezierCurveTo(0, 0.055, -0.055, 0.055, -0.055, 0.015);
  heartShape.bezierCurveTo(-0.055, -0.02, 0, -0.048, 0, -0.07);
  heartShape.bezierCurveTo(0, -0.048, 0.055, -0.02, 0.055, 0.015);
  heartShape.bezierCurveTo(0.055, 0.055, 0, 0.055, 0, 0.025);

  const heartGeom = new THREE.ShapeGeometry(heartShape);
  const crumbGeom = new THREE.DodecahedronGeometry(0.024, 0);
  const dustGeom = new THREE.SphereGeometry(0.014, 6, 6);
  const dropGeom = new THREE.SphereGeometry(0.018, 8, 6);
  const confettiGeom = new THREE.PlaneGeometry(0.055, 0.028);

  function spawnHeart(worldPos) {
    const mat = new THREE.MeshBasicMaterial({
      color: Math.random() > 0.35 ? 0xff758f : 0xffd166,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
    });
    const mesh = new THREE.Mesh(heartGeom, mat);
    mesh.position.copy(worldPos);
    mesh.position.x += (Math.random() - 0.5) * 0.25;
    mesh.position.y += (Math.random() - 0.5) * 0.15;
    mesh.position.z += 0.12;
    mesh.scale.setScalar(0.85 + Math.random() * 0.65);
    scene.add(mesh);

    particles.push({
      mesh,
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.45, 0.72 + Math.random() * 0.42, (Math.random() - 0.5) * 0.25),
      gravity: -0.1,
      spin: new THREE.Vector3(0, (Math.random() - 0.5) * 2.5, (Math.random() - 0.5) * 1.5),
      life: 1.15,
      maxLife: 1.15,
    });
  }

  /**
   * Authentic cockatoo powder-down feather dust drifting gently in sunbeams!
   */
  function spawnPowderDown(worldPos, count = 10) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfffef8,
        transparent: true,
        opacity: 0.72,
      });
      const mesh = new THREE.Mesh(dustGeom, mat);
      mesh.position.copy(worldPos);
      mesh.position.x += (Math.random() - 0.5) * 0.55;
      mesh.position.y += (Math.random() - 0.5) * 0.45;
      mesh.position.z += (Math.random() - 0.5) * 0.45;
      mesh.scale.setScalar(0.55 + Math.random() * 0.95);
      scene.add(mesh);

      particles.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 0.55,
          0.18 + Math.random() * 0.35,
          (Math.random() - 0.5) * 0.45
        ),
        gravity: 0.28,
        spin: new THREE.Vector3(0, 0, 0),
        life: 1.85 + Math.random() * 0.6,
        maxLife: 2.2,
      });
    }
  }

  function spawnWaterDrops(worldPos, count = 7) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshPhysicalMaterial({
        color: 0xbce8ff,
        roughness: 0.1,
        transparent: true,
        opacity: 0.85,
      });
      const mesh = new THREE.Mesh(dropGeom, mat);
      mesh.position.copy(worldPos);
      mesh.scale.setScalar(0.65 + Math.random() * 0.7);
      scene.add(mesh);

      particles.push({
        mesh,
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.85, 0.55 + Math.random() * 0.55, (Math.random() - 0.5) * 0.75),
        gravity: 4.8,
        spin: new THREE.Vector3(0, 0, 0),
        life: 0.75,
        maxLife: 0.75,
      });
    }
  }

  function spawnCrumbs(worldPos, color = 0xe8d09a, count = 6) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.75, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(crumbGeom, mat);
      mesh.position.copy(worldPos);
      mesh.scale.setScalar(0.6 + Math.random() * 0.8);
      scene.add(mesh);

      particles.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 1.3,
          0.35 + Math.random() * 0.65,
          0.25 + Math.random() * 0.85
        ),
        gravity: 4.5,
        spin: new THREE.Vector3(Math.random() * 8, Math.random() * 8, Math.random() * 8),
        life: 0.95,
        maxLife: 0.95,
      });
    }
  }

  function spawnConfetti(worldPos, count = 10) {
    const palette = [0xff6b6b, 0x4ecdc4, 0xffe66d, 0x9b5de5, 0xff9f1c];
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: palette[i % palette.length],
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(confettiGeom, mat);
      mesh.position.copy(worldPos);
      scene.add(mesh);

      particles.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 2.2,
          0.9 + Math.random() * 1.1,
          (Math.random() - 0.5) * 1.6
        ),
        gravity: 2.6,
        spin: new THREE.Vector3(Math.random() * 10, Math.random() * 10, Math.random() * 10),
        life: 1.4,
        maxLife: 1.4,
      });
    }
  }

  function update(dt) {
    const cdt = Math.min(dt, 0.05);
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= cdt;
      if (p.life <= 0) {
        scene.remove(p.mesh);
        p.mesh.material.dispose();
        particles.splice(i, 1);
        continue;
      }
      p.vel.y -= p.gravity * cdt;
      p.mesh.position.addScaledVector(p.vel, cdt);
      p.mesh.rotation.x += p.spin.x * cdt;
      p.mesh.rotation.y += p.spin.y * cdt;
      p.mesh.rotation.z += p.spin.z * cdt;
      p.mesh.material.opacity = Math.min(1, (p.life / p.maxLife) * 1.3);
    }
  }

  return { spawnHeart, spawnPowderDown, spawnWaterDrops, spawnCrumbs, spawnConfetti, update };
}
