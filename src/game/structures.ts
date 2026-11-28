import * as THREE from "three";
import { mulberry32 } from "./noise";
import { STONE_POSITIONS } from "./discoveries";
import { terrainHeight } from "./world";

export type Platform = { x0: number; x1: number; z0: number; z1: number; y: number };

export type Monolith = { group: THREE.Group; stone: THREE.Mesh; glow: THREE.Mesh };

export type Landmarks = {
  group: THREE.Group;
  platforms: Platform[];
  monoliths: Monolith[];
  vaultDoor: THREE.Mesh;
  vaultInner: THREE.Group;
  beaconBeam: THREE.Mesh;
  beaconLamp: THREE.Mesh;
  beaconLight: THREE.PointLight;
  cacheChest: THREE.Group;
  fires: THREE.Mesh[];
  crystals: THREE.PointLight[];
  caveDoorway: THREE.Vector3;
  grottoCenter: THREE.Vector3;
};

type Mat = THREE.MeshStandardMaterial;

function mat(color: number, roughness = 0.85, metalness = 0, extra: Partial<Mat> = {}): Mat {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}

const WOOD = mat(0x6b5339, 0.95);
const DARK_WOOD = mat(0x403225, 0.95);
const THATCH = mat(0x9c8452, 1);
const PLASTER = mat(0xc8bda3, 0.95);
const STONE = mat(0x736f66, 0.96);
const DARK_STONE = mat(0x45423c, 0.97);
const CREAM = mat(0xe4ded0, 0.75);
const RED = mat(0x8f3a2d, 0.7);
const METAL = mat(0x4a4b46, 0.55, 0.6);
const BRONZE = mat(0x8c6a3e, 0.45, 0.75);
const CANVAS = mat(0xb4a58a, 0.95);
const WEED = mat(0x3c5c44, 0.95);

function box(w: number, h: number, d: number, material: Mat, x = 0, y = 0, z = 0, ry = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.rotation.y = ry;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function cyl(rt: number, rb: number, h: number, material: Mat, x = 0, y = 0, z = 0, seg = 10): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function makeGlyphTexture(symbol: string, color = "#ffd7a0"): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.font = "600 84px Georgia, serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(symbol, size / 2, size / 2 + 6);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeLabelTexture(text: string, sub: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#4b3a27";
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = "#e7d7b4";
  ctx.font = "600 46px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText(text, 256, 110);
  ctx.font = "400 30px Georgia, serif";
  ctx.fillStyle = "#c9b48a";
  ctx.fillText(sub, 256, 168);
  ctx.strokeStyle = "#8a7350";
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 492, 236);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function buildDock(): { group: THREE.Group; platforms: Platform[] } {
  const group = new THREE.Group();
  group.name = "dock";
  const deckY = 1.32;
  const planks = 22;
  for (let i = 0; i < planks; i++) {
    const z = 98.6 + i * 0.78;
    group.add(box(3.3, 0.16, 0.62, i % 3 === 0 ? DARK_WOOD : WOOD, -6, deckY, z));
  }
  for (let z = 100; z <= 115; z += 5) {
    for (const x of [-7.5, -4.5]) {
      group.add(cyl(0.16, 0.19, 4.2, DARK_WOOD, x, deckY - 2.1, z, 6));
    }
    group.add(box(3.4, 0.14, 0.22, DARK_WOOD, -6, deckY + 0.55, z));
  }
  // Ramp up from the sand.
  const ramp = box(3.2, 0.14, 3.4, WOOD, -6, deckY - 0.4, 97.2);
  ramp.rotation.x = 0.34;
  group.add(ramp);
  // Mooring posts and a lantern pole.
  group.add(cyl(0.2, 0.22, 2.4, DARK_WOOD, -3.4, deckY + 1.2, 114, 6));
  const lampPost = cyl(0.1, 0.12, 3.1, DARK_WOOD, -8.2, deckY + 1.55, 104, 6);
  group.add(lampPost);
  const lantern = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.5, 0.42),
    new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffb35f, emissiveIntensity: 1.6, roughness: 0.6 }),
  );
  lantern.position.set(-8.2, deckY + 3.2, 104);
  group.add(lantern);
  const dockLight = new THREE.PointLight(0xffb45f, 5, 16, 2);
  dockLight.position.copy(lantern.position);
  group.add(dockLight);
  // Crates on the landing.
  group.add(box(0.9, 0.9, 0.9, WOOD, -3.2, 0.9, 100.4, 0.3));
  group.add(box(0.7, 0.7, 0.7, DARK_WOOD, -2.3, 0.8, 101.5, 0.7));

  const platforms: Platform[] = [
    { x0: -7.8, x1: -4.2, z0: 96.2, z1: 99.4, y: 0.86 },
    { x0: -7.8, x1: -4.2, z0: 99.4, z1: 116, y: deckY + 0.08 },
  ];
  return { group, platforms };
}

