import * as THREE from 'three';

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return [canvas, canvas.getContext('2d')!];
}

function createGrassTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);
  ctx.fillStyle = '#d9ead3'; // neutral light tint so vertex colors shine accurately
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 1.5 + Math.random() * 4.5;
    const v = 205 + Math.floor(Math.random() * 45);
    ctx.fillStyle = `rgba(${v - 10}, ${v + 4}, ${v - 16}, 0.22)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 2200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(130, 160, 115, 0.22)' : 'rgba(245, 255, 235, 0.2)';
    ctx.fillRect(x, y, 1, 3);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAsphaltTexture(): THREE.CanvasTexture {
  const size = 128;
  const [canvas, ctx] = makeCanvas(size);
  ctx.fillStyle = '#2d3542';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 3600; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 32 + Math.floor(Math.random() * 38);
    ctx.fillStyle = `rgba(${v}, ${v + 4}, ${v + 12}, 0.45)`;
    ctx.fillRect(x, y, 1.5, 1.5);
  }
  // Subtle wheel wear tracks
  ctx.fillStyle = 'rgba(20, 24, 32, 0.22)';
  ctx.fillRect(size * 0.2, 0, size * 0.16, size);
  ctx.fillRect(size * 0.64, 0, size * 0.16, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGlassTexture(base: string, tint1: string, tint2: string, cols = 8, rows = 14): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  const cw = size / cols;
  const rh = size / rows;
  for (let r = 0; r < rows; r++) {
    // Architectural spandrel band
    ctx.fillStyle = 'rgba(15, 23, 42, 0.52)';
    ctx.fillRect(0, r * rh, size, 3);
    for (let c = 0; c < cols; c++) {
      const seed = Math.abs(Math.sin(r * 19.3 + c * 47.1) * 43758.5) % 1;
      ctx.fillStyle = seed > 0.68 ? tint1 : seed > 0.3 ? tint2 : base;
      ctx.fillRect(c * cw + 2.5, r * rh + 3.5, cw - 5, rh - 5);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGlassEmissiveTexture(warmth: 'warm' | 'cool', cols = 8, rows = 14): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);
  const cw = size / cols;
  const rh = size / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const seed = Math.abs(Math.sin(r * 12.9898 + c * 78.233) * 43758.5453) % 1;
      if (seed > 0.44) {
        if (warmth === 'warm') {
          ctx.fillStyle = seed > 0.78 ? '#fef08a' : seed > 0.6 ? '#fde68a' : '#fed7aa';
        } else {
          ctx.fillStyle = seed > 0.8 ? '#fef08a' : seed > 0.6 ? '#bae6fd' : '#e0f2fe';
        }
        ctx.fillRect(c * cw + 2.5, r * rh + 3.5, cw - 5, rh - 5);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createConcreteTexture(): THREE.CanvasTexture {
  const size = 128;
  const [canvas, ctx] = makeCanvas(size);
  ctx.fillStyle = '#c4cbd2';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 1400; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const shade = 175 + Math.floor(Math.random() * 40);
    ctx.fillStyle = `rgba(${shade}, ${shade + 2}, ${shade + 4}, 0.35)`;
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.strokeStyle = 'rgba(100, 112, 124, 0.28)';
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
  return tex;
}

function createBrickTexture(): THREE.CanvasTexture {
  const size = 128;
  const [canvas, ctx] = makeCanvas(size);
  ctx.fillStyle = '#9ca3af';
  ctx.fillRect(0, 0, size, size);
  const bh = 12;
  const bw = 24;
  for (let row = 0; row < size / bh + 1; row++) {
    const offset = (row % 2) * (bw / 2);
    for (let col = -1; col < size / bw + 1; col++) {
      const shade = Math.floor(Math.random() * 28);
      ctx.fillStyle = `rgb(${168 + shade}, ${96 + Math.floor(shade * 0.6)}, ${76 + Math.floor(shade * 0.5)})`;
      ctx.fillRect(col * bw + offset + 1, row * bh + 1, bw - 2, bh - 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWaterBumpTexture(): THREE.CanvasTexture {
  const size = 128;
  const [canvas, ctx] = makeCanvas(size);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const w = 10 + Math.random() * 22;
    const b = 100 + Math.floor(Math.random() * 70);
    ctx.fillStyle = `rgba(${b},${b},${b},0.3)`;
    ctx.fillRect(x, y, w, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(28, 28);
  return tex;
}

export interface SharedTextures {
  grass: THREE.CanvasTexture;
  asphalt: THREE.CanvasTexture;
  concrete: THREE.CanvasTexture;
  brick: THREE.CanvasTexture;
  waterBump: THREE.CanvasTexture;
  glassOffice: THREE.CanvasTexture;
  glassDark: THREE.CanvasTexture;
  glassRes: THREE.CanvasTexture;
  glassEmissiveCool: THREE.CanvasTexture;
  glassEmissiveWarm: THREE.CanvasTexture;
}

let cachedTextures: SharedTextures | null = null;

export function getSharedTextures(): SharedTextures {
  if (!cachedTextures) {
    cachedTextures = {
      grass: createGrassTexture(),
      asphalt: createAsphaltTexture(),
      concrete: createConcreteTexture(),
      brick: createBrickTexture(),
      waterBump: createWaterBumpTexture(),
      glassOffice: createGlassTexture('#183654', '#7dd3fc', '#38bdf8', 8, 14),
      glassDark: createGlassTexture('#0e1726', '#60a5fa', '#2563eb', 10, 18),
      glassRes: createGlassTexture('#334155', '#e2e8f0', '#94a3b8', 6, 12),
      glassEmissiveCool: createGlassEmissiveTexture('cool', 8, 14),
      glassEmissiveWarm: createGlassEmissiveTexture('warm', 6, 12),
    };
  }
  return cachedTextures;
}

export function computeNightFactor(timeOfDay: number): number {
  const t = ((timeOfDay % 24) + 24) % 24;
  if (t >= 8 && t <= 16.5) return 0;
  if (t >= 20.5 || t <= 4.5) return 1;
  if (t > 16.5 && t < 20.5) return (t - 16.5) / 4;
  return 1 - (t - 4.5) / 3.5;
}
