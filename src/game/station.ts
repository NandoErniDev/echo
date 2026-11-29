import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { MatLib } from "./materials";
import {
  PALETTES,
  ROOMS,
  ROOM_BY_ID,
  ROOM_LIGHTS,
  DOORS,
  HATCHES,
  roomAt,
  type DoorSpec,
  type HatchSpec,
  type RoomSpec,
  type Wall,
} from "./layout";
import {
  wallTexture,
  floorTexture,
  grateTexture,
  hazardTexture,
  signTexture,
  stencilTexture,
  memorialTexture,
  makeScreen,
  shaftTexture,
  type ScreenHandle,
} from "./textures";
import { box, cyl, plane, pipe, consoleDesk, crate, chair, bench, bunkBed, locker, cryoPod, tank, rack } from "./props";

export type AABB = { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; enabled: boolean; tag?: string };

export type InteractKind =
  | "terminal"
  | "log"
  | "textlog"
  | "scan"
  | "pickup"
  | "breaker"
  | "valves"
  | "tuner"
  | "array-control"
  | "array-final"
  | "keypad"
  | "airlock"
  | "hatch"
  | "crate"
  | "safe"
  | "ending";

export type InteractPoint = {
  id: string;
  kind: InteractKind;
  x: number;
  y: number;
  z: number;
  radius: number;
  data?: string;
  floor: number;
};

export type DoorRuntime = {
  spec: DoorSpec;
  group: THREE.Group;
  leaves: THREE.Mesh[];
  open: number;
  target: number;
  status: THREE.MeshBasicMaterial;
  collider: AABB;
  auto: boolean;
};

export type HatchRuntime = { spec: HatchSpec; lid: THREE.Mesh; open: number; target: number };

const CREW_NAMES = [
  "SOREL, H.", "PETROV, D.", "VALE, I.", "OKONKWO, R.", "BELL, A.", "ADEYEMI, K.", "SAND, M.", "OKAFOR, T.",
  "LIU, J.", "MANN, E.", "REYES, C.", "DUBOIS, P.", "HALVORSEN, N.", "KIM, S.", "ABARA, O.", "FITZ, L.",
  "MORROW, G.", "TANAKA, R.", "ILVES, M.", "GRACE, D.", "NOOR, A.", "PETROV, I.", "SOREL, M.", "ADEYEMI, N.",
  "VALE, E.", "OKONKWO, J.", "BELL, S.", "SAND, K.", "LIU, W.", "MANN, R.", "REYES, D.", "MORROW, P.",
  "HALVORSEN, E.", "KIM, H.",
];

