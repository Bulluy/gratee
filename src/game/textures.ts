import * as THREE from 'three';

function createCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function finalizeDataTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

export interface ProceduralTextures {
  stoneMap: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  cobbleMap: THREE.CanvasTexture;
  cobbleBump: THREE.CanvasTexture;
  woodMap: THREE.CanvasTexture;
  grassMap: THREE.CanvasTexture;
  bannerMap: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  // 1. Castle ashlar stone wall albedo + bump
  const [stoneC, sCtx] = createCanvas(256);
  const [stoneB, sbCtx] = createCanvas(256);
  sCtx.fillStyle = '#5c5855';
  sCtx.fillRect(0, 0, 256, 256);
  sbCtx.fillStyle = '#202020';
  sbCtx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const rowH = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * 32;
    const cols = 4;
    const colW = 256 / cols;
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset;
      const y = r * rowH;
      const shade = 110 + ((r * 17 + c * 31 + 100) % 28);
      const warm = ((r * 7 + c * 13) % 10) - 5;
      sCtx.fillStyle = `rgb(${shade + warm + 6}, ${shade + warm + 2}, ${shade - 4})`;
      sCtx.fillRect(x + 2, y + 2, colW - 4, rowH - 4);
      // Subtle top highlight & bottom shade
      sCtx.fillStyle = 'rgba(255,245,230,0.08)';
      sCtx.fillRect(x + 2, y + 2, colW - 4, 4);
      sCtx.fillStyle = 'rgba(0,0,0,0.16)';
      sCtx.fillRect(x + 2, y + rowH - 6, colW - 4, 4);
      // Mortar bump
      const bVal = 175 + ((r * 19 + c * 23) % 45);
      sbCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      sbCtx.fillRect(x + 2, y + 2, colW - 4, rowH - 4);
    }
  }
  const stoneMap = finalizeColorTexture(stoneC, 2, 2, maxAnisotropy);
  const stoneBump = finalizeDataTexture(stoneB, 2, 2);

  // 2. Cobblestone road albedo + bump
  const [cobC, cCtx] = createCanvas(256);
  const [cobB, cbCtx] = createCanvas(256);
  cCtx.fillStyle = '#3b3732';
  cCtx.fillRect(0, 0, 256, 256);
  cbCtx.fillStyle = '#252525';
  cbCtx.fillRect(0, 0, 256, 256);

  for (let r = 0; r < 10; r++) {
    const y = r * 25.6;
    const off = (r % 2) * 18;
    for (let c = -1; c < 8; c++) {
      const x = c * 36 + off;
      const g = 92 + ((r * 11 + c * 17) % 34);
      cCtx.fillStyle = `rgb(${g + 8}, ${g + 4}, ${g - 4})`;
      cCtx.beginPath();
      cCtx.roundRect(x + 2, y + 2, 32, 21, 5);
      cCtx.fill();

      const bv = 160 + ((r * 13 + c * 7) % 60);
      cbCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      cbCtx.beginPath();
      cbCtx.roundRect(x + 2, y + 2, 32, 21, 5);
      cbCtx.fill();
    }
  }
  const cobbleMap = finalizeColorTexture(cobC, 2, 8, maxAnisotropy);
  const cobbleBump = finalizeDataTexture(cobB, 2, 8);

  // 3. Dark timber wood grain
  const [woodC, wCtx] = createCanvas(256);
  wCtx.fillStyle = '#4e3524';
  wCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 3) {
    const alpha = 0.08 + ((y * 13) % 10) * 0.012;
    wCtx.fillStyle = y % 6 === 0 ? `rgba(25,14,8,${alpha})` : `rgba(120,85,55,${alpha})`;
    wCtx.fillRect(0, y, 256, 2);
  }
  // Plank seams
  wCtx.fillStyle = 'rgba(18,10,5,0.6)';
  for (let p = 0; p < 256; p += 42) {
    wCtx.fillRect(p, 0, 3, 256);
  }
  const woodMap = finalizeColorTexture(woodC, 1, 1, maxAnisotropy);

  // 4. Stylized medieval grass/moss
  const [grassC, gCtx] = createCanvas(256);
  gCtx.fillStyle = '#3d5233';
  gCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    const r = 6 + (i % 10);
    gCtx.fillStyle =
      i % 3 === 0 ? 'rgba(84,112,62,0.32)' : i % 3 === 1 ? 'rgba(46,64,36,0.36)' : 'rgba(105,116,66,0.18)';
    gCtx.beginPath();
    gCtx.arc(x, y, r, 0, Math.PI * 2);
    gCtx.fill();
  }
  const grassMap = finalizeColorTexture(grassC, 12, 12, maxAnisotropy);

  // 5. Royal Heraldic Crimson & Gold Banner
  const [banC, bCtx] = createCanvas(256);
  bCtx.fillStyle = '#7f1d1d';
  bCtx.fillRect(0, 0, 256, 256);
  // Gold border
  bCtx.strokeStyle = '#e5a93c';
  bCtx.lineWidth = 14;
  bCtx.strokeRect(12, 12, 232, 232);
  // Center crest shield & crown
  bCtx.fillStyle = '#e5a93c';
  bCtx.beginPath();
  bCtx.moveTo(128, 60);
  bCtx.lineTo(182, 85);
  bCtx.lineTo(170, 155);
  bCtx.lineTo(128, 198);
  bCtx.lineTo(86, 155);
  bCtx.lineTo(74, 85);
  bCtx.closePath();
  bCtx.fill();
  bCtx.fillStyle = '#7f1d1d';
  bCtx.beginPath();
  bCtx.moveTo(128, 76);
  bCtx.lineTo(166, 94);
  bCtx.lineTo(157, 148);
  bCtx.lineTo(128, 180);
  bCtx.lineTo(99, 148);
  bCtx.lineTo(90, 94);
  bCtx.closePath();
  bCtx.fill();
  // Mini crown
  bCtx.fillStyle = '#f3ca6c';
  bCtx.beginPath();
  bCtx.moveTo(100, 140);
  bCtx.lineTo(100, 108);
  bCtx.lineTo(116, 122);
  bCtx.lineTo(128, 100);
  bCtx.lineTo(140, 122);
  bCtx.lineTo(156, 108);
  bCtx.lineTo(156, 140);
  bCtx.closePath();
  bCtx.fill();
  const bannerMap = new THREE.CanvasTexture(banC);
  bannerMap.colorSpace = THREE.SRGBColorSpace;
  bannerMap.anisotropy = maxAnisotropy;

  // 6. Soft radial contact shadow decal
  const [shC, shCtx] = createCanvas(128);
  const grad = shCtx.createRadialGradient(64, 64, 8, 64, 64, 58);
  grad.addColorStop(0, 'rgba(0,0,0,0.62)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shC);

  return {
    stoneMap,
    stoneBump,
    cobbleMap,
    cobbleBump,
    woodMap,
    grassMap,
    bannerMap,
    contactShadow,
    dispose: () => {
      stoneMap.dispose();
      stoneBump.dispose();
      cobbleMap.dispose();
      cobbleBump.dispose();
      woodMap.dispose();
      grassMap.dispose();
      bannerMap.dispose();
      contactShadow.dispose();
    },
  };
}
