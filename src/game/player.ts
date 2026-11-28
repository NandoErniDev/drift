import * as THREE from "three";
import type { InputSnapshot } from "./input";
import { clamp } from "./noise";
import { waveHeightAt } from "./water";

export type ExplorerRig = {
  group: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  backpack: THREE.Mesh;
};

function part(
  geometry: THREE.BufferGeometry,
  color: number,
  roughness = 0.9,
): THREE.Mesh {
  const material = new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.02 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function createExplorer(): ExplorerRig {
  const group = new THREE.Group();
  group.name = "explorer";

  const torso = new THREE.Group();
  torso.position.y = 1.0;
  group.add(torso);

  const shirt = part(new THREE.CapsuleGeometry(0.24, 0.42, 4, 8), 0xd7c9a8, 0.95);
  shirt.scale.set(1.0, 1.0, 0.66);
  torso.add(shirt);
  const belt = part(new THREE.BoxGeometry(0.4, 0.1, 0.26), 0x5b4630, 0.9);
  belt.position.y = -0.34;
  torso.add(belt);

  const head = new THREE.Group();
  head.position.y = 0.52;
  torso.add(head);
  const skull = part(new THREE.SphereGeometry(0.17, 14, 12), 0xb98a63, 0.85);
  head.add(skull);
  const hair = part(new THREE.SphereGeometry(0.175, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), 0x3b2a1d, 0.95);
  hair.position.y = 0.02;
  head.add(hair);
  const hat = new THREE.Group();
  hat.position.y = 0.15;
  const brim = part(new THREE.CylinderGeometry(0.34, 0.36, 0.035, 16), 0xc9b083, 0.95);
  hat.add(brim);
  const crown = part(new THREE.CylinderGeometry(0.19, 0.22, 0.19, 14), 0xc2a878, 0.95);
  crown.position.y = 0.1;
  hat.add(crown);
  head.add(hat);

  const backpack = part(new THREE.BoxGeometry(0.34, 0.42, 0.2), 0x4f5a3c, 0.95);
  backpack.position.set(0, 0.02, -0.24);
  torso.add(backpack);
  const bedroll = part(new THREE.CylinderGeometry(0.08, 0.08, 0.5, 8), 0x8c6a4b, 0.95);
  bedroll.rotation.z = Math.PI / 2;
  bedroll.position.set(0, 0.28, -0.3);
  torso.add(bedroll);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.3, 0.22, 0);
  const leftArmMesh = part(new THREE.CapsuleGeometry(0.075, 0.34, 3, 6), 0xd7c9a8, 0.95);
  leftArmMesh.position.y = -0.2;
  leftArm.add(leftArmMesh);
  const leftHand = part(new THREE.SphereGeometry(0.075, 8, 6), 0xb98a63);
  leftHand.position.y = -0.4;
  leftArm.add(leftHand);
  torso.add(leftArm);

  const rightArm = leftArm.clone();
  rightArm.position.x = 0.3;
  torso.add(rightArm);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.12, 0.86, 0);
  const leftThigh = part(new THREE.CapsuleGeometry(0.1, 0.4, 3, 6), 0x5c6b62, 0.95);
  leftThigh.position.y = -0.24;
  leftLeg.add(leftThigh);
  const leftFoot = part(new THREE.BoxGeometry(0.16, 0.12, 0.28), 0x3a2e24, 0.95);
  leftFoot.position.set(0, -0.64, 0.06);
  leftLeg.add(leftFoot);
  group.add(leftLeg);

  const rightLeg = leftLeg.clone();
  rightLeg.position.x = 0.12;
  group.add(rightLeg);

  group.position.y = 0;
  return {
    group,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    torso,
    head,
    backpack,
  };
}

export class Player {
  readonly position = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();
  yaw = Math.PI;
  onGround = true;
  swimming = false;
  underwater = false;
  breath = 1;
  speed = 0;
  sprinting = false;
  private bob = 0;

  constructor(x: number, y: number, z: number, yaw = Math.PI) {
    this.position.set(x, y, z);
    this.yaw = yaw;
  }

  teleport(x: number, y: number, z: number) {
    this.position.set(x, y, z);
    this.velocity.set(0, 0, 0);
    this.breath = 1;
    this.swimming = false;
  }

