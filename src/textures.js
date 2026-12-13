import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finalizeTexture(canvas, { srgb = true, repeatX = 1, repeatY = 1, wrap = THREE.RepeatWrapping } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates high-resolution (1024x1024) photorealistic overlapping white cockatoo
 * contour feather albedo + bump + roughness maps inspired by Cacatua galerita plumage:
 * clear scalloped feather overlap shadows, fine silky rachis/barb striations, and subtle ivory warmth.
 */
export function createPlumageTextures() {
  const size = 1024;
  const colCanvas = makeCanvas(size, size);
  const bumpCanvas = makeCanvas(size, size);
  const roughCanvas = makeCanvas(size, size);

  const cCtx = colCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');

  // Soft natural warm-white cockatoo base (matching Parrot.png)
  cCtx.fillStyle = '#f2f1ec';
  cCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#7e7e7e';
  bCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#dcdcdc';
  rCtx.fillRect(0, 0, size, size);

  // Layer 1: Soft organic irregular feather clumps (NO mechanical grid!)
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < 240; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const fw = 36 + rand() * 58;
    const fh = 62 + rand() * 88;
    const tilt = (rand() - 0.5) * 0.24;

    // Wrap across tile edges for seamless tiling
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const x = cx + ox;
        const y = cy + oy;
        if (x < -fw * 2 || x > size + fw * 2 || y < -fh * 2 || y > size + fh * 2) continue;

        cCtx.save();
        cCtx.translate(x, y);
        cCtx.rotate(tilt);

        // Very soft natural shadow crease beneath lower feather edge (organic Parrot.png look!)
        const sh = cCtx.createRadialGradient(0, fh * 0.28, fw * 0.12, 0, fh * 0.36, fw * 1.02);
        sh.addColorStop(0.0, 'rgba(150, 148, 145, 0.22)');
        sh.addColorStop(0.6, 'rgba(178, 176, 172, 0.10)');
        sh.addColorStop(1.0, 'rgba(242, 241, 236, 0)');
        cCtx.fillStyle = sh;
        cCtx.beginPath();
        cCtx.ellipse(0, fh * 0.34, fw * 0.98, fh * 0.56, 0, 0, Math.PI * 2);
        cCtx.fill();

        // Soft velvety feather vane
        const fg = cCtx.createLinearGradient(0, -fh * 0.3, 0, fh * 0.6);
        const tone = 240 + Math.floor(rand() * 11);
        fg.addColorStop(0.0, `rgba(${tone - 10}, ${tone - 11}, ${tone - 13}, 0.72)`);
        fg.addColorStop(0.65, `rgba(${tone}, ${tone}, ${tone - 2}, 0.85)`);
        fg.addColorStop(1.0, `rgba(255, 255, 252, 0.90)`);
        cCtx.fillStyle = fg;
        cCtx.beginPath();
        cCtx.ellipse(0, fh * 0.14, fw * 0.88, fh * 0.56, 0, 0, Math.PI * 2);
        cCtx.fill();
        cCtx.restore();

        // Matching soft bump pillow
        bCtx.save();
        bCtx.translate(x, y);
        bCtx.rotate(tilt);
        const bg = bCtx.createRadialGradient(0, fh * 0.08, fw * 0.08, 0, fh * 0.16, fw * 0.9);
        bg.addColorStop(0.0, 'rgba(220, 220, 220, 0.45)');
        bg.addColorStop(0.75, 'rgba(150, 150, 150, 0.25)');
        bg.addColorStop(1.0, 'rgba(72, 72, 72, 0)');
        bCtx.fillStyle = bg;
        bCtx.beginPath();
        bCtx.ellipse(0, fh * 0.14, fw * 0.88, fh * 0.56, 0, 0, Math.PI * 2);
        bCtx.fill();
        bCtx.restore();
      }
    }
  }

  // Layer 2: Thousands of fine silky vertical/diagonally brushed feather barb strands (Parrot2.jfif realism!)
  for (let i = 0; i < 4200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 18 + rand() * 44;
    const dx = (rand() - 0.5) * 8;
    const bright = rand() > 0.46;

    cCtx.strokeStyle = bright ? 'rgba(255, 255, 253, 0.28)' : 'rgba(165, 163, 158, 0.16)';
    cCtx.lineWidth = 0.7 + rand() * 0.8;
    cCtx.beginPath();
    cCtx.moveTo(x, y);
    cCtx.lineTo(x + dx, y + len);
    cCtx.stroke();

    bCtx.strokeStyle = bright ? 'rgba(225, 225, 225, 0.22)' : 'rgba(95, 95, 95, 0.18)';
    bCtx.lineWidth = 0.9;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + dx, y + len);
    bCtx.stroke();
  }

  // Subtle fibrous roughness variation
  for (let i = 0; i < 1200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = 195 + Math.floor(rand() * 50);
    rCtx.fillStyle = `rgba(${v},${v},${v},0.16)`;
    rCtx.fillRect(x, y, 2, 24);
  }

  return {
    map: finalizeTexture(colCanvas, { srgb: true, repeatX: 1.5, repeatY: 1.7 }),
    bumpMap: finalizeTexture(bumpCanvas, { srgb: false, repeatX: 1.5, repeatY: 1.7 }),
    roughnessMap: finalizeTexture(roughCanvas, { srgb: false, repeatX: 1.5, repeatY: 1.7 }),
  };
}