function buildHut(x: number, z: number, rot: number, ruined: boolean): THREE.Group {
  const group = new THREE.Group();
  const base = terrainHeight(x, z);
  group.position.set(x, base, z);
  group.rotation.y = rot;

  const wallH = 2.9;
  if (ruined) {
    group.add(box(4.8, wallH, 0.3, PLASTER, 0, wallH / 2, -2.2));
    group.add(box(0.3, wallH, 4.4, PLASTER, -2.2, wallH / 2, 0));
    group.add(box(2.2, 1.6, 0.3, PLASTER, 1.2, 0.8, 2.2));
  } else {
    group.add(box(5, wallH, 4.4, PLASTER, 0, wallH / 2, 0));
    group.add(box(1.1, 2.1, 0.2, DARK_WOOD, 0, 1.05, 2.22));
    group.add(box(1.0, 0.9, 0.15, DARK_STONE, -1.4, 1.8, 2.24));
    group.add(box(1.0, 0.9, 0.15, DARK_STONE, 1.4, 1.8, 2.24));
  }
  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.1, 2.6, 4, 1), THATCH);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = wallH + 1.15;
  roof.castShadow = true;
  roof.receiveShadow = true;
  if (!ruined) group.add(roof);
  // Timbers.
  group.add(box(0.18, wallH, 0.18, DARK_WOOD, -2.4, wallH / 2, 2.1));
  group.add(box(0.18, wallH, 0.18, DARK_WOOD, 2.4, wallH / 2, 2.1));
  return group;
}

function buildHamlet(): { group: THREE.Group; platforms: Platform[] } {
  const group = new THREE.Group();
  group.name = "hamlet";
  const huts: [number, number, number, boolean][] = [
    [-64, 74, 0.2, false],
    [-54, 78, -0.5, false],
    [-48, 66, 0.9, true],
    [-66, 63, -0.2, false],
  ];
  for (const [x, z, rot, ruined] of huts) group.add(buildHut(x, z, rot, ruined));

  // Well.
  const wy = terrainHeight(-58, 70);
  group.add(cyl(1.3, 1.4, 1.1, STONE, -58, wy + 0.55, 70, 12));
  group.add(cyl(1.02, 1.02, 0.1, DARK_STONE, -58, wy + 1.02, 70, 12));
  group.add(cyl(0.1, 0.12, 3, WOOD, -59.2, wy + 1.9, 70, 6));
  group.add(cyl(0.1, 0.12, 3, WOOD, -56.8, wy + 1.9, 70, 6));
  group.add(cyl(0.08, 0.08, 2.5, WOOD, -58, wy + 3.2, 70, 6));
  const wellRoof = new THREE.Mesh(new THREE.ConeGeometry(2.0, 1.1, 4), THATCH);
  wellRoof.position.set(-58, wy + 3.9, 70);
  wellRoof.rotation.y = Math.PI / 4;
  group.add(wellRoof);

  // Fences and nets.
  for (let i = 0; i < 9; i++) {
    const x = -72 + i * 2.3;
    const z = 82;
    const y = terrainHeight(x, z);
    group.add(cyl(0.07, 0.09, 1.15, DARK_WOOD, x, y + 0.55, z, 5));
    if (i < 8) group.add(box(2.3, 0.07, 0.07, DARK_WOOD, x + 1.15, y + 0.9, z));
  }
  for (let i = 0; i < 4; i++) {
    const y = terrainHeight(-70, 74 + i * 1.8);
    group.add(cyl(0.08, 0.1, 1.9, DARK_WOOD, -70, y + 0.95, 74 + i * 1.8, 5));
  }
  const net = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 2.2, 6, 4),
    new THREE.MeshStandardMaterial({ color: 0x8c8a74, roughness: 1, side: THREE.DoubleSide, wireframe: true }),
  );
  net.position.set(-70, terrainHeight(-70, 78) + 1.5, 78);
  net.rotation.y = Math.PI / 2;
  group.add(net);

  // Fire ring.
  const fireY = terrainHeight(-60, 68);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.3, 0), STONE);
    stone.position.set(-60 + Math.cos(a) * 0.9, fireY + 0.15, 68 + Math.sin(a) * 0.9);
    group.add(stone);
  }

  return { group, platforms: [] };
}

