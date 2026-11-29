import * as THREE from "three";

/* Everything outside the hull: stars, the nebula, the sun and Thalassa. */

const skyVert = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const skyFrag = /* glsl */ `
  varying vec3 vDir;
  uniform float uTime;

  float hash13(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  float vnoise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float n000 = hash13(i);
    float n100 = hash13(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash13(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash13(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash13(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash13(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash13(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash13(i + vec3(1.0, 1.0, 1.0));
    return mix(
      mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
      mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
      f.z
    );
  }

  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) {
      v += a * vnoise(p);
      p *= 2.03;
      a *= 0.5;
    }
    return v;
  }

  float starLayer(vec3 dir, float density, float scale) {
    vec3 p = dir * scale;
    vec3 id = floor(p);
    vec3 f = fract(p) - 0.5;
    float h = hash13(id);
    if (h < density) return 0.0;
    float d = length(f);
    float core = smoothstep(0.16, 0.0, d);
    float twinkle = 0.55 + 0.45 * sin(uTime * (0.4 + h * 2.4) + h * 40.0);
    return core * (0.35 + 0.65 * h) * twinkle;
  }

  void main() {
    vec3 dir = normalize(vDir);
    float neb = fbm(dir * 2.4 + vec3(0.0, uTime * 0.004, 0.0));
    float neb2 = fbm(dir * 5.1 - vec3(uTime * 0.003, 0.0, 0.0));
    float band = pow(max(0.0, 1.0 - abs(dir.y * 1.4 + dir.x * 0.35)), 6.0);

    vec3 col = vec3(0.006, 0.011, 0.022);
    col += vec3(0.05, 0.035, 0.11) * pow(neb, 2.6) * 0.55;
    col += vec3(0.02, 0.07, 0.09) * pow(neb2, 3.0) * 0.4;
    col += vec3(0.05, 0.06, 0.10) * band * 0.35;

    float stars = starLayer(dir, 0.972, 260.0);
    stars += starLayer(dir, 0.99, 620.0) * 0.7;
    stars += starLayer(dir, 0.9985, 130.0) * 1.4;
    vec3 starCol = mix(vec3(0.65, 0.8, 1.0), vec3(1.0, 0.9, 0.78), hash13(floor(dir * 240.0)));
    col += starCol * stars * 1.5;

    gl_FragColor = vec4(col, 1.0);
  }
`;

const planetVert = /* glsl */ `
  varying vec3 vNormalW;
  varying vec3 vPosW;
  varying vec3 vPosL;
  void main() {
    vPosL = position;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vPosW = world.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const planetFrag = /* glsl */ `
  varying vec3 vNormalW;
  varying vec3 vPosW;
  varying vec3 vPosL;
  uniform vec3 uSunDir;
  uniform float uTime;
  uniform float uBloom;

  float hash13(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  float vnoise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = mix(mix(hash13(i), hash13(i + vec3(1,0,0)), f.x),
                  mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), f.x), f.y);
    float b = mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), f.x),
                  mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), f.x), f.y);
    return mix(a, b, f.z);
  }
  float fbm(vec3 p) {
    float v = 0.0; float amp = 0.5;
    for (int i = 0; i < 6; i++) { v += amp * vnoise(p); p *= 2.07; amp *= 0.5; }
    return v;
  }

  void main() {
    vec3 p = normalize(vPosL);
    vec3 n = normalize(vNormalW);
    vec3 viewDir = normalize(cameraPosition - vPosW);

    // Ocean surface: slow bands, two current systems.
    float warped = fbm(p * 3.2 + vec3(0.0, uTime * 0.006, 0.0));
    float currents = fbm(p * 8.0 + warped * 1.6);
    vec3 deep = vec3(0.008, 0.028, 0.062);
    vec3 shallow = vec3(0.02, 0.16, 0.20);
    vec3 ocean = mix(deep, shallow, smoothstep(0.35, 0.85, currents));

    // Cloud deck.
    float cloudNoise = fbm(p * 4.6 + vec3(warped * 1.2, uTime * 0.004, 0.0));
    float clouds = smoothstep(0.54, 0.74, cloudNoise);
    vec3 cloudCol = vec3(0.82, 0.88, 0.94);

    float sun = clamp(dot(n, uSunDir), 0.0, 1.0);
    float terminator = smoothstep(0.0, 0.22, sun);

    vec3 albedo = mix(ocean, cloudCol, clouds * 0.85);
    albedo *= 0.18 + 0.9 * sun;

    // Specular glint on water.
    vec3 h = normalize(uSunDir + viewDir);
    float spec = pow(max(dot(n, h), 0.0), 70.0) * (1.0 - clouds) * 0.9;
    albedo += vec3(0.5, 0.7, 0.85) * spec * terminator;

    // Bioluminescence in the deep basins when the array speaks.
    float swirl = fbm(p * 12.0 + vec3(0.0, -uTime * 0.02, uTime * 0.01));
    float bio = smoothstep(0.62, 0.95, swirl) * uBloom;
    albedo += vec3(0.05, 0.9, 0.72) * bio * 0.8;
    albedo += vec3(0.02, 0.35, 0.3) * pow(swirl, 3.0) * uBloom * 0.5;

    // Night side: very dim city-less dark, plus a hint of moon-glow.
    albedo += vec3(0.03, 0.06, 0.10) * (1.0 - terminator) * 0.6;

    float rim = pow(1.0 - max(dot(n, viewDir), 0.0), 3.0);
    albedo += vec3(0.16, 0.36, 0.58) * rim * (0.35 + 0.65 * sun);

    gl_FragColor = vec4(albedo, 1.0);
  }