  update(
    dt: number,
    input: InputSnapshot,
    cameraYaw: number,
    groundAt: (x: number, z: number) => number,
    time: number,
  ) {
    const moveX = input.strafe;
    const moveZ = input.forward;
    const hasMove = Math.abs(moveX) + Math.abs(moveZ) > 0.01;
    const dirX = Math.sin(cameraYaw) * moveZ + Math.cos(cameraYaw) * moveX;
    const dirZ = Math.cos(cameraYaw) * moveZ - Math.sin(cameraYaw) * moveX;
    const dirLen = Math.hypot(dirX, dirZ) || 1;
    const nx = dirX / dirLen;
    const nz = dirZ / dirLen;

    const surface = waveHeightAt(this.position.x, this.position.z, time);
    const ground = groundAt(this.position.x, this.position.z);
    const deepEnough = ground < surface - 1.15;

    if (!this.swimming && deepEnough && this.position.y < surface + 0.1) {
      this.swimming = true;
      this.onGround = false;
    }

    if (this.swimming) {
      this.updateSwimming(dt, input, nx, nz, hasMove, surface, ground);
    } else {
      this.updateWalking(dt, input, nx, nz, hasMove, groundAt, time);
    }

    if (hasMove) {
      const targetYaw = Math.atan2(nx, nz);
      let delta = targetYaw - this.yaw;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      this.yaw += delta * Math.min(1, dt * 10);
    }

    const eyeY = this.position.y + 1.55;
    this.underwater = this.swimming && eyeY < surface - 0.18;

    if (this.underwater) {
      this.breath = Math.max(0, this.breath - dt / 28);
    } else {
      this.breath = Math.min(1, this.breath + dt / 9);
    }

    // World bounds: gently stop anyone swimming to the edge of the geometry.
    const r = Math.hypot(this.position.x, this.position.z);
    if (r > 300) {
      const k = 300 / r;
      this.position.x *= k;
      this.position.z *= k;
    }
    this.bob += dt * (2 + this.speed * 0.8);
  }

  private updateWalking(
    dt: number,
    input: InputSnapshot,
    nx: number,
    nz: number,
    hasMove: boolean,
    groundAt: (x: number, z: number) => number,
    time: number,
  ) {
    this.sprinting = input.sprint && hasMove;
    const targetSpeed = this.sprinting ? 8.4 : 4.4;
    const accel = this.onGround ? 18 : 5;
    const targetVX = hasMove ? nx * targetSpeed : 0;
    const targetVZ = hasMove ? nz * targetSpeed : 0;
    this.velocity.x += (targetVX - this.velocity.x) * Math.min(1, accel * dt);
    this.velocity.z += (targetVZ - this.velocity.z) * Math.min(1, accel * dt);
    this.speed = Math.hypot(this.velocity.x, this.velocity.z);

    if (input.jump && this.onGround) {
      this.velocity.y = 6.1;
      this.onGround = false;
    }
    this.velocity.y -= 19 * dt;

    const oldGround = groundAt(this.position.x, this.position.z);
    const stepX = this.position.x + this.velocity.x * dt;
    const stepZ = this.position.z + this.velocity.z * dt;
    const stepGround = groundAt(stepX, stepZ);

    // Steep rock is not climbable; slide along the contour instead.
    if (stepGround - Math.max(this.position.y, oldGround) > 0.85) {
      const tryX = groundAt(stepX, this.position.z);
      const tryZ = groundAt(this.position.x, stepZ);
      if (tryX - this.position.y < 0.85) {
        this.position.x = stepX;
        this.velocity.z *= 0.4;
      } else if (tryZ - this.position.y < 0.85) {
        this.position.z = stepZ;
        this.velocity.x *= 0.4;
      } else {
        this.velocity.x *= -0.05;
        this.velocity.z *= -0.05;
      }
    } else {
      this.position.x = stepX;
      this.position.z = stepZ;
    }

    this.position.y += this.velocity.y * dt;
    const newGround = groundAt(this.position.x, this.position.z);
    if (this.position.y <= newGround) {
      this.position.y = newGround;
      this.velocity.y = 0;
      this.onGround = true;
    } else if (this.velocity.y < 0 && this.position.y - newGround < 0.45) {
      this.position.y = newGround;
      this.velocity.y = 0;
      this.onGround = true;
    } else {
      this.onGround = false;
    }

    const surface = waveHeightAt(this.position.x, this.position.z, time);
    if (newGround < surface - 1.15 && this.position.y < surface + 0.1) {
      this.swimming = true;
    }
  }

