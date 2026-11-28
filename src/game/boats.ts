import * as THREE from "three";
import { clamp, smoothstep } from "./noise";
import { terrainHeight } from "./world";
import { createWake, waveHeightAt } from "./water";

export type BoatType = "skiff" | "sailboat";

export type BoatSpec = {
  name: string;
  subtitle: string;
  length: number;
  beam: number;
  depth: number;
  maxSpeed: number;
  reverseSpeed: number;
  acceleration: number;
  drag: number;
  turnRate: number;
  draft: number;
  seats: number;
};

export const BOAT_SPECS: Record<BoatType, BoatSpec> = {
  skiff: {
    name: "Cormorant",
    subtitle: "Open skiff · quick, skittish",
    length: 5,
    beam: 2.1,
    depth: 0.95,
    maxSpeed: 17.5,
    reverseSpeed: 5,
    acceleration: 9,
    drag: 1.05,
    turnRate: 1.9,
    draft: 0.55,
    seats: 2,
  },
  sailboat: {
    name: "Wandering Gull",
    subtitle: "Sloop · heavy, steady",
    length: 10,
    beam: 3.3,
    depth: 1.5,
    maxSpeed: 13,
    reverseSpeed: 3,
    acceleration: 4.2,
    drag: 0.55,
    turnRate: 0.95,
    draft: 1.1,
    seats: 4,
  },
};

const HULL_OUT = new THREE.MeshStandardMaterial({ color: 0xdcd3bd, roughness: 0.55, metalness: 0.03 });
const HULL_IN = new THREE.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 0.9 });
const TRIM = new THREE.MeshStandardMaterial({ color: 0x315f63, roughness: 0.6 });
const SAIL = new THREE.MeshStandardMaterial({ color: 0xece2cd, roughness: 0.95, side: THREE.DoubleSide });
const ROPE = new THREE.LineBasicMaterial({ color: 0x3b3328 });

function hullGeometry(length: number, beam: number, depth: number): THREE.BufferGeometry {
  const sections = 20;
  const pts = 5;
  const positions: number[] = [];
  const indices: number[] = [];

  const halfWidth = (t: number) => {
    const taper = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.78)), 0.72);
    return beam * 0.5 * taper;
  };
  const keelDepth = (t: number) => depth * (0.35 + 0.65 * Math.pow(Math.sin(Math.PI * t), 0.55));

  for (let i = 0; i <= sections; i++) {
    const t = i / sections;
    const z = -length / 2 + t * length;
    const w = halfWidth(t);
    const d = keelDepth(t);
    positions.push(-w, 0, z);
    positions.push(-w * 0.82, -d * 0.5, z);
    positions.push(0, -d, z);
    positions.push(w * 0.82, -d * 0.5, z);
    positions.push(w, 0, z);
  }

  for (let i = 0; i < sections; i++) {
    for (let j = 0; j < pts - 1; j++) {
      const a = i * pts + j;
      const b = a + pts;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function deckGeometry(length: number, beam: number): THREE.ShapeGeometry {
  const shape = new THREE.Shape();
  const steps = 18;
  const points: THREE.Vector2[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const w = beam * 0.43 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.78)), 0.72);
    points.push(new THREE.Vector2(-w, -length / 2 + t * length));
  }
  for (let i = steps; i >= 0; i--) {
    const t = i / steps;
    const w = beam * 0.43 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.78)), 0.72);
    points.push(new THREE.Vector2(w, -length / 2 + t * length));
  }
  shape.setFromPoints(points);
  const geo = new THREE.ShapeGeometry(shape, 12);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function buildSkiff(): { group: THREE.Group; parts: Record<string, THREE.Object3D> } {
  const spec = BOAT_SPECS.skiff;
  const group = new THREE.Group();
  const hull = new THREE.Mesh(hullGeometry(spec.length, spec.beam, spec.depth), HULL_OUT);
  hull.castShadow = true;
  hull.receiveShadow = true;
  group.add(hull);

  const inner = new THREE.Mesh(hullGeometry(spec.length * 0.96, spec.beam * 0.9, spec.depth * 0.8), HULL_IN);
  inner.material = HULL_IN.clone();
  inner.material.side = THREE.BackSide;
  group.add(inner);

  const deck = new THREE.Mesh(deckGeometry(spec.length * 0.95, spec.beam * 0.95), HULL_IN);
  deck.position.y = 0.14;
  group.add(deck);

  // Gunwale trim.
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, spec.length * 0.9), TRIM);
    rail.position.set(side * spec.beam * 0.49, 0.02, 0);
    rail.rotation.z = side * 0.04;
    group.add(rail);
  }

  const seat = new THREE.Mesh(new THREE.BoxGeometry(spec.beam * 0.72, 0.1, 0.5), HULL_OUT);
  seat.position.set(0, 0.45, -0.7);
  group.add(seat);
  const seat2 = seat.clone();
  seat2.position.z = 1.1;
  group.add(seat2);
  const console = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.55, 0.45), HULL_IN);
  console.position.set(0, 0.55, -1.6);
  group.add(console);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.035, 6, 14), TRIM);
  wheel.position.set(0, 0.78, -1.35);
  wheel.rotation.x = -0.4;
  group.add(wheel);

  // Outboard motor.
  const motor = new THREE.Group();
  motor.position.set(0, 0, -spec.length / 2 - 0.18);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.6, 0.4), new THREE.MeshStandardMaterial({ color: 0x30383a, roughness: 0.5, metalness: 0.4 }));
  body.position.y = 0.42;
  motor.add(body);
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.0, 0.18), new THREE.MeshStandardMaterial({ color: 0x272d2e, roughness: 0.6 }));
  shaft.position.y = -0.2;
  motor.add(shaft);
  group.add(motor);

  // Cushions, rope, lantern.
  const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.16, 0.4), new THREE.MeshStandardMaterial({ color: 0x9b4a3e, roughness: 0.9 }));
  cushion.position.set(0, 0.56, -0.7);
  group.add(cushion);
  const lantern = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.28, 0.2),
    new THREE.MeshStandardMaterial({ color: 0xffe2b4, emissive: 0xffb45f, emissiveIntensity: 0.8 }),
  );
  lantern.position.set(0.6, 0.55, 0.1);
  group.add(lantern);

  const rope = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 5, 12), new THREE.MeshStandardMaterial({ color: 0xb8a887, roughness: 1 }));
  rope.rotation.x = Math.PI / 2;
  rope.position.set(0.2, 0.18, 1.9);
  group.add(rope);

  return { group, parts: { lantern, motor } };
}