function waveCanvas(accent: string): { texture: THREE.CanvasTexture; update: (t: number) => void } {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 384;
  const ctx = canvas.getContext("2d")!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const draw = (time: number) => {
    ctx.fillStyle = "#04100c";
    ctx.fillRect(0, 0, 1024, 384);
    ctx.strokeStyle = "rgba(95,224,180,0.10)";
    ctx.lineWidth = 1;
    for (let x = 0; x < 1024; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 384);
      ctx.stroke();
    }
    for (let y = 0; y < 384; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(1024, y);
      ctx.stroke();
    }
    // The Choir: many voices overlaid.
    for (let voice = 0; voice < 6; voice++) {
      ctx.strokeStyle = voice === 2 ? accent : "rgba(95,224,180,0.28)";
      ctx.lineWidth = voice === 2 ? 2.2 : 1;
      ctx.beginPath();
      for (let x = 0; x < 1024; x += 4) {
        const p = x / 1024;
        const env = Math.sin(p * Math.PI) ** 2;
        const y =
          192 +
          Math.sin(p * (9 + voice * 3) + time * (0.4 + voice * 0.1)) * 60 * env * (0.45 + voice * 0.11) +
          Math.sin(p * 47 + time * 1.7 + voice) * 8 * env;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // Peak marker.
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.fillRect(512, 24, 2, 336);
    ctx.font = "300 18px ui-monospace, Menlo, monospace";
    ctx.fillStyle = "rgba(180,240,220,0.6)";
    ctx.fillText("CHOIR / HYDROPHONE 09,104 m", 24, 40);
    ctx.textAlign = "right";
    ctx.fillText("SIGNAL LOCKED", 1000, 40);
    ctx.textAlign = "left";
    texture.needsUpdate = true;
  };
  draw(0);
  return { texture, update: draw };
}

export class Station {
  readonly group = new THREE.Group();
  readonly colliders: AABB[] = [];
  readonly interactables: InteractPoint[] = [];
  readonly doors: DoorRuntime[] = [];
  readonly hatches: HatchRuntime[] = [];
  readonly screens = new Map<string, ScreenHandle>();
  readonly tickers: ((elapsed: number, dt: number) => void)[] = [];

  private mats = new MatLib();
  private stripMats = new Map<string, THREE.MeshBasicMaterial>();
  private roomLights = new Map<string, THREE.PointLight[]>();
  private wallTex = new Map<string, THREE.Texture>();
  private floorTex = new Map<string, THREE.Texture>();
  private dust: THREE.Points | null = null;
  private arrayRings: THREE.Mesh[] = [];
  private arrayGroup: THREE.Group | null = null;
  private holo: THREE.Group | null = null;
  private arrayActive = false;
  private corePulse: THREE.MeshBasicMaterial | null = null;
  private waveDisplay: { texture: THREE.CanvasTexture; update: (t: number) => void } | null = null;
  private portTexture: THREE.CanvasTexture | null = null;
  private emergencyMats: { mat: THREE.MeshBasicMaterial; color: THREE.Color; dim: number }[] = [];

  constructor() {
    this.buildRooms();
    this.buildDoors();
    this.buildHatches();
    this.buildProps();
    this.buildDust();
    this.mergeStaticGeometry();
    this.group.matrixAutoUpdate = false;
    this.group.updateMatrix();
  }

  /**
   * Collapse the station's static opaque meshes into one mesh per material.
   * The scene is ~1700 objects; without this a wide sightline costs around a
   * thousand draw calls per frame.
   */
  private mergeStaticGeometry() {
    const excludedRoots = new Set<THREE.Object3D>();
    for (const door of this.doors) excludedRoots.add(door.group);
    for (const hatch of this.hatches) excludedRoots.add(hatch.lid);
    if (this.arrayGroup) excludedRoots.add(this.arrayGroup);
    if (this.holo) excludedRoots.add(this.holo);
    if (this.dust) excludedRoots.add(this.dust);

    const isExcluded = (obj: THREE.Object3D) => {
      for (let node: THREE.Object3D | null = obj; node; node = node.parent) {
        if (excludedRoots.has(node) || node.userData.noMerge) return true;
      }
      return false;
    };

    const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
    const originals: THREE.Mesh[] = [];
    this.group.updateMatrixWorld(true);
    this.group.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || obj instanceof THREE.InstancedMesh) return;
      if (isExcluded(obj)) return;
      if (Array.isArray(obj.material)) return;
      const mat = obj.material;
      if (!mat || mat.transparent) return;
      const geo = obj.geometry;
      if (!geo.getAttribute("position")) return;
      const baked = geo.clone().toNonIndexed();
      for (const name of Object.keys(baked.attributes)) {
        if (name !== "position" && name !== "normal" && name !== "uv") baked.deleteAttribute(name);
      }
      if (!baked.getAttribute("normal")) baked.computeVertexNormals();
      if (!baked.getAttribute("uv")) {
        const count = baked.getAttribute("position").count;
        baked.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
      }
      baked.applyMatrix4(obj.matrixWorld);
      const list = buckets.get(mat);
      if (list) list.push(baked);
      else buckets.set(mat, [baked]);
      originals.push(obj);
    });

    for (const [mat, geos] of buckets) {
      const merged = mergeGeometries(geos, false);
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, mat);
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      this.group.add(mesh);
      for (const g of geos) g.dispose();
    }
    for (const mesh of originals) mesh.parent?.remove(mesh);
  }

  /* ---------------------------------------------------------------- rooms */

  private paletteFor(room: RoomSpec) {
    return PALETTES[room.palette];
  }

  private getWallTexture(room: RoomSpec) {
    const key = room.palette;
    let tex = this.wallTex.get(key);
    if (!tex) {
      tex = wallTexture(PALETTES[key]);
      tex = tex.clone();
      tex.needsUpdate = true;
      tex.repeat.set(2.4, 1.6);
      this.wallTex.set(key, tex);
    }
    return tex;
  }

  private getFloorTexture(room: RoomSpec) {
    const key = room.palette;
    let tex = this.floorTex.get(key);
    if (!tex) {
      tex = floorTexture(PALETTES[key]).clone();
      tex.needsUpdate = true;
      tex.repeat.set(3, 3);
      this.floorTex.set(key, tex);
    }
    return tex;
  }

  /** Bake a texture scale into a mesh's UVs so one shared material tiles correctly. */
  private scaleUV(mesh: THREE.Mesh, su: number, sv: number) {
    const uv = mesh.geometry.attributes.uv as THREE.BufferAttribute | undefined;
    if (!uv) return;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
    }
    uv.needsUpdate = true;
  }

  private addCollider(x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, tag = "wall") {
    this.colliders.push({
      x0: Math.min(x0, x1),
      x1: Math.max(x0, x1),
      z0: Math.min(z0, z1),
      z1: Math.max(z0, z1),
      y0,
      y1,
      enabled: true,
      tag,
    });
  }

  private addInteract(kind: InteractKind, id: string, x: number, y: number, z: number, radius = 2.6, data?: string, floor = 0) {
    this.interactables.push({ id, kind, x, y, z, radius, data, floor });
  }

  private buildRooms() {
    for (const room of ROOMS) {
      const pal = this.paletteFor(room);
      const tex = this.getWallTexture(room);
      const wallMat = this.mats.textured(tex, 0.7, 0.48);
      const floorMat = this.mats.textured(this.getFloorTexture(room), 0.62, 0.35);
      const ceilingMat = this.mats.textured(tex, 0.9, 0.25);
      const f = room.floor;
      const h = room.ceiling - room.floor;
      const w = room.x1 - room.x0;
      const d = room.z1 - room.z0;
      const cx = (room.x0 + room.x1) / 2;
      const cz = (room.z0 + room.z1) / 2;

      // Floor.
      if (room.kind === "tunnel") {
        const grate = grateTexture(pal).clone();
        grate.needsUpdate = true;
        grate.repeat.set(w / 1.6, d / 1.6);
        const floor = box(this.group, w, 0.24, d, cx, f - 0.12, cz, this.mats.textured(grate, 0.75, 0.55));
        this.scaleUV(floor, w / 1.6, d / 1.6);
        floor.receiveShadow = true;
      } else {
        const floor = box(this.group, w, 0.3, d, cx, f - 0.15, cz, floorMat);
        this.scaleUV(floor, w / 3.2, d / 3.2);
        floor.receiveShadow = true;
      }

      // Ceiling.
      const ceil = box(this.group, w, 0.3, d, cx, room.ceiling + 0.15, cz, ceilingMat);
      this.scaleUV(ceil, w / 3.2, d / 3.2);
      // Ceiling beams.
      const beamCount = room.kind === "corridor" ? 2 : Math.max(2, Math.round((room.kind === "tunnel" ? w : Math.max(w, d)) / 6));
      for (let i = 0; i <= beamCount; i++) {
        if (room.kind === "tunnel") {
          const x = room.x0 + (w * i) / beamCount;
          box(this.group, 0.18, 0.22, d, x, room.ceiling - 0.11, cz, this.mats.standard(pal.wallDark, 0.7, 0.5));
        } else if (w >= d) {
          const x = room.x0 + (w * i) / beamCount;
          box(this.group, 0.2, 0.24, d, x, room.ceiling - 0.12, cz, this.mats.standard(pal.wallDark, 0.7, 0.5));
        } else {
          const z = room.z0 + (d * i) / beamCount;
          box(this.group, w, 0.24, 0.2, cx, room.ceiling - 0.12, z, this.mats.standard(pal.wallDark, 0.7, 0.5));
        }
      }

      // Light coves.
      const stripMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(pal.light), toneMapped: false });
      this.stripMats.set(room.id, stripMat);
      if (room.kind === "corridor") {
        const alongX = w > d;
        const len = (alongX ? w : d) * 0.62;
        if (alongX) {
          box(this.group, len, 0.08, 0.16, cx, room.ceiling - 0.06, cz, stripMat);
        } else {
          box(this.group, 0.16, 0.08, len, cx, room.ceiling - 0.06, cz, stripMat);
        }
      } else if (room.kind === "tunnel") {
        // Red service lamps on a junction box, handled per tunnel below.
      } else {
        const alongX = w >= d;
        for (const off of [-0.22, 0.22]) {
          if (alongX) {
            box(this.group, w * 0.52, 0.07, 0.14, cx, room.ceiling - 0.07, cz + off * d, stripMat);
          } else {
            box(this.group, 0.14, 0.07, d * 0.52, cx + off * w, room.ceiling - 0.07, cz, stripMat);
          }
        }
      }

      // Walls.
      for (const side of ["n", "s", "w", "e"] as Wall[]) {
        if (room.omit?.includes(side)) continue;
        this.buildWall(room, side, wallMat, pal);
      }

      // Baseboards / skirting along solid walls.
      if (room.kind !== "tunnel") {
        for (const side of ["n", "s", "w", "e"] as Wall[]) {
          if (room.omit?.includes(side)) continue;
          const horizontal = side === "n" || side === "s";
          const fixed = side === "n" ? room.z0 + 0.16 : side === "s" ? room.z1 - 0.16 : side === "w" ? room.x0 + 0.16 : room.x1 - 0.16;
          const a = horizontal ? room.x0 : room.z0;
          const b = horizontal ? room.x1 : room.z1;
          const trimMat = this.mats.standard(pal.trim, 0.55, 0.55);
          if (horizontal) box(this.group, b - a - 0.2, 0.14, 0.06, (a + b) / 2, f + 0.07, fixed, trimMat);
          else box(this.group, 0.06, 0.14, b - a - 0.2, fixed, f + 0.07, (a + b) / 2, trimMat);
        }
      }

      // Signage strip inside large rooms.
      if (room.kind === "room" && w > 14) {
        const stencil = stencilTexture(room.name, "rgba(220,238,246,0.35)", 54);
        const mat = new THREE.MeshBasicMaterial({ map: stencil, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false });
        // Never float signage in front of a window: fall back to a solid side wall.
        const side: Wall = room.windowWall === "n" ? "w" : d > 10 ? "n" : "w";
        if (side === "n") plane(this.group, 5, 1.1, cx, f + 3.6, room.z0 + 0.17, mat, 0);
        else plane(this.group, 5, 1.1, room.x0 + 0.17, f + 3.0, cz, mat, Math.PI / 2);
      }

      // Room lights.
      const specs = ROOM_LIGHTS[room.id] ?? [];
      const lights: THREE.PointLight[] = [];
      for (const spec of specs) {
        const light = new THREE.PointLight(new THREE.Color(spec.color), spec.intensity * 2.4, spec.distance, 1.8);
        light.position.set(spec.x, spec.y, spec.z);
        light.userData.base = spec.intensity * 2.4;
        light.userData.baseColor = new THREE.Color(spec.color);
        this.group.add(light);
        lights.push(light);
      }
      this.roomLights.set(room.id, lights);
    }

    // Emergency lamps in damaged rooms.
    for (const room of ROOMS) {
      if (!room.damaged) continue;
      const pal = PALETTES[room.palette];
      const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ff4836"), toneMapped: false });
      this.emergencyMats.push({ mat, color: new THREE.Color("#ff4836"), dim: 0.5 });
      const cx = (room.x0 + room.x1) / 2;
      const cz = (room.z0 + room.z1) / 2;
      const y = room.kind === "tunnel" ? room.ceiling + 0.1 : room.floor + 2.9;
      box(this.group, 0.22, 0.1, 0.22, room.x0 + 0.4, y, room.z1 - 0.4, mat);
      box(this.group, 0.22, 0.1, 0.22, room.x1 - 0.4, y, room.z1 - 0.4, mat);
      box(this.group, 0.22, 0.1, 0.22, room.x0 + 0.4, y, room.z0 + 0.4, mat);
      void cx;
      void cz;
      void pal;
    }

    // Window shafts and glass.
    for (const room of ROOMS) {
      if (!room.windowWall) continue;
      this.addWindowDressing(room);
    }
  }

  private buildWall(room: RoomSpec, side: Wall, wallMat: THREE.Material, pal: (typeof PALETTES)[string]) {
    const horizontal = side === "n" || side === "s";
    const fixed = side === "n" ? room.z0 : side === "s" ? room.z1 : side === "w" ? room.x0 : room.x1;
    const a = horizontal ? room.x0 : room.z0;
    const b = horizontal ? room.x1 : room.z1;
    const f = room.floor;
    const height = room.ceiling - room.floor;
    const thickness = 0.28;
    const gaps = (room.openings?.[side] ?? [])
      .map((o) => ({
        from: o.at - o.width / 2,
        to: o.at + o.width / 2,
        bottom: o.bottom ?? f,
        top: o.top ?? Math.min(f + 2.65, room.ceiling),
        kind: o.kind ?? "door",
      }))
      .sort((p, q) => p.from - q.from);

    const solid = (from: number, to: number, y0: number, y1: number) => {
      if (to - from < 0.02 || y1 - y0 < 0.02) return;
      const cx = horizontal ? (from + to) / 2 : fixed;
      const cz = horizontal ? fixed : (from + to) / 2;
      if (horizontal) {
        const mesh = box(this.group, to - from, y1 - y0, thickness, cx, (y0 + y1) / 2, cz, wallMat);
        this.scaleUV(mesh, (to - from) / 3, (y1 - y0) / 3);
      } else {
        const mesh = box(this.group, thickness, y1 - y0, to - from, cx, (y0 + y1) / 2, cz, wallMat);
        this.scaleUV(mesh, (to - from) / 3, (y1 - y0) / 3);
      }
      // Collide with the segment's actual height so door lintels and window
      // sills do not seal the opening for a walking player.
      if (horizontal) this.addCollider(from, to, fixed - thickness / 2, fixed + thickness / 2, y0, y1);
      else this.addCollider(fixed - thickness / 2, fixed + thickness / 2, from, to, y0, y1);
    };

    let cursor = a;
    for (const gap of gaps) {
      solid(cursor, gap.from, f, room.ceiling);
      // Sill and lintel.
      solid(gap.from, gap.to, f, gap.bottom);
      solid(gap.from, gap.to, gap.top, room.ceiling);
      if (gap.kind === "window") {
        // Block the window in collision.
        if (horizontal) this.addCollider(gap.from, gap.to, fixed - thickness / 2, fixed + thickness / 2, f, f + height, "window");
        else this.addCollider(fixed - thickness / 2, fixed + thickness / 2, gap.from, gap.to, f, f + height, "window");
        // Glass.
        const glass = this.mats.glass();
        const gw = gap.to - gap.from;
        const gh = gap.top - gap.bottom;
        const gy = (gap.bottom + gap.top) / 2;
        if (horizontal) plane(this.group, gw, gh, (gap.from + gap.to) / 2, gy, fixed, glass, 0);
        else plane(this.group, gw, gh, fixed, gy, (gap.from + gap.to) / 2, glass, Math.PI / 2);
        // Mullions.
        const frameMat = this.mats.standard(pal.wallDark, 0.45, 0.8);
        const cols = Math.max(2, Math.round(gw / 3.2));
        for (let i = 0; i <= cols; i++) {
          const t = gap.from + (gw * i) / cols;
          if (horizontal) box(this.group, 0.12, gh, 0.24, t, gy, fixed, frameMat);
          else box(this.group, 0.24, gh, 0.12, fixed, gy, t, frameMat);
        }
        // Top and bottom rails.
        if (horizontal) {
          box(this.group, gw, 0.12, 0.24, (gap.from + gap.to) / 2, gap.bottom, fixed, frameMat);
          box(this.group, gw, 0.12, 0.24, (gap.from + gap.to) / 2, gap.top, fixed, frameMat);
        } else {
          box(this.group, 0.24, 0.12, gw, fixed, gap.bottom, (gap.from + gap.to) / 2, frameMat);
          box(this.group, 0.24, 0.12, gw, fixed, gap.top, (gap.from + gap.to) / 2, frameMat);
        }
        // Window seat / sill plate.
        if (gap.bottom > f + 0.4) {
          if (horizontal) {
            box(this.group, gw, 0.1, 0.6, (gap.from + gap.to) / 2, gap.bottom + 0.05, fixed + (side === "n" ? 0.35 : -0.35), this.mats.standard(pal.trim, 0.6, 0.4));
          }
        }
      }
      cursor = gap.to;
    }
    solid(cursor, b, f, room.ceiling);
  }

  private addWindowDressing(room: RoomSpec) {
    const f = room.floor;
    const z = room.z0 + 0.35;
    const mat = new THREE.MeshBasicMaterial({
      map: shaftTexture(),
      transparent: true,
      opacity: room.id === "observation" ? 0.3 : 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const count = room.id === "observation" ? 4 : 3;
    for (let i = 0; i < count; i++) {
      const shaft = plane(
        this.group,
        2.4,
        room.ceiling - f - 0.4,
        room.x0 + 2.5 + i * 3.6,
        (f + room.ceiling) / 2,
        z + 1.7,
        mat,
        0,
        -0.62,
      );
      shaft.renderOrder = 2;
    }
  }

  /* ---------------------------------------------------------------- doors */

  private buildDoors() {
    for (const spec of DOORS) {
      const roomLow = roomAt(spec.x - 1.2, spec.z, 0) ?? roomAt(spec.x - 1.2, spec.z, -6.2);
      const floor = roomLow?.floor ?? 0;
      const horizontal = spec.axis === "z"; // wall runs along x
      const group = new THREE.Group();
      const frameMat = this.mats.standard(0x1a2026, 0.4, 0.85);
      const leafMat = this.mats.standard(0x39434a, 0.4, 0.8);
      const accentMat = this.mats.standard(0x0e1317, 0.6, 0.5);
      const height = 2.65;
      // Frame posts.
      for (const sign of [-1, 1]) {
        const p = (spec.width / 2 + 0.1) * sign;
        if (horizontal) box(group, 0.22, height + 0.15, 0.36, p, floor + (height + 0.15) / 2, 0, frameMat);
        else box(group, 0.36, height + 0.15, 0.22, 0, floor + (height + 0.15) / 2, p, frameMat);
      }
      // Lintel.
      if (horizontal) box(group, spec.width + 0.5, 0.22, 0.36, 0, floor + height + 0.11, 0, frameMat);
      else box(group, 0.36, 0.22, spec.width + 0.5, 0, floor + height + 0.11, 0, frameMat);

      // Leaves.
      const leaves: THREE.Mesh[] = [];
      for (const sign of [-1, 1]) {
        const leafW = spec.width / 2 - 0.01;
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, height, 0.14), leafMat);
        if (!horizontal) leaf.rotation.y = Math.PI / 2;
        leaf.position.set(
          horizontal ? sign * (spec.width / 4) : 0,
          floor + height / 2,
          horizontal ? 0 : sign * (spec.width / 4),
        );
        leaf.castShadow = true;
        group.add(leaf);
        leaves.push(leaf);
        // Panel detail.
        const detail = new THREE.Mesh(new THREE.BoxGeometry(leafW * 0.8, height * 0.7, 0.03), accentMat);
        if (!horizontal) detail.rotation.y = Math.PI / 2;
        detail.position.copy(leaf.position);
        if (horizontal) detail.position.z = 0.09;
        else detail.position.x = 0.09;
        group.add(detail);
        // Chevron light.
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(leafW * 0.5, 0.05, 0.02), this.mats.basic("#7fd8ff"));
        stripe.position.copy(leaf.position);
        if (horizontal) stripe.position.z = 0.11;
        else {
          stripe.rotation.y = Math.PI / 2;
          stripe.position.x = 0.11;
        }
        group.add(stripe);
      }

      // Status lamp above.
      const statusMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(spec.access > 0 ? "#ffb04a" : "#5fe0b4"), toneMapped: false });
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.08, 0.06), statusMat);
      lamp.position.set(0, floor + height + 0.32, horizontal ? 0.2 : 0);
      if (!horizontal) lamp.rotation.y = Math.PI / 2;
      group.add(lamp);

      group.position.set(spec.x, 0, spec.z);
      this.group.add(group);

      const collider: AABB = horizontal
        ? {
            x0: spec.x - spec.width / 2,
            x1: spec.x + spec.width / 2,
            z0: spec.z - 0.18,
            z1: spec.z + 0.18,
            y0: floor,
            y1: floor + height,
            enabled: true,
            tag: "door",
          }
        : {
            x0: spec.x - 0.18,
            x1: spec.x + 0.18,
            z0: spec.z - spec.width / 2,
            z1: spec.z + spec.width / 2,
            y0: floor,
            y1: floor + height,
            enabled: true,
            tag: "door",
          };
      this.colliders.push(collider);
      this.doors.push({
        spec,
        group,
        leaves,
        open: 1,
        target: 1,
        status: statusMat,
        collider,
        auto: !spec.access,
      });
      this.addDoorSign(spec, floor);
    }
  }

  private addDoorSign(spec: DoorSpec, floor: number) {
    const horizontal = spec.axis === "x"; // door plane normal x
    const offsets = horizontal ? [1.4, -1.4] : [1.4, -1.4];
    for (const off of offsets) {
      const px = horizontal ? spec.x + off : spec.x;
      const pz = horizontal ? spec.z : spec.z + off;
      const room = roomAt(px, pz, floor + 0.1);
      if (!room) continue;
      const tex = signTexture(room.name, room.subtitle, PALETTES[room.palette].accent);
      const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
      const rotY = horizontal ? (off > 0 ? Math.PI / 2 : -Math.PI / 2) : off > 0 ? 0 : Math.PI;
      const sx = horizontal ? spec.x + Math.sign(off) * 0.19 : spec.x;
      const sz = horizontal ? spec.z : spec.z + Math.sign(off) * 0.19;
      plane(this.group, 2.3, 0.58, sx, floor + 3.15, sz, mat, rotY);
    }
  }

  /* ---------------------------------------------------------------- hatches */

  private buildHatches() {
    for (const spec of HATCHES) {
      // Top plate.
      const plateMat = this.mats.standard(0x3a3f40, 0.55, 0.7);
      const hazard = this.mats.hazard(hazardTexture().clone());
      hazard.map!.repeat.set(2, 1);
      const lid = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.1, 1.15), plateMat);
      lid.position.set(spec.x, spec.topY + 0.03, spec.z);
      this.group.add(lid);
      box(this.group, 1.25, 0.04, 1.25, spec.x, spec.topY + 0.08, spec.z, hazard);
      box(this.group, 0.14, 0.05, 0.5, spec.x, spec.topY + 0.13, spec.z, this.mats.standard(0x1a1e20, 0.5, 0.8));

      // Ladder below.
      const ladderMat = this.mats.standard(0x6d7a76, 0.45, 0.8);
      for (const dx of [-0.4, 0.4]) {
        box(this.group, 0.05, 3.2, 0.05, spec.x + dx, spec.bottomY + 1.6, spec.z + 0.45, ladderMat);
      }
      for (let i = 0; i < 8; i++) {
        box(this.group, 0.85, 0.04, 0.04, spec.x, spec.bottomY + 0.35 + i * 0.38, spec.z + 0.45, ladderMat);
      }

      // Ceiling hatch in the tunnel.
      const ceilMat = this.mats.standard(0x2b3230, 0.6, 0.6);
      box(this.group, 1.3, 0.08, 1.3, spec.x, spec.bottomY + 3.2, spec.z, ceilMat);
      box(this.group, 1.0, 0.02, 1.0, spec.x, spec.bottomY + 3.24, spec.z, this.mats.basic("#ff8a6a"));

      this.hatches.push({ spec, lid, open: 0, target: 0 });
      this.addInteract("hatch", `${spec.id}-down`, spec.x, spec.topY + 0.9, spec.z, 2.2, `${spec.id}:down`, spec.topY);
      this.addInteract("hatch", `${spec.id}-up`, spec.x, spec.bottomY + 1.2, spec.z, 2.2, `${spec.id}:up`, spec.bottomY);
      if (spec.id === "hatch-eng") {
        this.addInteract("scan", `scan-${spec.id}`, spec.x + 0.6, spec.topY + 0.2, spec.z + 0.6, 2.0, "servicehatch", spec.topY);
      }
    }
  }

  /* ---------------------------------------------------------------- props */

  private screen(id: string, title: string, subtitle: string, accent: string): ScreenHandle {
    const existing = this.screens.get(id);
    if (existing) return existing;
    const handle = makeScreen();
    handle.draw({ title, subtitle, accent, lines: ["INITIALISING…"] });
    this.screens.set(id, handle);
    return handle;
  }

  private placeConsole(
    room: RoomSpec,
    x: number,
    z: number,
    rotY: number,
    screenId: string,
    title: string,
    accent: string,
    kind: InteractKind,
    data: string,
    promptId: string,
    radius = 2.6,
  ) {
    const handle = this.screen(screenId, title, room.name, accent);
    const group = consoleDesk(this.mats, handle);
    group.position.set(x, room.floor, z);
    group.rotation.y = rotY;
    this.group.add(group);
    const dx = Math.sin(rotY) * 0.9;
    const dz = Math.cos(rotY) * 0.9;
    this.addInteract(kind, promptId, x + dx, room.floor + 1.2, z + dz, radius, data, room.floor);
    this.addCollider(x - 1.1, x + 1.1, z - 0.8, z + 0.8, room.floor, room.floor + 1.2, "console");
    return group;
  }

  private buildProps() {
    this.buildMedical();
    this.buildCommand();
    this.buildObservation();
    this.buildResearch();
    this.buildSignal();
    this.buildCrew();
    this.buildCargo();
    this.buildEngineering();
    this.buildTunnels();
    this.buildReactor();
  }

  private buildMedical() {
    const r = ROOM_BY_ID.medbay;
    const f = r.floor;
    const pal = PALETTES[r.palette];
    // Cryo pods along the west wall.
    for (let i = 0; i < 8; i++) {
      const z = -7 + i * 2;
      // Leave the aisle to the habitat link (west bulkhead at z 0) clear.
      if (Math.abs(z) < 2) continue;
      const pod = cryoPod(this.mats, i === 7, i + 1);
      pod.position.set(-34.4, f, z);
      pod.rotation.y = Math.PI / 2;
      this.group.add(pod);
      // Bay marker.
      box(this.group, 0.02, 0.1, 0.1, -33.8, f + 0.02, z + 0.9, this.mats.basic(i === 7 ? "#74e6d2" : "#2b6c72"));
      this.addCollider(-35.0, -33.6, z - 0.7, z + 0.7, f, f + 1.6, "pod");
    }
    // Frost on the occupied pod.
    plane(this.group, 1.2, 0.6, -33.85, f + 0.2, 6.4, this.mats.glow("#cfeff5", 0.2, false), Math.PI / 2);

    // Medical terminal.
    this.placeConsole(r, -26, -7.9, 0, "medsys", "MEDSYS", pal.accent, "terminal", "medsys", "term-medsys");
    // Diagnostic arch.
    const archMat = this.mats.standard(0x8fa0a2, 0.4, 0.7);
    for (const dx of [-1.4, 1.4]) box(this.group, 0.22, 2.6, 0.6, -27 + dx, f + 1.3, -4, archMat);
    box(this.group, 3, 0.22, 0.7, -27, f + 2.5, -4, archMat);
    box(this.group, 3, 0.05, 0.5, -27, f + 2.36, -4, this.mats.basic("#74e6d2"));
    this.addInteract("scan", "scan-medscan", -27, f + 1.4, -4, 2.6, "medscan", f);
    this.addInteract("scan", "scan-pod8", -32.8, f + 1.0, 7.0, 2.2, "pod8", f);

    // Gurney.
    box(this.group, 1.1, 0.1, 2.1, -23, f + 0.8, 1, this.mats.standard(0xdfe8e6, 0.85, 0.05));
    for (const [dx, dz] of [
      [-0.4, -0.85],
      [0.4, -0.85],
      [-0.4, 0.85],
      [0.4, 0.85],
    ]) cyl(this.group, 0.04, 0.04, 0.8, 6, -23 + dx, f + 0.4, 1 + dz, this.mats.standard(0x4a5557, 0.5, 0.8));
    this.addCollider(-24, -22, -0.2, 2.2, f, f + 0.9, "gurney");

    // Supply cabinet with keycard.
    const cab = new THREE.Group();
    box(cab, 1.1, 1.9, 0.55, 0, 0.95, 0, this.mats.standard(0x9fb0b0, 0.4, 0.6));
    box(cab, 1.0, 1.7, 0.03, 0, 0.95, 0.29, this.mats.standard(0x7d8f8f, 0.4, 0.55));
    box(cab, 0.22, 0.03, 0.03, 0, 1.0, 0.32, this.mats.basic("#74e6d2"));
    cab.position.set(-20.5, f, 7.7);
    this.group.add(cab);
    this.addCollider(-21.1, -19.9, 7.4, 8.0, f, f + 1.9, "cabinet");
    this.addInteract("pickup", "pickup-keycard1", -20.5, f + 1.0, 7.0, 2.4, "keycard1", f);

    // Slate with Okonkwo's log.
    this.addInteract("log", "log-okonkwo", -23.4, f + 0.95, -1.2, 2.2, "okonkwo-1", f);
    box(this.group, 0.3, 0.02, 0.4, -23.4, f + 0.9, -1.2, this.mats.basic("#74e6d2"));

    // Wall screen.
    const s = this.screen("medwall", "MEDSYS", "BAY 08", pal.accent);
    plane(this.group, 2.6, 1.4, -27, f + 2.4, -8.8, this.mats.screen(s.texture), 0);

    // Supply rack and a chair beside the terminal.
    const supply = rack(this.mats, 2.2, 2.0, 0.6);
    supply.position.set(-18.7, f, 4.2);
    supply.rotation.y = -Math.PI / 2;
    this.group.add(supply);
    this.addCollider(-19.1, -18.4, 3.0, 5.4, f, f + 2.0, "rack");
    const stool = chair(this.mats, 0x8aa0a0);
    stool.position.set(-25.2, f, -6.9);
    stool.rotation.y = Math.PI * 0.85;
    this.group.add(stool);
    this.addCollider(-25.6, -24.8, -7.3, -6.5, f, f + 0.8, "chair");

    // Ceiling light housing, so the bay reads as a clinical space.
    for (const x of [-30, -24]) {
      box(this.group, 4.4, 0.1, 1.2, x, f + 3.84, 0, this.mats.standard(0xcfdedd, 0.35, 0.5));
      box(this.group, 4.0, 0.03, 0.9, x, f + 3.77, 0, this.stripMats.get("medbay") ?? this.mats.basic("#74e6d2"));
    }

    // Ceiling medical lamp cones.
    for (let i = 0; i < 3; i++) {
      cyl(this.group, 0.5, 0.62, 0.16, 14, -30 + i * 3.6, f + 3.9, 0, this.mats.standard(0xd9e8e6, 0.5, 0.4));
      cyl(this.group, 0.4, 0.4, 0.03, 14, -30 + i * 3.6, f + 3.81, 0, this.stripMats.get("medbay") ?? this.mats.basic("#74e6d2"));
    }
  }

  private buildCommand() {
    const r = ROOM_BY_ID.command;
    const f = r.floor;
    const pal = PALETTES[r.palette];

    // Holo table.
    const table = new THREE.Group();
    cyl(table, 1.5, 1.6, 0.22, 32, 0, 0.85, 0, this.mats.standard(0x1b222b, 0.4, 0.8));
    cyl(table, 1.2, 1.2, 0.05, 32, 0, 0.99, 0, this.mats.glow("#6cb6ff", 0.22, false));
    cyl(table, 0.22, 0.3, 0.85, 10, 0, 0.43, 0, this.mats.standard(0x2b3440, 0.5, 0.7));
    const holo = new THREE.Group();
    const stationModel = new THREE.Group();
    const hm = () => this.mats.glow("#8fd0ff", 0.55);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.03, 8, 40), hm());
    ring.rotation.x = Math.PI / 2;
    stationModel.add(ring);
    const hub = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.05, 8, 24), hm());
    hub.rotation.x = Math.PI / 2;
    stationModel.add(hub);
    for (let i = 0; i < 4; i++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.02, 0.03), hm());
      spoke.rotation.y = (i / 4) * Math.PI;
      stationModel.add(spoke);
    }
    for (let i = 0; i < 6; i++) {
      const mod = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.3), hm());
      mod.position.set(Math.cos((i / 6) * Math.PI * 2) * 0.55, 0, Math.sin((i / 6) * Math.PI * 2) * 0.55);
      mod.rotation.y = (i / 6) * Math.PI * 2;
      stationModel.add(mod);
    }
    holo.add(stationModel);
    holo.position.y = 1.55;
    holo.name = "holo";
    table.add(holo);
    table.position.set(0, f, -1.4);
    this.group.add(table);
    this.addCollider(-1.7, 1.7, -3.1, 0.3, f, f + 1.0, "table");
    this.addInteract("scan", "scan-holotable", 0, f + 1.3, -1.4, 2.8, "holotable", f);
    this.holo = holo;

    // Commander's chair and dais.
    cyl(this.group, 2.2, 2.4, 0.18, 28, 0, f + 0.09, 5.6, this.mats.standard(0x1b222b, 0.5, 0.7));
    const cmdChair = chair(this.mats, 0x2a3442);
    cmdChair.position.set(0, f + 0.18, 5.6);
    cmdChair.rotation.y = Math.PI;
    cmdChair.scale.setScalar(1.25);
    this.group.add(cmdChair);

    // Console bank facing north.
    this.placeConsole(r, -5.4, 8.7, Math.PI, "ops", "STATION OPS", pal.accent, "terminal", "ops", "term-ops", 3);
    // Offset so the bank does not stand in front of the cargo bulkhead.
    this.placeConsole(r, -2.7, 8.7, Math.PI, "ops2", "COMMAND", pal.accent, "terminal", "ops", "term-ops2", 3);
    this.placeConsole(r, 5.4, 8.7, Math.PI, "ops3", "CREW MANIFEST", pal.trim, "textlog", "manifest", "term-manifest", 3);
    this.screens.get("ops2")?.draw({
      title: "COMMAND",
      subtitle: "ORPHEUS",
      accent: pal.accent,
      lines: ["> GOOD MORNING, ECHO SEVEN.", "", "STATION UPTIME ..... 1461 DAYS", "CREW ............... 0", "YOU ................ 1"],
    });
    this.screens.get("ops3")?.draw({
      title: "PERSONNEL",
      subtitle: "ARCHIVE",
      accent: pal.trim,
      lines: ["CREW MANIFEST", "", "34 NAMES", "7 AUXILIARY", "E-7 ...... ACTIVE"],
    });

    // Main display.
    const main = this.screen("main", "ECHO", "STATION", pal.accent);
    main.draw({
      title: "ECHO STATION",
      subtitle: "ORBITAL RESEARCH",
      accent: pal.accent,
      lines: ["MAIN BUS .......... 12%", "LIFE SUPPORT ...... MARGINAL", "CREW .............. 0", "", "> AWAITING CREW INPUT"],
    });
    plane(this.group, 8.4, 3.4, 0, f + 4.3, 9.83, this.mats.screen(main.texture), Math.PI);
    box(this.group, 8.8, 3.8, 0.1, 0, f + 4.3, 9.9, this.mats.standard(0x0d1116, 0.6, 0.6));

    // Side alcoves with racks.
    const rk = rack(this.mats, 2, 2.1, 0.6);
    rk.position.set(-11.5, f, 7.4);
    rk.rotation.y = Math.PI / 2;
    this.group.add(rk);
    const rk2 = rack(this.mats, 2, 2.1, 0.6);
    rk2.position.set(11.5, f, 7.4);
    rk2.rotation.y = -Math.PI / 2;
    this.group.add(rk2);

    // ORPHEUS column.
    const col = new THREE.Group();
    cyl(col, 0.5, 0.6, 3.6, 16, 0, 1.8, 0, this.mats.standard(0x1a2128, 0.35, 0.8));
    cyl(col, 0.36, 0.36, 3.2, 16, 0, 1.85, 0, this.mats.glow("#6cb6ff", 0.5, false));
    for (let i = 0; i < 5; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.03, 6, 24), this.mats.glow("#8fd0ff", 0.8));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.5 + i * 0.7;
      col.add(ring);
    }
    col.position.set(-10.6, f, -8.6);
    this.group.add(col);
    this.addCollider(-11.2, -10, -9.2, -8, f, f + 3.6, "column");

    // Ceiling halo.
    const halo = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.06, 8, 64), this.mats.glow("#6cb6ff", 0.5));
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0, f + 6.1, 0);
    this.group.add(halo);

    // Commander's mug.
    cyl(this.group, 0.07, 0.06, 0.12, 10, 1.5, f + 1.02, -1.9, this.mats.standard(0xb8c4c6, 0.8, 0.05));

    this.addInteract("log", "log-sorel1", 5.4, f + 1.3, 7.6, 2.2, "sorel-1", f);
    this.addInteract("textlog", "doc-incident", -5.4, f + 1.3, 7.6, 2.2, "incident", f);
  }

  private buildObservation() {
    const r = ROOM_BY_ID.observation;
    const f = r.floor;
    const pal = PALETTES[r.palette];

    // Raised viewing platform.
    box(this.group, 16, 0.24, 4.4, 0, f + 0.12, -33.2, this.mats.standard(0x232b33, 0.6, 0.5));
    box(this.group, 16, 0.06, 0.1, 0, f + 0.25, -31.0, this.mats.basic("#8fd0ff"));

    // Benches.
    for (const x of [-6, 0, 6]) {
      const b = bench(this.mats, 2.2, 0x2f3a42);
      b.position.set(x, f + 0.24, -34.4);
      this.group.add(b);
    }
    // Telescope.
    const scope = new THREE.Group();
    cyl(scope, 0.18, 0.26, 1.5, 12, 0, 0.75, 0, this.mats.standard(0x2f3b45, 0.4, 0.8));
    const tube = cyl(scope, 0.32, 0.4, 1.7, 18, 0, 1.7, 0, this.mats.standard(0xb6c4c8, 0.35, 0.6), 0, Math.PI / 2 - 0.2);
    tube.position.set(0, 1.75, -0.3);
    cyl(scope, 0.06, 0.06, 0.7, 8, 0, 1.9, -1.2, this.mats.standard(0x1b2229, 0.5, 0.7));
    scope.position.set(-8.4, f + 0.24, -34.2);
    this.group.add(scope);
    this.addCollider(-9.2, -7.6, -35, -33.4, f, f + 2.4, "telescope");

    // Memorial wall.
    const mats_mem = new THREE.MeshBasicMaterial({ map: memorialTexture(CREW_NAMES), toneMapped: false });
    plane(this.group, 7.6, 3.4, 11.83, f + 2.1, -30, mats_mem, -Math.PI / 2);
    box(this.group, 0.06, 3.6, 7.8, 11.9, f + 2.1, -30, this.mats.standard(0x101418, 0.7, 0.5));
    // Ledge.
    box(this.group, 0.5, 0.08, 7.8, 11.6, f + 0.5, -30, this.mats.standard(0x4b555b, 0.6, 0.6));
    this.addInteract("scan", "scan-memorial", 10.8, f + 1.6, -30, 2.6, "memorial", f);
    // Paper crane.
    const crane = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.22, 3), this.mats.standard(0xe8e2d4, 0.9, 0));
    crane.position.set(11.5, f + 0.62, -27.2);
    crane.rotation.z = 0.4;
    this.group.add(crane);

    // Listening post.
    const post = this.placeConsole(r, 6.6, -27.6, Math.PI, "obslog", "LISTENING POST", pal.accent, "log", "vale-1", "log-vale1", 2.6);
    post.rotation.y = Math.PI;

    // Window sill / handrail.
    box(this.group, 17, 0.08, 0.08, 0, f + 1.05, -36.6, this.mats.standard(0x6f8596, 0.4, 0.8));
    for (let i = 0; i < 9; i++) {
      box(this.group, 0.06, 1.05, 0.06, -8 + i * 2, f + 0.53, -36.6, this.mats.standard(0x3b4a55, 0.5, 0.7));
    }

    // Interact: view and planet alignment.
    this.addInteract("scan", "scan-mainview", 0, f + 1.6, -35.6, 3.4, "mainview", f);
    this.addInteract("scan", "scan-planet", 4.2, f + 1.6, -35.6, 2.6, "planet", f);

    // Ceiling cove.
    box(this.group, 17, 0.08, 0.14, 0, r.ceiling - 0.06, -24.2, this.mats.basic("#8fd0ff"));
    box(this.group, 17, 0.08, 0.14, 0, r.ceiling - 0.06, -36.2, this.mats.basic("#8fd0ff"));
  }

  private buildResearch() {
    const r = ROOM_BY_ID.research;
    const f = r.floor;
    const pal = PALETTES[r.palette];

    // Spectrogram wall.
    this.waveDisplay = waveCanvas("#5fe0b4");
    plane(this.group, 8.6, 3.2, 31, f + 3.1, -9.8, this.mats.screen(this.waveDisplay.texture), 0);
    box(this.group, 9, 3.6, 0.1, 31, f + 3.1, -9.9, this.mats.standard(0x0d1412, 0.6, 0.5));
    this.addInteract("scan", "scan-spectrogram", 31, f + 1.7, -8.8, 3.4, "spectrogram", f);

    // Lab benches along the south wall.
    for (let i = 0; i < 3; i++) {
      const x = 23 + i * 6;
      box(this.group, 4.6, 0.12, 1.1, x, f + 0.95, 8.4, this.mats.standard(0x2a3634, 0.6, 0.4));
      for (const dx of [-2, 2]) box(this.group, 0.1, 0.95, 0.9, x + dx, f + 0.48, 8.4, this.mats.standard(0x1a2321, 0.7, 0.5));
      // Instruments.
      box(this.group, 0.5, 0.35, 0.4, x - 1.2, f + 1.18, 8.3, this.mats.standard(0x3d4a47, 0.5, 0.5));
      box(this.group, 0.3, 0.2, 0.25, x - 1.2, f + 1.46, 8.3, this.mats.basic("#5fe0b4"));
      this.addCollider(x - 2.4, x + 2.4, 7.8, 9, f, f + 1.0, "bench");
    }

    // Specimen tanks.
    for (let i = 0; i < 3; i++) {
      const t = tank(this.mats, 2.3, 0.62, i === 1 ? 0xb48cff : 0x5fe0b4);
      t.position.set(24 + i * 2.1, f, -8.2);
      this.group.add(t);
      this.addCollider(23.3 + i * 2.1, 24.8 + i * 2.1, -8.9, -7.5, f, f + 2.3, "tank");
      const bubbles = t.getObjectByName("bubbles");
      if (bubbles) {
        this.tickers.push((elapsed) => {
          bubbles.position.y = Math.sin(elapsed * 0.7 + i) * 0.08;
          bubbles.rotation.y = elapsed * 0.3;
        });
      }
    }

    // Sample racks and instruments.
    for (let i = 0; i < 2; i++) {
      const rk = rack(this.mats, 1.6, 2, 0.5);
      rk.position.set(40.4, f, -1 + i * 3);
      rk.rotation.y = -Math.PI / 2;
      this.group.add(rk);
    }

    // Holographic projector.
    cyl(this.group, 0.8, 0.9, 0.9, 24, 30, f + 0.45, 2.6, this.mats.standard(0x202a28, 0.5, 0.6));
    cyl(this.group, 0.72, 0.72, 0.02, 24, 30, f + 0.91, 2.6, this.mats.glow("#5fe0b4", 0.4, false));
    const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 1), this.mats.glow("#5fe0b4", 0.16, true));
    orb.position.set(30, f + 1.75, 2.6);
    this.group.add(orb);
    const wire = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.56, 1),
      new THREE.MeshBasicMaterial({ color: 0x8fffd9, wireframe: true, transparent: true, opacity: 0.5, toneMapped: false }),
    );
    wire.position.copy(orb.position);
    this.group.add(wire);
    this.tickers.push((elapsed) => {
      orb.rotation.y = elapsed * 0.2;
      orb.rotation.x = elapsed * 0.13;
      wire.rotation.y = -elapsed * 0.24;
      wire.rotation.z = elapsed * 0.1;
      (wire.material as THREE.MeshBasicMaterial).opacity = 0.35 + Math.sin(elapsed * 1.4) * 0.15;
    });

    // Lab terminal.
    this.placeConsole(r, 34, -7.4, 0, "lab", "XENOLOGY", pal.accent, "terminal", "lab", "term-lab", 2.8);
    // Tuner console.
    this.placeConsole(r, 37, 4.6, -Math.PI / 2, "tuner", "ARRAY TUNER", pal.accent, "tuner", "tuner", "puzzle-tuner", 2.8);

    // Printout on the wall.
    const paper = this.mats.standard(0xdfe6da, 0.95, 0);
    plane(this.group, 0.6, 0.8, 39.4, f + 1.8, -9.72, paper, 0);
    this.addInteract("scan", "scan-printout", 39.4, f + 1.7, -9.2, 2.2, "printout", f);
    // Nyx model.
    const base = box(this.group, 1.2, 0.1, 0.8, 22.4, f + 0.95, -4.4, this.mats.standard(0x3b2f22, 0.7, 0.3));
    void base;
    const nyx = new THREE.Group();
    cyl(nyx, 0.16, 0.16, 0.9, 12, 0, 0, 0, this.mats.standard(0xd7c7a8, 0.5, 0.4), 0, Math.PI / 2);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), this.mats.glass());
    dome.position.set(0.28, 0.02, 0);
    nyx.add(dome);
    nyx.position.set(22.4, f + 1.15, -4.4);
    nyx.rotation.y = 0.6;
    this.group.add(nyx);
    this.addInteract("scan", "scan-cruise", 22.4, f + 1.2, -4.4, 2.2, "cruise", f);
    this.addCollider(21.8, 23.0, -4.8, -4.0, f, f + 1.0, "model");

    // Ceiling track lights.
    for (let i = 0; i < 4; i++) {
      box(this.group, 0.14, 0.1, 2.2, 23 + i * 4, r.ceiling - 0.08, 2, this.mats.basic("#bffbe6"));
    }
  }

  private buildSignal() {
    const r = ROOM_BY_ID.signal;
    const f = r.floor;
    const pal = PALETTES[r.palette];

    // The Choir: suspended sphere with filaments.
    const choir = new THREE.Group();
    choir.userData.noMerge = true;
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(1.25, 32, 24), this.mats.standard(0x4a4258, 0.35, 0.8));
    choir.add(sphere);
    const inner = new THREE.Mesh(new THREE.SphereGeometry(1.05, 24, 16), this.mats.glow("#b48cff", 0.28, true));
    choir.add(inner);
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.55 + i * 0.16, 0.025, 6, 64), this.mats.glow(i === 1 ? "#7ce7ff" : "#b48cff", 0.8));
      ring.rotation.x = Math.PI / 2 + i * 0.4;
      ring.rotation.y = i * 0.7;
      choir.add(ring);
    }
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2;
      const fil = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 1.6, 3), this.mats.basic("#c9b6ff"));
      fil.position.set(Math.cos(angle) * 1.6, Math.sin(angle) * 0.4, Math.sin(angle) * 1.6);
      fil.rotation.z = Math.cos(angle) * 1.1;
      fil.rotation.x = Math.sin(angle) * 1.1;
      choir.add(fil);
    }
    choir.position.set(50, f + 2.7, 0);
    this.group.add(choir);
    this.tickers.push((elapsed) => {
      choir.rotation.y = elapsed * 0.08;
      choir.position.y = f + 2.7 + Math.sin(elapsed * 0.6) * 0.06;
      (inner.material as THREE.MeshBasicMaterial).opacity = 0.2 + Math.sin(elapsed * 1.3) * 0.08;
    });
    this.addInteract("scan", "scan-chantry", 50, f + 1.6, 2.4, 3.2, "chantry", f);

    // Cradle beams.
    for (const dx of [-2.2, 2.2]) {
      box(this.group, 0.16, 4.6, 0.16, 50 + dx, f + 2.3, -3.4, this.mats.standard(0x2b2437, 0.5, 0.7));
    }
    box(this.group, 4.6, 0.16, 0.16, 50, r.ceiling - 0.2, -3.4, this.mats.standard(0x2b2437, 0.5, 0.7));

    // Console rows.
    this.placeConsole(r, 46, 5.9, Math.PI, "choir", "CHOIR ARRAY", pal.accent, "scan", "chantry", "scan-chantry2", 3);
    this.placeConsole(r, 53, 5.9, Math.PI, "signal", "SIGNAL ANALYSIS", pal.trim, "tuner", "tuner", "puzzle-tuner", 3);

    // Safe (L3).
    const safe = new THREE.Group();
    box(safe, 1.1, 1.3, 0.7, 0, 0.65, 0, this.mats.standard(0x2f2a3a, 0.4, 0.8));
    box(safe, 0.9, 1.1, 0.05, 0, 0.65, 0.37, this.mats.standard(0x211d2b, 0.4, 0.75));
    box(safe, 0.18, 0.18, 0.03, 0.28, 0.8, 0.4, this.mats.basic("#b48cff"));
    safe.position.set(57.2, f, -3.8);
    safe.rotation.y = -Math.PI / 2;
    this.group.add(safe);
    this.addInteract("safe", "safe-l3", 56.6, f + 1.0, -3.8, 2.4, "l3", f);

    // Vale's desk with notes.
    box(this.group, 2.4, 0.1, 1.0, 47, f + 0.8, -5.4, this.mats.standard(0x2a2433, 0.6, 0.4));
    for (const dx of [-1, 1]) box(this.group, 0.1, 0.8, 0.8, 47 + dx, f + 0.4, -5.4, this.mats.standard(0x1a1622, 0.7, 0.5));
    plane(this.group, 0.5, 0.66, 47.4, f + 0.86, -5.3, this.mats.standard(0xe4dccb, 0.95, 0), 0.2, -Math.PI / 2);
    this.addInteract("log", "log-vale2", 47, f + 1.1, -4.8, 2.4, "vale-2", f);
    this.addInteract("log", "log-vale3", 46.2, f + 1.1, -4.4, 2.2, "vale-3", f);
    this.addInteract("textlog", "doc-protocol", 57.0, f + 1.6, 4.6, 2.4, "protocol", f);
    plane(this.group, 0.6, 0.8, 57.7, f + 2.3, 4.6, this.mats.standard(0xdfe6da, 0.95, 0), -Math.PI / 2);

    // Airlock panel beside the door.
    box(this.group, 0.12, 0.5, 0.36, 41.8, f + 1.5, 2.6, this.mats.standard(0x1d2430, 0.4, 0.8));
    box(this.group, 0.14, 0.3, 0.24, 41.78, f + 1.55, 2.6, this.mats.basic("#b48cff"));
    this.addInteract("airlock", "airlock-signal", 41.0, f + 1.4, 2.6, 2.4, "signal", f);

    // Ceiling.
    box(this.group, 12, 0.06, 0.12, 50, r.ceiling - 0.06, -5, this.mats.basic("#b48cff"));
  }

  private buildCrew() {
    const r = ROOM_BY_ID.crew;
    const f = r.floor;
    const pal = PALETTES[r.palette];

    // Bunks along the west wall.
    for (let i = 0; i < 4; i++) {
      const bunk = bunkBed(this.mats);
      bunk.position.set(-55.6, f, -7.4 + i * 4.2);
      bunk.rotation.y = Math.PI / 2;
      this.group.add(bunk);
      this.addCollider(-56.6, -54.6, -7.9 + i * 4.2, -6.9 + i * 4.2, f, f + 1.6, "bunk");
      box(this.group, 0.02, 0.24, 0.5, -54.7, f + 2.1, -7.4 + i * 4.2, this.mats.standard(0x201b16, 0.7, 0.4));
    }

    // Lockers along the north wall.
    for (let i = 0; i < 5; i++) {
      const l = locker(this.mats, 0.62, 2.1, i === 2 ? 0x4a4238 : 0x3a3f42);
      l.position.set(-52 + i * 1.6, f, -10.4);
      this.group.add(l);
      this.addCollider(-52.35 + i * 1.6, -51.65 + i * 1.6, -10.7, -10.1, f, f + 2.1, "locker");
    }
    this.addInteract("keypad", "keypad-locker", -48.8, f + 1.4, -9.6, 2.4, "sorel", f);
    this.addInteract("log", "log-sorel2", -52.0, f + 1.5, -10.0, 2.2, "sorel-2", f);

    // Galley along the south wall.
    box(this.group, 8, 0.14, 1.0, -50, f + 0.95, 10.2, this.mats.standard(0x3d3830, 0.65, 0.3));
    box(this.group, 8, 1.0, 0.9, -50, f + 0.5, 10.2, this.mats.standard(0x2b2721, 0.8, 0.2));
    // Kettle.
    cyl(this.group, 0.14, 0.16, 0.24, 12, -47, f + 1.16, 10.2, this.mats.standard(0xa9a49a, 0.4, 0.6));
    // Mugs.
    for (let i = 0; i < 4; i++) cyl(this.group, 0.06, 0.055, 0.11, 10, -52 + i * 0.4, f + 1.08, 10.0, this.mats.standard(0xb9c4c6, 0.8, 0.05));
    // Stove.
    box(this.group, 1.4, 0.1, 0.7, -54.5, f + 1.05, 10.2, this.mats.standard(0x1c1a17, 0.6, 0.4));
    this.addInteract("scan", "scan-mug", -47, f + 1.2, 9.7, 2.0, "mug", f);

    // Mess table.
    cyl(this.group, 1.5, 1.5, 0.1, 24, -50, f + 0.78, 3, this.mats.standard(0x554b3d, 0.8, 0.15));
    cyl(this.group, 0.16, 0.24, 0.78, 10, -50, f + 0.39, 3, this.mats.standard(0x2a2620, 0.6, 0.5));
    for (let i = 0; i < 4; i++) {
      const c = chair(this.mats, 0x3a342c);
      const a = (i / 4) * Math.PI * 2 + 0.4;
      c.position.set(-50 + Math.cos(a) * 2.1, f, 3 + Math.sin(a) * 2.1);
      c.rotation.y = -a + Math.PI / 2;
      this.group.add(c);
    }
    this.addCollider(-51.6, -48.4, 1.4, 4.6, f, f + 0.9, "table");

    // Personal terminal.
    this.placeConsole(r, -44, -6.4, -Math.PI / 2, "quarters", "HABITAT", pal.accent, "terminal", "quarters", "term-quarters", 2.8);

    // Made bunk (Vale).
    plane(this.group, 1.6, 0.7, -58.7, f + 1.4, 6, this.mats.standard(0x6b6354, 0.95, 0.02), Math.PI / 2);
    this.addInteract("scan", "scan-bunk", -55.2, f + 1.4, 6, 2.4, "bunk", f);
    this.addInteract("textlog", "doc-orpheus", -57.6, f + 1.8, 9.2, 2.2, "orpheusnote", f);

    // Windows? Habitat has a porthole.
    const port = new THREE.Mesh(new THREE.CircleGeometry(0.7, 24), this.mats.glass());
    port.position.set(-57.83, f + 2.4, -2);
    port.rotation.y = Math.PI / 2;
    this.group.add(port);
    const portRing = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.08, 8, 32), this.mats.standard(0x4b4438, 0.5, 0.7));
    portRing.position.copy(port.position);
    portRing.rotation.y = Math.PI / 2;
    this.group.add(portRing);

    // Photos / notes.
    for (let i = 0; i < 5; i++) {
      plane(this.group, 0.32, 0.42, -57.82, f + 1.9 + (i % 2) * 0.5, 3 + i * 0.5, this.mats.standard(i % 2 ? 0x8a8272 : 0x6c7468, 0.95, 0), Math.PI / 2);
    }
  }

  private buildCargo() {
    const r = ROOM_BY_ID.cargo;
    const f = r.floor;
    const pal = PALETTES[r.palette];

    // Crate stacks.
    const placements: [number, number, number, number][] = [
      [-7.2, 19.5, 1.3, 0],
      [-7.2, 21.2, 1.3, 0],
      [-6.9, 20.3, 1.0, 1.05],
      [7.0, 20.0, 1.2, 0.3],
      [7.4, 22.4, 1.4, 0],
      [-6.4, 34.5, 1.6, 0.2],
      [-4.6, 35.2, 1.2, 0.6],
      [-4.9, 34.8, 1.0, 1.7],
      [7.6, 33.4, 1.5, 0],
      [8.4, 35.2, 1.1, 1.2],
      [1.6, 36.4, 1.3, 0],
    ];
    for (const [x, z, size, yOff] of placements) {
      const c = crate(this.mats, size, size * 0.85, size * 0.9, 0x4a4438);
      c.position.set(x, f + yOff, z);
      c.rotation.y = (x * 0.7 + z) % 1;
      this.group.add(c);
      this.addCollider(x - size / 2, x + size / 2, z - size / 2, z + size / 2, f, f + size * 0.9 + yOff, "crate");
    }

    // Crate 14-B, with the fuse.
    const crate14 = crate(this.mats, 1.4, 1.1, 1.1, 0x5a4a34);
    crate14.position.set(-2.2, f, 25.4);
    this.group.add(crate14);
    this.addInteract("crate", "crate14", -2.2, f + 1.0, 24.7, 2.6, "crate14", f);
    this.addCollider(-3, -1.4, 24.2, 26.6, f, f + 1.1, "crate");

    // Cargo gantry.
    const beamMat = this.mats.standard(0x3a4046, 0.5, 0.7);
    box(this.group, 20, 0.4, 0.5, 0, f + 5.1, 20, beamMat);
    box(this.group, 20, 0.4, 0.5, 0, f + 5.1, 34, beamMat);
    for (const x of [-9.5, 9.5]) box(this.group, 0.5, 0.4, 14.4, x, f + 5.1, 27, beamMat);
    box(this.group, 0.3, 0.3, 14, 0, f + 4.9, 27, beamMat);
    const hook = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.7, 8), this.mats.standard(0xe0b24a, 0.5, 0.7));
    hook.position.set(-1, f + 4.2, 27);
    hook.rotation.x = Math.PI;
    this.group.add(hook);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 6), this.mats.standard(0x1c1c1c, 0.6, 0.4));
    cable.position.set(-1, f + 4.7, 27);
    this.group.add(cable);

    // Hazard floor markings.
    const hazard = this.mats.hazard(hazardTexture().clone());
    hazard.map!.repeat.set(6, 1);
    plane(this.group, 10, 1.2, 0, f + 0.01, 17.2, hazard, 0, -Math.PI / 2);
    plane(this.group, 1.2, 10, 9.6, f + 0.01, 28, this.mats.hazard(hazardTexture().clone()), 0, -Math.PI / 2);

    // Tarped pallet.
    box(this.group, 2.4, 0.8, 1.8, 5.4, f + 0.4, 28.6, this.mats.standard(0x394038, 0.95, 0.05));
    box(this.group, 2.5, 0.06, 1.9, 5.4, f + 0.83, 28.6, this.mats.standard(0x2b3029, 0.95, 0.05));

    // Cargo terminal.
    // Clear of the engineering bulkhead walkway.
    this.placeConsole(r, -8.4, 30.6, Math.PI / 2, "cargo", "CARGO MANIFEST", pal.accent, "scan", "cargo14", "scan-cargo14", 2.6);
    this.screens.get("cargo")?.draw({
      title: "CARGO",
      subtitle: "MANIFEST",
      accent: pal.accent,
      lines: ["CONTAINERS ....... 212", "CRATE 14-B ....... OPEN", "FUSE 400A ........ 1", "", "> SIGNED: K. ADEYEMI"],
    });
    this.addInteract("log", "log-adeyemi1", 4.2, f + 1.1, 21.4, 2.2, "adeyemi-1", f);
    box(this.group, 0.35, 0.02, 0.45, 4.2, f + 1.08, 21.4, this.mats.basic("#ff9a45"));
  }

  private buildEngineering() {
    const r = ROOM_BY_ID.engineering;
    const f = r.floor;
    const pal = PALETTES[r.palette];

    // Power core.
    const core = new THREE.Group();
    cyl(core, 2.1, 2.3, 0.5, 24, 0, 0.25, 0, this.mats.standard(0x24282c, 0.6, 0.7));
    cyl(core, 1.5, 1.5, 4.4, 24, 0, 2.6, 0, this.mats.standard(0x2e3438, 0.45, 0.8));
    const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffd29a"), toneMapped: false });
    this.corePulse = glowMat;
    cyl(core, 1.25, 1.25, 4.0, 24, 0, 2.6, 0, glowMat);
    for (let i = 0; i < 4; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.7 + i * 0.12, 0.1, 10, 40), this.mats.standard(0x4a5258, 0.4, 0.85));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.8 + i * 1.1;
      core.add(ring);
    }
    for (let i = 0; i < 6; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.6, 0.5), this.mats.standard(0x3a4247, 0.5, 0.7));
      fin.position.set(Math.cos((i / 6) * Math.PI * 2) * 1.9, 2.4, Math.sin((i / 6) * Math.PI * 2) * 1.9);
      fin.rotation.y = -(i / 6) * Math.PI * 2;
      core.add(fin);
    }
    core.position.set(-30, f, 30);
    this.group.add(core);
    this.addCollider(-32.3, -27.7, 27.7, 32.3, f, f + 4.4, "core");
    this.addInteract("scan", "scan-core", -30, f + 1.8, 27.4, 3.4, "reactorcore", f);

    // Breaker cabinet on the west wall.
    const cab = new THREE.Group();
    const cabMat = this.mats.standard(0x2c3236, 0.5, 0.75);
    box(cab, 0.35, 2.2, 2.6, 0, 1.5, 0, cabMat);
    box(cab, 0.06, 1.9, 2.3, 0.2, 1.5, 0, this.mats.standard(0x1b2024, 0.5, 0.7));
    for (let i = 0; i < 4; i++) {
      box(cab, 0.08, 0.16, 0.3, 0.24, 1.05 + i * 0.32, -0.7, this.mats.basic(i === 0 ? "#ffb04a" : "#5f6b70"));
      box(cab, 0.05, 0.05, 0.05, 0.26, 1.05 + i * 0.32, 0.9, this.mats.basic("#ff7043"));
    }
    const caution = this.mats.hazard(hazardTexture().clone());
    caution.map!.repeat.set(1, 2);
    box(cab, 0.02, 0.3, 2.5, 0.19, 2.75, 0, caution);
    cab.position.set(-39.5, f, 24);
    this.group.add(cab);
    this.addInteract("breaker", "breaker-panel", -38.6, f + 1.4, 24, 2.8, "main", f);

    // Engineering terminal.
    this.placeConsole(r, -22.5, 37.4, Math.PI, "engineering", "POWER GRID", pal.accent, "terminal", "engineering", "term-engineering", 3);
    this.addInteract("log", "log-adeyemi2", -24.5, f + 1.2, 37.0, 2.2, "adeyemi-2", f);

    // Coolant tanks.
    for (let i = 0; i < 2; i++) {
      const t = tank(this.mats, 2.8, 0.8, 0xffb04a);
      t.position.set(-36.4 + i * 2.2, f, 37.2);
      this.group.add(t);
      this.addCollider(-37.3 + i * 2.2, -35.5 + i * 2.2, 36.3, 38.1, f, f + 2.8, "tank");
    }

    // Pipes overhead.
    const pipeMat = this.mats.standard(0x5c6468, 0.45, 0.8);
    for (let i = 0; i < 4; i++) {
      pipe(this.group, new THREE.Vector3(-38, f + 4.6 - i * 0.18, 19.6 + i * 0.5), new THREE.Vector3(-17, f + 4.6 - i * 0.18, 19.6 + i * 0.5), 0.12, pipeMat, 8);
    }
    for (let i = 0; i < 3; i++) {
      pipe(this.group, new THREE.Vector3(-38.4, f + 0.5, 26 + i * 1.2), new THREE.Vector3(-38.4, f + 4.0, 26 + i * 1.2), 0.09, this.mats.standard(0x8a6a3a, 0.5, 0.7), 8);
    }
    // Wall conduit.
    for (let i = 0; i < 5; i++) {
      box(this.group, 0.12, 0.12, 20, -39.7, f + 3.5, 29, this.mats.standard(0x3d4549, 0.5, 0.7));
    }

    // Workbench.
    box(this.group, 3.4, 0.12, 1.2, -27, f + 0.95, 38.6, this.mats.standard(0x3a4038, 0.7, 0.4));
    for (const dx of [-1.4, 1.4]) box(this.group, 0.12, 0.95, 1.0, -27 + dx, f + 0.48, 38.6, this.mats.standard(0x24282a, 0.7, 0.5));
    box(this.group, 0.5, 0.1, 0.25, -26.4, f + 1.05, 38.4, this.mats.standard(0x8a8f92, 0.4, 0.8));
    box(this.group, 0.4, 0.08, 0.2, -27.6, f + 1.05, 38.5, this.mats.standard(0x6a5a44, 0.7, 0.4));
    this.addCollider(-28.8, -25.2, 38, 39.2, f, f + 1.0, "bench");

    // Floor markings around the core.
    const ring = new THREE.Mesh(new THREE.RingGeometry(3.4, 3.6, 48), this.mats.basic("#ffb04a"));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(-30, f + 0.012, 30);
    this.group.add(ring);

    // Signage.
    const stencil = stencilTexture("POWER DECK", "rgba(255,190,120,0.4)", 60);
    plane(this.group, 8, 2, -28, f + 3.4, 18.18, new THREE.MeshBasicMaterial({ map: stencil, transparent: true, toneMapped: false, opacity: 0.6 }), 0);
  }

  private buildTunnels() {
    const pal = PALETTES.tunnel;
    const pipeMat = this.mats.standard(0x4a544e, 0.6, 0.65);
    const cableMat = this.mats.standard(0x23282a, 0.8, 0.2);
    for (const room of ROOMS.filter((room) => room.kind === "tunnel")) {
      const f = room.floor;
      const cx = (room.x0 + room.x1) / 2;
      const cz = (room.z0 + room.z1) / 2;
      const w = room.x1 - room.x0;
      const d = room.z1 - room.z0;
      // Pipes and conduits along the ceiling.
      for (let i = 0; i < 3; i++) {
        const off = -0.5 + i * 0.4;
        if (w > d) {
          pipe(this.group, new THREE.Vector3(room.x0, f + 2.5 - i * 0.06, cz + off), new THREE.Vector3(room.x1, f + 2.5 - i * 0.06, cz + off), 0.08, pipeMat, 6);
          pipe(this.group, new THREE.Vector3(room.x0, f + 2.2 - i * 0.05, cz - 0.7), new THREE.Vector3(room.x1, f + 2.2 - i * 0.05, cz - 0.7), 0.03, cableMat, 5);
        } else {
          pipe(this.group, new THREE.Vector3(cx + off, f + 2.5 - i * 0.06, room.z0), new THREE.Vector3(cx + off, f + 2.5 - i * 0.06, room.z1), 0.08, pipeMat, 6);
          pipe(this.group, new THREE.Vector3(cx - 0.7, f + 2.2 - i * 0.05, room.z0), new THREE.Vector3(cx - 0.7, f + 2.2 - i * 0.05, room.z1), 0.03, cableMat, 5);
        }
      }
      // Junction boxes.
      if (w > 4) {
        for (let x = room.x0 + 4; x < room.x1 - 2; x += 9) {
          box(this.group, 0.5, 0.6, 0.18, x, f + 1.6, room.z0 + 0.2, this.mats.standard(0x2d3633, 0.6, 0.5));
          box(this.group, 0.1, 0.1, 0.04, x + 0.1, f + 1.7, room.z0 + 0.3, this.mats.basic("#ff5a4a"));
        }
      }
      // Hazard posts.
      for (const [x, z] of [
        [room.x0 + 1, room.z0 + 1],
        [room.x1 - 1, room.z1 - 1],
      ]) {
        box(this.group, 0.12, 2.4, 0.12, x, f + 1.2, z, this.mats.standard(pal.trim, 0.6, 0.5));
      }
      void w;
      void d;
    }

    // Petrov's slate in the spine.
    const slate = box(this.group, 0.34, 0.03, 0.44, -4.5, -6.0, 0.4, this.mats.basic("#ff5a4a"));
    void slate;
    this.addInteract("log", "log-petrov", -4.5, -5.2, 0.4, 2.2, "petrov-1", -6.2);

    // Junction 7 signage.
    const stencil = stencilTexture("JUNCTION 7", "rgba(255,140,120,0.35)", 52);
    plane(
      this.group,
      3.4,
      0.9,
      -14,
      -4.9,
      1.48,
      new THREE.MeshBasicMaterial({ map: stencil, transparent: true, toneMapped: false, opacity: 0.7 }),
      Math.PI,
    );
  }

  private buildReactor() {
    const r = ROOM_BY_ID.reactor;
    const f = r.floor;
    const pal = PALETTES[r.palette];
    const cx = 21;
    const cz = 12;

    // Raised dais with the view port.
    cyl(this.group, 5.4, 5.6, 0.32, 48, cx, f + 0.16, cz, this.mats.standard(0x1b2030, 0.5, 0.7));
    const portCanvas = document.createElement("canvas");
    portCanvas.width = 512;
    portCanvas.height = 512;
    const pctx = portCanvas.getContext("2d")!;
    const portTex = new THREE.CanvasTexture(portCanvas);
    portTex.colorSpace = THREE.SRGBColorSpace;
    this.portTexture = portTex;
    this.tickers.push((elapsed) => {
      const grad = pctx.createRadialGradient(256, 256, 10, 256, 256, 250);
      grad.addColorStop(0, "#0a2a38");
      grad.addColorStop(0.55, "#071a26");
      grad.addColorStop(1, "#030a10");
      pctx.fillStyle = grad;
      pctx.fillRect(0, 0, 512, 512);
      pctx.globalAlpha = 0.5;
      for (let i = 0; i < 9; i++) {
        pctx.strokeStyle = i % 2 ? "rgba(140,220,230,0.35)" : "rgba(90,160,200,0.25)";
        pctx.lineWidth = 2 + (i % 3);
        pctx.beginPath();
        for (let x = 0; x < 512; x += 8) {
          const y = 60 + i * 46 + Math.sin(x * 0.02 + elapsed * 0.25 + i) * 14;
          if (x === 0) pctx.moveTo(x, y);
          else pctx.lineTo(x, y);
        }
        pctx.stroke();
      }
      pctx.globalAlpha = 0.35;
      pctx.fillStyle = "rgba(210,235,245,0.6)";
      for (let i = 0; i < 90; i++) {
        pctx.fillRect((i * 73 + elapsed * 4) % 512, (i * 131) % 512, 14, 2);
      }
      pctx.globalAlpha = 1;
      portTex.needsUpdate = true;
    });
    const port = new THREE.Mesh(new THREE.CircleGeometry(3.1, 48), this.mats.screen(portTex));
    port.rotation.x = -Math.PI / 2;
    port.position.set(cx, f + 0.33, cz);
    this.group.add(port);
    const portRing = new THREE.Mesh(new THREE.TorusGeometry(3.15, 0.12, 10, 48), this.mats.basic("#ffc46b"));
    portRing.rotation.x = -Math.PI / 2;
    portRing.position.set(cx, f + 0.34, cz);
    this.group.add(portRing);

    // The array.
    const array = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const radius = 2.1 + i * 1.05;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.12, 10, 64),
        this.mats.standard(0x3b4657, 0.35, 0.9),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 2.4 + i * 0.25;
      array.add(ring);
      this.arrayRings.push(ring);
      // Emissive segments.
      for (let s = 0; s < 8; s++) {
        const seg = new THREE.Mesh(
          new THREE.BoxGeometry(0.42, 0.06, 0.18),
          this.mats.basic(i === 0 ? "#ffc46b" : i === 1 ? "#7fa8ff" : "#cbd6ff"),
        );
        const a = (s / 8) * Math.PI * 2;
        seg.position.set(Math.cos(a) * radius, 2.4 + i * 0.25, Math.sin(a) * radius);
        seg.rotation.y = -a;
        array.add(seg);
      }
      // Spokes.
      for (let s = 0; s < 4; s++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(radius * 2, 0.05, 0.08), this.mats.standard(0x2c3644, 0.4, 0.85));
        spoke.rotation.y = (s / 4) * Math.PI;
        spoke.position.y = 2.4 + i * 0.25;
        array.add(spoke);
      }
    }
    const lens = new THREE.Mesh(new THREE.CircleGeometry(2.0, 48), this.mats.glow("#ffc46b", 0.18));
    lens.rotation.x = Math.PI / 2;
    lens.position.y = 2.4;
    array.add(lens);
    array.position.set(cx, f, cz);
    this.group.add(array);
    this.arrayGroup = array;
    this.addInteract("scan", "scan-array", cx, f + 1.6, cz + 4.0, 3.6, "array", f);

    // Array control console.
    this.placeConsole(r, 12.4, 12, Math.PI / 2, "array", "ARRAY ALIGNMENT", pal.accent, "array-control", "array", "puzzle-array", 3);
    // Coolant console.
    this.placeConsole(r, 12.4, 6.6, Math.PI / 2, "coolant", "COOLANT LOOP", pal.accent, "valves", "coolant", "puzzle-valves", 3);
    // Final transmitter.
    this.placeConsole(r, 30.4, 12, -Math.PI / 2, "transmit", "ORPHEUS UPLINK", "#ffc46b", "array-final", "transmit", "puzzle-final", 3.2);
    this.addInteract("ending", "ending-console", 31.2, f + 1.4, 12, 3.0, "final", f);

    // E-6 terminal.
    this.placeConsole(r, 14.6, 19.6, 0, "e6", "AUXILIARY LOG", "#b48cff", "log", "e6", "log-e6", 2.6);
    this.addInteract("textlog", "doc-arraylog", 17.4, f + 1.6, 21.2, 2.4, "arraylog", f);

    // Gantry and cables.
    const beamMat = this.mats.standard(0x2a3242, 0.5, 0.8);
    for (const x of [9.4, 32.6]) box(this.group, 0.4, 4, 0.4, x, f + 2, 5, beamMat);
    box(this.group, 23.6, 0.4, 0.4, 21, f + 3.9, 5, beamMat);
    for (let i = 0; i < 7; i++) {
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.4, 5), this.mats.standard(0x161b26, 0.7, 0.4));
      cable.position.set(12.5 + i * 2.6, f + 2.7, 20.5);
      this.group.add(cable);
    }
    // Warning stencil.
    const stencil = stencilTexture("ORPHEUS ARRAY — RESTRICTED", "rgba(255,196,107,0.4)", 44);
    plane(
      this.group,
      11,
      1.4,
      21,
      f + 2.9,
      21.83,
      new THREE.MeshBasicMaterial({ map: stencil, transparent: true, toneMapped: false, opacity: 0.7 }),
      Math.PI,
    );

    // Coolant pipes.
    for (let i = 0; i < 3; i++) {
      pipe(
        this.group,
        new THREE.Vector3(8.3, f + 0.6 + i * 0.3, 4),
        new THREE.Vector3(8.3, f + 0.6 + i * 0.3, 20),
        0.1,
        this.mats.standard(0x8a6a3a, 0.5, 0.75),
        8,
      );
    }
  }

  /* ---------------------------------------------------------------- dust */

  private buildDust() {
    const count = 900;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const room = ROOMS[i % ROOMS.length];
      positions[i * 3] = room.x0 + Math.random() * (room.x1 - room.x0);
      positions[i * 3 + 1] = room.floor + 0.2 + Math.random() * (room.ceiling - room.floor - 0.4);
      positions[i * 3 + 2] = room.z0 + Math.random() * (room.z1 - room.z0);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xbfd8e6,
      size: 0.016,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    this.dust = new THREE.Points(geo, mat);
    this.group.add(this.dust);
  }

  /* ---------------------------------------------------------------- update */

  update(dt: number, elapsed: number, opts: { powered: boolean; ending: boolean }) {
    // Doors.
    for (const door of this.doors) {
      const speed = door.spec.heavy ? 2.2 : 4.2;
      if (door.open !== door.target) {
        const dir = Math.sign(door.target - door.open);
        door.open += dir * Math.min(Math.abs(door.target - door.open), dt * speed);
        this.updateDoorLeaves(door);
      }
      door.collider.enabled = door.open < 0.55;
      const color = door.open > 0.9 ? "#5fe0b4" : door.spec.access > 0 ? "#ffb04a" : "#7fd8ff";
      door.status.color.set(color).multiplyScalar(0.55 + 0.45 * (1 - door.open));
    }

    // Lights.
    for (const room of ROOMS) {
      const lights = this.roomLights.get(room.id) ?? [];
      const base = opts.powered ? 1 : room.damaged ? 0.42 : 0.55;
      const flicker = room.damaged || !opts.powered ? 0.8 + Math.sin(elapsed * 13 + room.z0) * 0.12 + Math.sin(elapsed * 2.1) * 0.08 : 1;
      for (const light of lights) {
        light.intensity = (light.userData.base as number) * base * flicker;
        if (!opts.powered && room.damaged) light.color.copy(light.userData.baseColor as THREE.Color).lerp(new THREE.Color("#ff9a6a"), 0.55);
        else light.color.copy(light.userData.baseColor as THREE.Color);
      }
      const strip = this.stripMats.get(room.id);
      if (strip) {
        const pal = PALETTES[room.palette];
        if (room.kind === "tunnel") {
          strip.color.set(room.damaged && !opts.powered ? "#ff5a4a" : pal.light).multiplyScalar(opts.powered ? 0.9 : 0.4);
        } else if (!opts.powered) {
          strip.color.set(room.damaged ? "#d17a4a" : "#7fa6bd").multiplyScalar(0.7);
        } else {
          strip.color.set(pal.light).multiplyScalar(room.damaged ? 0.72 + Math.sin(elapsed * 9) * 0.06 : 1);
        }
      }
    }

    // The array wakes up.
    this.arrayActive = opts.ending;
    if (this.arrayRings.length) {
      this.arrayRings.forEach((ring, i) => {
        ring.rotation.z += dt * (this.arrayActive ? 0.5 + i * 0.25 : 0.02);
      });
    }
    if (this.corePulse) {
      const base = opts.powered ? 1 : 0.28;
      this.corePulse.color.set("#ffd29a").multiplyScalar(base * (0.82 + Math.sin(elapsed * 2.4) * 0.12));
    }
    if (this.holo) this.holo.rotation.y = elapsed * 0.22;

    // Emergency lamps.
    for (const lamp of this.emergencyMats) {
      const a = 0.35 + Math.abs(Math.sin(elapsed * 1.4)) * 0.65;
      lamp.mat.color.copy(lamp.color).multiplyScalar(a * (opts.powered ? 0.45 : 1));
    }

    for (const fn of this.tickers) fn(elapsed, dt);
    if (this.waveDisplay) this.waveDisplay.update(elapsed);
    if (this.dust) {
      this.dust.rotation.y = Math.sin(elapsed * 0.03) * 0.05;
      this.dust.position.y = Math.sin(elapsed * 0.12) * 0.15;
    }
  }

  private updateDoorLeaves(door: DoorRuntime) {
    const horizontal = door.spec.axis === "z";
    const w = door.spec.width;
    door.leaves.forEach((leaf, i) => {
      const sign = i === 0 ? -1 : 1;
      if (horizontal) {
        leaf.position.x = sign * (w / 4 + (door.open * w) / 2);
      } else {
        leaf.position.z = sign * (w / 4 + (door.open * w) / 2);
      }
    });
  }

  openDoor(id: string) {
    const door = this.doors.find((d) => d.spec.id === id);
    if (door) door.target = 1;
  }

  closeDoor(id: string) {
    const door = this.doors.find((d) => d.spec.id === id);
    if (door) door.target = 0;
  }

  getDoor(id: string) {
    return this.doors.find((d) => d.spec.id === id) ?? null;
  }

  setScreen(id: string, spec: Parameters<ScreenHandle["draw"]>[0]) {
    this.screens.get(id)?.draw(spec);
  }

  setHatchOpen(id: string, open: boolean) {
    const hatch = this.hatches.find((h) => h.spec.id === id);
    if (hatch) hatch.target = open ? 1 : 0;
  }

  updateHatch(id: string, dt: number) {
    const hatch = this.hatches.find((h) => h.spec.id === id);
    if (!hatch) return;
    const dir = Math.sign(hatch.target - hatch.open);
    hatch.lid.position.y = hatch.spec.topY + 0.03 + hatch.open * 0.02;
    hatch.lid.rotation.z = hatch.open * 1.1;
    hatch.open += dir * Math.min(Math.abs(hatch.target - hatch.open), dt * 2);
  }

  dispose() {
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const m = obj.material;
        if (Array.isArray(m)) m.forEach((mm) => mm.dispose());
        else m.dispose();
      }
    });
    this.mats.dispose();
  }
}