function buildLighthouse(): {
  group: THREE.Group;
  beam: THREE.Mesh;
  lamp: THREE.Mesh;
  light: THREE.PointLight;
} {
  const group = new THREE.Group();
  group.name = "lighthouse";
  const baseY = terrainHeight(118, 44);
  group.position.set(118, baseY, 44);

  group.add(cyl(4.6, 5.2, 1.2, STONE, 0, 0.5, 0, 14));
  group.add(cyl(2.35, 3.5, 22, CREAM, 0, 12.2, 0, 18));
  group.add(cyl(2.62, 2.9, 3.4, RED, 0, 6.2, 0, 18));
  group.add(cyl(2.45, 2.6, 3.0, RED, 0, 16.4, 0, 18));
  // Door and windows.
  group.add(box(1.2, 2.2, 0.4, DARK_WOOD, 0, 1.6, 3.4));
  for (const y of [9, 13]) {
    group.add(box(0.5, 1.0, 0.2, DARK_STONE, 0, y, 2.6));
  }
  // Gallery.
  const gallery = cyl(3.35, 3.35, 0.28, DARK_STONE, 0, 23.3, 0, 20);
  group.add(gallery);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    group.add(cyl(0.05, 0.05, 1.0, METAL, Math.cos(a) * 3.2, 23.9, Math.sin(a) * 3.2, 4));
  }
  const rail = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.05, 6, 28), METAL);
  rail.rotation.x = Math.PI / 2;
  rail.position.y = 24.4;
  group.add(rail);
  // Lamp room.
  const lampRoom = cyl(1.9, 1.9, 2.6, mat(0x9fb6b4, 0.2, 0.2, { transparent: true, opacity: 0.32 }), 0, 25.0, 0, 12);
  group.add(lampRoom);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    group.add(cyl(0.07, 0.07, 2.7, METAL, Math.cos(a) * 1.85, 25.0, Math.sin(a) * 1.85, 4));
  }
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.65, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0xffe9bd, emissive: 0xffb45f, emissiveIntensity: 0.35, roughness: 0.4 }),
  );
  lamp.position.y = 25.2;
  group.add(lamp);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(2.05, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), RED);
  dome.position.y = 26.4;
  group.add(dome);
  group.add(cyl(0.06, 0.06, 1.6, METAL, 0, 28, 0, 4));

  const light = new THREE.PointLight(0xffb45f, 0, 70, 1.6);
  light.position.set(0, 25.2, 0);
  group.add(light);

  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffd9a0,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beamGeo = new THREE.ConeGeometry(9, 60, 16, 1, true);
  beamGeo.rotateZ(Math.PI / 2);
  beamGeo.translate(30, 0, 0);
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.y = 25.2;
  beam.rotation.y = 0.6;
  group.add(beam);

  // Keeper's cottage.
  const cottage = new THREE.Group();
  cottage.position.set(11, 0, 5);
  cottage.rotation.y = -0.4;
  cottage.add(box(7, 3.2, 5.6, PLASTER, 0, 1.6, 0));
  const roof = new THREE.Mesh(new THREE.ConeGeometry(5.4, 2.4, 4), THATCH);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 4.4;
  cottage.add(roof);
  cottage.add(box(1.0, 2.1, 0.2, DARK_WOOD, 0, 1.05, 2.85));
  cottage.add(box(1.2, 0.8, 0.1, DARK_STONE, -2, 1.7, 2.86));
  group.add(cottage);

  return { group, beam, lamp, light };
}

function buildLookout(): { group: THREE.Group; platforms: Platform[] } {
  const group = new THREE.Group();
  group.name = "lookout";
  const x = 118;
  const z = 30;
  const base = terrainHeight(x, z);
  group.position.set(x, base, z);
  const deckY = 0.68;
  for (const [px, pz] of [
    [-2.6, -2.6],
    [2.6, -2.6],
    [-2.6, 2.6],
    [2.6, 2.6],
  ]) {
    group.add(cyl(0.16, 0.2, 2.2, DARK_WOOD, px, deckY - 1.1, pz, 6));
  }
  for (let i = 0; i < 7; i++) {
    group.add(box(6.4, 0.14, 0.85, i % 2 ? WOOD : DARK_WOOD, 0, deckY, -2.6 + i * 0.87));
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    group.add(cyl(0.06, 0.06, 1.1, WOOD, Math.cos(a) * 3.0, deckY + 0.55, Math.sin(a) * 3.0, 4));
  }
  const rail = new THREE.Mesh(new THREE.TorusGeometry(3.0, 0.055, 6, 24), WOOD);
  rail.rotation.x = Math.PI / 2;
  rail.position.y = deckY + 1.1;
  group.add(rail);
  group.add(box(2.2, 0.5, 0.6, DARK_WOOD, 0, deckY + 0.25, -1.6));
  const platforms: Platform[] = [{ x0: x - 3.2, x1: x + 3.2, z0: z - 3.2, z1: z + 3.2, y: base + deckY + 0.1 }];
  return { group, platforms };
}

function buildStones(): { group: THREE.Group; monoliths: Monolith[]; vaultDoor: THREE.Mesh; vaultInner: THREE.Group } {
  const group = new THREE.Group();
  group.name = "singing-stones";
  const monoliths: Monolith[] = [];

  for (const s of STONE_POSITIONS) {
    const g = new THREE.Group();
    const base = terrainHeight(s.x, s.z);
    g.position.set(s.x, base, s.z);
    g.lookAt(26, base, -30);
    const stone = box(1.4, 4.4, 0.95, DARK_STONE, 0, 2.1, 0);
    stone.rotation.z = (s.glyph % 2 === 0 ? 1 : -1) * 0.035;
    g.add(stone);
    const glyph = new THREE.Mesh(
      new THREE.PlaneGeometry(0.8, 1.6),
      new THREE.MeshBasicMaterial({
        map: makeGlyphTexture(String(s.glyph), "#ffd7a0"),
        transparent: true,
        color: 0xffcf9a,
        depthWrite: false,
      }),
    );
    glyph.position.set(0, 2.4, 0.49);
    g.add(glyph);
    const glow = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 1.35, 24),
      new THREE.MeshBasicMaterial({ color: 0x74e3d2, transparent: true, opacity: 0.0, depthWrite: false, side: THREE.DoubleSide }),
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.08;
    g.add(glow);
    group.add(g);
    monoliths.push({ group: g, stone, glow });
  }

  // Vault set into the ground behind the ring.
  const vx = 26;
  const vz = -37;
  const vy = terrainHeight(vx, vz);
  const vault = new THREE.Group();
  vault.position.set(vx, vy, vz);
  vault.add(box(7.2, 0.5, 6.4, STONE, 0, 0.25, 0));
  vault.add(box(0.6, 3.4, 6.2, STONE, -3.3, 1.7, 0));
  vault.add(box(0.6, 3.4, 6.2, STONE, 3.3, 1.7, 0));
  vault.add(box(6.6, 3.4, 0.6, STONE, 0, 1.7, -2.9));
  vault.add(box(6.6, 0.6, 6.2, STONE, 0, 4.0, 0));
  const door = box(2.6, 3.2, 0.45, DARK_STONE, 0, 1.6, 2.95);
  vault.add(door);
  // Dim interior and a pedestal.
  const inner = new THREE.Group();
  inner.add(box(1.6, 1.2, 1.6, DARK_STONE, 0, 0.85, -0.8));
  const innerLight = new THREE.PointLight(0xffb45f, 3, 8, 2);
  innerLight.position.set(0, 2.2, -0.4);
  inner.add(innerLight);
  inner.visible = false;
  vault.add(inner);
  group.add(vault);

  return { group, monoliths, vaultDoor: door, vaultInner: inner };
}