function buildSailboat(): { group: THREE.Group; parts: Record<string, THREE.Object3D> } {
  const spec = BOAT_SPECS.sailboat;
  const group = new THREE.Group();
  const hull = new THREE.Mesh(hullGeometry(spec.length, spec.beam, spec.depth), HULL_OUT);
  hull.castShadow = true;
  hull.receiveShadow = true;
  group.add(hull);

  const inner = new THREE.Mesh(hullGeometry(spec.length * 0.95, spec.beam * 0.9, spec.depth * 0.85), HULL_IN);
  inner.material = HULL_IN.clone();
  inner.material.side = THREE.BackSide;
  group.add(inner);

  const deck = new THREE.Mesh(deckGeometry(spec.length * 0.98, spec.beam * 0.98), new THREE.MeshStandardMaterial({ color: 0xc4b393, roughness: 0.85 }));
  deck.position.y = 0.24;
  group.add(deck);
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, spec.length * 0.95), TRIM);
    rail.position.set(side * spec.beam * 0.48, 0.1, 0);
    group.add(rail);
  }

  // Cabin.
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(spec.beam * 0.62, 1.15, 3.0), new THREE.MeshStandardMaterial({ color: 0xd6cbb2, roughness: 0.7 }));
  cabin.position.set(0, 0.82, 0.7);
  group.add(cabin);
  const cabinRoof = new THREE.Mesh(new THREE.BoxGeometry(spec.beam * 0.68, 0.12, 3.2), TRIM);
  cabinRoof.position.set(0, 1.42, 0.7);
  group.add(cabinRoof);
  for (const side of [-1, 1]) {
    const port = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.5), new THREE.MeshStandardMaterial({ color: 0x223536, roughness: 0.3, metalness: 0.3 }));
    port.position.set(side * spec.beam * 0.32, 1.0, 0.7);
    group.add(port);
  }

  // Mast, boom, sails.
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 9.4, 8), new THREE.MeshStandardMaterial({ color: 0x6a5238, roughness: 0.8 }));
  mast.position.set(0, 5.1, -0.8);
  mast.castShadow = true;
  group.add(mast);

  const boomPivot = new THREE.Group();
  boomPivot.position.set(0, 2.2, -0.8);
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4.4, 6), new THREE.MeshStandardMaterial({ color: 0x5b472f, roughness: 0.85 }));
  boom.rotation.x = Math.PI / 2;
  boom.position.z = 2.2;
  boomPivot.add(boom);
  group.add(boomPivot);

  const sailGeo = new THREE.PlaneGeometry(4.2, 7.0, 10, 10);
  const pos = sailGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const bulge = Math.sin(((x + 2.1) / 4.2) * Math.PI) * 0.55 * (1 - (y + 3.5) / 7);
    pos.setZ(i, bulge);
  }
  sailGeo.computeVertexNormals();
  sailGeo.rotateY(Math.PI / 2);
  const sail = new THREE.Mesh(sailGeo, SAIL);
  sail.position.set(0, 5.45, 1.2);
  group.add(sail);

  const jibGeo = new THREE.PlaneGeometry(3.0, 5.4, 8, 8);
  jibGeo.rotateY(Math.PI / 2);
  const jib = new THREE.Mesh(jibGeo, SAIL);
  jib.position.set(0.05, 4.3, -2.5);
  jib.rotation.z = 0.18;
  group.add(jib);

  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.5), new THREE.MeshStandardMaterial({ color: 0xb2483a, side: THREE.DoubleSide, roughness: 0.9 }));
  flag.position.set(0, 9.6, -0.8);
  group.add(flag);

  // Rigging.
  const linePoints: number[] = [];
  for (const side of [-1, 1]) {
    linePoints.push(side * 0.2, 9.5, -0.8, side * spec.beam * 0.44, 0.2, -4.2);
    linePoints.push(side * 0.2, 9.5, -0.8, side * spec.beam * 0.44, 0.2, 3.6);
  }
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute("position", new THREE.Float32BufferAttribute(linePoints, 3));
  group.add(new THREE.LineSegments(lineGeo, ROPE));

  // Wheel and benches.
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 6, 18), new THREE.MeshStandardMaterial({ color: 0x6a4d30, roughness: 0.8 }));
  wheel.position.set(0, 1.5, -3.5);
  wheel.rotation.y = Math.PI / 2;
  group.add(wheel);
  const bench = new THREE.Mesh(new THREE.BoxGeometry(spec.beam * 0.6, 0.12, 0.6), HULL_IN);
  bench.position.set(0, 0.55, -3.2);
  group.add(bench);

  const lantern = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xffe2b4, emissive: 0xffb45f, emissiveIntensity: 1.2 }),
  );
  lantern.position.set(0, 9.4, -0.8);
  group.add(lantern);

  return { group, parts: { sail, boomPivot, flag, lantern } };
}