  private updateSwimming(
    dt: number,
    input: InputSnapshot,
    nx: number,
    nz: number,
    hasMove: boolean,
    surface: number,
    ground: number,
  ) {
    this.sprinting = false;
    const speed = hasMove ? (input.sprint ? 5.4 : 3.4) : 0;
    const targetVX = hasMove ? nx * speed : 0;
    const targetVZ = hasMove ? nz * speed : 0;
    this.velocity.x += (targetVX - this.velocity.x) * Math.min(1, dt * 4.2);
    this.velocity.z += (targetVZ - this.velocity.z) * Math.min(1, dt * 4.2);
    this.speed = Math.hypot(this.velocity.x, this.velocity.z);

    const nearSurface = surface - 0.32;
    if (input.descend) {
      this.velocity.y += (-2.4 - this.velocity.y) * Math.min(1, dt * 3);
    } else if (input.jump) {
      this.velocity.y += (2.8 - this.velocity.y) * Math.min(1, dt * 3);
    } else {
      const target = this.breath < 0.05 ? 2.4 : (nearSurface - this.position.y) * 2.2;
      this.velocity.y += (target - this.velocity.y) * Math.min(1, dt * 2.6);
    }

    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;
    this.position.y += this.velocity.y * dt;

    const floor = ground + 0.35;
    if (this.position.y < floor) {
      this.position.y = floor;
      this.velocity.y = Math.max(0, this.velocity.y);
    }
    const ceiling = surface + 0.42;
    if (this.position.y > ceiling) {
      this.position.y = ceiling;
      this.velocity.y = Math.min(0, this.velocity.y);
    }

    // Climb out onto the beach.
    if (ground > surface - 0.55) {
      if (this.position.y <= ground + 0.3) {
        this.position.y = ground;
        this.velocity.y = 0;
        this.swimming = false;
        this.onGround = true;
      }
    }
  }

  eyePosition(out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(this.position.x, this.position.y + (this.swimming ? 1.34 : 1.58), this.position.z);
  }
}

export function animateExplorer(
  rig: ExplorerRig,
  dt: number,
  speed: number,
  swimming: boolean,
  time: number,
  underwater: boolean,
) {
  const moving = speed > 0.3;
  const rate = moving ? Math.min(14, 5 + speed * 1.1) : 2.4;
  if (!moving) {
    rig.leftLeg.rotation.x += (0 - rig.leftLeg.rotation.x) * Math.min(1, dt * 8);
    rig.rightLeg.rotation.x += (0 - rig.rightLeg.rotation.x) * Math.min(1, dt * 8);
    rig.leftArm.rotation.x += (0.05 - rig.leftArm.rotation.x) * Math.min(1, dt * 6);
    rig.rightArm.rotation.x += (0.05 - rig.rightArm.rotation.x) * Math.min(1, dt * 6);
    rig.torso.position.y = 1.0 + Math.sin(time * 1.8) * 0.012;
  } else if (swimming) {
    rig.leftLeg.rotation.x = Math.sin(time * 4.4) * 0.5;
    rig.rightLeg.rotation.x = -Math.sin(time * 4.4) * 0.5;
    rig.leftArm.rotation.x = Math.sin(time * 3.1) * 0.9;
    rig.rightArm.rotation.x = -Math.sin(time * 3.1) * 0.9;
    rig.torso.position.y = 1.0 + Math.sin(time * 2.2) * 0.05;
  } else {
    const swing = Math.sin(time * rate) * Math.min(1, speed / 5) * 0.8;
    rig.leftLeg.rotation.x = swing;
    rig.rightLeg.rotation.x = -swing;
    rig.leftArm.rotation.x = -swing * 0.75;
    rig.rightArm.rotation.x = swing * 0.75;
    rig.torso.position.y = 1.0 + Math.abs(Math.sin(time * rate)) * 0.045;
    rig.torso.rotation.z = Math.sin(time * rate) * 0.02;
  }
  if (underwater) {
    rig.torso.rotation.x += (-1.1 - rig.torso.rotation.x) * Math.min(1, dt * 3);
  } else {
    rig.torso.rotation.x += (0 - rig.torso.rotation.x) * Math.min(1, dt * 4);
  }
  // Idle breathing.
  rig.head.rotation.y = Math.sin(time * 0.4) * 0.08;
  clamp(rig.head.rotation.y, -0.2, 0.2);
}
