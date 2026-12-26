import * as THREE from 'three';

export interface TextureLibrary {
  asphalt: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  sand: THREE.CanvasTexture;
  grass: THREE.CanvasTexture;
  woodDeck: THREE.CanvasTexture;
  stucco: THREE.CanvasTexture;
  terracotta: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  skyscrapers: Array<{ map: THREE.CanvasTexture; emissive: THREE.CanvasTexture }>;
  artDeco: Array<{ map: THREE.CanvasTexture; emissive: THREE.CanvasTexture }>;
  crosswalk: THREE.CanvasTexture;
  garageBay: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTex(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function createAsphalt(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#2c3037';
  ctx.fillRect(0, 0, 512, 512);
  const rand = seededRand(101);
  // Subtle aggregate speckle
  for (let i = 0; i < 14000; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const v = 34 + Math.floor(rand() * 28);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 2, 2);
  }
  // Subtle tire wear bands
  ctx.fillStyle = 'rgba(20, 22, 26, 0.25)';
  ctx.fillRect(88, 0, 62, 512);
  ctx.fillRect(362, 0, 62, 512);
  // Subtle edge cracks
  ctx.strokeStyle = 'rgba(18, 20, 24, 0.35)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    let x = rand() * 512;
    let y = rand() * 512;
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (rand() - 0.5) * 40;
      y += (rand() - 0.5) * 40;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  return finalizeTex(c, true, anisotropy, 1, 1);
}

function createSidewalk(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#c8c2b8';
  ctx.fillRect(0, 0, 512, 512);
  const rand = seededRand(202);
  for (let i = 0; i < 6000; i++) {
    const v = 180 + Math.floor(rand() * 35);
    ctx.fillStyle = `rgba(${v},${v - 4},${v - 10},0.35)`;
    ctx.fillRect(rand() * 512, rand() * 512, 2, 2);
  }
  ctx.strokeStyle = '#9a948a';
  ctx.lineWidth = 3;
  for (let g = 0; g <= 512; g += 128) {
    ctx.beginPath();
    ctx.moveTo(g, 0);
    ctx.lineTo(g, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, g);
    ctx.lineTo(512, g);
    ctx.stroke();
  }
  return finalizeTex(c, true, anisotropy, 1, 1);
}

function createSand(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#e7d2ab';
  ctx.fillRect(0, 0, 512, 512);
  const rand = seededRand(303);
  for (let y = 0; y < 512; y += 8) {
    ctx.fillStyle = 'rgba(210, 182, 134, 0.25)';
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= 512; x += 32) {
      ctx.lineTo(x, y + Math.sin(x * 0.04 + y * 0.1) * 3);
    }
    ctx.lineTo(512, y + 4);
    ctx.lineTo(0, y + 4);
    ctx.closePath();
    ctx.fill();
  }
  for (let i = 0; i < 9000; i++) {
    const shade = rand() > 0.5 ? 'rgba(255,248,225,0.4)' : 'rgba(176,146,102,0.35)';
    ctx.fillStyle = shade;
    ctx.fillRect(rand() * 512, rand() * 512, 2, 2);
  }
  return finalizeTex(c, true, anisotropy, 6, 18);
}

function createGrass(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#4e7743';
  ctx.fillRect(0, 0, 512, 512);
  const rand = seededRand(404);
  for (let i = 0; i < 12000; i++) {
    const r = 64 + Math.floor(rand() * 34);
    const g = 104 + Math.floor(rand() * 44);
    const b = 52 + Math.floor(rand() * 26);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(rand() * 512, rand() * 512, 3, 5);
  }
  return finalizeTex(c, true, anisotropy, 24, 24);
}

function createWoodDeck(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#8b684c';
  ctx.fillRect(0, 0, 512, 512);
  const rand = seededRand(505);
  const plankH = 32;
  for (let y = 0; y < 512; y += plankH) {
    const tone = Math.floor((rand() - 0.5) * 28);
    ctx.fillStyle = `rgb(${135 + tone},${100 + tone},${72 + Math.floor(tone * 0.7)})`;
    ctx.fillRect(0, y, 512, plankH - 2);
    ctx.fillStyle = 'rgba(60, 40, 24, 0.25)';
    for (let g = 0; g < 6; g++) {
      ctx.fillRect(0, y + rand() * (plankH - 3), 512, 1);
    }
    ctx.fillStyle = '#3d2a1c';
    ctx.fillRect(0, y + plankH - 2, 512, 2);
  }
  return finalizeTex(c, true, anisotropy, 3, 1);
}