/**
 * Generates dedicated wing plumage texture with distinct covert rows transitioning
 * into long parallel folded secondary & primary flight feathers (matching Parrot.png!).
 */
export function createWingPlumageTextures() {
  const size = 1024;
  const col = makeCanvas(size, size);
  const bump = makeCanvas(size, size);
  const cCtx = col.getContext('2d');
  const bCtx = bump.getContext('2d');

  cCtx.fillStyle = '#eae8e1';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#707070';
  bCtx.fillRect(0, 0, size, size);

  // Upper half (y = 0..460): layered lesser & median wing coverts
  const rows = 8;
  const cols = 10;
  for (let r = 0; r < rows; r++) {
    const yBase = (r / rows) * 480;
    const off = (r % 2) * (size / cols) * 0.5;
    for (let c = -1; c <= cols + 1; c++) {
      const cx = (c / cols) * size + off;
      const fw = (size / cols) * 0.62;
      const fh = 76 + r * 6;

      // Shadow cusp
      cCtx.fillStyle = 'rgba(136, 134, 128, 0.34)';
      cCtx.beginPath();
      cCtx.ellipse(cx, yBase + fh * 0.44, fw * 1.02, fh * 0.56, 0, 0, Math.PI * 2);
      cCtx.fill();

      const g = cCtx.createLinearGradient(cx, yBase - fh * 0.2, cx, yBase + fh * 0.7);
      g.addColorStop(0, '#dedcd5');
      g.addColorStop(0.55, '#f2f0ea');
      g.addColorStop(1, '#fcfbf7');
      cCtx.fillStyle = g;
      cCtx.beginPath();
      cCtx.ellipse(cx, yBase + fh * 0.25, fw * 0.92, fh * 0.56, 0, 0, Math.PI * 2);
      cCtx.fill();

      const bg = bCtx.createRadialGradient(cx, yBase + fh * 0.15, 6, cx, yBase + fh * 0.25, fw);
      bg.addColorStop(0, '#f0f0f0');
      bg.addColorStop(0.75, '#a8a8a8');
      bg.addColorStop(1, '#404040');
      bCtx.fillStyle = bg;
      bCtx.beginPath();
      bCtx.ellipse(cx, yBase + fh * 0.25, fw * 0.92, fh * 0.56, 0, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  // Lower half (y = 430..1024): long, crisp overlapping secondary & primary flight feathers
  const pCount = 11;
  const pW = size / pCount;
  for (let i = 0; i < pCount; i++) {
    const x = i * pW;
    // Shadow along overlapping vane edge
    const g = cCtx.createLinearGradient(x, 0, x + pW, 0);
    g.addColorStop(0.0, '#c8c6bf');
    g.addColorStop(0.14, '#e6e4dd');
    g.addColorStop(0.55, '#f7f6f1');
    g.addColorStop(0.92, '#efede6');
    g.addColorStop(1.0, '#bdbbb4');
    cCtx.fillStyle = g;
    cCtx.fillRect(x, 420, pW, 604);

    // Subtle cream-yellow tinge near inner primary edges (authentic Cacatua galerita!)
    if (i % 3 === 0) {
      cCtx.fillStyle = 'rgba(248, 232, 145, 0.16)';
      cCtx.fillRect(x + pW * 0.1, 680, pW * 0.4, 340);
    }

    // Central shaft ridge
    const sx = x + pW * 0.42;
    cCtx.strokeStyle = 'rgba(255, 255, 252, 0.85)';
    cCtx.lineWidth = 2.4;
    cCtx.beginPath();
    cCtx.moveTo(sx, 420);
    cCtx.lineTo(sx, 1024);
    cCtx.stroke();

    const bg = bCtx.createLinearGradient(x, 0, x + pW, 0);
    bg.addColorStop(0.0, '#3e3e3e');
    bg.addColorStop(0.35, '#e0e0e0');
    bg.addColorStop(0.5, '#ffffff');
    bg.addColorStop(0.85, '#b0b0b0');
    bg.addColorStop(1.0, '#454545');
    bCtx.fillStyle = bg;
    bCtx.fillRect(x, 420, pW, 604);

    // Fine diagonal parallel feather barbs along flight vane
    for (let y = 430; y < 1020; y += 6) {
      cCtx.strokeStyle = 'rgba(165, 163, 156, 0.22)';
      cCtx.lineWidth = 0.9;
      cCtx.beginPath();
      cCtx.moveTo(sx, y);
      cCtx.lineTo(x + 2, y + 14);
      cCtx.moveTo(sx, y);
      cCtx.lineTo(x + pW - 2, y + 18);
      cCtx.stroke();
    }
  }

  return {
    map: finalizeTexture(col, { srgb: true, repeatX: 1, repeatY: 1 }),
    bumpMap: finalizeTexture(bump, { srgb: false, repeatX: 1, repeatY: 1 }),
  };
}

/**
 * Generates an individual sculpted feather texture with wispy tapered alpha edge,
 * central rachis, and parallel barbs. Supports smooth white-base-to-sulphur-yellow
 * transition for the iconic front forehead crest plumes (matching Parrot.png & Parrot2.jfif!).
 */
export function createSingleFeatherTexture({
  baseColor = '#e6b200',
  midColor = '#ffd400',
  tipColor = '#ffea3a',
  shaftColor = '#fff7ad',
  barbShade = 'rgba(175, 128, 0, 0.30)',
  whiteRootStop = 0.0,
  isCrest = true,
} = {}) {
  const w = 160;
  const h = 512;
  const colCanvas = makeCanvas(w, h);
  const alphaCanvas = makeCanvas(w, h);
  const bumpCanvas = makeCanvas(w, h);

  const cCtx = colCanvas.getContext('2d');
  const aCtx = alphaCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');

  aCtx.fillStyle = '#000000';
  aCtx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#505050';
  bCtx.fillRect(0, 0, w, h);

  const cx = w * 0.5;

  const grad = cCtx.createLinearGradient(0, h, 0, 0);
  if (whiteRootStop > 0) {
    grad.addColorStop(0.0, '#f4f2ec');
    grad.addColorStop(whiteRootStop * 0.78, '#f7f5ee');
    grad.addColorStop(whiteRootStop, '#f7df4a');
    grad.addColorStop(Math.min(0.95, whiteRootStop + 0.25), midColor);
    grad.addColorStop(1.0, tipColor);
  } else {
    grad.addColorStop(0.0, baseColor);
    grad.addColorStop(0.45, midColor);
    grad.addColorStop(1.0, tipColor);
  }
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, w, h);

  const steps = 290;
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    const y = h * (1 - t);

    let halfW;
    if (isCrest) {
      // Sleek narrow tapering plume matching Parrot.png & Parrot2.jfif (wispy separated barbs near base)
      halfW = w * 0.43 * Math.pow(Math.sin(t * Math.PI), 0.52) * (1 - 0.38 * Math.pow(t, 1.4));
      if (t < 0.10) halfW *= 0.42 + (t / 0.10) * 0.58;
    } else {
      halfW = w * 0.46 * Math.pow(Math.sin(t * Math.PI), 0.42);
      if (t > 0.85) halfW *= 1 - ((t - 0.85) / 0.15) * 0.45;
    }

    // Wispy natural feather splits (like Parrot2.jfif's feathery yellow plumes!)
    const splitL = (isCrest && Math.sin(i * 0.47) > 0.76) ? 0.68 : (0.91 + Math.sin(i * 1.9) * 0.09);
    const splitR = (isCrest && Math.cos(i * 0.53) > 0.78) ? 0.66 : (0.91 + Math.cos(i * 2.1) * 0.09);

    const leftW = halfW * (isCrest ? 1.0 : 0.88) * splitL;
    const rightW = halfW * (isCrest ? 1.0 : 1.05) * splitR;
    const barbRise = h * 0.028;

    aCtx.strokeStyle = t < 0.05 ? 'rgba(255,255,255,0.82)' : '#ffffff';
    aCtx.lineWidth = isCrest ? 2.4 : 2.8;
    aCtx.beginPath();
    aCtx.moveTo(cx, y);
    aCtx.lineTo(cx - leftW, y - barbRise);
    aCtx.moveTo(cx, y);
    aCtx.lineTo(cx + rightW, y - barbRise);
    aCtx.stroke();

    if (i % 2 === 0) {
      cCtx.strokeStyle = barbShade;
      cCtx.lineWidth = 1.05;
      cCtx.beginPath();
      cCtx.moveTo(cx, y);
      cCtx.lineTo(cx - leftW * 0.96, y - barbRise);
      cCtx.moveTo(cx, y);
      cCtx.lineTo(cx + rightW * 0.96, y - barbRise);
      cCtx.stroke();
    }

    const bv = 135 + ((i % 3) * 30);
    bCtx.strokeStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.lineWidth = 1.4;
    bCtx.beginPath();
    bCtx.moveTo(cx, y);
    bCtx.lineTo(cx - leftW, y - barbRise);
    bCtx.moveTo(cx, y);
    bCtx.lineTo(cx + rightW, y - barbRise);
    bCtx.stroke();
  }

  // Central rachis shaft
  cCtx.strokeStyle = shaftColor;
  cCtx.lineWidth = 3.4;
  cCtx.beginPath();
  cCtx.moveTo(cx, h);
  cCtx.lineTo(cx, h * 0.05);
  cCtx.stroke();

  bCtx.strokeStyle = '#ffffff';
  bCtx.lineWidth = 4.0;
  bCtx.beginPath();
  bCtx.moveTo(cx, h);
  bCtx.lineTo(cx, h * 0.04);
  bCtx.stroke();

  aCtx.strokeStyle = '#ffffff';
  aCtx.lineWidth = 4.4;
  aCtx.beginPath();
  aCtx.moveTo(cx, h);
  aCtx.lineTo(cx, h * 0.04);
  aCtx.stroke();

  return {
    map: finalizeTexture(colCanvas, { srgb: true, wrap: THREE.ClampToEdgeWrapping }),
    alphaMap: finalizeTexture(alphaCanvas, { srgb: false, wrap: THREE.ClampToEdgeWrapping }),
    bumpMap: finalizeTexture(bumpCanvas, { srgb: false, wrap: THREE.ClampToEdgeWrapping }),
  };
}

/**
 * Generates authentic matte charcoal-black cockatoo keratin beak texture with
 * fine longitudinal fibrous scratches and powdery pale grey patina (matching Parrot.png & parrot3.webp!).
 */
export function createBeakTextures() {
  const size = 512;
  const col = makeCanvas(size, size);
  const bump = makeCanvas(size, size);
  const cCtx = col.getContext('2d');
  const bCtx = bump.getContext('2d');

  const g = cCtx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0.0, '#45484f');
  g.addColorStop(0.28, '#2c2f36');
  g.addColorStop(0.70, '#1e2026');
  g.addColorStop(1.0, '#14161a');
  cCtx.fillStyle = g;
  cCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Longitudinal keratin fibers & subtle flaking texture (visible on real cockatoo beaks!)
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = 30 + Math.random() * 140;
    const bright = Math.random() > 0.5;
    cCtx.strokeStyle = bright ? 'rgba(138, 142, 150, 0.16)' : 'rgba(12, 13, 16, 0.26)';
    cCtx.lineWidth = 1 + Math.random() * 1.8;
    cCtx.beginPath();
    cCtx.moveTo(x, y);
    cCtx.lineTo(x + (Math.random() - 0.5) * 6, y + len);
    cCtx.stroke();

    bCtx.strokeStyle = bright ? 'rgba(180,180,180,0.32)' : 'rgba(72,72,72,0.32)';
    bCtx.lineWidth = 1.4;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + (Math.random() - 0.5) * 6, y + len);
    bCtx.stroke();
  }

  // Horizontal growth bands
  for (let y = 0; y < size; y += 6) {
    cCtx.fillStyle = `rgba(18, 20, 24, ${0.08 + Math.random() * 0.08})`;
    cCtx.fillRect(0, y, size, 2);
    bCtx.fillStyle = `rgba(${105 + Math.floor(Math.sin(y * 0.18) * 20)},110,110,0.35)`;
    bCtx.fillRect(0, y, size, 2.5);
  }

  // Authentic powdery white cockatoo keratin dusting near upper beak base
  const dustGrad = cCtx.createLinearGradient(0, 0, 0, size * 0.42);
  dustGrad.addColorStop(0.0, 'rgba(172, 176, 182, 0.36)');
  dustGrad.addColorStop(0.55, 'rgba(140, 144, 150, 0.14)');
  dustGrad.addColorStop(1.0, 'rgba(140, 144, 150, 0)');
  cCtx.fillStyle = dustGrad;
  cCtx.fillRect(0, 0, size, size * 0.42);

  return {
    map: finalizeTexture(col, { srgb: true }),
    bumpMap: finalizeTexture(bump, { srgb: false }),
  };
}