function buildCave(): { group: THREE.Group; center: THREE.Vector3; crystals: THREE.PointLight[] } {
  const group = new THREE.Group();
  group.name = "cave";
  const rng = mulberry32(771);
  const crystals: THREE.PointLight[] = [];
  const start = new THREE.Vector2(4, -12);
  const end = new THREE.Vector2(20, -33);
  const rockMat = mat(0x4d4840, 0.98);
  const steps = 9;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = start.x + (end.x - start.x) * t;
    const z = start.y + (end.y - start.y) * t;
    const y = terrainHeight(x, z);
    for (const side of [-1, 1]) {
      const nx = (end.y - start.y);
      const nz = -(end.x - start.x);
      const len = Math.hypot(nx, nz);
      const offX = (nx / len) * side * 4.6;
      const offZ = (nz / len) * side * 4.6;
      for (let k = 0; k < 2; k++) {
        const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(2.6 + rng() * 1.6, 1), rockMat);
        boulder.position.set(
          x + offX + (rng() - 0.5) * 1.6,
          y + 1.4 + rng() * 2.4 + k * 1.2,
          z + offZ + (rng() - 0.5) * 1.6,
        );
        boulder.rotation.set(rng() * 3, rng() * 3, rng() * 3);
        boulder.scale.set(1, 1.6 + rng() * 0.8, 1);
        boulder.castShadow = true;
        boulder.receiveShadow = true;
        group.add(boulder);
      }
    }
    // Roof, with a gap at the mouth so daylight gets in.
    if (i >= 2) {
      const roof = new THREE.Mesh(new THREE.DodecahedronGeometry(4.4 + rng() * 2.0, 1), rockMat);
      roof.position.set(x, y + 5.6 + rng() * 1.2, z);
      roof.rotation.set(rng() * 3, rng() * 3, rng() * 3);
      roof.scale.set(1.5, 0.55, 1.3);
      roof.castShadow = true;
      group.add(roof);
    }
    if (i === 4 || i === 7) {
      const lantern = new THREE.PointLight(0x88d8c8, i === 7 ? 8 : 5, 14, 2);
      lantern.position.set(x, y + 2.0, z);
      group.add(lantern);
      crystals.push(lantern);
    }
  }

  // Crystal cluster at the back.
  const backX = 19;
  const backZ = -31;
  const backY = terrainHeight(backX, backZ);
  for (let i = 0; i < 7; i++) {
    const c = new THREE.Mesh(
      new THREE.ConeGeometry(0.22 + rng() * 0.2, 0.9 + rng() * 1.5, 5),
      new THREE.MeshStandardMaterial({
        color: 0x6fe0d0,
        emissive: 0x2fbfae,
        emissiveIntensity: 1.6,
        roughness: 0.25,
        metalness: 0.1,
      }),
    );
    c.position.set(backX - 2.4 + rng() * 2, backY + 0.5, backZ - 1 + rng() * 2);
    c.rotation.set((rng() - 0.5) * 0.7, rng() * 3, (rng() - 0.5) * 0.7);
    group.add(c);
  }
  const backLight = new THREE.PointLight(0x59d9c6, 7, 12, 2);
  backLight.position.set(backX - 1.4, backY + 2.0, backZ - 0.4);
  group.add(backLight);
  crystals.push(backLight);

  // Fern bed, plinth and wall drawings.
  const bed = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.9, 0.25, 9), mat(0x3f5c33, 1));
  bed.position.set(12, terrainHeight(12, -22) + 0.2, -22);
  group.add(bed);
  const plinth = box(1.1, 1.3, 1.1, STONE, backX, backY + 0.75, backZ);
  group.add(plinth);

  const glyph = new THREE.Mesh(
    new THREE.PlaneGeometry(2.0, 2.0),
    new THREE.MeshBasicMaterial({
      map: makeGlyphTexture("∿", "#9fe6d6"),
      transparent: true,
      depthWrite: false,
      opacity: 0.8,
    }),
  );
  glyph.position.set(14.4, terrainHeight(14.4, -27) + 2.4, -27.2);
  glyph.rotation.y = 0.7;
  group.add(glyph);

  const center = new THREE.Vector3(12, terrainHeight(12, -22), -22);
  return { group, center, crystals };
}

