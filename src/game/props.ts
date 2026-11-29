import * as THREE from "three";
import type { MatLib } from "./materials";
import type { ScreenHandle } from "./textures";
import { hazardTexture, stencilRound } from "./textures";

/* Small reusable prop builders. Everything is composed from boxes, cylinders
 * and planes so the station can be built in a few hundred draw calls. */

export function box(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  rotY = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function cyl(
  parent: THREE.Object3D,
  rTop: number,
  rBottom: number,
  h: number,
  seg: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  rotZ = 0,
  rotX = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, seg), mat);
  mesh.position.set(x, y, z);
  mesh.rotation.z = rotZ;
  mesh.rotation.x = rotX;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function plane(
  parent: THREE.Object3D,
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  rotY = 0,
  rotX = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  mesh.rotation.x = rotX;
  parent.add(mesh);
  return mesh;
}

export function pipe(
  parent: THREE.Object3D,
  from: THREE.Vector3,
  to: THREE.Vector3,
  radius: number,
  mat: THREE.Material,
  segments = 8,
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(to, from);
  const len = dir.length();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, segments), mat);
  mesh.position.copy(from).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  parent.add(mesh);
  return mesh;
}

/** A desk console with an angled glowing screen and a row of keys. */
export function consoleDesk(
  mats: MatLib,
  screen: ScreenHandle,
  w = 1.9,
  h = 1.1,
  d = 0.85,
): THREE.Group {
  const group = new THREE.Group();
  const body = mats.standard(0x2b3238, 0.42, 0.75);
  const trim = mats.standard(0x0f1317, 0.7, 0.4);
  box(group, w, h * 0.92, d, 0, h * 0.46, 0, body);
  box(group, w * 0.96, 0.08, d * 1.05, 0, h * 0.95, -0.02, trim);
  // Screen.
  const panel = plane(group, w * 0.82, w * 0.46, 0, h * 1.12, -d * 0.18, mats.screen(screen.texture), 0, -0.22);
  panel.position.z = -d * 0.1;
  panel.position.y = h * 1.16;
  // Frame.
  box(group, w * 0.9, w * 0.54, 0.05, 0, h * 1.15, -d * 0.16, trim, 0).rotation.x = -0.22;
  // Keys.
  for (let i = 0; i < 12; i++) {
    box(group, 0.06, 0.02, 0.05, -w * 0.36 + i * 0.065, h * 0.99, d * 0.12, mats.basic(0x8fd8ff));
  }
  // Little status lights.
  for (let i = 0; i < 4; i++) {
    const c = i === 0 ? 0x6fe8b0 : i === 1 ? 0x8fd8ff : 0xffb04a;
    box(group, 0.03, 0.03, 0.02, w * 0.36 - i * 0.08, h * 0.86, d * 0.44, mats.basic(c));
  }
  return group;
}

export function crate(mats: MatLib, w = 1.1, h = 0.9, d = 0.9, color = 0x4b4436): THREE.Group {
  const g = new THREE.Group();
  const body = mats.standard(color, 0.78, 0.35);
  const trim = mats.standard(0x22201c, 0.85, 0.3);
  box(g, w, h, d, 0, h / 2, 0, body);
  box(g, w * 1.02, 0.06, d * 1.02, 0, h * 0.12, 0, trim);
  box(g, w * 1.02, 0.06, d * 1.02, 0, h * 0.88, 0, trim);
  // Hazard tape on one face.
  const tape = mats.hazard(hazardTexture());
  plane(g, w * 0.7, 0.14, 0, h * 0.5, d / 2 + 0.005, tape);
  plane(g, w * 0.7, 0.14, 0, h * 0.5, -d / 2 - 0.005, tape, Math.PI);
  // Round stencil.
  plane(g, 0.26, 0.26, w * 0.28, h * 0.62, d / 2 + 0.004, mats.standard(0xffffff, 1, 0, { map: stencilRound("14"), transparent: true }));
  return g;
}

export function chair(mats: MatLib, color = 0x2a3036): THREE.Group {
  const g = new THREE.Group();
  const mat = mats.standard(color, 0.7, 0.4);
  const metal = mats.standard(0x15191d, 0.5, 0.8);
  box(g, 0.5, 0.08, 0.5, 0, 0.48, 0, mat);
  box(g, 0.5, 0.6, 0.08, 0, 0.82, -0.22, mat);
  cyl(g, 0.05, 0.05, 0.42, 8, 0, 0.25, 0, metal);
  cyl(g, 0.28, 0.3, 0.05, 12, 0, 0.03, 0, metal);
  box(g, 0.07, 0.5, 0.07, 0, 0.62, 0.24, metal);
  return g;
}

export function bench(mats: MatLib, w = 2, color = 0x3a3430): THREE.Group {
  const g = new THREE.Group();
  const mat = mats.standard(color, 0.8, 0.2);
  const metal = mats.standard(0x1a1c1e, 0.5, 0.8);
  box(g, w, 0.12, 0.55, 0, 0.45, 0, mat);
  box(g, w, 0.08, 0.16, 0, 0.72, -0.22, mat);
  box(g, 0.08, 0.42, 0.5, -w / 2 + 0.12, 0.22, 0, metal);
  box(g, 0.08, 0.42, 0.5, w / 2 - 0.12, 0.22, 0, metal);
  return g;
}

