import * as THREE from "three";
import { HEIGHTMAP_EXTENT } from "./world";

export type Wave = {
  dir: [number, number];
  wavelength: number;
  amplitude: number;
  speed: number;
  steepness: number;
};

/**
 * The single source of truth for the sea state. The GPU displaces the surface
 * with these Gerstner waves and the CPU samples the same sum for buoyancy,
 * swimming and shoreline audio-less feedback, so boats always sit in the water
 * the player can see.
 */
export const OCEAN_WAVES: Wave[] = [
  { dir: [1.0, 0.28], wavelength: 64, amplitude: 0.62, speed: 0.62, steepness: 0.5 },
  { dir: [0.72, -0.8], wavelength: 36, amplitude: 0.34, speed: 0.78, steepness: 0.45 },
  { dir: [-0.42, 0.88], wavelength: 22, amplitude: 0.2, speed: 0.95, steepness: 0.4 },
  { dir: [0.94, 0.5], wavelength: 13, amplitude: 0.11, speed: 1.15, steepness: 0.35 },
  { dir: [0.2, 0.98], wavelength: 7.5, amplitude: 0.055, speed: 1.4, steepness: 0.3 },
];

export const WAVE_AMPLITUDE_SUM = OCEAN_WAVES.reduce((s, w) => s + w.amplitude, 0);

function normDir(w: Wave): [number, number] {
  const l = Math.hypot(w.dir[0], w.dir[1]);
  return [w.dir[0] / l, w.dir[1] / l];
}

export const WAVE_UNIFORMS = OCEAN_WAVES.map((w) => {
  const [dx, dz] = normDir(w);
  const k = (Math.PI * 2) / w.wavelength;
  return {
    dir: new THREE.Vector2(dx, dz),
    k,
    amplitude: w.amplitude,
    omega: w.speed,
    steepness: w.steepness,
  };
});

/** CPU evaluation of the Gerstner sum (height only). */
export function waveHeightAt(x: number, z: number, time: number): number {
  let y = 0;
  for (const w of WAVE_UNIFORMS) {
    const phase = (w.dir.x * x + w.dir.y * z) * w.k + time * w.omega;
    y += w.amplitude * Math.sin(phase);
  }
  return y;
}

/** Approximate surface normal via central differences. */
export function waveNormalAt(x: number, z: number, time: number, out = new THREE.Vector3()): THREE.Vector3 {
  const e = 0.6;
  const hL = waveHeightAt(x - e, z, time);
  const hR = waveHeightAt(x + e, z, time);
  const hD = waveHeightAt(x, z - e, time);
  const hU = waveHeightAt(x, z + e, time);
  return out.set(hL - hR, 2 * e, hD - hU).normalize();
}

const NOISE_GLSL = /* glsl */ `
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
  }
  float fbm2(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * vnoise(p);
      p *= 2.07;
      a *= 0.5;
    }
    return v;
  }
`;