export class Boat {
  readonly type: BoatType;
  readonly spec: BoatSpec;
  readonly group: THREE.Group;
  readonly position = new THREE.Vector3();
  readonly wake: THREE.Mesh;
  heading: number;
  speed = 0;
  occupied = false;
  unlocked = true;
  private pitch = 0;
  private roll = 0;
  private baseY = 0;
  private motor?: THREE.Object3D;
  private sail?: THREE.Object3D;
  private boomPivot?: THREE.Object3D;
  private localTime = 0;

  constructor(type: BoatType, x: number, z: number, heading: number) {
    this.type = type;
    this.spec = BOAT_SPECS[type];
    const built = type === "skiff" ? buildSkiff() : buildSailboat();
    this.group = built.group;
    this.motor = built.parts.motor;
    this.sail = built.parts.sail;
    this.boomPivot = built.parts.boomPivot;
    this.heading = heading;
    this.position.set(x, 0, z);

    this.wake = createWake();
    this.wake.position.y = 0.08;
    this.group.parent?.add(this.wake);
    this.group.add(this.wake);
    this.wake.position.set(0, 0.12, -this.spec.length * 0.6);
    this.wake.scale.set(1, 1, 0.9);
  }

  get forward(): THREE.Vector3 {
    return new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
  }

  get boardingPoint(): THREE.Vector3 {
    return this.position.clone().add(new THREE.Vector3(Math.cos(this.heading) * 2.2, 0, -Math.sin(this.heading) * 2.2));
  }