function buildGrotto(): { group: THREE.Group; center: THREE.Vector3 } {
  const group = new THREE.Group();
  group.name = "sea-grotto";
  const cx = -150;
  const cz = 50;
  const rng = mulberry32(4242);
  const floor = terrainHeight(cx, cz);
  group.position.set(cx, 0, cz);

  // Ring of boulders, with a clear entrance on the island-facing side.
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    const gap = Math.abs(a - Math.PI * 0.5) < 0.5;
    const radius = 10 + rng() * 3;
    const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(3.2 + rng() * 2.2, 1), mat(0x4f5147, 0.98));
    boulder.position.set(
      Math.cos(a) * radius,
      floor + 0.6 + (gap ? -1.4 : rng() * 2),
      Math.sin(a) * radius,
    );
    boulder.rotation.set(rng() * 3, rng() * 3, rng() * 3);
    boulder.scale.set(1.2, 1.7, 1.1);
    if (gap) boulder.visible = false;
    boulder.castShadow = true;
    group.add(boulder);
  }
  // Roof, above the waterline so there is an air pocket.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const roofRock = new THREE.Mesh(new THREE.DodecahedronGeometry(4.6 + rng() * 1.6, 1), mat(0x504f45, 0.98));
    roofRock.position.set(Math.cos(a) * 5.5, 3.4 + rng() * 1.6, Math.sin(a) * 5.5);
    roofRock.rotation.set(rng() * 3, rng() * 3, rng() * 3);
    roofRock.scale.set(1.5, 0.6, 1.4);
    roofRock.castShadow = true;
    group.add(roofRock);
  }
  const altar = box(2.6, 1.1, 1.8, STONE, 0, floor + 0.7, 0);
  group.add(altar);
  // A shelf of rock above the waterline, for whatever the sea left behind.
  group.add(box(3.4, 1.2, 2.6, STONE, 0, 0.45, -5.2));
  const bellGlow = new THREE.PointLight(0x63e7d3, 5, 20, 2);
  bellGlow.position.set(0, floor + 3.6, 0);
  group.add(bellGlow);
  // Glowing anemones on the walls.
  for (let i = 0; i < 10; i++) {
    const a = rng() * Math.PI * 2;
    const c = new THREE.Mesh(
      new THREE.SphereGeometry(0.22 + rng() * 0.2, 6, 5),
      new THREE.MeshStandardMaterial({ color: 0x8ff0dd, emissive: 0x35c6b3, emissiveIntensity: 1.4, roughness: 0.4 }),
    );
    c.position.set(Math.cos(a) * 8.6, floor + 1.2 + rng() * 4.4, Math.sin(a) * 8.6);
    group.add(c);
  }
  return { group, center: new THREE.Vector3(cx, floor, cz) };
}

function buildTemple(): THREE.Group {
  const group = new THREE.Group();
  group.name = "drowned-court";
  const cx = 120;
  const cz = -118;
  const floor = terrainHeight(cx, cz);
  group.position.set(cx, floor, cz);

  group.add(box(24, 0.8, 20, mat(0x59665e, 0.96), 0, 0.2, 0));
  for (let i = 0; i < 15; i++) {
    const x = -10 + (i % 5) * 5;
    const z = -8 + Math.floor(i / 5) * 8;
    group.add(box(3.6, 0.12, 3.4, mat(0x6a7367, 0.95), x, 0.68, z));
  }
  const columns: [number, number, number][] = [
    [-9, -7, 7.4],
    [-9, 5, 3.2],
    [-3, -7, 8.0],
    [3, -7, 2.4],
    [9, -7, 7.0],
    [9, 5, 4.2],
    [3, 7, 1.6],
    [-3, 7, 6.2],
  ];
  for (const [x, z, h] of columns) {
    group.add(cyl(1.0, 1.15, h, STONE, x, 0.6 + h / 2, z, 14));
    group.add(cyl(1.25, 1.25, 0.3, DARK_STONE, x, 0.75, z, 14));
    if (h > 6) group.add(cyl(1.25, 1.15, 0.5, DARK_STONE, x, 0.6 + h, z, 14));
  }
  // Fallen drums and an architrave.
  for (let i = 0; i < 5; i++) {
    const drum = cyl(0.95, 0.95, 2.4, STONE, -6 + i * 2.6, 1.6, 2.4, 12);
    drum.rotation.z = Math.PI / 2;
    drum.rotation.y = 0.3 * i;
    group.add(drum);
  }
  group.add(box(11, 1.2, 1.8, STONE, 0, 7.5, -7.2));
  // Altar with a throne-like silhouette.
  group.add(box(2.2, 1.0, 2.2, DARK_STONE, 0, 1.15, -2.5));
  group.add(box(2.2, 3.0, 0.5, DARK_STONE, 0, 1.8, -3.6));
  const glow = new THREE.PointLight(0x7ce7d6, 6, 24, 2);
  glow.position.set(0, 5, -2);
  group.add(glow);
  // Coral.
  const rng = mulberry32(88);
  for (let i = 0; i < 18; i++) {
    const coral = new THREE.Mesh(
      new THREE.ConeGeometry(0.18 + rng() * 0.3, 0.6 + rng() * 1.4, 5),
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(0xc27c8c).lerp(new THREE.Color(0xd9b06a), rng()),
        emissive: 0x4a2b33,
        emissiveIntensity: 0.5,
        roughness: 0.8,
      }),
    );
    const a = rng() * Math.PI * 2;
    const r = 6 + rng() * 7;
    coral.position.set(Math.cos(a) * r, 0.7, Math.sin(a) * r);
    coral.rotation.z = (rng() - 0.5) * 0.4;
    group.add(coral);
  }
  return group;
}

