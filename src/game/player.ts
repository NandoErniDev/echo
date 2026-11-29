import * as THREE from "three";
import type { AABB } from "./station";

export type MoveInput = {
  forward: number;
  strafe: number;
  sprint: boolean;
  mouseX: number;
  mouseY: number;
};

/** First-person controller with capsule-vs-AABB sliding collision. */
export class Player {
  readonly position = new THREE.Vector3(-32.4, 0, 6.6);
  yaw = -Math.PI / 2;
  pitch = -0.02;
  readonly radius = 0.34;
  readonly eyeHeight = 1.66;
  speed = 0;
  private bob = 0;
  private bobAmount = 0;
  private stepTimer = 0;
  flashOn = false;

  setPosition(x: number, y: number, z: number) {
    this.position.set(x, y, z);
  }

  addLook(dx: number, dy: number, sensitivity: number, invertY: boolean) {
    this.yaw -= dx * 0.0022 * sensitivity;
    this.pitch -= dy * 0.0022 * sensitivity * (invertY ? -1 : 1);
    this.pitch = Math.max(-1.32, Math.min(1.32, this.pitch));
  }

  update(dt: number, input: MoveInput, colliders: AABB[], floorY: number): "none" | "metal" | "grate" {
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const wish = new THREE.Vector3();
    wish.addScaledVector(forward, input.forward);
    wish.addScaledVector(right, input.strafe);
    if (wish.lengthSq() > 1) wish.normalize();

    const maxSpeed = input.sprint ? 5.5 : 3.15;
    const target = wish.multiplyScalar(maxSpeed);
    const accel = 12;
    this.speed = THREE.MathUtils.damp(this.speed, target.length(), accel, dt);

    const vel = new THREE.Vector3();
    if (target.lengthSq() > 0.001) {
      vel.copy(target).normalize().multiplyScalar(this.speed);
    }
    const dx = vel.x * dt;
    const dz = vel.z * dt;

    // Resolve in small steps so fast frames never tunnel through a wall.
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.12));
    for (let i = 0; i < steps; i++) {
      this.tryAxis(dx / steps, 0, colliders);
      this.tryAxis(0, dz / steps, colliders);
    }

    // Keep inside the deck.
    this.position.y = floorY;

    // Head bob.
    const moving = this.speed > 0.4;
    this.bobAmount = THREE.MathUtils.damp(this.bobAmount, moving ? Math.min(1, this.speed / 3.4) : 0, 6, dt);
    this.bob += dt * (input.sprint ? 11.5 : 8) * (moving ? 1 : 0);
    let stepEvent: "none" | "metal" | "grate" = "none";
    if (moving) {
      this.stepTimer += dt * (input.sprint ? 1.45 : 1);
      if (this.stepTimer > 0.52) {
        this.stepTimer = 0;
        stepEvent = "metal";
      }
    } else {
      this.stepTimer = 0.3;
    }
    this.speed = moving ? this.speed : 0;
    return stepEvent;
  }

  private tryAxis(dx: number, dz: number, colliders: AABB[]) {
    if (dx === 0 && dz === 0) return;
    const feet = this.position.y;
    const head = feet + 1.72;
    const nx = this.position.x + dx;
    const nz = this.position.z + dz;
    for (const c of colliders) {
      if (!c.enabled) continue;
      if (c.y1 < feet + 0.12 || c.y0 > head) continue;
      if (nx > c.x0 - this.radius && nx < c.x1 + this.radius && nz > c.z0 - this.radius && nz < c.z1 + this.radius) {
        return;
      }
    }
    this.position.x = nx;
    this.position.z = nz;
  }

  eyePosition(out = new THREE.Vector3()) {
    const bobY = Math.sin(this.bob) * 0.028 * this.bobAmount;
    const bobX = Math.cos(this.bob * 0.5) * 0.018 * this.bobAmount;
    out.set(this.position.x + bobX, this.position.y + this.eyeHeight + bobY, this.position.z);
    return out;
  }

  forward(out = new THREE.Vector3()) {
    const cp = Math.cos(this.pitch);
    out.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
    return out;
  }
}
