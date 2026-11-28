import * as THREE from "three";
import { clamp01, fbm, lerp, ridged, smoothstep } from "./noise";

export const SEA_LEVEL = 0;
export const WORLD_EXTENT = 640; // full terrain plane size, in world units
export const ISLAND_REACH = 205; // approximate island radius
export const HEIGHTMAP_EXTENT = 420; // half-width covered by the water depth texture

type Peak = { x: number; z: number; r: number; h: number; sharp: number };

/**
 * Hand-placed massifs. Everything else is shaped around these so the island has
 * a real silhouette: a tall central massif, a northern ridge, an eastern
 * headland with cliffs, and a low western peninsula.
 */
const PEAKS: Peak[] = [
  { x: -48, z: -30, r: 96, h: 50, sharp: 1.9 },
  { x: 46, z: -72, r: 70, h: 31, sharp: 2.3 },
  { x: 112, z: 30, r: 62, h: 27, sharp: 2.6 },
  { x: -128, z: -52, r: 54, h: 19, sharp: 2.2 },
  { x: 66, z: 96, r: 46, h: 15, sharp: 2.0 },
  { x: -98, z: 96, r: 42, h: 12, sharp: 2.0 },
];

/** Emerald lagoon basin, hidden in a fold of the western hills. */
const LAGOON = { x: -118, z: 6, r: 32, depth: 8.5 };
/** The blue hole: a deep circular shaft in the sea floor south-west of the island. */
const BLUE_HOLE = { x: -84, z: -186, r: 22, depth: 22 };
/** Small offshore islands reachable only by boat. */
const ISLETS = [
  { x: 176, z: 146, r: 36, h: 26 },
  { x: -178, z: -74, r: 30, h: 22 },
  { x: 34, z: -206, r: 27, h: 28 },
  { x: 222, z: -24, r: 23, h: 21 },
];

function coastEdge(x: number, z: number): number {
  const a = fbm(x * 0.0082 + 13.1, z * 0.0082 - 7.3, 4);
  const b = fbm(x * 0.026 - 4.4, z * 0.026 + 9.2, 3);
  return 168 + (a - 0.5) * 46 + (b - 0.5) * 10;
}

/** Analytic island height. The mesh, physics, boat buoyancy and map all use this. */
export function terrainHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const edge = coastEdge(x, z);
  const t = clamp01(1 - r / Math.max(50, edge));
  const land = smoothstep(0.02, 0.3, t);

  // A gentler toe at the waterline gives real beaches; the mass rises further in.
  let h = Math.pow(t, 1.55) * 27 - 6.4;
  h -= Math.max(0, r - edge) * 0.12;

  // Broad rolling ground.
  h += (fbm(x * 0.019 + 2.2, z * 0.019 - 8.1, 4) - 0.48) * 9.5 * land;

  // Massifs.
  for (const p of PEAKS) {
    const d = Math.hypot(x - p.x, z - p.z);
    const f = clamp01(1 - d / p.r);
    h += p.h * Math.pow(f, p.sharp) * land;
    // Rocky shoulders around the peaks.
    const shoulder = Math.pow(f, 3.0) * 4.6 * land;
    h += (ridged(x * 0.045, z * 0.045, 3) - 0.5) * shoulder;
  }

  // Craggy high ground, kept off the beaches.
  const high = smoothstep(12, 30, h);
  h += (ridged(x * 0.075 + 4, z * 0.075 - 2, 3) - 0.45) * 6.2 * high;

  // Shoreline terraces: soft beach platform just above the tide line.
  const beach = smoothstep(-7.5, 0.4, h) * (1 - smoothstep(3, 10, h));
  h -= beach * (h - 1.2) * 0.7;

  // Offshore islets, lifted out of the deep.
  for (const islet of ISLETS) {
    const d = Math.hypot(x - islet.x, z - islet.z);
    if (d < islet.r * 1.9) {
      const f = 1 - smoothstep(0, islet.r, d);
      h += islet.h * Math.pow(f, 1.7) - 2 * smoothstep(islet.r, islet.r * 1.9, d);
    }
  }

  // Lagoon basin.
  const lagoonD = Math.hypot(x - LAGOON.x, z - LAGOON.z);
  const lagoonMask = 1 - smoothstep(LAGOON.r * 0.35, LAGOON.r, lagoonD);
  h -= LAGOON.depth * Math.pow(lagoonMask, 0.85);

  // Blue hole shaft in the open sea.
  const bhD = Math.hypot(x - BLUE_HOLE.x, z - BLUE_HOLE.z);
  h -= BLUE_HOLE.depth * (1 - smoothstep(0, BLUE_HOLE.r, bhD));

  return h;
}