function buildWreck(kind: "south" | "north"): THREE.Group {
  const group = new THREE.Group();
  group.name = `wreck-${kind}`;
  const [cx, cz, rot] = kind === "south" ? [22, 132, 1.2] : [20, -150, -0.4];
  const floor = terrainHeight(cx, cz);
  group.position.set(cx, floor, cz);
  group.rotation.y = rot;
  const length = kind === "south" ? 7 : 17;
  const beam = kind === "south" ? 2.4 : 5;
  group.rotation.z = kind === "south" ? 0.35 : 0.08;

  const hull = new THREE.Group();
  const ribMat = DARK_WOOD;
  const ribs = kind === "south" ? 6 : 10;
  for (let i = 0; i < ribs; i++) {
    const t = i / (ribs - 1);
    const z = -length / 2 + t * length;
    const w = beam * Math.sin(Math.PI * Math.pow(t, 0.8)) * 0.9 + 0.3;
    for (const side of [-1, 1]) {
      const rib = box(0.26, 2.6, 0.34, ribMat, side * w, 1.1, z);
      rib.rotation.z = side * 0.28;
      hull.add(rib);
    }
  }
  hull.add(box(0.36, 0.36, length, DARK_WOOD, 0, 0.2, 0));
  // Planking, partially missing.
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    const z = -length / 2 + t * length;
    if (i % 4 === 2) continue;
    const w = beam * Math.sin(Math.PI * Math.pow(t, 0.8)) * 0.85;
    const plank = box(0.16, 1.5, 0.8, WOOD, w, 1.0, z);
    plank.rotation.z = 0.28;
    hull.add(plank);
    const plank2 = box(0.16, 1.5, 0.8, WOOD, -w, 1.0, z);
    plank2.rotation.z = -0.28;
    hull.add(plank2);
  }
  group.add(hull);
  // Broken mast.
  const mast = cyl(0.22, 0.3, kind === "south" ? 4 : 9, DARK_WOOD, 0, kind === "south" ? 2.8 : 4.4, 0, 8);
  mast.rotation.z = kind === "south" ? 0.7 : -0.25;
  group.add(mast);
  if (kind === "north") {
    for (const side of [-1, 1]) {
      const spar = cyl(0.12, 0.18, 9, DARK_WOOD, side * 3.2, 5.4, 0, 6);
      spar.rotation.z = Math.PI / 2;
      group.add(spar);
    }
    // Ribs standing above the water.
    for (let i = 0; i < 6; i++) {
      const rib = box(0.35, 5.2, 0.45, DARK_WOOD, -4 + i * 1.6, 3.0, -3.2);
      rib.rotation.z = (i % 2 ? 1 : -1) * 0.15;
      group.add(rib);
    }
  }
  for (let i = 0; i < 9; i++) {
    const weed = new THREE.Mesh(new THREE.ConeGeometry(0.2, 1.6 + Math.random(), 4), WEED);
    weed.position.set((Math.random() - 0.5) * beam * 1.6, 0.5, (Math.random() - 0.5) * length);
    group.add(weed);
  }
  return group;
}

function buildShrine(x: number, z: number, tall: boolean): { group: THREE.Group; platforms: Platform[] } {
  const group = new THREE.Group();
  const base = terrainHeight(x, z);
  group.position.set(x, base, z);
  for (let i = 0; i < 5; i++) {
    const s = 1.2 - i * 0.16;
    group.add(box(s, 0.5, s, STONE, (i % 2 ? 0.15 : -0.1), 0.25 + i * 0.42, (i % 2 ? -0.12 : 0.1), i * 0.2));
  }
  if (tall) {
    group.add(cyl(0.9, 1.5, 5.6, STONE, 0, 2.8, 0, 8));
    group.add(box(2.6, 0.35, 2.6, DARK_STONE, 0, 5.6, 0));
    group.add(box(1.6, 1.3, 1.6, STONE, 0, 6.4, 0));
    group.add(box(0.8, 0.3, 0.8, DARK_STONE, 0, 7.1, 0));
  }
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.4, 0.4, 10), DARK_STONE);
  bowl.position.set(0.9, 0.9, 0.4);
  group.add(bowl);
  const platforms: Platform[] = tall ? [{ x0: x - 1.3, x1: x + 1.3, z0: z - 1.3, z1: z + 1.3, y: base + 6.6 }] : [];
  return { group, platforms };
}