export function bunkBed(mats: MatLib): THREE.Group {
  const g = new THREE.Group();
  const metal = mats.standard(0x2a2c2e, 0.55, 0.8);
  const linen = mats.standard(0xb9b2a2, 0.95, 0.02);
  const blanket = mats.standard(0x5d5f55, 0.95, 0.02);
  box(g, 2, 0.1, 0.95, 0, 0.42, 0, metal);
  box(g, 2, 0.1, 0.95, 0, 1.42, 0, metal);
  box(g, 1.9, 0.14, 0.85, 0, 0.52, 0, linen);
  box(g, 1.9, 0.14, 0.85, 0, 1.52, 0, linen);
  box(g, 1.2, 0.08, 0.8, 0.3, 0.62, 0, blanket);
  box(g, 0.7, 0.12, 0.32, -0.58, 0.65, 0, mats.standard(0xd8d2c4, 0.95, 0));
  box(g, 0.06, 1.6, 0.06, -1, 0.8, -0.42, metal);
  box(g, 0.06, 1.6, 0.06, 1, 0.8, -0.42, metal);
  box(g, 0.06, 1.6, 0.06, -1, 0.8, 0.42, metal);
  box(g, 0.06, 1.6, 0.06, 1, 0.8, 0.42, metal);
  return g;
}

export function locker(mats: MatLib, w = 0.6, h = 2, color = 0x3a3f42): THREE.Group {
  const g = new THREE.Group();
  const body = mats.standard(color, 0.5, 0.7);
  const door = mats.standard(0x2a2f33, 0.45, 0.75);
  box(g, w, h, 0.5, 0, h / 2, 0, body);
  box(g, w * 0.9, h * 0.94, 0.03, 0, h / 2, 0.26, door);
  box(g, 0.05, 0.16, 0.02, w * 0.3, h * 0.52, 0.28, mats.basic(0xffb04a));
  for (let i = 0; i < 4; i++) box(g, w * 0.7, 0.02, 0.01, 0, h * 0.72 + i * 0.06, 0.285, mats.basic(0x0a0d10));
  return g;
}

export function cryoPod(mats: MatLib, open: boolean, index = 1): THREE.Group {
  const g = new THREE.Group();
  const shell = mats.standard(0x93a3a4, 0.42, 0.7);
  const dark = mats.standard(0x1d2426, 0.6, 0.6);
  const glass = mats.glass();
  box(g, 1.0, 0.55, 2.3, 0, 0.5, 0, dark);
  box(g, 1.02, 0.14, 2.32, 0, 0.86, 0, shell);
  // Body trough.
  box(g, 0.8, 0.22, 2.0, 0, 0.94, 0, mats.standard(0x2c3436, 0.7, 0.3));
  // Lid: hinged open on the occupied pod.
  const lid = new THREE.Group();
  const lidMesh = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.16, 2.28), shell);
  lidMesh.position.set(0, 0.1, 1.14);
  lid.add(lidMesh);
  const window = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.05, 1.7), glass);
  window.position.set(0, 0.2, 1.14);
  lid.add(window);
  lid.position.set(0, 0.95, -1.14);
  lid.rotation.x = open ? -0.64 : 0;
  g.add(lid);
  // Emissive rim and bay number.
  box(g, 0.9, 0.03, 0.03, 0, 0.9, 1.13, mats.basic(open ? 0x66e8d4 : 0x2b6c72));
  box(g, 0.06, 0.06, 0.02, 0.34, 1.12, 1.16, mats.basic(open ? 0x66e8d4 : 0x2b6c72));
  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), mats.standard(0xffffff, 1, 0, { map: stencilRound(String(index).padStart(2, "0")), transparent: true }));
  label.position.set(0, 0.62, 1.162);
  g.add(label);
  // Frost.
  box(g, 0.86, 0.02, 1.9, 0, 1.0, 0.1, mats.standard(0xdfeff0, 0.9, 0));
  return g;
}

export function tank(mats: MatLib, h = 2.4, r = 0.6, glowColor = 0x5fe0b4): THREE.Group {
  const g = new THREE.Group();
  const metal = mats.standard(0x3a4245, 0.4, 0.8);
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x8fd8c8,
    transparent: true,
    opacity: 0.14,
    roughness: 0.1,
    metalness: 0.1,
    side: THREE.DoubleSide,
  });
  cyl(g, r, r, h, 16, 0, h / 2, 0, glass);
  cyl(g, r * 1.04, r * 1.04, 0.12, 16, 0, h - 0.06, 0, metal);
  cyl(g, r * 1.04, r * 1.04, 0.12, 16, 0, 0.06, 0, metal);
  cyl(g, r * 0.8, r * 0.1, 0.9, 10, 0, h * 0.3, 0, mats.basic(glowColor));
  const bubbles = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const b = new THREE.Mesh(
      new THREE.SphereGeometry(0.03 + Math.random() * 0.03, 6, 5),
      mats.glow(glowColor, 0.7),
    );
    b.position.set((Math.random() - 0.5) * r, Math.random() * h, (Math.random() - 0.5) * r);
    bubbles.add(b);
  }
  bubbles.name = "bubbles";
  g.add(bubbles);
  return g;
}

export function rack(mats: MatLib, w = 2.2, h = 2.1, d = 0.7): THREE.Group {
  const g = new THREE.Group();
  const metal = mats.standard(0x24282c, 0.55, 0.7);
  box(g, w, h, d, 0, h / 2, 0, metal);
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 5; col++) {
      const on = (row * 5 + col) % 3 !== 0;
      box(
        g,
        w / 5.6,
        0.05,
        0.02,
        -w / 2 + 0.28 + col * (w / 5.2),
        h - 0.2 - row * 0.28,
        d / 2 + 0.01,
        mats.basic(on ? 0x7fe8c8 : 0x1d2b2b),
      );
    }
  }
  return g;
}