const WATER_VERT = /* glsl */ `
  uniform float uTime;
  uniform vec2 uWaveDir[5];
  uniform float uWaveK[5];
  uniform float uWaveAmp[5];
  uniform float uWaveOmega[5];
  uniform float uWaveSteep[5];

  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  varying float vWaveHeight;
  varying float vFogDepth;

  vec3 gerstner(vec2 p, vec2 dir, float k, float amp, float omega, float steep, float time) {
    float phase = dot(dir, p) * k + time * omega;
    float c = cos(phase);
    float s = sin(phase);
    float wa = k * amp;
    return vec3(steep * amp * dir.x * c, amp * s, steep * amp * dir.y * c);
  }

  void main() {
    vec3 world = (modelMatrix * vec4(position, 1.0)).xyz;
    vec2 p = world.xz;
    vec3 displacement = vec3(0.0);
    vec3 tangent = vec3(1.0, 0.0, 0.0);
    vec3 binormal = vec3(0.0, 0.0, 1.0);

    for (int i = 0; i < 5; i++) {
      vec2 dir = uWaveDir[i];
      float k = uWaveK[i];
      float amp = uWaveAmp[i];
      float omega = uWaveOmega[i];
      float phase = dot(dir, p) * k + uTime * omega;
      float c = cos(phase);
      float s = sin(phase);
      float wa = k * amp;
      displacement += vec3(uWaveSteep[i] * amp * dir.x * c, amp * s, uWaveSteep[i] * amp * dir.y * c);
      tangent += vec3(-uWaveSteep[i] * wa * dir.x * dir.x * s, wa * dir.x * c, -uWaveSteep[i] * wa * dir.x * dir.y * s);
      binormal += vec3(-uWaveSteep[i] * wa * dir.x * dir.y * s, wa * dir.y * c, -uWaveSteep[i] * wa * dir.y * dir.y * s);
    }

    world += displacement;
    vWorldPos = world;
    vNormalW = normalize(cross(binormal, tangent));
    vWaveHeight = displacement.y;

    vec4 mvPosition = viewMatrix * vec4(world, 1.0);
    vFogDepth = -mvPosition.z;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const WATER_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform vec3 uDeepColor;
  uniform vec3 uMidColor;
  uniform vec3 uShallowColor;
  uniform vec3 uFoamColor;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uNight;
  uniform vec3 uCameraPos;
  uniform sampler2D uHeightMap;
  uniform float uHeightExtent;
  uniform vec3 uDeepFloor;

  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  varying float vWaveHeight;
  varying float vFogDepth;

  ${NOISE_GLSL}

  vec3 skyReflection(vec3 dir) {
    float up = pow(clamp(dir.y, 0.0, 1.0), 0.55);
    vec3 col = mix(uHorizon, uZenith, up);
    float sun = max(dot(dir, uSunDir), 0.0);
    col += uSunColor * pow(sun, 8.0) * 0.25;
    col += uSunColor * pow(sun, 220.0) * 1.4;
    return col;
  }

  float terrainAt(vec2 worldXZ) {
    vec2 uv = (worldXZ + uHeightExtent) / (uHeightExtent * 2.0);
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return -34.0;
    return texture2D(uHeightMap, uv).r * 100.0 - 40.0;
  }

  void main() {
    vec3 normal = normalize(vNormalW);
    // Fine ripples so the surface catches light even when the swell is flat.
    vec2 rp = vWorldPos.xz;
    float r1 = sin(rp.x * 1.35 + rp.y * 0.62 + uTime * 2.1);
    float r2 = sin(rp.y * 1.9 - rp.x * 0.7 + uTime * 2.7);
    normal = normalize(normal + vec3(r1 * 0.028, 0.0, r2 * 0.028));

    vec3 viewDir = normalize(uCameraPos - vWorldPos);
    float fresnel = 0.04 + 0.96 * pow(1.0 - clamp(dot(normal, viewDir), 0.0, 1.0), 4.2);

    vec3 reflectDir = reflect(-viewDir, normal);
    reflectDir.y = abs(reflectDir.y) * 0.92 + 0.02;
    vec3 reflection = skyReflection(normalize(reflectDir));

    float depth = max(0.0, vWorldPos.y - terrainAt(vWorldPos.xz));
    float shallowT = smoothstep(0.0, 5.5, depth);
    float deepT = smoothstep(4.0, 24.0, depth);

    vec3 body = mix(uShallowColor, uMidColor, shallowT);
    body = mix(body, uDeepColor, deepT);
    // Sub-surface glow through the crests.
    float crest = smoothstep(0.15, 0.95, vWaveHeight + 0.35);
    body += uMidColor * crest * 0.16 * (0.4 + 0.6 * shallowT);
    body += uSunColor * crest * 0.05;

    // Fake sand refracted through shallow water.
    float sandLight = (1.0 - smoothstep(0.0, 3.2, depth)) * 0.35;
    body = mix(body, vec3(0.62, 0.66, 0.5), sandLight * 0.5);

    vec3 color = mix(body, reflection, clamp(fresnel * 1.05, 0.02, 0.92));

    // Sun glitter: sharp specular plus a broken sparkle field.
    vec3 halfVec = normalize(uSunDir + viewDir);
    float spec = pow(max(dot(normal, halfVec), 0.0), 420.0);
    float sparkle = pow(max(dot(normal, halfVec), 0.0), 90.0);
    float sparkleMask = smoothstep(0.55, 0.95, fbm2(rp * 0.75 + uTime * 0.35));
    color += uSunColor * spec * 1.6;
    color += uSunColor * sparkle * sparkleMask * 0.34;

    // Shoreline foam: depth band plus a moving wash and noise texture.
    float shore = 1.0 - smoothstep(0.0, 2.2, depth);
    float wash = sin(depth * 4.2 - uTime * 1.9) * 0.5 + 0.5;
    float foamNoise = fbm2(rp * 1.25 + vec2(uTime * 0.18, -uTime * 0.12));
    float foam = smoothstep(0.5, 0.88, shore * 1.05 + wash * 0.16);
    foam *= (0.55 + foamNoise * 0.45) * smoothstep(0.0, 0.3, depth);
    // Breaking crests further out, but only on the tallest swell.
    float crestFoam = smoothstep(0.82, 1.08, vWaveHeight) * smoothstep(1.5, 4.0, depth) * foamNoise;
    foam = clamp(foam + crestFoam * 0.22, 0.0, 1.0);
    color = mix(color, uFoamColor, foam * 0.8);

    float alpha = mix(0.58, 0.97, smoothstep(0.3, 4.5, depth));
    alpha = mix(alpha, 1.0, fresnel * 0.6);
    alpha = max(alpha, foam * 0.9);

    // Seen from below the surface: murky turquoise with the sun above.
    if (!gl_FrontFacing) {
      vec3 under = mix(uDeepColor * 0.7, uMidColor * 1.1, clamp(crest, 0.0, 1.0));
      under += uSunColor * pow(max(dot(normal, uSunDir), 0.0), 14.0) * 0.5;
      color = under;
      alpha = 0.94;
    }

    // Match the scene's exponential fog.
    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
    color = mix(color, uFogColor, clamp(fogFactor, 0.0, 1.0));
    color *= (1.0 - uNight * 0.35);

    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export type WaterOptions = {
  heightTexture: THREE.DataTexture;
  sunDir: THREE.Vector3;
  sunColor: THREE.Color;
  zenith: THREE.Color;
  horizon: THREE.Color;
  fogColor: THREE.Color;
  fogDensity: number;
};

export class Ocean {
  readonly group = new THREE.Group();
  readonly near: THREE.Mesh;
  readonly far: THREE.Mesh;
  readonly material: THREE.ShaderMaterial;
  private readonly uniforms: Record<string, THREE.IUniform>;

  constructor(options: WaterOptions) {
    const u = {
      uTime: { value: 0 },
      uSunDir: { value: options.sunDir },
      uSunColor: { value: options.sunColor },
      uZenith: { value: options.zenith },
      uHorizon: { value: options.horizon },
      uDeepColor: { value: new THREE.Color(0x04293c) },
      uMidColor: { value: new THREE.Color(0x0a6d80) },
      uShallowColor: { value: new THREE.Color(0x3fc0b2) },
      uFoamColor: { value: new THREE.Color(0xdceee9) },
      uFogColor: { value: options.fogColor },
      uFogDensity: { value: options.fogDensity },
      uNight: { value: 0 },
      uCameraPos: { value: new THREE.Vector3() },
      uHeightMap: { value: options.heightTexture },
      uHeightExtent: { value: HEIGHTMAP_EXTENT },
      uDeepFloor: { value: new THREE.Vector3(0.02, 0.09, 0.11) },
      uWaveDir: { value: WAVE_UNIFORMS.map((w) => w.dir.clone()) },
      uWaveK: { value: WAVE_UNIFORMS.map((w) => w.k) },
      uWaveAmp: { value: WAVE_UNIFORMS.map((w) => w.amplitude) },
      uWaveOmega: { value: WAVE_UNIFORMS.map((w) => w.omega) },
      uWaveSteep: { value: WAVE_UNIFORMS.map((w) => w.steepness) },
    } satisfies Record<string, THREE.IUniform>;
    this.uniforms = u;

    this.material = new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: WATER_VERT,
      fragmentShader: WATER_FRAG,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: true,
      fog: false,
      toneMapped: false,
    });

    const nearGeometry = new THREE.PlaneGeometry(1500, 1500, 340, 340);
    nearGeometry.rotateX(-Math.PI / 2);
    this.near = new THREE.Mesh(nearGeometry, this.material);
    this.near.frustumCulled = false;
    this.near.renderOrder = 1;
    this.near.name = "ocean-near";

    // A cheap outer ring carries the sea to the horizon without extra vertices
    // in the area that the player will never approach.
    const farGeometry = new THREE.RingGeometry(748, 5200, 120, 12);
    farGeometry.rotateX(-Math.PI / 2);
    this.far = new THREE.Mesh(farGeometry, this.material);
    this.far.frustumCulled = false;
    this.far.renderOrder = 0;
    this.far.name = "ocean-far";

    this.group.add(this.far, this.near);
  }

  update(dt: number, time: number, camera: THREE.Camera, sky: {
    sunDirection: THREE.Vector3;
    sunColor: THREE.Color;
    zenithColor: THREE.Color;
    horizonColor: THREE.Color;
    nightAmount: number;
  }) {
    this.uniforms.uTime.value = time;
    (this.uniforms.uSunDir.value as THREE.Vector3).copy(sky.sunDirection);
    (this.uniforms.uSunColor.value as THREE.Color).copy(sky.sunColor).multiplyScalar(0.9 + (1 - sky.nightAmount) * 0.5);
    (this.uniforms.uZenith.value as THREE.Color).copy(sky.zenithColor);
    (this.uniforms.uHorizon.value as THREE.Color).copy(sky.horizonColor);
    this.uniforms.uNight.value = sky.nightAmount;
    (this.uniforms.uCameraPos.value as THREE.Vector3).copy(camera.position);
    this.far.position.set(camera.position.x, 0, camera.position.z);
    void dt;
  }

  setFog(color: THREE.Color, density: number) {
    (this.uniforms.uFogColor.value as THREE.Color).copy(color);
    this.uniforms.uFogDensity.value = density;
  }

  get materialTime() {
    return this.uniforms.uTime.value as number;
  }

  dispose() {
    this.near.geometry.dispose();
    this.far.geometry.dispose();
    this.material.dispose();
  }
}

/** Soft foam wake drawn behind a moving boat. */
export function createWake(): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(4.4, 12, 1, 1);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    uniforms: {
      uOpacity: { value: 0 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uOpacity;
      uniform float uTime;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float edge = 1.0 - smoothstep(0.15, 1.0, abs(p.x));
        float trail = 1.0 - smoothstep(-0.4, 1.0, p.y);
        float ripple = sin(p.y * 26.0 - uTime * 6.0) * 0.12 + 0.88;
        float a = edge * trail * ripple * uOpacity;
        gl_FragColor = vec4(vec3(0.92, 0.97, 0.95), a * 0.6);
      }
    `,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.x = 0;
  mesh.renderOrder = 2;
  return mesh;
}