function buildHermitCamp(): THREE.Group {
  const group = new THREE.Group();
  group.name = "hermit-camp";
  const cx = -116;
  const cz = -66;
  const base = terrainHeight(cx, cz);
  group.position.set(cx, base, cz);

  const tent = new THREE.Group();
  tent.position.set(0, 0, 0);
  const canvasGeo = new THREE.ConeGeometry(2.7, 2.5, 4, 1, true);
  canvasGeo.rotateY(Math.PI / 4);
  const canvas = new THREE.Mesh(canvasGeo, CANVAS);
  canvas.material.side = THREE.DoubleSide;
  canvas.position.y = 1.25;
  canvas.castShadow = true;
  tent.add(canvas);
  group.add(tent);
  const fireY = base;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), STONE);
    stone.position.set(3.4 + Math.cos(a) * 0.8, 0.14, 1.4 + Math.sin(a) * 0.8);
    group.add(stone);
  }
  group.add(box(1.2, 0.5, 0.7, DARK_WOOD, 3.4, 0.4, 1.4, 0.4));
  group.add(box(1.0, 0.8, 1.2, WOOD, -3.2, 0.5, 1.8, 0.2));
  group.add(box(1.4, 0.3, 0.9, DARK_WOOD, -2.0, 0.9, -2.2, -0.3));
  // Notebooks and a lantern.
  group.add(box(0.5, 0.08, 0.7, mat(0xd8cdb0, 0.95), -2.0, 1.08, -2.2, 0.15));
  const lantern = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.4, 0.3),
    new THREE.MeshStandardMaterial({ color: 0xffe0b0, emissive: 0xffb45f, emissiveIntensity: 1.5, roughness: 0.5 }),
  );
  lantern.position.set(-2.6, 0.9, -1.2);
  group.add(lantern);
  const light = new THREE.PointLight(0xffb45f, 4, 10, 2);
  light.position.copy(lantern.position);
  group.add(light);
  // Drying rack.
  group.add(cyl(0.07, 0.09, 2.1, DARK_WOOD, -4.4, 1.0, 3.0, 5));
  group.add(cyl(0.07, 0.09, 2.1, DARK_WOOD, -1.6, 1.0, 3.2, 5));
  group.add(cyl(0.05, 0.05, 2.9, DARK_WOOD, -3.0, 1.95, 3.1, 5).rotateZ(Math.PI / 2));
  for (let i = 0; i < 3; i++) {
    group.add(box(0.5, 0.8, 0.06, WEED, -3.7 + i * 0.7, 1.4, 3.1));
  }
  void fireY;
  return group;
}

function buildSignpost(): THREE.Group {
  const group = new THREE.Group();
  const x = -4;
  const z = 90;
  const base = terrainHeight(x, z);
  group.position.set(x, base, z);
  group.add(cyl(0.1, 0.13, 3.0, DARK_WOOD, 0, 1.5, 0, 6));
  const labelMat = new THREE.MeshStandardMaterial({
    map: makeLabelTexture("THE LANDING", "nothing here is yours"),
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  const labelGeo = new THREE.PlaneGeometry(2.4, 1.2);
  const label = new THREE.Mesh(labelGeo, labelMat);
  label.position.set(0, 2.5, 0.07);
  const labelBack = new THREE.Mesh(labelGeo, labelMat);
  labelBack.rotation.y = Math.PI;
  labelBack.position.set(0, 2.5, -0.07);
  group.add(label, labelBack);
  const arm = box(2.0, 0.28, 0.1, WOOD, 1.0, 1.9, 0.08, 0);
  group.add(arm);
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.5, 4), WOOD);
  arrow.rotation.z = -Math.PI / 2;
  arrow.position.set(2.0, 1.9, 0.08);
  group.add(arrow);
  return group;
}

function buildLagoonRuin(): THREE.Group {
  const group = new THREE.Group();
  group.name = "lagoon-ruin";
  const cx = -86;
  const cz = 6;
  const base = terrainHeight(cx, cz);
  group.position.set(cx, base, cz);
  for (let i = 0; i < 5; i++) {
    const a = -0.8 + i * 0.5;
    const col = cyl(0.42, 0.55, 2.6 + (i % 2) * 1.4, STONE, Math.cos(a) * 7, 1.4, Math.sin(a) * 7, 8);
    col.rotation.z = (i % 2 ? 1 : -1) * 0.08;
    group.add(col);
  }
  group.add(box(3.4, 0.8, 2.4, DARK_STONE, 0, 0.5, -2.4, 0.3));
  return group;
}

