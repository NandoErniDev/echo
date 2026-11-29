import * as THREE from "three";
import type { Palette } from "./layout";

/* Procedural textures. Everything ECHO renders is generated at load time —
 * no external image assets, no downloads. */

const textureCache = new Map<string, THREE.Texture>();

function rng(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s * 1664525 + 1013904223) | 0;
    return ((s >>> 0) % 100000) / 100000;
  };
}

function canvas2d(w: number, h: number) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  return { canvas, ctx };
}

function toTexture(canvas: HTMLCanvasElement, srgb = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** A panelled hull wall: seams, bolts, grime, a few scuffs. */
export function wallTexture(p: Palette, seed = 1): THREE.Texture {
  const key = `wall-${p.wall}-${seed}`;
  const cached = textureCache.get(key);
  if (cached) return cached;
  const { canvas, ctx } = canvas2d(512, 512);
  const rand = rng(seed * 7717);
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, p.wall);
  grad.addColorStop(1, p.wallDark);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Brushed streaks.
  ctx.globalAlpha = 0.05;
  for (let i = 0; i < 260; i++) {
    ctx.strokeStyle = Math.random() > 0.5 ? "#ffffff" : "#000000";
    const x = rand() * 512;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + (rand() - 0.5) * 12, 512);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Panel seams.
  const rows = 4;
  const cols = 2;
  ctx.strokeStyle = "rgba(0,0,0,0.55)";
  ctx.lineWidth = 3;
  for (let r = 0; r <= rows; r++) {
    const y = (r / rows) * 512;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  for (let c = 1; c < cols; c++) {
    const x = (c / cols) * 512;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(255,255,255,0.07)";
  ctx.lineWidth = 1;
  for (let r = 0; r <= rows; r++) {
    ctx.beginPath();
    ctx.moveTo(0, (r / rows) * 512 + 3);
    ctx.lineTo(512, (r / rows) * 512 + 3);
    ctx.stroke();
  }

  // Bolts.
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      for (const [dx, dy] of [
        [12, 12],
        [244, 12],
        [12, 114],
        [244, 114],
      ]) {
        const x = (c / cols) * 512 + dx;
        const y = (r / rows) * 512 + dy;
        ctx.fillStyle = "rgba(0,0,0,0.5)";
        ctx.beginPath();
        ctx.arc(x, y, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.18)";
        ctx.beginPath();
        ctx.arc(x - 0.8, y - 0.8, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Grime and wear.
  for (let i = 0; i < 46; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 8 + rand() * 46;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(0,0,0,${0.05 + rand() * 0.12})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Accent stripe.
  ctx.fillStyle = p.trim;
  ctx.globalAlpha = 0.13;
  ctx.fillRect(0, 246, 512, 6);
  ctx.globalAlpha = 1;

  const tex = toTexture(canvas);
  textureCache.set(key, tex);
  return tex;
}

/** Deck plating with seams, tread and a hazard strip every third row. */
export function floorTexture(p: Palette, seed = 3): THREE.Texture {
  const key = `floor-${p.floor}-${seed}`;
  const cached = textureCache.get(key);
  if (cached) return cached;
  const { canvas, ctx } = canvas2d(512, 512);
  const rand = rng(seed * 3371);
  ctx.fillStyle = p.floorDark;
  ctx.fillRect(0, 0, 512, 512);

  const tile = 128;
  for (let y = 0; y < 512; y += tile) {
    for (let x = 0; x < 512; x += tile) {
      ctx.fillStyle = p.floor;
      ctx.globalAlpha = 0.72 + rand() * 0.2;
      ctx.fillRect(x + 3, y + 3, tile - 6, tile - 6);
    }
  }
  ctx.globalAlpha = 1;

  // Tread marks.
  ctx.strokeStyle = "rgba(0,0,0,0.25)";
  ctx.lineWidth = 2;
  for (let y = 0; y < 512; y += 12) {
    for (let x = 0; x < 512; x += 128) {
      ctx.beginPath();
      ctx.moveTo(x + 10, y + 6);
      ctx.lineTo(x + 52, y + 6);
      ctx.stroke();
    }
  }

  // Rivets.
  for (let y = 16; y < 512; y += 128) {
    for (let x = 16; x < 512; x += 128) {
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.beginPath();
      ctx.arc(x, y, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Grime.
  for (let i = 0; i < 34; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 10 + rand() * 60;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(0,0,0,${0.05 + rand() * 0.16})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  ctx.strokeStyle = "rgba(0,0,0,0.6)";
  ctx.lineWidth = 3;
  for (let i = 0; i <= 4; i++) {
    ctx.beginPath();
    ctx.moveTo(0, i * 128);
    ctx.lineTo(512, i * 128);
    ctx.stroke();
  }

  const tex = toTexture(canvas);
  textureCache.set(key, tex);
  return tex;
}

/** Service-level grating. */
export function grateTexture(p: Palette): THREE.Texture {
  const key = `grate-${p.floor}`;
  const cached = textureCache.get(key);
  if (cached) return cached;
  const { canvas, ctx } = canvas2d(256, 256);
  ctx.fillStyle = "#0a0d0c";
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = p.floor;
  ctx.lineWidth = 9;
  for (let i = 0; i <= 4; i++) {
    const x = (i / 4) * 256;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  ctx.lineWidth = 5;
  for (let i = 0; i <= 8; i++) {
    const y = (i / 8) * 256;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.lineWidth = 1;
  for (let i = 0; i <= 8; i++) {
    const y = (i / 8) * 256 + 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  const tex = toTexture(canvas);
  textureCache.set(key, tex);
  return tex;
}

/** Hazard chevrons. */
export function hazardTexture(): THREE.Texture {
  const key = "hazard";
  const cached = textureCache.get(key);
  if (cached) return cached;
  const { canvas, ctx } = canvas2d(256, 64);
  ctx.fillStyle = "#c9a227";
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = "#14161a";
  for (let x = -64; x < 320; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x + 32, 64);
    ctx.lineTo(x + 64, 0);
    ctx.lineTo(x + 32, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 0.25;
  ctx.fillStyle = "#000";
  for (let i = 0; i < 30; i++) {
    ctx.fillRect(Math.random() * 256, Math.random() * 64, Math.random() * 14, 1.5);
  }
  const tex = toTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

/** Illuminated room sign above a bulkhead. */
export function signTexture(title: string, sub: string, accent: string): THREE.CanvasTexture {
  const { canvas, ctx } = canvas2d(768, 192);
  ctx.fillStyle = "#0b0e12";
  ctx.fillRect(0, 0, 768, 192);
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 752, 176);
  ctx.globalAlpha = 1;
  ctx.fillStyle = accent;
  ctx.fillRect(24, 26, 6, 44);
  ctx.font = "600 46px 'Helvetica Neue', Arial, sans-serif";
  ctx.fillText(title, 48, 64);
  ctx.fillStyle = "rgba(220,232,240,0.68)";
  ctx.font = "300 24px 'Helvetica Neue', Arial, sans-serif";
  ctx.fillText(sub.toUpperCase(), 48, 110);
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.font = "300 17px ui-monospace, Menlo, monospace";
  ctx.fillText("ECHO STATION  ·  ORBITAL RESEARCH", 48, 156);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Stencilled wall lettering, transparent background. */
export function stencilTexture(text: string, color = "rgba(230,240,245,0.55)", size = 64): THREE.CanvasTexture {
  const { canvas, ctx } = canvas2d(1024, 256);
  ctx.clearRect(0, 0, 1024, 256);
  ctx.fillStyle = color;
  ctx.font = `700 ${size}px 'Helvetica Neue', Arial, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 512, 128);
  ctx.globalAlpha = 0.2;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.strokeRect(30, 40, 964, 176);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** A whole wall of memorial plaques. */
export function memorialTexture(names: string[]): THREE.CanvasTexture {
  const { canvas, ctx } = canvas2d(1024, 512);
  ctx.fillStyle = "#181b1d";
  ctx.fillRect(0, 0, 1024, 512);
  ctx.fillStyle = "rgba(255,255,255,0.05)";
  for (let i = 0; i < 200; i++) ctx.fillRect(Math.random() * 1024, Math.random() * 512, 30, 1);
  ctx.fillStyle = "#e8dcc0";
  ctx.font = "600 22px ui-monospace, Menlo, monospace";
  ctx.textAlign = "center";
  ctx.fillText("THE CREW OF ECHO", 512, 46);
  ctx.font = "300 15px ui-monospace, Menlo, monospace";
  ctx.fillStyle = "rgba(232,220,192,0.62)";
  names.forEach((name, i) => {
    const col = i % 4;
    const row = Math.floor(i / 4);
    ctx.fillText(name, 130 + col * 256, 92 + row * 30);
  });
  ctx.fillStyle = "rgba(232,220,192,0.32)";
  ctx.font = "300 14px ui-monospace, Menlo, monospace";
  ctx.fillText("AND SEVEN WHO WERE NEVER ISSUED A NAME", 512, 470);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export type ScreenSpec = {
  title: string;
  subtitle?: string;
  lines: string[];
  accent?: string;
  alert?: boolean;
};

export type ScreenHandle = {
  texture: THREE.CanvasTexture;
  draw: (spec: ScreenSpec) => void;
};

/** A live console display. Text is drawn to a canvas texture. */
export function makeScreen(w = 640, h = 360): ScreenHandle {
  const { canvas, ctx } = canvas2d(w, h);
  const texture = toTexture(canvas, true);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  const draw = (spec: ScreenSpec) => {
    const accent = spec.accent ?? "#6cb6ff";
    ctx.fillStyle = "#05080c";
    ctx.fillRect(0, 0, w, h);
    const g = ctx.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, w * 0.7);
    g.addColorStop(0, "rgba(60,90,120,0.14)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.9;
    ctx.fillRect(0, 0, w, 34);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#04070a";
    ctx.font = "700 19px ui-monospace, Menlo, monospace";
    ctx.fillText(spec.title.toUpperCase(), 18, 24);
    ctx.fillStyle = accent;
    ctx.font = "300 13px ui-monospace, Menlo, monospace";
    ctx.textAlign = "right";
    ctx.fillText(spec.subtitle ?? "ECHO / SYSTEMS", w - 18, 23);
    ctx.textAlign = "left";

    ctx.font = "400 17px ui-monospace, Menlo, monospace";
    let y = 66;
    for (const line of spec.lines) {
      if (spec.alert && line.startsWith("!")) {
        ctx.fillStyle = "#ff7a62";
        ctx.fillText(line.slice(1).trim(), 20, y);
      } else {
        ctx.fillStyle = line.startsWith(">") ? accent : "rgba(214,232,240,0.82)";
        ctx.fillText(line, 20, y);
      }
      y += 26;
    }

    // Scanlines.
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = "#000";
    for (let sy = 0; sy < h; sy += 3) ctx.fillRect(0, sy, w, 1);
    ctx.globalAlpha = 0.05;
    ctx.fillStyle = accent;
    for (let sy = 0; sy < h; sy += 90) ctx.fillRect(0, sy, w, 2);
    ctx.globalAlpha = 1;
    texture.needsUpdate = true;
  };
  draw({ title: "SYSTEM", lines: ["STANDING BY"] });
  return { texture, draw };
}

/** Beam of light for volumetric shafts (additive plane). */
export function shaftTexture(): THREE.Texture {
  const key = "shaft";
  const cached = textureCache.get(key);
  if (cached) return cached;
  const { canvas, ctx } = canvas2d(128, 512);
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, "rgba(190,225,255,0.55)");
  g.addColorStop(0.45, "rgba(160,200,245,0.16)");
  g.addColorStop(1, "rgba(140,190,240,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 512);
  // Feather the edges.
  const edge = ctx.createLinearGradient(0, 0, 128, 0);
  edge.addColorStop(0, "rgba(0,0,0,1)");
  edge.addColorStop(0.2, "rgba(0,0,0,0)");
  edge.addColorStop(0.8, "rgba(0,0,0,0)");
  edge.addColorStop(1, "rgba(0,0,0,1)");
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, 128, 512);
  ctx.globalCompositeOperation = "source-over";
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

/** Circular constellation decal for crates / equipment. */
export function stencilRound(text: string): THREE.CanvasTexture {
  const { canvas, ctx } = canvas2d(256, 256);
  ctx.clearRect(0, 0, 256, 256);
  ctx.strokeStyle = "rgba(220,235,245,0.4)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(128, 128, 110, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "rgba(220,235,245,0.5)";
  ctx.font = "700 34px 'Helvetica Neue', Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
