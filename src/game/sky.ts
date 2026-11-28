import * as THREE from "three";
import { clamp, smoothstep } from "./noise";

export type SkyPreset = "dawn" | "morning" | "noon" | "golden" | "night";

export const SKY_PRESETS: Record<SkyPreset, { label: string; time: number }> = {
  dawn: { label: "Dawn", time: 0.272 },
  morning: { label: "Morning", time: 0.34 },
  noon: { label: "High sun", time: 0.5 },
  golden: { label: "Golden hour", time: 0.715 },
  night: { label: "Moonlight", time: 0.9 },
};

const SKY_VERT = /* glsl */ `
  varying vec3 vDirection;
  void main() {
    vDirection = normalize(position);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_Position.z = gl_Position.w;
  }
`;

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
    for (int i = 0; i < 5; i++) {
      v += a * vnoise(p);
      p *= 2.03;
      a *= 0.5;
    }
    return v;
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform vec3 uSunDir;
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform vec3 uGround;
  uniform vec3 uSunColor;
  uniform float uNight;
  uniform float uTime;
  uniform float uCloudCover;
  uniform float uSunIntensity;
  varying vec3 vDirection;

  ${NOISE_GLSL}

  vec3 skyColor(vec3 dir) {
    float up = clamp(dir.y, 0.0, 1.0);
    vec3 col = mix(uHorizon, uZenith, pow(up, 0.52));
    col = mix(col, uGround, 1.0 - smoothstep(-0.26, 0.0, dir.y));

    float sunDot = max(dot(dir, uSunDir), 0.0);
    col += uSunColor * pow(sunDot, 22.0) * 0.05;
    col += uSunColor * pow(sunDot, 900.0) * 0.16;

    // Stars, only visible once the sun is well down.
    if (uNight > 0.01) {
      vec3 sd = dir * 240.0;
      float star = hash12(floor(sd.xz) + floor(sd.y) * 37.0);
      float mask = step(0.9965, star) * smoothstep(0.0, 0.25, dir.y);
      col += vec3(0.8, 0.87, 1.0) * mask * uNight * 0.9;
    }
    return col;
  }

  void main() {
    vec3 dir = normalize(vDirection);
    vec3 col = skyColor(dir);

    // Sun disc, tight enough to stay a disc rather than a wash.
    float disc = smoothstep(0.99975, 0.9999, dot(dir, uSunDir));
    col += uSunColor * disc * (0.9 + uSunIntensity * 0.3);

    // A thin, high layer of cloud. Kept subtle so the horizon stays clear.
    float band = smoothstep(0.01, 0.14, dir.y);
    vec2 planeUv = dir.xz / max(dir.y + 0.16, 0.05);
    float n = fbm2(planeUv * 0.85 + vec2(uTime * 0.0035, 0.0));
    float detail = fbm2(planeUv * 2.4 - vec2(0.0, uTime * 0.005));
    float mask = smoothstep(0.60, 0.80, n * 0.8 + detail * 0.2) * band;
    mask *= 0.28 + uCloudCover * 0.35;
    vec3 cloud = mix(uHorizon * 0.55, vec3(0.82, 0.85, 0.85), 0.5);
    cloud = mix(cloud, uSunColor, pow(max(dot(dir, uSunDir), 0.0), 3.0) * 0.3);
    col = mix(col, cloud, mask * 0.55);

    // Haze near the horizon.
    col = mix(col, uHorizon, pow(1.0 - clamp(dir.y, 0.0, 1.0), 12.0) * 0.26);

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export class Sky {
  readonly mesh: THREE.Mesh;
  readonly sunDirection = new THREE.Vector3(0.4, 0.7, 0.3).normalize();
  readonly sunColor = new THREE.Color(0xfff3dd);
  readonly horizonColor = new THREE.Color(0x9fc8cf);
  readonly zenithColor = new THREE.Color(0x2f6f9b);
  readonly groundColor = new THREE.Color(0x0b2029);
  time = 0.24;
  autoDrift = true;
  /** 0..1 weighting of night ambience. */
  nightAmount = 0;

  private readonly material: THREE.ShaderMaterial;
  private readonly uniforms: Record<string, THREE.IUniform>;
  private elapsed = 0;

  constructor(radius = 6000) {
    this.uniforms = {
      uSunDir: { value: this.sunDirection },
      uZenith: { value: this.zenithColor },
      uHorizon: { value: this.horizonColor },
      uGround: { value: this.groundColor },
      uSunColor: { value: this.sunColor },
      uNight: { value: 0 },
      uTime: { value: 0 },
      uCloudCover: { value: 0.55 },
      uSunIntensity: { value: 0.6 },
    };

    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      toneMapped: false,
    });

    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 32), this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1000;
    this.mesh.name = "sky";
    this.setTime(this.time);
  }

  /** time: 0..1 where 0.25 is sunrise, 0.5 is noon and 0.75 is sunset. */
  setTime(time: number) {
    this.time = ((time % 1) + 1) % 1;
    const angle = (this.time - 0.25) * Math.PI * 2;
    // Sun travels along a tilted arc so shadows read nicely across the island.
    const elevation = Math.sin(angle);
    const azimuth = this.time * Math.PI * 2 + 0.7;
    this.sunDirection
      .set(Math.cos(angle) * 0.55 + Math.cos(azimuth) * 0.35, elevation, Math.sin(angle) * 0.9)
      .normalize();

    const day = smoothstep(-0.08, 0.22, elevation);
    const golden = Math.max(0, 1 - Math.abs(elevation - 0.08) * 3.2) * smoothstep(-0.15, 0.05, elevation);
    const night = 1 - smoothstep(-0.16, 0.06, elevation);
    this.nightAmount = night;

    const zenith = new THREE.Color(0x123f66).lerp(new THREE.Color(0x02050c), night);
    zenith.lerp(new THREE.Color(0x2d6f96), smoothstep(0.25, 0.95, elevation) * 0.55);
    const horizon = new THREE.Color(0x9fc3c6)
      .lerp(new THREE.Color(0xf0b285), golden)
      .lerp(new THREE.Color(0x0a1622), night);
    const sun = new THREE.Color(0xfff7e2)
      .lerp(new THREE.Color(0xffc58a), golden)
      .lerp(new THREE.Color(0x9db8e8), night * 0.85);

    this.zenithColor.copy(zenith);
    this.horizonColor.copy(horizon);
    this.sunColor.copy(sun);
    this.groundColor.set(0x08161c).lerp(new THREE.Color(0x020407), night);

    this.uniforms.uNight.value = night;
    this.uniforms.uSunIntensity.value = day * 0.85;
    this.uniforms.uCloudCover.value = 0.42 + golden * 0.2;
  }

  update(dt: number, camera: THREE.Camera) {
    this.elapsed += dt;
    if (this.autoDrift) {
      this.setTime(this.time + dt * 0.00022);
    }
    this.uniforms.uTime.value = this.elapsed;
    this.mesh.position.copy(camera.position);
  }

  /** Render the sky into a PMREM environment so PBR materials pick up its colour. */
  buildEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
    const envScene = new THREE.Scene();
    const envMesh = new THREE.Mesh(
      new THREE.SphereGeometry(50, 32, 24),
      this.material,
    );
    envMesh.frustumCulled = false;
    envScene.add(envMesh);
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const target = pmrem.fromScene(envScene, 0.04, 0.1, 200);
    pmrem.dispose();
    envMesh.geometry.dispose();
    return target.texture;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}

export interface Sunlight {
  direction: THREE.Vector3;
  color: THREE.Color;
  intensity: number;
  elevation: number;
}

export function sunlightFromSky(sky: Sky): Sunlight {
  const elevation = sky.sunDirection.y;
  const day = smoothstep(-0.06, 0.24, elevation);
  const golden = Math.max(0, 1 - Math.abs(elevation - 0.1) * 3);
  const color = new THREE.Color(0xfff6e6)
    .lerp(new THREE.Color(0xffbe82), clamp(golden, 0, 1))
    .lerp(new THREE.Color(0x8fa9d8), 1 - day);
  return {
    direction: sky.sunDirection,
    color,
    intensity: day * 2.05 + 0.08,
    elevation,
  };
}