/**
 * Generates pebbly + transversely banded grey-slate parrot foot/toe scale textures
 * matching the chunky textured feet in Parrot.png & Parrot2.jfif.
 */
export function createScalyFootTextures() {
  const size = 512;
  const col = makeCanvas(size, size);
  const bump = makeCanvas(size, size);
  const cCtx = col.getContext('2d');
  const bCtx = bump.getContext('2d');

  cCtx.fillStyle = '#4e545c';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#424242';
  bCtx.fillRect(0, 0, size, size);

  const cellX = 16;
  const cellY = 14;
  for (let row = 0; row < size / cellY + 2; row++) {
    for (let colI = 0; colI < size / cellX + 2; colI++) {
      const x = colI * cellX + (row % 2) * (cellX * 0.5);
      const y = row * cellY;
      const tone = 104 + Math.floor(Math.sin(row * 13 + colI * 7) * 14);

      // Pebbly raised pale-grey scale highlight (cockatoo feet have pale powdery-grey scales over dark creases!)
      const g = cCtx.createRadialGradient(x - 1, y - 1, 1, x, y, cellX * 0.48);
      g.addColorStop(0.0, `rgb(${tone + 26}, ${tone + 28}, ${tone + 32})`);
      g.addColorStop(0.75, `rgb(${tone}, ${tone + 3}, ${tone + 7})`);
      g.addColorStop(1.0, 'rgb(52, 56, 62)');

      cCtx.fillStyle = g;
      cCtx.beginPath();
      cCtx.ellipse(x, y, cellX * 0.46, cellY * 0.40, 0, 0, Math.PI * 2);
      cCtx.fill();

      const bg = bCtx.createRadialGradient(x, y, 1, x, y, cellX * 0.46);
      bg.addColorStop(0.0, '#f2f2f2');
      bg.addColorStop(0.8, '#9e9e9e');
      bg.addColorStop(1.0, '#2a2a2a');
      bCtx.fillStyle = bg;
      bCtx.beginPath();
      bCtx.ellipse(x, y, cellX * 0.44, cellY * 0.38, 0, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  return {
    map: finalizeTexture(col, { srgb: true, repeatX: 2.2, repeatY: 4.0 }),
    bumpMap: finalizeTexture(bump, { srgb: false, repeatX: 2.2, repeatY: 4.0 }),
  };
}

/**
 * Generates natural Australian eucalyptus / manzanita wood bark textures for the perch.
 */
export function createBarkTextures() {
  const size = 512;
  const col = makeCanvas(size, size);
  const bump = makeCanvas(size, size);
  const cCtx = col.getContext('2d');
  const bCtx = bump.getContext('2d');

  cCtx.fillStyle = '#785c44';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#787878';
  bCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 420; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const w = 4 + Math.random() * 14;
    const h = 40 + Math.random() * 150;
    const d = Math.floor(Math.random() * 44) - 22;

    cCtx.fillStyle = `rgba(${114 + d}, ${86 + Math.floor(d * 0.8)}, ${62 + Math.floor(d * 0.6)}, 0.45)`;
    cCtx.fillRect(x, y, w, h);

    const bv = 128 + d * 2;
    bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.5)`;
    bCtx.fillRect(x, y, w, h);
  }

  for (let i = 0; i < 95; i++) {
    const x = Math.random() * size;
    cCtx.strokeStyle = 'rgba(50, 35, 24, 0.42)';
    cCtx.lineWidth = 1 + Math.random() * 2.2;
    cCtx.beginPath();
    cCtx.moveTo(x, 0);
    cCtx.bezierCurveTo(x + 12, size * 0.33, x - 10, size * 0.66, x + 4, size);
    cCtx.stroke();

    bCtx.strokeStyle = 'rgba(26, 26, 26, 0.55)';
    bCtx.lineWidth = 2;
    bCtx.beginPath();
    bCtx.moveTo(x, 0);
    bCtx.bezierCurveTo(x + 12, size * 0.33, x - 10, size * 0.66, x + 4, size);
    bCtx.stroke();
  }

  return {
    map: finalizeTexture(col, { srgb: true, repeatX: 2, repeatY: 2 }),
    bumpMap: finalizeTexture(bump, { srgb: false, repeatX: 2, repeatY: 2 }),
  };
}

/**
 * Generates warm honey-oak wood grain for the playstand base and tabletop.
 */
export function createWoodBaseTexture() {
  const size = 512;
  const col = makeCanvas(size, size);
  const cCtx = col.getContext('2d');

  cCtx.fillStyle = '#b98b5b';
  cCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 2) {
    const wave = Math.sin(y * 0.06) * 14 + Math.sin(y * 0.19) * 5;
    const r = Math.min(255, Math.max(0, 178 + Math.floor(wave)));
    const g = Math.min(255, Math.max(0, 134 + Math.floor(wave * 0.8)));
    const b = Math.min(255, Math.max(0, 88 + Math.floor(wave * 0.55)));
    cCtx.fillStyle = `rgb(${r},${g},${b})`;
    cCtx.fillRect(0, y, size, 2.5);
  }

  return finalizeTexture(col, { srgb: true, repeatX: 2, repeatY: 2 });
}