`;

const atmoVert = /* glsl */ `
  varying vec3 vNormalW;
  varying vec3 vPosW;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vPosW = world.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const atmoFrag = /* glsl */ `
  varying vec3 vNormalW;
  varying vec3 vPosW;
  uniform vec3 uSunDir;
  void main() {
    vec3 viewDir = normalize(cameraPosition - vPosW);
    float rim = pow(1.0 - abs(dot(normalize(vNormalW), viewDir)), 3.2);
    float sun = clamp(dot(normalize(vNormalW), uSunDir) * 0.5 + 0.5, 0.0, 1.0);
    vec3 col = mix(vec3(0.08, 0.22, 0.5), vec3(0.35, 0.68, 0.95), sun);
    gl_FragColor = vec4(col, rim * 0.55);
  }
`;

function glowTexture(inner: string, outer: string, size = 256): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.18, inner);
  g.addColorStop(0.45, outer);
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class SpaceVista {
  readonly group = new THREE.Group();
  readonly sunDirection = new THREE.Vector3(-0.55, 0.35, -0.75).normalize();
  private skyUniforms = { uTime: { value: 0 } };
  private planetUniforms: {
    uSunDir: { value: THREE.Vector3 };
    uTime: { value: number };
    uBloom: { value: number };
  };
  private atmosphereUniforms: { uSunDir: { value: THREE.Vector3 } };
  private planet: THREE.Mesh;
  private atmosphere: THREE.Mesh;
  private sunSprite: THREE.Sprite;
  private bloomTarget = 0;
  private bloomCurrent = 0;

  constructor() {
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(4200, 48, 32),
      new THREE.ShaderMaterial({
        vertexShader: skyVert,
        fragmentShader: skyFrag,
        uniforms: this.skyUniforms,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    );
    sky.renderOrder = -10;
    this.group.add(sky);

    this.planetUniforms = {
      uSunDir: { value: this.sunDirection.clone() },
      uTime: { value: 0 },
      uBloom: { value: 0 },
    };
    this.planet = new THREE.Mesh(
      new THREE.SphereGeometry(760, 96, 64),
      new THREE.ShaderMaterial({
        vertexShader: planetVert,
        fragmentShader: planetFrag,
        uniforms: this.planetUniforms,
        fog: false,
      }),
    );
    this.planet.position.set(220, -300, -1620);
    this.planet.rotation.z = 0.18;
    this.group.add(this.planet);

    this.atmosphereUniforms = { uSunDir: { value: this.sunDirection.clone() } };
    this.atmosphere = new THREE.Mesh(
      new THREE.SphereGeometry(760 * 1.035, 64, 48),
      new THREE.ShaderMaterial({
        vertexShader: atmoVert,
        fragmentShader: atmoFrag,
        uniforms: this.atmosphereUniforms,
        transparent: true,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    );
    this.atmosphere.position.copy(this.planet.position);
    this.group.add(this.atmosphere);

    // Distant companion moon.
    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(64, 32, 24),
      new THREE.MeshStandardMaterial({ color: 0x8a8f9a, roughness: 0.95, metalness: 0.0, fog: false }),
    );
    moon.position.set(-780, 330, -1900);
    this.group.add(moon);

    const sunTex = glowTexture("rgba(255,246,224,1)", "rgba(255,196,120,0.35)", 512);
    const sunMat = new THREE.SpriteMaterial({
      map: sunTex,
      color: 0xffffff,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.sunSprite = new THREE.Sprite(sunMat);
    this.sunSprite.scale.setScalar(420);
    this.sunSprite.position.copy(this.sunDirection).multiplyScalar(3400);
    this.group.add(this.sunSprite);

    const haze = new THREE.Mesh(
      new THREE.PlaneGeometry(2600, 2600),
      new THREE.MeshBasicMaterial({
        map: glowTexture("rgba(120,170,255,0.22)", "rgba(60,90,180,0.05)", 512),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    haze.position.copy(this.planet.position).add(new THREE.Vector3(-500, 400, 300));
    haze.lookAt(0, 0, 0);
    this.group.add(haze);
  }

  update(dt: number, elapsed: number) {
    this.skyUniforms.uTime.value = elapsed;
    this.planetUniforms.uTime.value = elapsed;
    this.planet.rotation.y += dt * 0.004;
    this.atmosphere.rotation.y -= dt * 0.002;
    this.bloomCurrent += (this.bloomTarget - this.bloomCurrent) * Math.min(1, dt * 0.6);
    this.planetUniforms.uBloom.value = this.bloomCurrent;
  }

  setEnding(active: boolean) {
    this.bloomTarget = active ? 1 : 0;
  }

  dispose() {
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Sprite) {
        obj.geometry?.dispose?.();
        const m = obj.material;
        if (Array.isArray(m)) m.forEach((mm) => mm.dispose());
        else m?.dispose?.();
      }
    });
  }
}