function createStucco(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#e7ddd0';
  ctx.fillRect(0, 0, 256, 256);
  const rand = seededRand(606);
  for (let i = 0; i < 4000; i++) {
    const v = 215 + Math.floor(rand() * 34);
    ctx.fillStyle = `rgba(${v},${v - 8},${v - 18},0.45)`;
    ctx.fillRect(rand() * 256, rand() * 256, 2, 2);
  }
  return finalizeTex(c, true, anisotropy, 2, 2);
}

function createTerracotta(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#b45a3c';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    for (let x = 0; x < 256; x += 32) {
      const grad = ctx.createLinearGradient(x, y, x + 32, y);
      grad.addColorStop(0, '#8d3f28');
      grad.addColorStop(0.5, '#c96b49');
      grad.addColorStop(1, '#7c3520');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, 30, 30);
    }
  }
  return finalizeTex(c, true, anisotropy, 2, 2);
}

function createCrosswalk(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);
  ctx.fillStyle = 'rgba(241, 245, 249, 0.86)';
  for (let i = 16; i < 248; i += 38) {
    ctx.fillRect(i, 20, 20, 216);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function createGarageBay(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = '#181c24';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  for (let y = 16; y < 128; y += 18) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  // Warning chevron strip at bottom
  ctx.fillStyle = '#f59e0b';
  for (let x = -32; x < 288; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 110);
    ctx.lineTo(x + 16, 110);
    ctx.lineTo(x + 6, 128);
    ctx.lineTo(x - 10, 128);
    ctx.closePath();
    ctx.fill();
  }
  return finalizeTex(c, true, anisotropy, 1, 1);
}

function createContactShadow(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 60);
  grad.addColorStop(0, 'rgba(8, 10, 14, 0.65)');
  grad.addColorStop(0.55, 'rgba(8, 10, 14, 0.34)');
  grad.addColorStop(1, 'rgba(8, 10, 14, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSkyscraperFacade(
  anisotropy: number,
  seed: number,
  frameColor: string,
  glassDark: string,
  glassHighlight: string,
): { map: THREE.CanvasTexture; emissive: THREE.CanvasTexture } {
  const [c, ctx] = makeCanvas(512, 512);
  const [ec, ectx] = makeCanvas(512, 512);
  const rand = seededRand(seed);

  ctx.fillStyle = frameColor;
  ctx.fillRect(0, 0, 512, 512);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 512, 512);

  const cols = 8;
  const rows = 16;
  const cw = 512 / cols;
  const ch = 512 / rows;

  for (let r = 0; r < rows; r++) {
    // Structural spandrel band
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, r * ch, 512, 5);
    for (let col = 0; col < cols; col++) {
      const wx = col * cw + 5;
      const wy = r * ch + 6;
      const ww = cw - 10;
      const wh = ch - 10;
      const g = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      g.addColorStop(0, glassHighlight);
      g.addColorStop(1, glassDark);
      ctx.fillStyle = g;
      ctx.fillRect(wx, wy, ww, wh);

      // Night interior light glow
      const litChance = rand();
      if (litChance > 0.42) {
        const warm = rand() > 0.35;
        const lum = 0.45 + rand() * 0.55;
        const colStr = warm
          ? `rgba(255, ${198 + Math.floor(rand() * 35)}, ${128 + Math.floor(rand() * 45)}, ${lum})`
          : `rgba(170, ${215 + Math.floor(rand() * 30)}, 255, ${lum * 0.8})`;
        ectx.fillStyle = colStr;
        ectx.fillRect(wx + 1, wy + 1, ww - 2, wh - 2);
      }
    }
  }

  return {
    map: finalizeTex(c, true, anisotropy, 1, 1),
    emissive: finalizeTex(ec, true, anisotropy, 1, 1),
  };
}

