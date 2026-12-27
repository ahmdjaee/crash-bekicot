// Semi-realistic animated GLSL tropical ocean shader tuned to Pantai Bekicot island coastline
import * as RE from "rogue-engine";
import * as THREE from "three";

const VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uWaveHeight;
  uniform float uWaveSpeed;
  uniform float uIslandRadius;

  varying vec3 vWorldPos;
  varying float vWaveElev;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    float t = uTime * uWaveSpeed;

    float w1 = sin(worldPos.x * 0.048 + worldPos.z * 0.034 + t * 1.25) * 0.50;
    float w2 = cos(worldPos.x * 0.032 - worldPos.z * 0.058 + t * 0.98) * 0.34;
    float w3 = sin((worldPos.x * 0.095 - worldPos.z * 0.082) - t * 1.75) * 0.16;
    float elev = (w1 + w2 + w3) * uWaveHeight;

    float beachRatio = length(worldPos.xz) / uIslandRadius;
    float calm = smoothstep(0.95, 1.22, beachRatio);
    worldPos.y += elev * (0.18 + 0.82 * calm);

    vWorldPos = worldPos.xyz;
    vWaveElev = elev;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uWaveSpeed;
  uniform float uFoamIntensity;
  uniform float uSunGlint;
  uniform float uWaterClarity;
  uniform float uIslandRadius;
  uniform vec3 uDeepColor;
  uniform vec3 uShallowColor;
  uniform vec3 uSkyColor;
  uniform vec3 uSunDir;

  varying vec3 vWorldPos;
  varying float vWaveElev;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm2(vec2 p) {
    float v = noise(p) * 0.65;
    v += noise(p * 2.07 + vec2(1.7, 9.2)) * 0.35;
    return v;
  }

  void main() {
    float t = uTime * uWaveSpeed;
    vec2 xz = vWorldPos.xz;

    // Fast analytic multi-wave normal perturbation (zero heavy 28-octave FBM -> ~12x faster GPU ocean!)
    float p1 = xz.x * 0.24 + xz.y * 0.18 + t * 1.45;
    float p2 = xz.x * 0.19 - xz.y * 0.31 + t * 1.15;
    float p3 = xz.x * 0.43 + xz.y * 0.37 - t * 1.95;
    float p4 = xz.x * 0.62 - xz.y * 0.51 + t * 2.25;
    float dx = cos(p1) * 0.14 + cos(p2) * 0.11 + cos(p3) * 0.08 + cos(p4) * 0.05;
    float dz = cos(p1) * 0.10 - cos(p2) * 0.14 + cos(p3) * 0.07 - cos(p4) * 0.05;
    vec3 N = normalize(vec3(-dx, 1.0, -dz));
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);

    // Coastal shoals transition around Pantai Bekicot island perimeter
    float coast = length(xz) / uIslandRadius;
    float shallowFactor = 1.0 - smoothstep(0.96, 1.32, coast);
    shallowFactor = clamp(shallowFactor * uWaterClarity, 0.0, 1.0);

    vec3 waterCol = mix(uDeepColor, uShallowColor, shallowFactor);
    waterCol += vec3(0.04, 0.11, 0.12) * clamp(vWaveElev * 1.1 + 0.25, 0.0, 1.0);

    // Schlick Fresnel sky reflection
    float ndotv = max(dot(N, V), 0.0);
    float fresnel = 0.04 + 0.96 * pow(1.0 - ndotv, 4.0);
    vec3 col = mix(waterCol, uSkyColor, clamp(fresnel * 0.78, 0.0, 0.86));

    // Diffuse + sparkling warm golden sun specular glints
    float diff = max(dot(N, L), 0.0);
    col *= (0.76 + 0.32 * diff);

    vec3 H = normalize(L + V);
    float specBroad = pow(max(dot(N, H), 0.0), 38.0) * 0.35;
    float specSharp = pow(max(dot(N, H), 0.0), 220.0) * 1.85;
    col += vec3(1.0, 0.95, 0.84) * (specBroad + specSharp) * uSunGlint;

    // Animated shoreline surf foam (fast 2-octave noise only near shore!)
    float nearShore = 1.0 - smoothstep(0.98, 1.09, coast);
    float foamMask = 0.0;
    if (nearShore > 0.01) {
      float foamNoise = fbm2(xz * 0.14 + vec2(t * 0.35, -t * 0.25));
      float waveBand = sin((coast - 1.0) * 90.0 - t * 2.8) * 0.5 + 0.5;
      foamMask = smoothstep(0.42, 0.72, nearShore * 0.95 + waveBand * nearShore * 0.55 + (foamNoise - 0.45) * 0.55);
    }
    float crestFoam = smoothstep(0.55, 0.92, vWaveElev * 1.35 + (sin(p3) * 0.25 + 0.25)) * smoothstep(1.12, 1.5, coast) * 0.22;
    float totalFoam = clamp((foamMask + crestFoam) * uFoamIntensity, 0.0, 1.0);
    col = mix(col, vec3(0.96, 0.99, 1.0), totalFoam);

    // Seamless aerial horizon blend
    float dist = length(cameraPosition.xz - xz);
    float fog = 1.0 - exp(-pow(dist * 0.00115, 2.0));
    col = mix(col, uSkyColor, clamp(fog, 0.0, 0.96));

    gl_FragColor = vec4(col, 1.0);
  }