export function buildLandmarks(): Landmarks {
  const group = new THREE.Group();
  group.name = "landmarks";
  const platforms: Platform[] = [];
  const fires: THREE.Mesh[] = [];
  const crystals: THREE.PointLight[] = [];

  const dock = buildDock();
  group.add(dock.group);
  platforms.push(...dock.platforms);

  const hamlet = buildHamlet();
  group.add(hamlet.group);

  const lighthouse = buildLighthouse();
  group.add(lighthouse.group);

  const lookout = buildLookout();
  group.add(lookout.group);
  platforms.push(...lookout.platforms);

  const stones = buildStones();
  group.add(stones.group);

  const cave = buildCave();
  group.add(cave.group);
  crystals.push(...cave.crystals);

  const grotto = buildGrotto();
  group.add(grotto.group);

  group.add(buildTemple());

  const wreckSouth = buildWreck("south");
  group.add(wreckSouth);
  const wreckNorth = buildWreck("north");
  group.add(wreckNorth);

  const hermit = buildHermitCamp();
  group.add(hermit);
  group.add(buildLagoonRuin());

  const shrines: [number, number, boolean][] = [
    [176, 146, false],
    [-178, -74, true],
    [34, -206, true],
    [222, -24, false],
  ];
  for (const [x, z, tall] of shrines) {
    const shrine = buildShrine(x, z, tall);
    group.add(shrine.group);
    platforms.push(...shrine.platforms);
  }

  group.add(buildSignpost());

  // Blue hole marker buoy.
  const buoy = new THREE.Group();
  buoy.position.set(-84, 0.2, -186);
  buoy.add(cyl(0.4, 0.5, 0.5, RED, 0, 0.1, 0, 8));
  buoy.add(cyl(0.06, 0.06, 3.4, METAL, 0, 1.8, 0, 5));
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.7), new THREE.MeshStandardMaterial({ color: 0xc4695a, side: THREE.DoubleSide, roughness: 0.9 }));
  flag.position.set(0.62, 3.1, 0);
  buoy.add(flag);
  group.add(buoy);

  // Boat mooring buoys at the landing.
  for (const [x, z] of [
    [-13, 112],
    [1, 115],
  ]) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), CREAM);
    b.position.set(x, 0.1, z);
    group.add(b);
  }

  // Fireflies / embers at the camps: small additive sprites that the game flickers.
  for (const [x, z] of [
    [-60, 68],
    [-116, -66],
    [-3, 101],
  ]) {
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.35, 1.1, 6),
      new THREE.MeshBasicMaterial({ color: 0xffb35f, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    flame.position.set(x, terrainHeight(x, z) + 0.6, z);
    group.add(flame);
    const light = new THREE.PointLight(0xff9b4a, 6, 14, 2);
    light.position.set(x, terrainHeight(x, z) + 1.2, z);
    group.add(light);
    fires.push(flame);
  }

  const vaultInner = stones.vaultInner;
  const chest = new THREE.Group();
  chest.add(box(1.0, 0.7, 0.7, WOOD, 0, 0.35, 0));
  chest.add(box(1.02, 0.16, 0.72, DARK_WOOD, 0, 0.72, 0));
  chest.add(box(0.18, 0.2, 0.1, BRONZE, 0, 0.42, 0.4));
  chest.visible = false;
  chest.position.set(118, terrainHeight(118, 39) + 0.2, 39);
  group.add(chest);

  // A little stone stair for the cache, so the chest sits on something.
  group.add(box(2.2, 0.25, 1.6, STONE, 118, terrainHeight(118, 39) + 0.12, 39));

  const caveDoorway = new THREE.Vector3(4, terrainHeight(4, -12), -12);

  return {
    group,
    platforms,
    monoliths: stones.monoliths,
    vaultDoor: stones.vaultDoor,
    vaultInner,
    beaconBeam: lighthouse.beam,
    beaconLamp: lighthouse.lamp,
    beaconLight: lighthouse.light,
    cacheChest: chest,
    fires,
    crystals,
    caveDoorway,
    grottoCenter: grotto.center,
  };
}

export function animateLandmarks(
  landmarks: Landmarks,
  time: number,
  state: { beaconLit: boolean; stonesSolved: boolean; stonePulse: number },
) {
  for (let i = 0; i < landmarks.fires.length; i++) {
    const f = landmarks.fires[i];
    const s = 0.9 + Math.sin(time * 7 + i * 1.7) * 0.14 + Math.sin(time * 13 + i) * 0.06;
    f.scale.set(s, s * (1 + Math.sin(time * 9 + i) * 0.1), s);
  }
  for (let i = 0; i < landmarks.monoliths.length; i++) {
    const m = landmarks.monoliths[i];
    const glowMat = m.glow.material as THREE.MeshBasicMaterial;
    const target = state.stonesSolved ? 0.55 : state.stonePulse > i ? 0.3 : 0;
    glowMat.opacity += (target - glowMat.opacity) * 0.08;
    m.glow.rotation.z = time * 0.25;
  }
  const beamMat = landmarks.beaconBeam.material as THREE.MeshBasicMaterial;
  beamMat.opacity += ((state.beaconLit ? 0.11 : 0) - beamMat.opacity) * 0.03;
  if (state.beaconLit) landmarks.beaconBeam.rotation.y = time * 0.55;
  const lampMat = landmarks.beaconLamp.material as THREE.MeshStandardMaterial;
  lampMat.emissiveIntensity += ((state.beaconLit ? 2.6 : 0.35) - lampMat.emissiveIntensity) * 0.05;
  landmarks.beaconLight.intensity += ((state.beaconLit ? 40 : 0) - landmarks.beaconLight.intensity) * 0.04;
  if (state.stonesSolved) {
    landmarks.vaultInner.visible = true;
    landmarks.vaultDoor.position.y += (0.35 - landmarks.vaultDoor.position.y) * 0.03;
  }
}