function createArtDecoFacade(
  anisotropy: number,
  seed: number,
  wallHex: string,
  trimHex: string,
  glowHex: string,
): { map: THREE.CanvasTexture; emissive: THREE.CanvasTexture } {
  const [c, ctx] = makeCanvas(512, 512);
  const [ec, ectx] = makeCanvas(512, 512);
  const rand = seededRand(seed);

  ctx.fillStyle = wallHex;
  ctx.fillRect(0, 0, 512, 512);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 512, 512);

  // Subtle stucco grain
  for (let i = 0; i < 4000; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(rand() * 512, rand() * 512, 2, 2);
  }

  // Horizontal Art Deco racing stripes / eyebrow trim
  ctx.fillStyle = trimHex;
  for (let y = 18; y < 480; y += 92) {
    ctx.fillRect(0, y, 512, 8);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(0, y + 8, 512, 4);
    ctx.fillStyle = trimHex;
  }

  // Neon pinstripe near top cornice
  ectx.fillStyle = glowHex;
  ectx.fillRect(0, 10, 512, 6);

  // Vertical recessed windows
  const cols = 6;
  const cw = 512 / cols;
  for (let r = 0; r < 4; r++) {
    const wy = 42 + r * 92;
    for (let col = 0; col < cols; col++) {
      const wx = col * cw + 18;
      const ww = cw - 36;
      const wh = 54;
      ctx.fillStyle = '#253244';
      ctx.fillRect(wx, wy, ww, wh);
      ctx.strokeStyle = trimHex;
      ctx.lineWidth = 3;
      ctx.strokeRect(wx, wy, ww, wh);

      if (rand() > 0.36) {
        ectx.fillStyle =
          rand() > 0.25 ? 'rgba(255, 208, 140, 0.85)' : 'rgba(255, 160, 190, 0.65)';
        ectx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
      }
    }
  }

  // Ground-floor glowing storefront bay
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(24, 418, 464, 94);
  ectx.fillStyle = 'rgba(255, 214, 150, 0.72)';
  ectx.fillRect(36, 434, 180, 62);
  ectx.fillRect(296, 434, 180, 62);

  return {
    map: finalizeTex(c, true, anisotropy, 1, 1),
    emissive: finalizeTex(ec, true, anisotropy, 1, 1),
  };
}

export function createTextureLibrary(renderer: THREE.WebGLRenderer): TextureLibrary {
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const asphalt = createAsphalt(anisotropy);
  const sidewalk = createSidewalk(anisotropy);
  const sand = createSand(anisotropy);
  const grass = createGrass(anisotropy);
  const woodDeck = createWoodDeck(anisotropy);
  const stucco = createStucco(anisotropy);
  const terracotta = createTerracotta(anisotropy);
  const contactShadow = createContactShadow();
  const crosswalk = createCrosswalk(anisotropy);
  const garageBay = createGarageBay(anisotropy);

  const skyscrapers = [
    createSkyscraperFacade(anisotropy, 11, '#334155', '#172a3a', '#6495b5'),
    createSkyscraperFacade(anisotropy, 22, '#475569', '#1e293b', '#7da2b8'),
    createSkyscraperFacade(anisotropy, 33, '#2d3748', '#152233', '#52829e'),
    createSkyscraperFacade(anisotropy, 44, '#d1cdc2', '#263847', '#80a8ba'),
  ];

  const artDeco = [
    createArtDecoFacade(anisotropy, 51, '#f3d1c6', '#fff5eb', '#ff7aa2'), // coral flamingo
    createArtDecoFacade(anisotropy, 62, '#c8e5dd', '#f4fffc', '#5ce1e6'), // ocean mint
    createArtDecoFacade(anisotropy, 73, '#f2e6cf', '#fff9ec', '#fbbf24'), // cream gold
    createArtDecoFacade(anisotropy, 84, '#d4d0e6', '#f5f3ff', '#f472b6'), // sunset lavender
    createArtDecoFacade(anisotropy, 95, '#e8c4aa', '#fff1e6', '#fb923c'), // peach sand
  ];

  return {
    asphalt,
    sidewalk,
    sand,
    grass,
    woodDeck,
    stucco,
    terracotta,
    contactShadow,
    skyscrapers,
    artDeco,
    crosswalk,
    garageBay,
    dispose: () => {
      asphalt.dispose();
      sidewalk.dispose();
      sand.dispose();
      grass.dispose();
      woodDeck.dispose();
      stucco.dispose();
      terracotta.dispose();
      contactShadow.dispose();
      crosswalk.dispose();
      garageBay.dispose();
      skyscrapers.forEach((s) => {
        s.map.dispose();
        s.emissive.dispose();
      });
      artDeco.forEach((a) => {
        a.map.dispose();
        a.emissive.dispose();
      });
    },
  };
}