`;

@RE.registerComponent
export default class RealisticOcean extends RE.Component {
  @RE.props.group("Ombak & Permukaan Laut Tropis")
  @RE.props.num(0, 1.5, 0.05) waveHeight = 0.52;
  @RE.props.num(0, 3.0, 0.05) waveSpeed = 1.15;
  @RE.props.num(0, 2.0, 0.05) foamIntensity = 1.15;
  @RE.props.num(0, 2.5, 0.05) sunGlint = 1.45;
  @RE.props.num(0, 1.5, 0.05) waterClarity = 1.05;
  @RE.props.num(60, 500, 5) islandRadius = 365;

  private shaderMat: THREE.ShaderMaterial | null = null;
  private origGeo: THREE.BufferGeometry | null = null;
  private origMat: THREE.Material | THREE.Material[] | null = null;
  private elapsed = 0;

  start() {
    this.applyOceanShader();
  }

  private applyOceanShader() {
    if (!(this.object3d instanceof THREE.Mesh)) return;
    this.origGeo = this.object3d.geometry;
    this.origMat = this.object3d.material;

    const geo = new THREE.PlaneGeometry(2400, 2400, 44, 44);
    this.object3d.geometry = geo;
    this.object3d.rotation.set(-Math.PI / 2, 0, 0);
    this.object3d.position.y = -0.38;

    this.shaderMat = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uWaveHeight: { value: this.waveHeight },
        uWaveSpeed: { value: this.waveSpeed },
        uFoamIntensity: { value: this.foamIntensity },
        uSunGlint: { value: this.sunGlint },
        uWaterClarity: { value: this.waterClarity },
        uIslandRadius: { value: this.islandRadius },
        uDeepColor: { value: new THREE.Color(0x044d82) },
        uShallowColor: { value: new THREE.Color(0x22d3e0) },
        uSkyColor: { value: new THREE.Color(0xa8dbf6) },
        uSunDir: { value: new THREE.Vector3(95, 78, 52).normalize() },
      },
    });

    this.object3d.material = this.shaderMat;
  }

  update() {
    if (!this.shaderMat) return;
    const dt = Math.min(RE.Runtime.deltaTime || 0.016, 0.05);
    this.elapsed += dt;

    const u = this.shaderMat.uniforms;
    u.uTime.value = this.elapsed;
    u.uWaveHeight.value = this.waveHeight;
    u.uWaveSpeed.value = this.waveSpeed;
    u.uFoamIntensity.value = this.foamIntensity;
    u.uSunGlint.value = this.sunGlint;
    u.uWaterClarity.value = this.waterClarity;
    u.uIslandRadius.value = this.islandRadius;
  }

  onRemoved() {
    if (this.object3d instanceof THREE.Mesh) {
      if (this.origGeo) this.object3d.geometry = this.origGeo;
      if (this.origMat) this.object3d.material = this.origMat;
    }
    if (this.shaderMat) {
      this.shaderMat.dispose();
      this.shaderMat = null;
    }
  }
}
