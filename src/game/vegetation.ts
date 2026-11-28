import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { mulberry32, smoothstep } from "./noise";
import { DISCOVERIES } from "./discoveries";
import { slopeAt, terrainHeight } from "./world";

const windUniform = { value: 0 };

function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  // mergeGeometries requires a single indexing scheme; primitives differ.
  const normalised = parts.map((p) => (p.index ? p.toNonIndexed() : p));
  const merged = mergeGeometries(normalised, false);
  if (!merged) throw new Error("Failed to merge vegetation geometry");
  parts.forEach((p) => p.dispose());
  normalised.forEach((g) => {
    if (!parts.includes(g)) g.dispose();
  });
  return merged;
}

function paint(geometry: THREE.BufferGeometry, color: THREE.Color, vary = 0.06): THREE.BufferGeometry {
  const pos = geometry.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    c.copy(color);
    const n = Math.sin(pos.getX(i) * 12.7 + pos.getZ(i) * 9.1 + pos.getY(i) * 5.3) * 0.5 + 0.5;
    c.offsetHSL(0, 0, (n - 0.5) * vary);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geometry;
}

function frondGeometry(length: number, width: number, droop: number, color: THREE.Color): THREE.BufferGeometry {
  const segs = 6;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const w = width * Math.sin(Math.PI * Math.pow(t, 0.65)) * (1 - t * 0.65);
    const y = -droop * t * t * length * 0.42;
    const z = t * length;
    positions.push(-w, y, z, w, y, z);
    uvs.push(0, t, 1, t);
    if (i < segs) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return paint(g, color, 0.1);
}

function palmGeometry(seed: number): THREE.BufferGeometry {
  const rng = mulberry32(seed);
  const height = 7 + rng() * 4;
  const lean = (rng() - 0.5) * 3.2;
  const trunk = new THREE.CylinderGeometry(0.16, 0.32, height, 6, 6);
  trunk.translate(0, height / 2, 0);
  const pos = trunk.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const bend = Math.pow(y / height, 2) * lean;
    pos.setX(i, pos.getX(i) + bend);
    pos.setZ(i, pos.getZ(i) + Math.pow(y / height, 2) * lean * 0.3);
  }
  trunk.computeVertexNormals();
  paint(trunk, new THREE.Color(0x8a7355), 0.12);

  const parts: THREE.BufferGeometry[] = [trunk];
  const fronds = 8;
  for (let i = 0; i < fronds; i++) {
    const len = 3.2 + rng() * 1.4;
    const g = frondGeometry(len, 0.55 + rng() * 0.2, 0.7 + rng() * 0.5, new THREE.Color(0x24512b).lerp(new THREE.Color(0x5e8239), rng() * 0.55));
    const angle = (i / fronds) * Math.PI * 2 + rng() * 0.3;
    const m = new THREE.Matrix4();
    m.makeRotationY(angle);
    m.multiply(new THREE.Matrix4().makeRotationX(-0.2 - rng() * 0.25));
    g.applyMatrix4(m);
    g.translate(lean, height, lean * 0.3);
    parts.push(g);
  }
  return mergeParts(parts);
}

function broadleafGeometry(seed: number): THREE.BufferGeometry {
  const rng = mulberry32(seed);
  const height = 6 + rng() * 6;
  const trunk = new THREE.CylinderGeometry(0.22, 0.45, height * 0.75, 6, 3);
  trunk.translate(0, height * 0.375, 0);
  paint(trunk, new THREE.Color(0x6b5942), 0.1);
  const parts: THREE.BufferGeometry[] = [trunk];
  const blobs = 4;
  for (let i = 0; i < blobs; i++) {
    const r = 1.9 + rng() * 1.6;
    const g = new THREE.IcosahedronGeometry(r, 1);
    const p = g.attributes.position;
    for (let v = 0; v < p.count; v++) {
      const f = 0.82 + Math.sin(p.getX(v) * 3 + p.getY(v) * 5 + p.getZ(v) * 2) * 0.18;
      p.setXYZ(v, p.getX(v) * f, p.getY(v) * f * 0.82, p.getZ(v) * f);
    }
    g.computeVertexNormals();
    paint(g, new THREE.Color(0x24451f).lerp(new THREE.Color(0x4f7130), rng() * 0.65), 0.12);
    g.translate((rng() - 0.5) * 3.2, height * 0.78 + (rng() - 0.4) * 2.4, (rng() - 0.5) * 3.2);
    parts.push(g);
  }
  return mergeParts(parts);
}