  update(dt: number, time: number, throttle: number, steer: number) {
    this.localTime += dt;
    const spec = this.spec;
    const direction = Math.sin(this.heading) >= 0 ? 1 : 1;

    // Acceleration and drag, with a little extra resistance in the shallows.
    const shallow = smoothstep(-1.6, -0.2, terrainHeight(this.position.x, this.position.z));
    const accel = spec.acceleration * (1 - shallow * 0.55);
    this.speed += throttle * accel * dt;
    this.speed -= this.speed * spec.drag * dt * (1 + shallow * 0.8);
    this.speed = clamp(this.speed, -spec.reverseSpeed, spec.maxSpeed * (1 - shallow * 0.45));
    if (Math.abs(throttle) < 0.01) this.speed *= 1 - dt * 0.22;

    const steerAuthority = 0.32 + 0.68 * Math.min(1, Math.abs(this.speed) / (spec.maxSpeed * 0.55));
    this.heading -= steer * spec.turnRate * steerAuthority * Math.sign(this.speed || 1) * direction * dt;

    const forward = this.forward;
    this.position.x += forward.x * this.speed * dt;
    this.position.z += forward.z * this.speed * dt;

    // Keep the boat off the sand.
    const bowX = this.position.x + forward.x * spec.length * 0.42;
    const bowZ = this.position.z + forward.z * spec.length * 0.42;
    const depthAhead = terrainHeight(bowX, bowZ);
    if (depthAhead > -0.9) {
      this.speed *= -0.15;
      this.position.x -= forward.x * 0.25;
      this.position.z -= forward.z * 0.25;
    }

    // Buoyancy: sample the hull's four corners against the animated sea.
    const right = new THREE.Vector3(forward.z, 0, -forward.x);
    const halfL = spec.length * 0.38;
    const halfW = spec.beam * 0.4;
    const sample = (ax: number, az: number) =>
      waveHeightAt(this.position.x + ax, this.position.z + az, time);
    const hBow = sample(forward.x * halfL, forward.z * halfL);
    const hStern = sample(-forward.x * halfL, -forward.z * halfL);
    const hLeft = sample(-right.x * halfW, -right.z * halfW);
    const hRight = sample(right.x * halfW, right.z * halfW);
    const targetY = (hBow + hStern + hLeft + hRight) / 4;
    const targetPitch = Math.atan2(hStern - hBow, spec.length * 0.76) * 0.85;
    const targetRoll = Math.atan2(hRight - hLeft, spec.beam * 0.8) * 0.9;

    this.baseY += (targetY - this.baseY) * Math.min(1, dt * 3.2);
    this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 2.6);
    this.roll += (targetRoll - this.roll) * Math.min(1, dt * 2.6);

    this.group.position.set(this.position.x, this.baseY + 0.16, this.position.z);
    this.group.rotation.set(0, 0, 0);
    this.group.rotateY(this.heading);
    this.group.rotateX(this.pitch);
    this.group.rotateZ(this.roll + this.speed * 0.008);
    this.group.position.y += Math.sin(this.localTime * 1.3) * 0.03;

    // Cabin and sail motion.
    if (this.boomPivot) {
      this.boomPivot.rotation.y = 0.22 + Math.sin(time * 0.6) * 0.12 + steer * 0.15;
    }
    if (this.sail) {
      this.sail.scale.x = 1 + Math.sin(time * 2.1) * 0.02;
    }
    if (this.motor) {
      this.motor.rotation.y = steer * 0.25;
    }

    const wakeMat = this.wake.material as THREE.ShaderMaterial;
    const wakeUp = Math.min(1, Math.abs(this.speed) / (spec.maxSpeed * 0.5));
    wakeMat.uniforms.uOpacity.value += (wakeUp * 0.9 - (wakeMat.uniforms.uOpacity.value as number)) * Math.min(1, dt * 3);
    wakeMat.uniforms.uTime.value = time;
    this.wake.visible = this.speed > 0.6;
    this.wake.position.z = -spec.length * 0.55;
  }

  resetTo(x: number, z: number, heading: number) {
    this.position.set(x, 0, z);
    this.heading = heading;
    this.speed = 0;
    this.baseY = waveHeightAt(x, z, 0);
  }
}
