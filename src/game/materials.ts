import * as THREE from "three";

/** Shared material library. Keeps draw calls and shader programs down. */
export class MatLib {
  private cache = new Map<string, THREE.Material>();

  standard(color: string | number, roughness = 0.6, metalness = 0.55, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) {
    const key = `s:${String(color)}:${roughness}:${metalness}:${JSON.stringify(extra)}`;
    const found = this.cache.get(key);
    if (found) return found as THREE.MeshStandardMaterial;
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(color),
      roughness,
      metalness,
      ...extra,
    });
    this.cache.set(key, mat);
    return mat;
  }

  textured(map: THREE.Texture, roughness = 0.72, metalness = 0.45, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) {
    const key = `t:${map.uuid}:${roughness}:${metalness}:${JSON.stringify(extra)}`;
    const found = this.cache.get(key);
    if (found) return found as THREE.MeshStandardMaterial;
    const mat = new THREE.MeshStandardMaterial({
      map,
      roughness,
      metalness,
      color: 0xffffff,
      ...extra,
    });
    this.cache.set(key, mat);
    return mat;
  }

  basic(color: string | number) {
    const key = `b:${String(color)}`;
    const found = this.cache.get(key);
    if (found) return found as THREE.MeshBasicMaterial;
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color) });
    this.cache.set(key, mat);
    return mat;
  }

  glow(color: string | number, opacity = 1, additive = true) {
    const key = `g:${String(color)}:${opacity}:${additive}`;
    const found = this.cache.get(key);
    if (found) return found as THREE.MeshBasicMaterial;
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color),
      transparent: opacity < 1,
      opacity,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      depthWrite: opacity >= 1,
      toneMapped: false,
    });
    this.cache.set(key, mat);
    return mat;
  }

  hazard(map: THREE.Texture) {
    return this.textured(map, 0.85, 0.25);
  }

  screen(map: THREE.Texture) {
    const key = `sc:${map.uuid}`;
    const found = this.cache.get(key);
    if (found) return found as THREE.MeshBasicMaterial;
    const mat = new THREE.MeshBasicMaterial({
      map,
      toneMapped: false,
      color: 0xffffff,
    });
    this.cache.set(key, mat);
    return mat;
  }

  glass() {
    const key = "glass";
    const found = this.cache.get(key);
    if (found) return found as THREE.MeshPhysicalMaterial;
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0x8fb6cc,
      transparent: true,
      opacity: 0.08,
      roughness: 0.05,
      metalness: 0.6,
      envMapIntensity: 1.2,
      clearcoat: 1,
      clearcoatRoughness: 0.1,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.cache.set(key, mat);
    return mat;
  }

  dispose() {
    for (const mat of this.cache.values()) mat.dispose();
    this.cache.clear();
  }
}
