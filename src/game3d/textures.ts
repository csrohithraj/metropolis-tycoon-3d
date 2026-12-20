import * as THREE from 'three';

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function createGrassTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);

  ctx.fillStyle = '#5f9e52';
  ctx.fillRect(0, 0, size, size);

  // Subtle meadow mottling
  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 2 + Math.random() * 6;
    const shade = Math.random();
    if (shade < 0.33) ctx.fillStyle = 'rgba(78, 138, 66, 0.25)';
    else if (shade < 0.66) ctx.fillStyle = 'rgba(116, 178, 92, 0.22)';
    else ctx.fillStyle = 'rgba(145, 194, 108, 0.14)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine blade grain
  for (let i = 0; i < 2000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(60, 110, 50, 0.28)' : 'rgba(155, 210, 120, 0.22)';
    ctx.fillRect(x, y, 1, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createAsphaltTexture(): THREE.CanvasTexture {
  const size = 128;
  const [canvas, ctx] = makeCanvas(size);

  ctx.fillStyle = '#333b48';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 2800; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 40 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgba(${v}, ${v + 4}, ${v + 12}, 0.5)`;
    ctx.fillRect(x, y, 1.5, 1.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createGlassFacadeTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);

  ctx.fillStyle = '#1e3a5f';
  ctx.fillRect(0, 0, size, size);

  const cols = 8;
  const rows = 12;
  const padX = 5;
  const padY = 4;
  const cw = size / cols;
  const rh = size / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const lit = Math.random();
      if (lit > 0.72) {
        ctx.fillStyle = '#7dd3fc';
      } else if (lit > 0.4) {
        ctx.fillStyle = '#38bdf8';
      } else {
        ctx.fillStyle = '#0f2744';
      }
      ctx.fillRect(c * cw + padX / 2, r * rh + padY / 2, cw - padX, rh - padY);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createGlassEmissiveTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);

  const cols = 8;
  const rows = 12;
  const padX = 5;
  const padY = 4;
  const cw = size / cols;
  const rh = size / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const seed = Math.sin(r * 12.9898 + c * 78.233) * 43758.5453;
      const frac = seed - Math.floor(seed);
      if (frac > 0.38) {
        ctx.fillStyle = frac > 0.78 ? '#fef08a' : frac > 0.58 ? '#bae6fd' : '#fde68a';
        ctx.fillRect(c * cw + padX / 2, r * rh + padY / 2, cw - padX, rh - padY);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createConcreteTexture(): THREE.CanvasTexture {
  const size = 128;
  const [canvas, ctx] = makeCanvas(size);
  ctx.fillStyle = '#b9c0c7';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const shade = 165 + Math.floor(Math.random() * 40);
    ctx.fillStyle = `rgba(${shade}, ${shade + 2}, ${shade + 4}, 0.35)`;
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.strokeStyle = 'rgba(110, 120, 130, 0.28)';
  ctx.lineWidth = 2;
  ctx.strokeRect(2, 2, size - 4, size - 4);
  ctx.beginPath();
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface SharedTextures {
  grass: THREE.CanvasTexture;
  asphalt: THREE.CanvasTexture;
  concrete: THREE.CanvasTexture;
  glassFacade: THREE.CanvasTexture;
  glassEmissive: THREE.CanvasTexture;
}

let cachedTextures: SharedTextures | null = null;

export function getSharedTextures(): SharedTextures {
  if (!cachedTextures) {
    cachedTextures = {
      grass: createGrassTexture(),
      asphalt: createAsphaltTexture(),
      concrete: createConcreteTexture(),
      glassFacade: createGlassFacadeTexture(),
      glassEmissive: createGlassEmissiveTexture(),
    };
  }
  return cachedTextures;
}

export function computeNightFactor(timeOfDay: number): number {
  // 0 = full bright day (08..16), 1 = full night (21..04.5)
  const t = ((timeOfDay % 24) + 24) % 24;
  if (t >= 8 && t <= 16.5) return 0;
  if (t >= 20.5 || t <= 4.5) return 1;
  if (t > 16.5 && t < 20.5) return (t - 16.5) / 4;
  return 1 - (t - 4.5) / 3.5;
}