export function terrainNormal(x: number, z: number, eps = 1.2): THREE.Vector3 {
  const hL = terrainHeight(x - eps, z);
  const hR = terrainHeight(x + eps, z);
  const hD = terrainHeight(x, z - eps);
  const hU = terrainHeight(x, z + eps);
  return new THREE.Vector3(hL - hR, 2 * eps, hD - hU).normalize();
}

export function slopeAt(x: number, z: number): number {
  const n = terrainNormal(x, z);
  return 1 - n.y;
}

export type TerrainPalette = {
  seabed: THREE.Color;
  wetSand: THREE.Color;
  sand: THREE.Color;
  grass: THREE.Color;
  jungle: THREE.Color;
  rock: THREE.Color;
  darkRock: THREE.Color;
  moss: THREE.Color;
};

export const PALETTE: TerrainPalette = {
  seabed: new THREE.Color(0x39493d),
  wetSand: new THREE.Color(0x8a7d62),
  sand: new THREE.Color(0xc7b183),
  grass: new THREE.Color(0x5a793b),
  jungle: new THREE.Color(0x2a472b),
  rock: new THREE.Color(0x625e56),
  darkRock: new THREE.Color(0x37352f),
  moss: new THREE.Color(0x496132),
};

/** Builds the island mesh with baked vertex colours. */
export function buildTerrain(segments = 340): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(WORLD_EXTENT, WORLD_EXTENT, segments, segments);
  geometry.rotateX(-Math.PI / 2);

  const pos = geometry.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const color = new THREE.Color();
  const normal = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = terrainHeight(x, z);
    pos.setY(i, h);

    const eps = 1.5;
    const hx = terrainHeight(x + eps, z) - terrainHeight(x - eps, z);
    const hz = terrainHeight(x, z + eps) - terrainHeight(x, z - eps);
    normal.set(-hx, 2 * eps, -hz).normalize();
    const slope = 1 - normal.y;

    const grain = fbm(x * 0.14 + 3, z * 0.14 - 7, 3);
    const patch = fbm(x * 0.035 - 9, z * 0.035 + 5, 3);

    if (h < -1.5) {
      color.copy(PALETTE.seabed).lerp(PALETTE.wetSand, smoothstep(-9, -1.5, h) * 0.5);
    } else if (h < 2.6) {
      color.copy(PALETTE.wetSand).lerp(PALETTE.sand, smoothstep(-1.5, 1.6, h));
      color.offsetHSL(0, 0, (grain - 0.5) * 0.05);
    } else if (h < 26) {
      const wet = smoothstep(2.6, 4.4, h);
      color.copy(PALETTE.sand).lerp(PALETTE.grass, wet);
      color.lerp(PALETTE.jungle, smoothstep(0.35, 0.85, patch) * 0.8);
      color.offsetHSL(0, 0, (grain - 0.5) * 0.06);
    } else {
      color.copy(PALETTE.jungle).lerp(PALETTE.moss, smoothstep(26, 36, h));
      color.lerp(PALETTE.rock, smoothstep(30, 48, h) * 0.55);
    }

    // Steep faces become exposed rock.
    const rockAmt = smoothstep(0.24, 0.56, slope);
    color.lerp(PALETTE.rock, rockAmt);
    color.lerp(PALETTE.darkRock, smoothstep(0.52, 0.85, slope) * 0.7);

    // Slight ambient occlusion in gullies.
    const gully = smoothstep(0.1, 0.7, patch) * smoothstep(-2, 6, h);
    color.offsetHSL(0, 0, -gully * 0.03);

    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }

  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.95,
    metalness: 0.0,
  });

  // Fine-grain surface detail without any texture downloads.
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vWorldPos;
        varying vec3 vObjectNormal;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
        vObjectNormal = normalize(normal);`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vWorldPos;
        varying vec3 vObjectNormal;
        float hash12(vec2 p) {
          vec3 p3 = fract(vec3(p.xyx) * 0.1031);
          p3 += dot(p3, p3.yzx + 33.33);
          return fract((p3.x + p3.y) * p3.z);
        }
        float vnoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
                     mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
        }`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float n1 = vnoise(vWorldPos.xz * 0.85);
        float n2 = vnoise(vWorldPos.xz * 3.1 + 11.0);
        float n3 = vnoise(vWorldPos.xz * 0.11 - 4.0);
        float speck = (n1 - 0.5) * 0.09 + (n2 - 0.5) * 0.045 + (n3 - 0.5) * 0.08;
        diffuseColor.rgb *= 1.0 + speck;
        float upness = clamp(vObjectNormal.y, 0.0, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.04, 1.02, 0.96), upness * 0.4);`,
      );
  };

  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.name = "island-terrain";
  return mesh;
}

/** Heightmap texture sampled by the ocean shader to draw shallows and foam. */
export function buildHeightTexture(size = 384): THREE.DataTexture {
  // Packed into 8 bits over -40..60 m so it filters everywhere without
  // depending on float-texture extensions.
  const data = new Uint8Array(size * size);
  const min = -HEIGHTMAP_EXTENT;
  const step = (HEIGHTMAP_EXTENT * 2) / (size - 1);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const wx = min + x * step;
      const wz = min + y * step;
      data[y * size + x] = Math.round(clamp01((terrainHeight(wx, wz) + 40) / 100) * 255);
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RedFormat, THREE.UnsignedByteType);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

export function heightTextureUV(x: number, z: number): { u: number; v: number } {
  return {
    u: (x + HEIGHTMAP_EXTENT) / (HEIGHTMAP_EXTENT * 2),
    v: (z + HEIGHTMAP_EXTENT) / (HEIGHTMAP_EXTENT * 2),
  };
}

/** Finds a good landing spot on the south beach, with dry sand under foot. */
export function findSpawn(): THREE.Vector3 {
  for (let z = 195; z > 70; z -= 1.5) {
    for (const x of [0, 6, -6, 12, -12, 20, -20]) {
      const h = terrainHeight(x, z);
      if (h > 1.1 && h < 2.6 && slopeAt(x, z) < 0.3) return new THREE.Vector3(x, h, z);
    }
  }
  return new THREE.Vector3(0, 2, 120);
}

/** Finds a shallow shore point near a target, for docks and moored boats. */
export function findShoreSpot(cx: number, cz: number, radius = 45): THREE.Vector3 {
  let best: THREE.Vector3 | null = null;
  let bestScore = Infinity;
  for (let a = 0; a < Math.PI * 2; a += 0.08) {
    for (let r = 4; r < radius; r += 2) {
      const x = cx + Math.cos(a) * r;
      const z = cz + Math.sin(a) * r;
      const h = terrainHeight(x, z);
      if (h > 0.4 && h < 1.7) {
        const score = Math.abs(h - 1.0) + r * 0.02;
        if (score < bestScore) {
          bestScore = score;
          best = new THREE.Vector3(x, h, z);
        }
      }
    }
  }
  return best ?? new THREE.Vector3(cx, terrainHeight(cx, cz), cz);
}

/** Deep water point near a shoreline, used to float boats at the dock. */
export function findWaterNear(x: number, z: number, minDepth = 1.8, radius = 30): THREE.Vector3 {
  for (let r = 4; r < radius; r += 2) {
    for (let a = 0; a < Math.PI * 2; a += 0.2) {
      const px = x + Math.cos(a) * r;
      const pz = z + Math.sin(a) * r;
      if (terrainHeight(px, pz) < -minDepth) return new THREE.Vector3(px, 0, pz);
    }
  }
  return new THREE.Vector3(x, 0, z + 10);
}

export function isWalkable(x: number, z: number): boolean {
  const h = terrainHeight(x, z);
  return h > -1.4 && slopeAt(x, z) < 0.68;
}

export function shoreDistance(x: number, z: number): number {
  return terrainHeight(x, z);
}

export { lerp };