function bushGeometry(seed: number): THREE.BufferGeometry {
  const rng = mulberry32(seed);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const r = 0.7 + rng() * 0.8;
    const g = new THREE.IcosahedronGeometry(r, 1);
    g.scale(1.2, 0.8, 1.2);
    paint(g, new THREE.Color(0x2d5229).lerp(new THREE.Color(0x637f39), rng() * 0.5), 0.16);
    g.translate((rng() - 0.5) * 1.6, r * 0.6 + rng() * 0.4, (rng() - 0.5) * 1.6);
    parts.push(g);
  }
  return mergeParts(parts);
}

function rockGeometry(seed: number): THREE.BufferGeometry {
  const rng = mulberry32(seed);
  const g = new THREE.DodecahedronGeometry(1, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const f = 0.72 + rng() * 0.5;
    p.setXYZ(i, p.getX(i) * f, p.getY(i) * f * 0.85, p.getZ(i) * f);
  }
  g.computeVertexNormals();
  return paint(g, new THREE.Color(0x6a6458).lerp(new THREE.Color(0x3c3a35), rng() * 0.55), 0.18);
}

function grassGeometry(color: THREE.Color): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  for (let b = 0; b < 3; b++) {
    const a = (b / 3) * Math.PI;
    const dx = Math.cos(a) * 0.16;
    const dz = Math.sin(a) * 0.16;
    const base = positions.length / 3;
    positions.push(-dx, 0, -dz, dx, 0, dz, 0, 0.55 + b * 0.12, 0);
    indices.push(base, base + 1, base + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return paint(g, color, 0.2);
}

function windMaterial(color?: THREE.Color, side: THREE.Side = THREE.FrontSide): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: color === undefined,
    color: color ?? 0xffffff,
    roughness: 0.92,
    metalness: 0,
    side,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniform;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uWindTime;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float phase = instanceMatrix[3][0] * 0.21 + instanceMatrix[3][2] * 0.17;
        #else
          float phase = 0.0;
        #endif
        float swayAmount = max(position.y, 0.0) * 0.012;
        transformed.x += sin(uWindTime * 1.15 + phase) * swayAmount * 2.2;
        transformed.z += cos(uWindTime * 0.86 + phase * 1.3) * swayAmount * 1.6;`,
      );
  };
  return material;
}

type Placement = { x: number; z: number; y: number; scale: number; rot: number };

type Exclusion = { x: number; z: number; radius: number };

function exclusions(): Exclusion[] {
  const list: Exclusion[] = DISCOVERIES.map((d) => ({ x: d.x, z: d.z, radius: Math.max(8, d.radius * 0.8) }));
  list.push({ x: -6, z: 93, radius: 20 }); // the landing and its jetty
  list.push({ x: 0, z: -6, radius: 14 }); // cave mouth path
  list.push({ x: 118, z: 44, radius: 16 }); // lighthouse base
  list.push({ x: 26, z: -30, radius: 26 }); // stone ring
  return list;
}

function isExcluded(x: number, z: number, list: Exclusion[]): boolean {
  for (const e of list) {
    if ((x - e.x) * (x - e.x) + (z - e.z) * (z - e.z) < e.radius * e.radius) return true;
  }
  return false;
}

export class Vegetation {
  readonly group = new THREE.Group();
  private materials: THREE.Material[] = [];

  constructor() {
    const rng = mulberry32(90210);
    const excluded = exclusions();

    const palms: Placement[] = [];
    const trees: Placement[] = [];
    const bushes: Placement[] = [];
    const rocks: Placement[] = [];
    const grass: Placement[] = [];

    let attempts = 0;
    while (palms.length < 230 && attempts < 12000) {
      attempts++;
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * 215;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const h = terrainHeight(x, z);
      if (h < 1.3 || h > 8.5) continue;
      if (slopeAt(x, z) > 0.4) continue;
      if (isExcluded(x, z, excluded)) continue;
      palms.push({ x, z, y: h, scale: 0.8 + rng() * 0.7, rot: rng() * Math.PI * 2 });
    }

    attempts = 0;
    while (trees.length < 520 && attempts < 20000) {
      attempts++;
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * 190;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const h = terrainHeight(x, z);
      if (h < 4.5 || h > 42) continue;
      if (slopeAt(x, z) > 0.5) continue;
      if (isExcluded(x, z, excluded)) continue;
      // Dense stands in the low forest, thinning toward the summit.
      const density = smoothstep(4, 12, h) * (1 - smoothstep(30, 42, h));
      if (rng() > density * 0.92 + 0.08) continue;
      trees.push({ x, z, y: h, scale: 0.7 + rng() * 0.9, rot: rng() * Math.PI * 2 });
    }

    attempts = 0;
    while (bushes.length < 950 && attempts < 20000) {
      attempts++;
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * 200;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const h = terrainHeight(x, z);
      if (h < 1.8 || h > 38) continue;
      if (slopeAt(x, z) > 0.6) continue;
      if (isExcluded(x, z, excluded)) continue;
      bushes.push({ x, z, y: h, scale: 0.6 + rng() * 0.9, rot: rng() * Math.PI * 2 });
    }

    attempts = 0;
    while (rocks.length < 320 && attempts < 10000) {
      attempts++;
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * 215;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const h = terrainHeight(x, z);
      if (h < -2 || h > 58) continue;
      const slope = slopeAt(x, z);
      if (slope < 0.3 && rng() > 0.2) continue;
      if (isExcluded(x, z, excluded)) continue;
      rocks.push({ x, z, y: h, scale: 0.5 + rng() * 1.8, rot: rng() * Math.PI * 2 });
    }

    attempts = 0;
    while (grass.length < 2600 && attempts < 20000) {
      attempts++;
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * 190;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const h = terrainHeight(x, z);
      if (h < 1.6 || h > 34) continue;
      if (slopeAt(x, z) > 0.55) continue;
      if (isExcluded(x, z, excluded)) continue;
      grass.push({ x, z, y: h, scale: 0.7 + rng() * 1.2, rot: rng() * Math.PI * 2 });
    }

    const palmMaterials = [windMaterial(undefined, THREE.DoubleSide), windMaterial(undefined, THREE.DoubleSide)];
    const palmGeoms = [palmGeometry(11), palmGeometry(37)];
    for (let v = 0; v < 2; v++) {
      const subset = palms.filter((_, i) => i % 2 === v);
      const mesh = new THREE.InstancedMesh(palmGeoms[v], palmMaterials[v], subset.length);
      mesh.name = `palms-${v}`;
      this.fill(mesh, subset);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }

    const treeMaterial = windMaterial(undefined, THREE.FrontSide);
    const treeGeoms = [broadleafGeometry(5), broadleafGeometry(19), broadleafGeometry(43)];
    for (let v = 0; v < 3; v++) {
      const subset = trees.filter((_, i) => i % 3 === v);
      const mesh = new THREE.InstancedMesh(treeGeoms[v], treeMaterial, subset.length);
      mesh.name = `trees-${v}`;
      this.fill(mesh, subset);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }

    const bushMaterial = windMaterial(undefined, THREE.FrontSide);
    const bushGeoms = [bushGeometry(3), bushGeometry(29)];
    for (let v = 0; v < 2; v++) {
      const subset = bushes.filter((_, i) => i % 2 === v);
      const mesh = new THREE.InstancedMesh(bushGeoms[v], bushMaterial, subset.length);
      mesh.name = `bushes-${v}`;
      this.fill(mesh, subset);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }

    const rockMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
    const rockGeoms = [rockGeometry(7), rockGeometry(31), rockGeometry(53)];
    for (let v = 0; v < 3; v++) {
      const subset = rocks.filter((_, i) => i % 3 === v);
      const mesh = new THREE.InstancedMesh(rockGeoms[v], rockMaterial, subset.length);
      mesh.name = `rocks-${v}`;
      this.fill(mesh, subset);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }

    const grassMaterial = windMaterial(undefined, THREE.DoubleSide);
    const gGeo = grassGeometry(new THREE.Color(0x5d7b3c));
    const grassMesh = new THREE.InstancedMesh(gGeo, grassMaterial, grass.length);
    grassMesh.name = "grass";
    this.fill(grassMesh, grass);
    grassMesh.receiveShadow = true;
    grassMesh.frustumCulled = false;
    this.group.add(grassMesh);

    this.materials.push(palmMaterials[0], palmMaterials[1], treeMaterial, bushMaterial, rockMaterial, grassMaterial);
  }

  private fill(mesh: THREE.InstancedMesh, placements: Placement[]) {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    placements.forEach((pl, i) => {
      p.set(pl.x, pl.y, pl.z);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), pl.rot);
      s.set(pl.scale, pl.scale * (0.9 + (pl.scale % 0.2)), pl.scale);
      m.compose(p, q, s);
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }

  update(time: number) {
    windUniform.value = time;
  }

  dispose() {
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) obj.geometry.dispose();
    });
    this.materials.forEach((m) => m.dispose());
  }
}
