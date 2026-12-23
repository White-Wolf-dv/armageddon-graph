export const BIGBANG_CORE_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const BIGBANG_CORE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform float uCompression;
  uniform vec3 uColorA;
  uniform vec3 uColorB;

  varying vec2 vUv;

  void main() {
    if (uIntensity <= 0.002) discard;

    vec2 uv = (vUv - 0.5) * 2.0;
    float d = length(uv);
    if (d >= 1.0) discard;

    float angle = atan(uv.y, uv.x);

    // Hot white singularity core + corona
    float coreTight = mix(9.0, 28.0, uCompression);
    float core = exp(-d * d * coreTight);
    float corona = exp(-d * 3.8) * 0.75;

    // Rotating solar / gravitational flare rays during singularity buildup & blast
    float rays = pow(abs(sin(angle * 4.0 + uTime * 2.4)), 6.0) * 0.45
               + pow(abs(cos(angle * 6.0 - uTime * 1.8)), 8.0) * 0.3;
    float rayMask = exp(-d * 3.2) * rays;

    // Smooth radial fade to zero before plane edge
    float edgeFade = smoothstep(1.0, 0.2, d);

    vec3 col = mix(uColorB, uColorA, clamp(core + rayMask, 0.0, 1.0));
    col = mix(col, vec3(1.0, 0.99, 0.96), clamp(core * 1.15, 0.0, 1.0));

    float energy = (core * 2.2 + corona + rayMask) * edgeFade * uIntensity;
    gl_FragColor = vec4(col * energy, clamp(energy, 0.0, 1.0));
  }
`;

export const BIGBANG_SHOCKWAVE_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const BIGBANG_SHOCKWAVE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uProgress;
  uniform float uOpacity;
  uniform vec3 uInnerColor;
  uniform vec3 uOuterColor;

  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    if (uOpacity <= 0.002) discard;

    vec2 uv = (vUv - 0.5) * 2.0;
    float d = length(uv);
    if (d >= 1.0) discard;

    float angle = atan(uv.y, uv.x);
    float n = noise(vec2(angle * 4.5, d * 8.0 - uProgress * 6.0));

    // Expanding shockwave ring radius
    float radius = mix(0.04, 0.94, uProgress);
    float thickness = mix(0.16, 0.055, uProgress);

    float distToRing = abs(d - radius);
    float ring = exp(-(distToRing * distToRing) / (thickness * thickness * 0.25));

    // Inner trailing plasma wake behind the shockwave front
    float wake = smoothstep(radius - thickness * 2.4, radius, d) * (1.0 - step(radius, d)) * 0.42;

    float filament = 0.72 + 0.48 * n;
    float edgeFade = smoothstep(1.0, 0.84, d);

    vec3 col = mix(uOuterColor, uInnerColor, clamp(ring * 1.1, 0.0, 1.0));
    col = mix(col, vec3(1.0, 0.99, 0.95), pow(ring, 3.0) * 0.75);

    float energy = (ring * 1.55 + wake) * filament * edgeFade * uOpacity;
    gl_FragColor = vec4(col * energy, clamp(energy, 0.0, 1.0));
  }
`;
